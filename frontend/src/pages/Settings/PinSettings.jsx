// Settings › My PIN: Basic 4 and above, and teachers, change the 4-number PIN
// they sign in with. They enter the old PIN first; a parent's phone can reset
// a learner's forgotten PIN from the sign-in screen. Teachers can also make a
// new rescue code here (the code that resets a forgotten PIN).
import { useState } from 'react';
import { FiCheckCircle, FiCopy } from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { PinCreate, PinPad } from '../../components/auth/learner/pieces';
import { playUiSound } from '../../utils/uiSounds';
import { copyText } from '../../platform';
import '../../components/auth/learner/LearnerAccess.css';
import '../../components/auth/teacher/TeacherAccess.css';
import './Settings.css';
import './SettingsFun.css';

/** Teachers: enter the PIN, get a fresh rescue code (the old one stops working). */
function RescueCodeSection() {
  const [stage, setStage] = useState('intro'); // intro | pin | done
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [padKey, setPadKey] = useState(0);
  const [copied, setCopied] = useState(false);

  const make = async (pin) => {
    setBusy(true);
    setError('');
    try {
      const response = await api.me.newTeacherRescueCode(pin);
      setCode(response?.data?.rescue_code || '');
      setStage('done');
      playUiSound('success');
    } catch (err) {
      setPadKey((k) => k + 1);
      const data = err?.data || {};
      setError(data.code === 'PIN_INCORRECT' && data.attempts_left > 0
        ? `That PIN is not right. ${data.attempts_left} ${data.attempts_left === 1 ? 'try' : 'tries'} left.`
        : data.error || err.message || 'We could not make a new code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="st-card st-pin la-root">
      <h3 className="settings-section-title"><span aria-hidden="true">🛟</span> Rescue code</h3>
      <p className="st-muted">If you forget your PIN, your phone number and rescue code get you back in. Lost it? Make a new one; the old one stops working.</p>
      {stage === 'intro' ? (
        <button type="button" className="st-btn" onClick={() => { setStage('pin'); setError(''); }}>Make a new rescue code</button>
      ) : null}
      {stage === 'pin' ? (
        <>
          <p className="la-lead">Type your PIN to continue</p>
          <PinPad key={padKey} busy={busy} label="Your PIN" onComplete={make} />
          <button type="button" className="la-link la-center" onClick={() => { setStage('intro'); setError(''); }}>Cancel</button>
        </>
      ) : null}
      {stage === 'done' && code ? (
        <>
          <div className="ta-rescue__code">{code}</div>
          <button type="button" className="st-btn" onClick={async () => setCopied(await copyText(code))}>
            <FiCopy aria-hidden="true" /> {copied ? 'Copied' : 'Copy the code'}
          </button>
          <p className="st-muted">Save it now (screenshot or paper). We will not show it again.</p>
        </>
      ) : null}
      {error ? <p className="st-error" role="alert">{error}</p> : null}
    </section>
  );
}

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

      {user?.role === 'lecturer' && user?.sign_in_method === 'teacher' ? <RescueCodeSection /> : null}
    </div>
  );
}
