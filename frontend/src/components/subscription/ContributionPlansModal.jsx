import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { MdCheckCircle, MdLock, MdFavorite } from 'react-icons/md';
import { useAuth } from '../../hooks/useAuth';
import { useSubscription } from '../../hooks/useSubscription';
import { useAnalytics } from '../../hooks/useAnalytics';
import { getAvailableUpgradePlans } from '../../utils/upgradePlans';
import { getPlanCopy } from '../../utils/contributionPlans';
import { APPEAL, getWallCopy } from '../../utils/contributionAppeal';
import ContributionAppeal from './ContributionAppeal';
import PlanCard from './PlanCard';
import './Subscription.css';
import './ContributionPlansModal.css';

/**
 * The contribution wall: why Learnda asks families to chip in, what each plan
 * unlocks, and a clear way to keep learning for free.
 *
 * `reason` shapes the headline (see getWallCopy): a paywall that stopped a
 * request ("paper_limit", "premium") or the occasional appeal ("appeal").
 * Selecting a paid plan hands off to the existing checkout via the
 * `openUpgradeModal` event; guests are sent to sign up first by that host.
 */
export default function ContributionPlansModal({
  isOpen,
  onClose,
  source = 'contribution_banner',
  reason = 'appeal',
  allowance = null,
}) {
  const { user } = useAuth();
  const { currentPlan, plans } = useSubscription();
  const { trackEvent } = useAnalytics();

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    trackEvent('contribution_wall_viewed', { reason, source });
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, reason, source, trackEvent]);

  if (!isOpen) return null;

  const copy = getWallCopy(reason, allowance);
  const isWall = reason === 'paper_limit' || reason === 'premium';
  const currentPlanName = currentPlan?.name || user?.current_plan || user?.subscription?.plan?.name || 'Basic Student';
  const availablePlans = getAvailableUpgradePlans(plans);

  const handleSelect = (plan) => {
    trackEvent('contribution_plan_selected', {
      current_plan: currentPlanName,
      target_plan: plan.name,
      source,
      reason,
    });
    onClose?.();
    if (Number(plan.price || 0) <= 0) {
      return; // Already on / staying with the free plan — nothing to charge.
    }
    window.dispatchEvent(
      new CustomEvent('openUpgradeModal', {
        detail: { plan: plan.id || plan.name, source },
      })
    );
  };

  const handleNotNow = () => {
    trackEvent('contribution_wall_dismissed', { reason, source });
    onClose?.();
  };

  const content = (
    <div
      className="contribution-modal-overlay"
      onClick={(event) => { if (event.target === event.currentTarget) handleNotNow(); }}
    >
      <div
        className="contribution-plans-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="contribution-wall-title"
      >
        <div className="contribution-plans-modal__kente" aria-hidden="true" />
        <div className="contribution-plans-modal__header">
          <div>
            <span className={`contribution-plans-modal__tag ${isWall ? 'is-wall' : ''}`}>
              {isWall ? <MdLock aria-hidden="true" /> : <MdFavorite aria-hidden="true" />}
              {isWall ? 'Part of a paid plan' : 'Support Learnda'}
            </span>
            <h3 id="contribution-wall-title">{copy.title}</h3>
            <p>{copy.sub}</p>
          </div>
          <button
            type="button"
            className="contribution-plans-modal__close"
            onClick={handleNotNow}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <ContributionAppeal variant="full" />

        <ul className="contribution-plans-modal__benefits" aria-label="What a plan adds">
          {APPEAL.benefits.map((benefit) => (
            <li key={benefit}><MdCheckCircle aria-hidden="true" /> {benefit}</li>
          ))}
        </ul>

        <div className="contribution-plans-modal__grid">
          {availablePlans.map((plan) => (
            <PlanCard
              key={plan.id || plan.name}
              plan={plan.name}
              price={plan.price}
              features={plan.features || []}
              highlight={Boolean(getPlanCopy(plan.name).popular)}
              current={currentPlanName === plan.name}
              onUpgrade={() => handleSelect(plan)}
            />
          ))}
        </div>

        <div className="contribution-plans-modal__footer">
          <button type="button" className="contribution-plans-modal__later" onClick={handleNotNow}>
            {isWall ? 'Not now, keep learning for free' : 'Maybe later'}
          </button>
          {isWall && (
            <Link to="/learn" className="contribution-plans-modal__free-link" onClick={onClose}>
              Go to free lessons
            </Link>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.getElementById('modal-root') || document.body);
}
