// How teachers get in, all with their mobile number and a 4-number PIN (no
// email, no password):
//   * Remembered on this device: tap your card, enter your PIN.
//   * New device: mobile number, then PIN.
//   * Forgot the PIN: mobile number + the rescue code shown at sign-up, then a
//     new PIN (and a fresh rescue code).
//   * Sign-up (instant): name and number, a PIN, then what you teach. The
//     rescue code is shown before the account opens, so it is not missed.
//
// TeacherSignIn is also the "Teacher" tab of Find my account.
import { useEffect, useMemo, useState } from 'react';
import { FiArrowLeft, FiCheck, FiCopy, FiLock } from 'react-icons/fi';
import api from '../../../services/api';
import learnerAccessApi from '../../../services/learnerAccessApi';
import { useAuthStore } from '../../../store/authStore';
import { CLASS_LEVELS, LEVEL_GROUP_LABELS, getLevelGroup } from '../../../constants/education';
import SchoolPicker from '../../common/SchoolPicker';
import { AccountAvatar, PinPad, PinCreate } from '../learner/pieces';
import { forgetAccount, listDeviceAccounts, rememberAccount } from '../../../utils/deviceAccounts';
import { markDeviceKnown } from '../../../utils/deviceFamiliarity';
import { accessErrorMessage } from '../accessErrors';
import { announceSignedIn } from '../WelcomeToast';
import { copyText } from '../../../platform';
import '../learner/LearnerAccess.css';
import './TeacherAccess.css';

const GROUPS = ['KINDERGARTEN', 'PRIMARY', 'JHS', 'SHS'];

/** A Ghana mobile number: 0XX XXX XXXX or +233 XX XXX XXXX. */
export const phoneLooksRight = (raw) => /^(?:0|\+?233)[25]\d{8}$/.test(String(raw).replace(/[\s-]/g, ''));

const rememberedTeachers = () => listDeviceAccounts().filter((account) => account.kind === 'teacher');

function PhoneField({ value, onChange, hint = null, autoFocus = false }) {
  const typed = value.replace(/[\s-]/g, '').length >= 10;
  return (
    <label className="la-field">
      <span>Mobile number</span>
      <input type="tel" inputMode="tel" autoComplete="tel" value={value} maxLength={16} autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value.replace(/[^\d+\s-]/g, ''))} placeholder="e.g. 024 123 4567" required />
      {typed && !phoneLooksRight(value)
        ? <small className="la-error">That does not look like a Ghana mobile number. It should start with 02 or 05.</small>
        : hint ? <small className="la-hint">{hint}</small> : null}
    </label>
  );
}

/** Shows a rescue code once, with copy, and waits for "I've saved it". */
function RescueCodeCard({ code, title = 'Save your rescue code', onContinue, cta = 'Open Learnda' }) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const copy = async () => setCopied(await copyText(code));
  return (
    <div className="la-screen ta-rescue">
      <h2 className="la-title">{title} 🛟</h2>
      <p className="la-lead">If you ever forget your PIN, this code and your number get you back in. We show it only now.</p>
      <div className="ta-rescue__code" aria-label={`Rescue code ${code.split('').join(' ')}`}>{code}</div>
      <button type="button" className="la-btn la-btn--secondary" onClick={copy}>
        {copied ? <><FiCheck aria-hidden="true" /> Copied</> : <><FiCopy aria-hidden="true" /> Copy the code</>}
      </button>
      <p className="la-hint">Take a screenshot or write it down, and keep it private.</p>
      <label className="ta-rescue__saved">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        <span>I have saved my rescue code</span>
      </label>
      <button type="button" className="la-btn la-btn--primary" disabled={!saved} onClick={onContinue}>{cta}</button>
    </div>
  );
}

/**
 * Teacher sign-in: remembered cards first, then number + PIN.
 * Calls onSignedIn(response) with the server's session response.
 */
