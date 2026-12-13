// Getting an account onto a new device (or back after it was removed):
// Class 4+ use their Learnda ID and PIN; anyone can use the parent's phone
// (no text-message code for now), which also lets a parent make a new PIN;
// teachers use their phone and PIN (or their rescue code). Staff accounts
// with an email still have a small way in at the bottom.
import { useState } from 'react';
import { FiArrowLeft } from 'react-icons/fi';
import learnerAccessApi from '../../../services/learnerAccessApi';
import { rememberAccount } from '../../../utils/deviceAccounts';
import { AccountAvatar, PhoneCheck, PinCreate, PinPad, classLabel } from './pieces';
import { TeacherDoor } from '../teacher/TeacherAccess';
import { accessErrorMessage } from '../accessErrors';

function useFinish(onSignedIn) {
  return (response) => {
    rememberAccount(response.device_account);
    onSignedIn(response);
  };
}

function ById({ onSignedIn }) {
  const finish = useFinish(onSignedIn);
  const [learnerId, setLearnerId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [padKey, setPadKey] = useState(0);
  const idReady = /^(?:[A-Za-z]{2}\s*-?\s*\d{2}|[A-Za-z]{2,12}\s*-?\s*\d{3,4})$/.test(learnerId.trim());

  const submit = async (pin) => {
    setBusy(true);
    setError('');
    try {
      finish(await learnerAccessApi.signIn(learnerId.trim(), pin));
    } catch (err) {
      setPadKey((k) => k + 1);
      setError(accessErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="la-form">
      <label className="la-field">
        <span>Your Learnda ID</span>
        <input
          className="la-id-input"
          type="text"
          autoCapitalize="characters"
          autoComplete="username"
          spellCheck={false}
          placeholder="e.g. KA42"
          value={learnerId}
          onChange={(e) => setLearnerId(e.target.value.toUpperCase().slice(0, 24))}
        />
      </label>
      {idReady ? (
        <>
          <p className="la-lead">Now your PIN</p>
          <PinPad key={padKey} busy={busy} onComplete={submit} />
        </>
      ) : (
        <p className="la-hint">New IDs have two initials and two numbers, like KA42. Find yours in Settings › My PIN. Older, longer IDs still work.</p>
      )}
      {error ? <p className="la-error" role="alert">{error}</p> : null}
    </div>
  );
}

function ByPhone({ onSignedIn, onRegister }) {
  const finish = useFinish(onSignedIn);
  const [proof, setProof] = useState(null);
  const [resetProof, setResetProof] = useState(null);
  const [phone, setPhone] = useState('');
  const [children, setChildren] = useState([]);
  const [child, setChild] = useState(null);
  const [makeNewPin, setMakeNewPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [padKey, setPadKey] = useState(0);

  const open = async (account, secret = {}) => {
    setBusy(true);
    setError('');
    try {
      finish(await learnerAccessApi.recover(secret.newPin ? resetProof : proof, account.user_id, secret));
    } catch (err) {
      setPadKey((k) => k + 1);
      if (err.code === 'PIN_INCORRECT') {
        setError(`${accessErrorMessage(err)} Or make a new PIN below.`);
      } else if (err.code === 'PIN_LOCKED') {
        setMakeNewPin(true);
        setError('Too many wrong tries. Make a new PIN instead.');
      } else {
        if (err.code === 'PROOF_EXPIRED' || err.code === 'PROOF_REQUIRED') {
          setProof(null);
          setChild(null);
        }
        setError(accessErrorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const pick = (account) => {
    setResetProof(null);
    setChild(account);
    setError('');
    setMakeNewPin(Boolean(account.needs_pin_setup));
    if (!account.pin_required) void open(account);
  };

  if (!proof) {
    return (
      <>
        <PhoneCheck
          purpose="recover"
          intro="Use the phone number the parent gave when registering."
          onVerified={(data) => { setPhone(data.phone || ''); setProof(data.proof); setChildren(data.accounts || []); }}
        />
        {error ? <p className="la-error" role="alert">{error}</p> : null}
      </>
    );
  }

  if (!children.length) {
    return (
      <div className="la-form">
        <p className="la-lead">No learners are registered with this phone yet.</p>
        <button type="button" className="la-btn la-btn--primary" onClick={onRegister}>Register a learner</button>
      </div>
    );
  }

  if (child && child.pin_required) {
    return (
      <div className="la-form">
        <button type="button" className="la-back" onClick={() => setChild(null)}><FiArrowLeft aria-hidden="true" /> Choose someone else</button>
        <div className="la-who">
          <AccountAvatar name={child.name} url={child.avatar_url} size="lg" />
          <h3 className="la-subtitle">{child.name}</h3>
          {child.learner_id ? <p className="la-hint">Learnda ID: <strong>{child.learner_id}</strong></p> : null}
        </div>
        {makeNewPin && !resetProof ? (
          <PhoneCheck purpose="reset_pin" initialPhone={phone} intro="Verify the phone number associated with this account to make a new PIN." onVerified={(data) => { setResetProof(data.proof); setError(''); }} />
        ) : makeNewPin ? (
          <PinCreate who={`${child.name.split(' ')[0]}'s new`} busy={busy} error={error} onDone={(pin) => open(child, { newPin: pin })} />
        ) : (
          <>
            <p className="la-lead">Enter {child.name.split(' ')[0]}&apos;s PIN</p>
            <PinPad key={padKey} busy={busy} onComplete={(pin) => open(child, { pin })} />
            {error ? <p className="la-error" role="alert">{error}</p> : null}
            <button type="button" className="la-link la-center" onClick={() => { setMakeNewPin(true); setError(''); }}>
              Forgot the PIN? Make a new one
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="la-form">
      <p className="la-lead">Who is signing in?</p>
      <ul className="la-accounts">
        {children.map((account) => (
          <li key={account.user_id}>
            <button type="button" className="la-account" onClick={() => pick(account)} disabled={busy}>
              <AccountAvatar name={account.name} url={account.avatar_url} />
              <span className="la-account__text">
                <span className="la-account__name">{account.name}</span>
                <span className="la-account__meta">{classLabel(account.class_level)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {busy ? <p className="la-hint la-center">Opening…</p> : null}
      {error ? <p className="la-error" role="alert">{error}</p> : null}
    </div>
  );
}

const openEmailSignIn = () => window.dispatchEvent(new CustomEvent('openAuthModal', { detail: 'email' }));

export default function FindAccount({ initialMethod = 'id', onSignedIn, onBack, onRegister }) {
  const finish = useFinish(onSignedIn);
  const [method, setMethod] = useState(initialMethod === 'teacher-rescue' ? 'teacher' : initialMethod);
  return (
    <div className="la-screen">
      <div className="la-headrow">
        {onBack ? <button type="button" className="la-back" onClick={onBack} aria-label="Back"><FiArrowLeft aria-hidden="true" /><span>Back</span></button> : <span />}
        <h2 className="la-title">Find my account</h2>
      </div>
      <div className="la-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={method === 'id'} className={method === 'id' ? 'is-active' : ''} onClick={() => setMethod('id')}>
          <span aria-hidden="true">🆔</span> Learnda ID + PIN
        </button>
        <button type="button" role="tab" aria-selected={method === 'phone'} className={method === 'phone' ? 'is-active' : ''} onClick={() => setMethod('phone')}>
          <span aria-hidden="true">👪</span> Parent&apos;s phone
        </button>
        <button type="button" role="tab" aria-selected={method === 'teacher'} className={method === 'teacher' ? 'is-active' : ''} onClick={() => setMethod('teacher')}>
          <span aria-hidden="true">🍎</span> Teacher
        </button>
      </div>
      {method === 'id' ? <ById onSignedIn={onSignedIn} /> : null}
      {method === 'phone' ? <ByPhone onSignedIn={onSignedIn} onRegister={onRegister} /> : null}
      {method === 'teacher' ? <TeacherDoor onSignedIn={finish} start={initialMethod === 'teacher-rescue' ? 'rescue' : 'login'} /> : null}
      {method === 'id' ? (
        <p className="la-hint la-center">Below Basic 4, or no ID? Use the parent&apos;s phone.</p>
      ) : null}
      <button type="button" className="la-link la-center la-staff-link" onClick={openEmailSignIn}>
        Staff or email account? Sign in with email
      </button>
    </div>
  );
}
