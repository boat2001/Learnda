import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import AuthOnboardingFlow from './AuthOnboardingFlow';
import LearnerAccess from './learner/LearnerAccess';
import TeacherAccess from './teacher/TeacherAccess';
import { useAuth } from '../../hooks/useAuth';
import { ONBOARDING_STEPS } from '../../utils/onboarding';
import { lockBodyScroll } from '../../utils/bodyScrollLock';
import { playUiSound } from '../../utils/uiSounds';
import AuthBrand from './AuthBrand';
import './Auth.css';
import './AuthTheme.css';

const AUTH_BROWSER_THEME_COLOR = '#f6b450';

export default function AuthModal({
  isOpen = false,
  mode = 'login',
  initialMode = null,
  onClose,
  forceOnboardingStep = null,
  lockOnboarding = false,
  allowLockedDismiss = false,
  returnPath = '/',
}) {
  const { isAuthenticated, nextStep } = useAuth();
  const resolvedMode = initialMode || mode || 'login';
  const draftOnboardingStep = isAuthenticated && nextStep && nextStep !== ONBOARDING_STEPS.DONE ? nextStep : null;
  const initialOnboardingStep = forceOnboardingStep && forceOnboardingStep !== ONBOARDING_STEPS.DONE
    ? forceOnboardingStep
    : draftOnboardingStep && draftOnboardingStep !== ONBOARDING_STEPS.DONE
      ? draftOnboardingStep
    : ONBOARDING_STEPS.PROFILE;
  const [authMode, setAuthMode] = useState(resolvedMode);
  const wasOpenRef = useRef(false);
  const [flowMode, setFlowMode] = useState(
    (forceOnboardingStep && forceOnboardingStep !== ONBOARDING_STEPS.DONE) || draftOnboardingStep
      ? 'onboarding'
      : 'auth'
  );
  const [onboardingStep, setOnboardingStep] = useState(initialOnboardingStep);
  const isLockEnforced = lockOnboarding && !allowLockedDismiss;
  const isOnboardingFlow = flowMode === 'onboarding';

  const closeModalUi = useCallback(() => {
    if (isLockEnforced) {
      return;
    }
    setFlowMode('auth');
    if (onClose) {
      onClose();
    }
  }, [isLockEnforced, onClose]);

  const handleAbort = useCallback(async () => {
    if (isLockEnforced) {
      return;
    }
    closeModalUi();
  }, [closeModalUi, isLockEnforced]);

  const handleAuthSuccess = useCallback((nextStep) => {
    if (authMode === 'register') {
      try {
        localStorage.setItem('learnda_device_registered_v1', '1');
      } catch {
        // Local storage can be blocked without blocking auth completion.
      }
    }
    if (!nextStep || nextStep === ONBOARDING_STEPS.DONE) {
      closeModalUi();
      return;
    }
    setOnboardingStep(nextStep);
    setFlowMode('onboarding');
  }, [authMode, closeModalUi]);

  const handleOverlayClick = (event) => {
    if (event.target === event.currentTarget) {
      void handleAbort();
    }
  };

  useEffect(() => {
    if (!forceOnboardingStep || forceOnboardingStep === ONBOARDING_STEPS.DONE) return;
    setOnboardingStep(forceOnboardingStep);
    setFlowMode('onboarding');
  }, [forceOnboardingStep]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      playUiSound('modalOpen');
    } else if (!isOpen && wasOpenRef.current) {
      playUiSound('modalClose');
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    if (typeof document === 'undefined') return undefined;
    const releaseBodyScroll = lockBodyScroll();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        void handleAbort();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      releaseBodyScroll();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleAbort, isOpen]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;

    const themeColorMeta =
      document.getElementById('theme-color-meta') ||
      document.querySelector('meta[name="theme-color"]');
    if (!themeColorMeta) return undefined;

    const previousThemeColor = themeColorMeta.getAttribute('content');
    themeColorMeta.setAttribute('content', AUTH_BROWSER_THEME_COLOR);

    return () => {
      if (previousThemeColor) {
        themeColorMeta.setAttribute('content', previousThemeColor);
      } else {
        themeColorMeta.removeAttribute('content');
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setAuthMode(resolvedMode);
    if (!forceOnboardingStep || forceOnboardingStep === ONBOARDING_STEPS.DONE) {
      if (draftOnboardingStep && draftOnboardingStep !== ONBOARDING_STEPS.DONE) {
        setOnboardingStep(draftOnboardingStep);
        setFlowMode('onboarding');
        return;
      }
      setFlowMode('auth');
    }
  }, [draftOnboardingStep, forceOnboardingStep, isOpen, resolvedMode]);

  if (!isOpen) {
    return null;
  }

  const modalContent = (
    <div className="auth-modal-overlay auth-dialog-overlay" onClick={handleOverlayClick}>
      <div
        className={`auth-modal-container auth-dialog ${isOnboardingFlow ? 'auth-onboarding-container' : ''}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label="Authentication"
      >
        <AuthBrand onClose={isLockEnforced ? undefined : handleAbort} />
        <div className={`auth-layout ${isOnboardingFlow ? 'onboarding-active' : ''}`.trim()}>
          <div className="auth-panel">
            {isOnboardingFlow ? (
              <AuthOnboardingFlow
                initialStep={onboardingStep}
                returnPath={returnPath}
                onDone={closeModalUi}
              />
            ) : String(authMode).startsWith('teacher') ? (
              <TeacherAccess
                key={authMode}
                mode={authMode}
                onAuthSuccess={handleAuthSuccess}
              />
            ) : (
              <LearnerAccess
                key={authMode}
                mode={authMode}
                onAuthSuccess={handleAuthSuccess}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return modalContent;
  }

  const modalRoot = document.getElementById('modal-root');
  return createPortal(modalContent, modalRoot || document.body);
}
