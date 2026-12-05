import { lazy, Suspense } from 'react';
import RouteFallback from '../common/RouteFallback';

const AuthModal = lazy(() => import('./AuthModal'));

export default function DeferredAuthModal(props) {
  if (!props.isOpen) return null;
  return <Suspense fallback={<RouteFallback />}><AuthModal {...props} /></Suspense>;
}
