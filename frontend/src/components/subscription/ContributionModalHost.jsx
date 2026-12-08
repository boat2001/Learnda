import { Suspense, lazy, useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';

// Loaded on first open, so the plans and their cards stay out of the startup bundle.
const ContributionPlansModal = lazy(() => import('./ContributionPlansModal'));

// The occasional appeal: after every APPEAL_EVERY finished lessons or practice
// sets, at most once per APPEAL_GAP_MS, a signed-in Free Learner sees the
// contribution plans once. Guests never see it; they get "keep your progress".
const APPEAL_EVERY = 5;
const APPEAL_GAP_MS = 7 * 24 * 60 * 60 * 1000;
const APPEAL_KEY = 'learnda_contribution_appeal_v1';

const readAppealState = () => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(APPEAL_KEY) || 'null');
    return parsed && typeof parsed === 'object' ? parsed : { count: 0, shownAt: 0 };
  } catch {
    return { count: 0, shownAt: 0 };
  }
};

const writeAppealState = (state) => {
  try { window.localStorage.setItem(APPEAL_KEY, JSON.stringify(state)); } catch { /* optional */ }
};

const isFreeLearner = (user) => {
  if (!user || user.role === 'admin') return false;
  const plan = user.subscription?.plan?.name || user.current_plan || 'Basic Student';
  return plan === 'Basic Student';
};

/**
 * Listens for the `openContributionModal` event and renders the contribution
 * wall. Mounted once at the app shell, alongside UpgradeModalHost.
 *
 * Event detail: { source, reason: 'appeal' | 'paper_limit' | 'premium', allowance }
 */
export default function ContributionModalHost() {
  const { user, isAuthenticated } = useAuth();
  const [state, setState] = useState({ open: false, source: 'contribution_banner', reason: 'appeal', allowance: null });

  useEffect(() => {
    const handleOpen = (event) => {
      const detail = event?.detail || {};
      setState({
        open: true,
        source: detail.source || 'contribution_banner',
        reason: detail.reason || 'appeal',
        allowance: detail.allowance || null,
      });
    };
    window.addEventListener('openContributionModal', handleOpen);
    return () => window.removeEventListener('openContributionModal', handleOpen);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !isFreeLearner(user)) return undefined;

    const handleProgress = (event) => {
      const detail = event?.detail || {};
      // Only finished lessons/practice count; autosaves and guest syncs do not.
      if (detail.synced || detail.completed !== true) return;
      const appeal = readAppealState();
      const count = (Number(appeal.count) || 0) + 1;
      const due = count >= APPEAL_EVERY && Date.now() - (Number(appeal.shownAt) || 0) > APPEAL_GAP_MS;
      if (!due) {
        writeAppealState({ ...appeal, count });
        return;
      }
      writeAppealState({ count: 0, shownAt: Date.now() });
      // Let the completion celebration play first.
      window.setTimeout(() => {
        setState({ open: true, source: 'learning_milestone', reason: 'appeal', allowance: null });
      }, 2500);
    };

    window.addEventListener('learnda:learning-progress-updated', handleProgress);
    return () => window.removeEventListener('learnda:learning-progress-updated', handleProgress);
  }, [isAuthenticated, user]);

  const [requested, setRequested] = useState(false);
  useEffect(() => { if (state.open) setRequested(true); }, [state.open]);
  // Mount only once opened; after that it stays mounted so closing can animate.
  if (!requested && !state.open) return null;

  return (
    <Suspense fallback={null}>
      <ContributionPlansModal
        isOpen={state.open}
        source={state.source}
        reason={state.reason}
        allowance={state.allowance}
        onClose={() => setState((prev) => ({ ...prev, open: false }))}
      />
    </Suspense>
  );
}
