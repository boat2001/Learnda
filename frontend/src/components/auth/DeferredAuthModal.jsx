import { lazy, Suspense } from 'react';
import BeeAvatar from '../bee/BeeAvatar';

const AuthModal = lazy(() => import('./AuthModal'));

const opening = (
  <div className="auth-opening" role="status" aria-label="Opening"><BeeAvatar size={96} mood="happy" /></div>
);

export default function DeferredAuthModal(props) {
  if (!props.isOpen) return null;
  return <Suspense fallback={opening}><AuthModal {...props} /></Suspense>;
}
