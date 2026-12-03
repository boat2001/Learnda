import { useCallback } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { hasClassPlacement } from '../../utils/onboarding';
import ClassPlacementPrompt from '../../pages/learn/ClassPlacementPrompt';
import GuestGateModal from './GuestGateModal';
import RouteFallback from '../common/RouteFallback';

/**
 * Gate for class content (Learn, Practice).
 *
 * A learner cannot be shown any lesson or practice set until we know their
 * class, because every content query is scoped to it (§5). Sign-up stays short:
 * a name gets you into the app, and the class is asked for here, the first time
 * class content is opened.
 *
 * Guests keep browsing public pages freely. With `allowGuests`, a guest is
 * let through too: the page then works from the class they are exploring
 * (see utils/guestProgress readGuestClass) and asks for an account only when
 * something needs saving.
 */
export default function RequireAcademicProfile({ children, allowGuests = false, guestFeature, guestMessage }) {
  const { isAuthenticated, user, loading, hasChecked, checkAuth } = useAuth();

  // Re-read the session so the freshly saved placement reaches this component.
  const handlePlaced = useCallback(() => { checkAuth?.(true); }, [checkAuth]);

  if (loading || !hasChecked) {
    return <RouteFallback />;
  }

  if (!isAuthenticated) {
    if (allowGuests) return children;
    return (
      <GuestGateModal
        feature={guestFeature || 'Learning and Practice'}
        message={guestMessage || 'A free account loads subjects and practice for your class.'}
      />
    );
  }

  if (isAuthenticated && !hasClassPlacement(user)) {
    return (
      <ClassPlacementPrompt
        mode={user?.class_level ? 'pathway' : 'class'}
        classLevel={user?.class_level || null}
        onPlaced={handlePlaced}
      />
    );
  }

  return children;
}
