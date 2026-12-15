// Logging in on a new device (or back after the account was removed), in two
// ways: learners in Class 4+ use their Learnda ID (a short username) and PIN;
// parents and teachers type their phone number, and we show what it opens:
// the children registered with it, the teacher account, or both.
import { useState } from 'react';
import { FiArrowLeft, FiBookOpen } from 'react-icons/fi';
import learnerAccessApi from '../../../services/learnerAccessApi';
import { rememberAccount } from '../../../utils/deviceAccounts';
import { AccountAvatar, PhoneCheck, PinCreate, PinPad, classLabel } from './pieces';
import { TeacherDoor } from '../teacher/TeacherAccess';
import { openTeacherRegistration } from '../AuthRoleChoices';
import { accessErrorMessage } from '../accessErrors';

function useFinish(onSignedIn) {
  return (response) => {
    rememberAccount(response.device_account);
    onSignedIn(response);
  };
}

function ById({ onSignedIn, onForgot }) {
  const finish = useFinish(onSignedIn);
  const [learnerId, setLearnerId] = useState('');
  const [step, setStep] = useState('id'); // id | pin
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [padKey, setPadKey] = useState(0);
  // Usernames (kwabo, ama27) and the older IDs (KA42, AMA4821).
  const idReady = /^(?=.{4,16}$)[a-z]{2,12}[0-9]{0,4}$/.test(learnerId);

  const submit = async (pin) => {
    setBusy(true);
    setError('');
    try {
      finish(await learnerAccessApi.signIn(learnerId, pin));
    } catch (err) {
      setPadKey((k) => k + 1);
      setError(accessErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'pin') {
    return (
      <div className="la-form">
        <p className="la-lead"><span>Hi <strong>{learnerId}</strong>! Now tap in your 4 secret numbers.</span></p>
        <PinPad key={padKey} busy={busy} onComplete={submit} />
        {error ? <p className="la-error" role="alert">{error}</p> : null}
        {busy ? <p className="la-hint la-center">Opening…</p> : null}
        <div className="la-row">
          <button type="button" className="la-link" onClick={() => { setStep('id'); setError(''); }}>Change username</button>
          <button type="button" className="la-link" onClick={onForgot}>Forgot your PIN?</button>
        </div>
      </div>
    );
  }

  return (
    <form className="la-form" onSubmit={(e) => { e.preventDefault(); if (idReady) { setError(''); setStep('pin'); } }}>
      <p className="la-lead">Type your Learnda username, then your PIN. Two steps and you&apos;re in!</p>
      <label className="la-field">
        <span>Your Learnda username</span>
        <input
          className="la-id-input"
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          spellCheck={false}
          placeholder="e.g. kwame"
          maxLength={20}
          value={learnerId}
          onChange={(e) => setLearnerId(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))}
        />
      </label>
      <button type="submit" className="la-btn la-btn--primary" disabled={!idReady}>Next</button>
      <button type="button" className="la-link la-center" onClick={onForgot}>Forgot it? Ask a parent to use their phone number</button>
    </form>
  );
}

function ByPhone({ onSignedIn, startRescue = false }) {
  const finish = useFinish(onSignedIn);
  const [proof, setProof] = useState(null);
  const [resetProof, setResetProof] = useState(null);
  const [phone, setPhone] = useState('');
  const [children, setChildren] = useState([]);
  const [hasTeacher, setHasTeacher] = useState(false);
  const [asTeacher, setAsTeacher] = useState(startRescue);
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

  const changeNumber = () => {
    setProof(null);
    setAsTeacher(false);
    setError('');
  };

  if (asTeacher) {
    return <TeacherDoor phone={phone} start={startRescue && !phone ? 'rescue' : 'pin'} onSignedIn={finish} onBack={children.length ? () => setAsTeacher(false) : changeNumber} />;
  }

  if (!proof) {
    return (
      <>
        <PhoneCheck
          purpose="recover"
          label="Your phone number"
          intro="Type the number you registered with. We'll do the searching!"
          initialPhone={phone}
          onVerified={(data) => {
            const found = data.accounts || [];
            setPhone(data.phone || '');
            setProof(data.proof);
            setChildren(found);
            setHasTeacher(Boolean(data.has_teacher));
            setError('');
            if (data.has_teacher && !found.length) setAsTeacher(true);
          }}
        />
        {error ? <p className="la-error" role="alert">{error}</p> : null}
      </>
    );
  }

  if (!children.length) {
    return (
      <div className="la-form">
        <p className="la-lead">We looked everywhere, but no account uses this number yet.</p>
        <button type="button" className="la-btn la-btn--primary" onClick={changeNumber}>Try another number</button>
        <button type="button" className="la-link la-center" onClick={openTeacherRegistration}>New teacher? Join here</button>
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
          {child.learner_id ? <p className="la-hint">Learnda username: <strong>{child.learner_id}</strong></p> : null}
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
      <p className="la-lead">Found you! Who is logging in?</p>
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
        {hasTeacher ? (
          <li>
            <button type="button" className="la-account" onClick={() => setAsTeacher(true)} disabled={busy}>
              <span className="la-avatar la-avatar--md" aria-hidden="true"><FiBookOpen /></span>
              <span className="la-account__text">
                <span className="la-account__name">My teacher account</span>
                <span className="la-account__meta">Teacher</span>
              </span>
            </button>
          </li>
        ) : null}
      </ul>
      <button type="button" className="la-link la-center" onClick={changeNumber}>Change number</button>
      {busy ? <p className="la-hint la-center">Opening…</p> : null}
      {error ? <p className="la-error" role="alert">{error}</p> : null}
    </div>
  );
}

/** initialMethod: 'id', 'phone' (parent or teacher), or 'teacher-rescue'. */
export default function FindAccount({ initialMethod = 'id', onSignedIn, onBack }) {
  const [method, setMethod] = useState(initialMethod === 'id' ? 'id' : 'phone');
  const tab = (value, label) => (
    <button type="button" role="tab" aria-selected={method === value} className={method === value ? 'is-active' : ''} onClick={() => setMethod(value)}>
      {label}
    </button>
  );
  return (
    <div className="la-screen">
      <div className="la-headrow">
        {onBack ? <button type="button" className="la-back" onClick={onBack} aria-label="Back"><FiArrowLeft aria-hidden="true" /><span>Back</span></button> : <span />}
        <h2 className="la-title">Welcome back!</h2>
      </div>
      <div className="la-tabs" role="tablist" aria-label="How to log in">
        {tab('id', 'Learnda username')}
        {tab('phone', 'Parent / Teacher')}
      </div>
      {method === 'id'
        ? <ById onSignedIn={onSignedIn} onForgot={() => setMethod('phone')} />
        : <ByPhone onSignedIn={onSignedIn} startRescue={initialMethod === 'teacher-rescue'} />}
    </div>
  );
}