export function TeacherSignIn({ onSignedIn, onRegister, onForgot }) {
  const [cards, setCards] = useState(rememberedTeachers);
  const [card, setCard] = useState(null);
  const [usePhone, setUsePhone] = useState(() => rememberedTeachers().length === 0);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [padKey, setPadKey] = useState(0);
  const phoneOk = phoneLooksRight(phone);

  const attempt = async (request) => {
    setBusy(true);
    setError(null);
    try {
      onSignedIn(await request());
    } catch (err) {
      setPadKey((k) => k + 1);
      if (err.code === 'DEVICE_FORGOTTEN' && card) {
        forgetAccount(card.user_id);
        setCards(rememberedTeachers());
        setCard(null);
        setUsePhone(true);
      }
      setError({ code: err.code, text: accessErrorMessage(err, { who: 'teacher' }) });
      setBusy(false);
    }
  };

  if (card) {
    return (
      <div className="la-screen">
        <div className="la-headrow la-headrow--who">
          <button type="button" className="la-back" onClick={() => { setCard(null); setError(null); }}><FiArrowLeft aria-hidden="true" /> <span>Not you?</span></button>
          <div className="la-who">
            <AccountAvatar name={card.name} url={card.avatar_url} size="lg" />
            <h2 className="la-title">Welcome back, {card.name.split(' ')[0]}!</h2>
          </div>
        </div>
        <p className="la-lead"><FiLock aria-hidden="true" /> Enter your PIN</p>
        <PinPad key={padKey} busy={busy} onComplete={(pin) => attempt(() => learnerAccessApi.unlock(card.token, { pin }))} />
        {error ? <p className="la-error" role="alert">{error.text}</p> : null}
        {busy ? <p className="la-hint la-center">Opening…</p> : null}
        <button type="button" className="la-link la-center" onClick={() => onForgot?.('')}>Forgot your PIN? Use your rescue code</button>
      </div>
    );
  }

  return (
    <div className="la-screen">
      <h2 className="la-title">Welcome back, teacher 👋</h2>
      {cards.length && !usePhone ? (
        <>
          <p className="la-lead">Tap your name.</p>
          <ul className="la-accounts">
            {cards.map((account) => (
              <li key={account.user_id}>
                <button type="button" className="la-account" onClick={() => { setCard(account); setError(null); }}>
                  <AccountAvatar name={account.name} url={account.avatar_url} />
                  <span className="la-account__text">
                    <span className="la-account__name">{account.name}</span>
                    <span className="la-account__meta">🍎 Teacher{account.phone_hint ? ` · ${account.phone_hint}` : ''}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="la-btn la-btn--ghost" onClick={() => setUsePhone(true)}>Use my phone number instead</button>
        </>
      ) : (
        <>
          <p className="la-lead">Enter your mobile number, then your 4-number PIN.</p>
          <PhoneField value={phone} onChange={(value) => { setPhone(value); setError(null); }} autoFocus />
          {phoneOk ? <PinPad key={padKey} onComplete={(pin) => attempt(() => learnerAccessApi.teacherSignIn(phone.trim(), pin))} busy={busy} label="Your PIN" /> : null}
          {error ? <p className="la-error" role="alert">{error.text}</p> : null}
          {error?.code === 'NO_TEACHER' && onRegister ? (
            <button type="button" className="la-btn la-btn--primary" onClick={onRegister}>Create a teacher account</button>
          ) : null}
          {busy ? <p className="la-hint la-center">Signing in…</p> : null}
          {phoneOk ? <button type="button" className="la-link la-center" onClick={() => onForgot?.(phone)}>Forgot your PIN? Use your rescue code</button> : null}
          {cards.length ? <button type="button" className="la-link la-center" onClick={() => setUsePhone(false)}>Back to the saved accounts</button> : null}
        </>
      )}
      {onRegister ? <button type="button" className="la-link la-center" onClick={onRegister}>New teacher? Create your account</button> : null}
    </div>
  );
}

/** Forgot the PIN: number + rescue code, then a new PIN. */
function Rescue({ initialPhone = '', onSignedIn, onBack }) {
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState('');
  const [step, setStep] = useState('code'); // code | pin | saved
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const codeOk = code.replace(/[^0-9A-Za-z]/g, '').length === 10;

  const reset = async (newPin) => {
    setBusy(true);
    setError('');
    try {
      const response = await learnerAccessApi.teacherRescue(phone.trim(), code, newPin);
      rememberAccount(response.device_account);
      setResult(response);
      setStep('saved');
    } catch (err) {
      setError(accessErrorMessage(err, { who: 'teacher' }));
      if (err.code !== 'PIN_INVALID') setStep('code');
    } finally {
      setBusy(false);
    }
  };

  if (step === 'saved' && result) {
    return <RescueCodeCard code={result.rescue_code} title="New PIN set. Here is your new rescue code" onContinue={() => onSignedIn(result)} />;
  }

  return (
    <div className="la-screen">
      <div className="la-headrow">
        <button type="button" className="la-back" onClick={step === 'pin' ? () => setStep('code') : onBack}><FiArrowLeft aria-hidden="true" /> <span>Back</span></button>
        <h2 className="la-title">Forgot your PIN?</h2>
      </div>
      {step === 'code' ? (
        <form className="la-form" onSubmit={(e) => { e.preventDefault(); if (phoneLooksRight(phone) && codeOk) setStep('pin'); }}>
          <p className="la-lead">Use the rescue code you saved when you signed up.</p>
          <PhoneField value={phone} onChange={setPhone} />
          <label className="la-field">
            <span>Rescue code</span>
            <input className="la-id-input" type="text" autoCapitalize="characters" autoComplete="off" spellCheck={false}
              placeholder="e.g. 7KQ2M-X9PRD" value={code} maxLength={14}
              onChange={(e) => setCode(e.target.value.toUpperCase())} />
          </label>
          {error ? <p className="la-error" role="alert">{error}</p> : null}
          <button type="submit" className="la-btn la-btn--primary" disabled={!phoneLooksRight(phone) || !codeOk}>Next: make a new PIN</button>
          <p className="la-hint la-center">Lost the code too? Contact Learnda support from the Help page and we will check it is you.</p>
        </form>
      ) : (
        <>
          <PinCreate who="your new" busy={busy} error={error} onDone={reset} />
          {busy ? <p className="la-hint la-center">Saving…</p> : null}
        </>
      )}
    </div>
  );
}

function Register({ onSignedIn, onSignIn }) {
  const [step, setStep] = useState('you'); // you | pin | teach
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [subjectOptions, setSubjectOptions] = useState([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);

  // Subjects taught in the chosen classes, from the same list learners see.
  const classKey = classes.join(',');
  useEffect(() => {
    const codes = classKey ? classKey.split(',') : [];
    if (!codes.length) { setSubjectOptions([]); return undefined; }
    let cancelled = false;
    setLoadingSubjects(true);
    Promise.allSettled(codes.map((code) => api.subjects.getAll({ classLevel: code })))
      .then((results) => {
        if (cancelled) return;
        const bySlug = new Map();
        results.forEach((result) => {
          (result.status === 'fulfilled' ? result.value?.data?.subjects || [] : [])
            .forEach((subject) => { if (!bySlug.has(subject.slug)) bySlug.set(subject.slug, subject.name); });
        });
        const options = [...bySlug].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name));
        setSubjectOptions(options);
        setSubjects((picked) => picked.filter((slug) => bySlug.has(slug)));
      })
      .finally(() => { if (!cancelled) setLoadingSubjects(false); });
    return () => { cancelled = true; };
  }, [classKey]);

  const levelGroup = useMemo(() => (classes.length ? getLevelGroup(classes[0]) : null), [classes]);
  const toggle = (list, setList, value) => setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const youReady = fullName.trim().length >= 2 && phoneLooksRight(phone);
  const teachReady = classes.length > 0 && schoolName.trim().length >= 2;

  const submit = async (event) => {
    event.preventDefault();
    if (!teachReady) return;
    setBusy(true);
    setError('');
    try {
      const response = await learnerAccessApi.teacherRegister({
        full_name: fullName.trim(), phone: phone.trim(), pin,
        school_name: schoolName.trim(), classes, subjects,
      });
      // Remembered straight away, so closing the next screen does not lose the account.
      rememberAccount(response.device_account);
      markDeviceKnown();
      setCreated(response);
    } catch (err) {
      if (err.code === 'CONTACT_TAKEN') setStep('you');
      setError(accessErrorMessage(err, { who: 'teacher' }));
      setBusy(false);
    }
  };

  if (created) {
    return <RescueCodeCard code={created.rescue_code} onContinue={() => onSignedIn(created)} cta="Start teaching 🍎" />;
  }

  if (step === 'you') {
    return (
      <form className="la-screen" onSubmit={(e) => { e.preventDefault(); if (youReady) setStep(pin ? 'teach' : 'pin'); }}>
        <h2 className="la-title">Join as a teacher 🍎</h2>
        <p className="la-lead">Lessons, lesson plans, assessments and teaching resources for the classes you teach.</p>
        <label className="la-field">
          <span>Your full name</span>
          <input type="text" autoComplete="name" value={fullName} maxLength={120} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Kofi Asante" required />
        </label>
        <PhoneField value={phone} onChange={setPhone} hint="You’ll sign in with this number and a PIN." />
        {error ? <p className="la-error" role="alert">{error}</p> : null}
        <button className="la-btn la-btn--primary" type="submit" disabled={!youReady}>Next</button>
        <button type="button" className="la-link la-center" onClick={onSignIn}>Already a teacher here? Sign in</button>
      </form>
    );
  }

  if (step === 'pin') {
    return (
      <div className="la-screen">
        <div className="la-headrow">
          <button type="button" className="la-back" onClick={() => setStep('you')} aria-label="Back">← <span>Back</span></button>
          <h2 className="la-title">Your PIN</h2>
        </div>
        <PinCreate who="a" onDone={(value) => { setPin(value); setStep('teach'); }} />
      </div>
    );
  }

  return (
    <form className="la-screen" onSubmit={submit}>
      <div className="la-headrow">
        <button type="button" className="la-back" onClick={() => { setPin(''); setStep('pin'); }} aria-label="Back">← <span>Back</span></button>
        <h2 className="la-title">What you teach</h2>
      </div>
      <fieldset className="la-field">
        <legend>Classes you teach</legend>
        {GROUPS.map((group) => (
          <div key={group} className="ta-group">
            <span className="ta-group__label">{LEVEL_GROUP_LABELS[group] || group}</span>
            <div className="la-chips">
              {CLASS_LEVELS.filter((level) => level.levelGroup === group).map((level) => (
                <button key={level.code} type="button" className={`la-chip ${classes.includes(level.code) ? 'is-on' : ''}`}
                  aria-pressed={classes.includes(level.code)} onClick={() => toggle(classes, setClasses, level.code)}>
                  {level.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </fieldset>
      {classes.length > 0 && (
        <fieldset className="la-field">
          <legend>Subjects you teach <small>(optional)</small></legend>
          {loadingSubjects && !subjectOptions.length ? <p className="la-hint">Loading subjects…</p> : (
            <div className="la-chips">
              {subjectOptions.map((subject) => (
                <button key={subject.slug} type="button" className={`la-chip ${subjects.includes(subject.slug) ? 'is-on' : ''}`}
                  aria-pressed={subjects.includes(subject.slug)} onClick={() => toggle(subjects, setSubjects, subject.slug)}>
                  {subject.name}
                </button>
              ))}
            </div>
          )}
        </fieldset>
      )}
      <label className="la-field">
        <span>Your school</span>
        <SchoolPicker value={schoolName} onChange={(name) => setSchoolName(name)} levelGroup={levelGroup} placeholder="Type your school's name" required />
      </label>
      {error ? <p className="la-error" role="alert">{error}</p> : null}
      <button className="la-btn la-btn--primary" type="submit" disabled={!teachReady || busy}>{busy ? 'Creating your account…' : 'Create my teacher account'}</button>
    </form>
  );
}

/**
 * The teacher part of "Find my account": sign in, or the rescue code.
 * New teachers are sent to the sign-up form.
 */
export function TeacherDoor({ onSignedIn, start = 'login' }) {
  const [screen, setScreen] = useState(start);
  const [rescuePhone, setRescuePhone] = useState('');
  const register = () => window.dispatchEvent(new CustomEvent('openAuthModal', { detail: 'teacher-register' }));
  return screen === 'rescue'
    ? <Rescue initialPhone={rescuePhone} onSignedIn={onSignedIn} onBack={() => setScreen('login')} />
    : <TeacherSignIn onSignedIn={onSignedIn} onRegister={register} onForgot={(phone) => { setRescuePhone(phone || ''); setScreen('rescue'); }} />;
}

export default function TeacherAccess({ mode = 'teacher', onAuthSuccess }) {
  const startSession = useAuthStore((state) => state.startSession);
  const [screen, setScreen] = useState(() => {
    if (mode === 'teacher-register') return 'register';
    if (mode === 'teacher-login' || rememberedTeachers().length) return 'login';
    return 'register';
  });
  const [rescuePhone, setRescuePhone] = useState('');
  const [error, setError] = useState('');

  const signedIn = (response) => {
    rememberAccount(response.device_account);
    const result = startSession(response);
    if (!result.success) { setError('We could not open your account. Please try again.'); return; }
    markDeviceKnown();
    announceSignedIn({ name: response.user?.full_name, teacher: true, fresh: screen === 'register' });
    onAuthSuccess?.(result.next_step);
  };

  return (
    <div className="la-root ta-root">
      {screen === 'login' ? (
        <TeacherSignIn onSignedIn={signedIn} onRegister={() => setScreen('register')} onForgot={(phone) => { setRescuePhone(phone || ''); setScreen('rescue'); }} />
      ) : null}
      {screen === 'register' ? <Register onSignedIn={signedIn} onSignIn={() => setScreen('login')} /> : null}
      {screen === 'rescue' ? <Rescue initialPhone={rescuePhone} onSignedIn={signedIn} onBack={() => setScreen('login')} /> : null}
      {error ? <p className="la-error" role="alert">{error}</p> : null}
    </div>
  );
}
