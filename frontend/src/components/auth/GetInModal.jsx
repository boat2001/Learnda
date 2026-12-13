import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FiLogIn, FiUserPlus, FiX } from 'react-icons/fi';
import { isDeviceKnown } from '../../utils/deviceFamiliarity';
import BeeLesson from '../../pages/Home/BeeLesson';
import useWelcomeGreeting from '../../pages/Home/useWelcomeGreeting';
import './GuestGateModal.css';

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
    <div className="guest-gate-overlay" role="dialog" aria-modal="true" aria-label="Get in" onClick={onClose}>
      <div className="guest-gate-modal get-in-modal" onClick={(e) => e.stopPropagation()}>
        <button className="get-in-close" type="button" onClick={onClose} aria-label="Close authentication">
          <FiX aria-hidden="true" />
        </button>
        <WelcomeBee />
        <h2 className="guest-gate-title">Welcome to Learnda</h2>
        <p className="guest-gate-message">New here, or coming back?</p>
        <div className="guest-gate-actions get-in-actions">{buttons}</div>
        <button type="button" className="get-in-teacher" onClick={() => onChoose('teacher')}>
          🍎 I’m a teacher
        </button>
      </div>
    </div>,
    document.body
  );
}
