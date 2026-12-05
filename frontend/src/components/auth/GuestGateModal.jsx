import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { FiLock, FiArrowLeft } from 'react-icons/fi';
import './GuestGateModal.css';

// With `onClose`, "Keep exploring" just closes the modal (an in-page action
// was gated); without it, the whole route was gated and it goes back.
export default function GuestGateModal({ feature, message, onClose }) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (onClose) {
      onClose();
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const handleSignIn = () =>
    window.dispatchEvent(new CustomEvent('openAuthModal', { detail: 'login' }));
  const handleRegister = () =>
    window.dispatchEvent(new CustomEvent('openAuthModal', { detail: 'register' }));

  const title = feature || 'This section is for registered members.';
  const body = message
    ? `${message} It takes a minute, and lessons and practice stay open without one.`
    : 'A free account takes a minute. Lessons and practice stay open without one.';

  return createPortal(
    <div
      className="guest-gate-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Free account needed"
      onClick={handleBack}
    >
      <div className="guest-gate-modal" onClick={(e) => e.stopPropagation()}>
        <div className="guest-gate-icon">
          <FiLock />
        </div>
        <span className="guest-gate-tag">Free account</span>
        <h2 className="guest-gate-title">{title}</h2>
        <p className="guest-gate-message">{body}</p>
        <div className="guest-gate-actions">
          <button className="btn btn-primary" type="button" onClick={handleRegister}>
            Create a free account
          </button>
          <button className="btn btn-secondary" type="button" onClick={handleSignIn}>
            Sign in
          </button>
        </div>
        <button className="guest-gate-back" type="button" onClick={handleBack}>
          <FiArrowLeft />
          Keep exploring
        </button>
      </div>
    </div>,
    document.body
  );
}
