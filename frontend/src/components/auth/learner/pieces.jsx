// Small building blocks shared by the learner sign-in screens.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FiDelete } from 'react-icons/fi';
import { resolveUploadUrl } from '../../../services/api';
import learnerAccessApi from '../../../services/learnerAccessApi';
import { haptic } from '../../../platform';
import { getClassLabel, CLASS_LEVEL_BY_CODE } from '../../../constants/education';

const PIN_LENGTH = 4;

/** Class 4 and above sign in with a PIN (mirrors the server's classNeedsPin). */
export const classNeedsPin = (code) => (CLASS_LEVEL_BY_CODE[code]?.ordinal ?? -1) >= CLASS_LEVEL_BY_CODE.B4.ordinal;

/** Same rules as the server's pinProblem, so mistakes show before sending. */
export function pinProblem(pin) {
  const value = String(pin ?? '');
  if (!/^[0-9]{4}$/.test(value)) return 'Your PIN must be exactly 4 numbers.';
  if (/^(\d)\1{3}$/.test(value)) return 'Pick a PIN that is not the same number four times.';
  if ('0123456789'.includes(value) || '9876543210'.includes(value)) return 'Pick a PIN that is harder to guess than counting up or down.';
  return null;
}

export const classLabel = (code) => getClassLabel(code) || '';

const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('') || '?';

export function AccountAvatar({ name, url, size = 'md' }) {
  const [broken, setBroken] = useState(false);
  const src = url && !broken ? resolveUploadUrl(url) : null;
  return (
    <span className={`la-avatar la-avatar--${size}`} aria-hidden="true">
      {src ? <img src={src} alt="" onError={() => setBroken(true)} /> : <span>{initials(name)}</span>}
    </span>
  );
}

/**
 * Four dots and a number pad. Physical keyboards work too. Calls
 * onComplete(pin) once four numbers are in. To clear it (after a wrong PIN),
 * give it a new `key`.
 */
export function PinPad({ onComplete, busy = false, label = 'PIN' }) {
  const [digits, setDigits] = useState('');
  const doneRef = useRef(onComplete);

  useEffect(() => { doneRef.current = onComplete; }, [onComplete]);

  useEffect(() => {
    if (digits.length !== PIN_LENGTH) return undefined;
    const timer = setTimeout(() => doneRef.current(digits), 120);
    return () => clearTimeout(timer);
  }, [digits]);

  const press = useCallback((key) => {
    if (busy) return;
    haptic('tap');
    setDigits((current) => {
      if (key === 'back') return current.slice(0, -1);
      return current.length >= PIN_LENGTH ? current : current + key;
    });
  }, [busy]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9]$/.test(event.key)) press(event.key);
      else if (event.key === 'Backspace') press('back');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);

  return (
    <div className="la-pin">
      <div className="la-pin__dots" role="status" aria-label={`${label}: ${digits.length} of ${PIN_LENGTH} numbers entered`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span key={i} className={`la-pin__dot ${i < digits.length ? 'is-filled' : ''}`} />
        ))}
      </div>
      <div className="la-pin__pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
          <button key={n} type="button" className="la-pin__key" onClick={() => press(n)} disabled={busy}>{n}</button>
        ))}
        <span />
        <button type="button" className="la-pin__key" onClick={() => press('0')} disabled={busy}>0</button>
        <button type="button" className="la-pin__key la-pin__key--back" onClick={() => press('back')} disabled={busy} aria-label="Delete last number">
          <FiDelete aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** Create a PIN: type it, then type it again. Calls onDone(pin). */
export function PinCreate({ onDone, busy = false, who = 'your', error: outsideError = '' }) {
  const [first, setFirst] = useState(null);
  const [error, setError] = useState('');
  const [resetKey, setResetKey] = useState(0);

  const handle = (pin) => {
    if (first === null) {
      const problem = pinProblem(pin);
      if (problem) {
        setError(problem);
        setResetKey((k) => k + 1);
        return;
      }
      setError('');
      setFirst(pin);
      setResetKey((k) => k + 1);
      return;
    }
    if (pin !== first) {
      setError('Those PINs did not match. Start again.');
      setFirst(null);
      setResetKey((k) => k + 1);
      return;
    }
    setError('');
    onDone(pin);
  };

  return (
    <div className="la-pin-create">
      <p className="la-lead">
        {first === null ? `Choose ${who} 4-number PIN.` : 'Type the same PIN again.'}
      </p>
      <PinPad key={resetKey} onComplete={handle} busy={busy} label={first === null ? 'New PIN' : 'Confirm PIN'} />
      {error || outsideError ? <p className="la-error" role="alert">{error || outsideError}</p> : null}
      <p className="la-hint">Keep it secret. Do not use a birthday others know.</p>
    </div>
  );
}

const formatPhone = (raw) => raw.replace(/[^\d+]/g, '').slice(0, 13);

/**
 * The parent's phone number, then the 6-number code we text to it (when the
 * server asks for one; finding an account currently needs no code).
 * Calls onVerified({ proof, masked_phone, accounts? }).
 */
export function PhoneCheck({ purpose, onVerified, intro, initialPhone = '', label = "Parent's phone number" }) {
  const [phone, setPhone] = useState(initialPhone);
  const [stage, setStage] = useState('phone');
  const [code, setCode] = useState('');
  const [masked, setMasked] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const send = async (event) => {
    event?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await learnerAccessApi.sendCode(phone, purpose);
      if (result.code_required === false) {
        // No text message for now: the number is taken as typed.
        onVerified(await learnerAccessApi.verifyCode(phone, purpose, ''));
        return;
      }
      setMasked(result.masked_phone);
      setWait(result.resend_in || 30);
      setStage('code');
      setCode('');
    } catch (err) {
      if (err.resendIn) setWait(err.resendIn);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event) => {
    event?.preventDefault();
    if (code.length !== 6) {
      setError('Enter the 6 numbers from the text message.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onVerified(await learnerAccessApi.verifyCode(phone, purpose, code));
    } catch (err) {
      setError(err.message);
      if (err.code === 'CODE_EXPIRED') setCode('');
    } finally {
      setBusy(false);
    }
  };

  if (stage === 'phone') {
    return (
      <form className="la-form" onSubmit={send}>
        {intro ? <p className="la-lead">{intro}</p> : null}
        <label className="la-field">
          <span>{label}</span>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="024 123 4567"
            value={phone}
            onChange={(e) => setPhone(formatPhone(e.target.value))}
            required
          />
        </label>
        {error ? <p className="la-error" role="alert">{error}</p> : null}
        <button className="la-btn la-btn--primary" type="submit" disabled={busy || phone.replace(/\D/g, '').length < 9}>
          {busy ? 'Checking…' : 'Continue'}
        </button>
      </form>
    );
  }

  return (
    <form className="la-form" onSubmit={verify}>
      <p className="la-lead">We sent a 6-number code to <strong>{masked}</strong>.</p>
      <label className="la-field">
        <span>Code from the text message</span>
        <input
          className="la-code-input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          autoFocus
        />
      </label>
      {error ? <p className="la-error" role="alert">{error}</p> : null}
      <button className="la-btn la-btn--primary" type="submit" disabled={busy || code.length !== 6}>
        {busy ? 'Checking…' : 'Continue'}
      </button>
      <div className="la-row">
        <button className="la-link" type="button" onClick={() => { setStage('phone'); setError(''); }}>Change number</button>
        <button className="la-link" type="button" onClick={send} disabled={busy || wait > 0}>
          {wait > 0 ? `Send again in ${wait}s` : 'Send the code again'}
        </button>
      </div>
    </form>
  );
}
