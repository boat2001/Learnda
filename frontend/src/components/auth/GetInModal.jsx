import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FiBookOpen, FiLogIn, FiUserPlus } from 'react-icons/fi';
import AuthBrand from './AuthBrand';
import { isDeviceKnown } from '../../utils/deviceFamiliarity';
import BeeLesson from '../../pages/Home/BeeLesson';
import useWelcomeGreeting from '../../pages/Home/useWelcomeGreeting';
import './GuestGateModal.css';
import './AuthTheme.css';

function WelcomeBee() {
  const greeting = useWelcomeGreeting();
  return (
    <div className="get-in-bee" aria-hidden="true">
      <BeeLesson greeting={greeting} />
    </div>
  );
}

// Chooser behind the header's "Get in" button. A device that has never
// signed in sees "Register" first; a returning device sees "Log in" first.
export default function GetInModal({ isOpen, onClose, onChoose }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const register = (
    <button key="register" className="btn btn-primary" type="button" onClick={() => onChoose('register')}>
      <FiUserPlus aria-hidden="true" /> Register to start learning
    </button>
  );
  const login = (
    <button key="login" className="btn btn-secondary" type="button" onClick={() => onChoose('login')}>
      <FiLogIn aria-hidden="true" /> Log in to continue learning
    </button>
  );
  const buttons = isDeviceKnown() ? [login, register] : [register, login];

  return createPortal(
    <div className="guest-gate-overlay auth-dialog-overlay" role="dialog" aria-modal="true" aria-label="Get in" onClick={onClose}>
      <div className="guest-gate-modal get-in-modal auth-dialog" onClick={(e) => e.stopPropagation()}>
        <AuthBrand onClose={onClose} />
        <div className="auth-dialog__content">
          <WelcomeBee />
          <h2 className="guest-gate-title">Welcome to Learnda</h2>
          <p className="guest-gate-message">New here? Register and join the fun. Been here before? Log in and carry on.</p>
          <div className="guest-gate-actions get-in-actions">
            {buttons}
            <button type="button" className="btn btn-secondary" onClick={() => onChoose('teacher')}>
              <FiBookOpen aria-hidden="true" /> I am a teacher
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
