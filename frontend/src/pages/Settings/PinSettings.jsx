// Settings › My PIN: Basic 4 and above change the 4-number PIN they sign in
// with. They enter the old PIN first; a parent's phone can reset a forgotten
// one from the sign-in screen.
import { useState } from 'react';
import { FiCheckCircle } from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { PinCreate, PinPad } from '../../components/auth/learner/pieces';
import { playUiSound } from '../../utils/uiSounds';
import '../../components/auth/learner/LearnerAccess.css';
import './Settings.css';
import './SettingsFun.css';

export default function PinSettings() {
  const { user } = useAuth();
  const [stage, setStage] = useState('intro'); // intro | current | new | done
  const [currentPin, setCurrentPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [padKey, setPadKey] = useState(0);

  const saveNew = async (newPin) => {
    setBusy(true);
    setError('');
    try {
      await api.me.updatePin(currentPin, newPin);
      setStage('done');
      playUiSound('success');
    } catch (err) {
      const code = err?.data?.code;
      if (code === 'PIN_INCORRECT' || code === 'PIN_LOCKED') {
        setStage('current');
        setPadKey((k) => k + 1);
      }
      setError(err?.data?.error || err.message || 'We could not change your PIN.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="st-panel">
      <header className="st-panel__head">
        <span className="st-panel__emoji" aria-hidden="true">🔐</span>
        <div>
          <h2>My PIN</h2>
          <p>Your secret 4 numbers. Never share them, not even with friends.</p>
        </div>
      </header>

      <section className="st-card st-pin la-root">
        {user?.learner_id ? (
          <div className="st-idcard">
            <span>My Learnda ID</span>
            <strong>{user.learner_id.toUpperCase()}</strong>
            <p className="st-muted">Use it with your PIN to sign in on another phone or computer.</p>
          </div>
        ) : null}

        {stage === 'intro' ? (
          <button type="button" className="st-btn st-btn--primary" onClick={() => { setStage('current'); setError(''); }}>
            Change my PIN
          </button>
        ) : null}

        {stage === 'current' ? (
          <>
            <p className="la-lead">First, type your PIN now</p>
            <PinPad
              key={padKey}
              busy={busy}
              label="Current PIN"
              onComplete={(pin) => { setCurrentPin(pin); setError(''); setStage('new'); }}
            />
          </>
        ) : null}

        {stage === 'new' ? (
          <PinCreate who="your new" busy={busy} error={error} onDone={saveNew} />
        ) : null}

        {stage === 'done' ? (
          <p className="st-success" role="status"><FiCheckCircle aria-hidden="true" /> PIN changed! Use your new PIN next time. 🎉</p>
        ) : null}

        {error && stage !== 'new' ? <p className="st-error" role="alert">{error}</p> : null}
        {stage === 'current' || stage === 'new' ? (
          <button type="button" className="la-link la-center" onClick={() => { setStage('intro'); setError(''); }}>Cancel</button>
        ) : null}
      </section>
    </div>
  );
}
