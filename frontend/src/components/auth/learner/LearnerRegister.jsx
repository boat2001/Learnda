// Registering a learner without email or Google, one short step at a time:
//   1. personal  photo and name
//   2. academic  class and school
//   3. contact   a phone: a student gives their own or a parent's (name and
//                phone), and says who will pay; a parent gives their own
//   4. interests things they like
//   5. username  their Learnda ID   } from Basic 4 up; younger learners get
//   6. pin       a 4-number PIN     } in by tapping their photo
// The phone is taken as typed (no code at registration; signing in with it on
// a new device still needs one). A student can do it, or a parent for their
// ward. The account is remembered on this device straight away.
import { useState } from 'react';
import { FiArrowLeft, FiCheck, FiPlus } from 'react-icons/fi';
import learnerAccessApi from '../../../services/learnerAccessApi';
import { rememberAccount } from '../../../utils/deviceAccounts';
import { CLASS_LEVELS, getLevelGroup } from '../../../constants/education';
import SchoolPicker from '../../common/SchoolPicker';
import { INTERESTS, MAX_INTERESTS, INTEREST_EMOJI } from '../../../constants/interests';
import { AccountAvatar, PinCreate, classLabel, classNeedsPin } from './pieces';
import UsernamePicker from './UsernamePicker';
import PhotoPicker from './PhotoPicker';
import AuthRoleChoices, { openTeacherRegistration } from '../AuthRoleChoices';


/** A Ghana mobile number (02x or 05x), with or without +233: the same rule as the server. */
const isGhanaMobile = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  const local = digits.startsWith('233') ? `0${digits.slice(3)}` : digits;
  return /^0[25][0-9]{8}$/.test(local);
};
const STEPS = ['who', 'personal', 'academic', 'contact', 'interests', 'username', 'pin', 'saving', 'done'];

/** Who will pay if they upgrade: asked of a student signing themselves up. */
const PAYERS = [
  { value: 'parent', label: 'My parent or guardian' },
  { value: 'self', label: 'Me' },
  { value: 'not_sure', label: 'Not sure yet' },
];

export default function LearnerRegister({ onSignedIn, onBack, onFindAccount }) {
  const [step, setStep] = useState('who');
  const [registeredBy, setRegisteredBy] = useState('student');
  const [studentName, setStudentName] = useState('');
  const [photo, setPhoto] = useState(null);
  const [classLevel, setClassLevel] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [interests, setInterests] = useState([]);
  const [customInterest, setCustomInterest] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [contact, setContact] = useState('parent'); // a student's own phone, or a parent's
  const [payer, setPayer] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const byParent = registeredBy === 'parent';
  const firstName = studentName.trim().split(/\s+/)[0] || '';
  const needsPin = classNeedsPin(classLevel);
  const you = byParent ? `${firstName || 'your child'}'s` : 'your';
  const ownContact = !byParent && contact === 'own';

  const goBack = () => {
    setError('');
    const order = STEPS.filter((s) => needsPin || !['username', 'pin'].includes(s));
    const index = order.indexOf(step);
    if (index <= 0) onBack?.();
    else setStep(order[index - 1]);
  };

  const toggleInterest = (value) => {
    setInterests((current) => (current.includes(value)
      ? current.filter((v) => v !== value)
      : current.length >= MAX_INTERESTS ? current : [...current, value]));
  };

  const addCustomInterest = () => {
    const value = customInterest.trim().slice(0, 40);
    if (value && !interests.some((v) => v.toLowerCase() === value.toLowerCase())) toggleInterest(value);
    setCustomInterest('');
  };

  const submit = async (pin) => {
    setStep('saving');
    setError('');
    try {
      const response = await learnerAccessApi.register({
        guardian_phone: guardianPhone.trim(),
        student_name: studentName.trim(),
        school_name: schoolName.trim(),
        class_level: classLevel,
        interests,
        guardian_name: ownContact ? undefined : guardianName.trim(),
        contact: ownContact ? 'own' : 'parent',
        payer: byParent ? 'parent' : payer || 'not_sure',
        username: needsPin ? username : undefined,
        pin: needsPin ? pin : undefined,
        registered_by: registeredBy,
      }, photo);
      rememberAccount(response.device_account);
      setResult(response);
      setStep('done');
    } catch (err) {
      setError(err.message);
      if (['PHONE_INVALID', 'TOO_MANY_CHILDREN', 'GUARDIAN_REQUIRED'].includes(err.code)) {
        setStep('contact');
      } else if (err.code === 'USERNAME_TAKEN' || err.code === 'USERNAME_INVALID') {
        setUsername('');
        setStep('username');
      } else if (err.code === 'PIN_INVALID') {
        setStep('pin');
      } else if (['NAME_REQUIRED', 'AVATAR_INVALID', 'LIMIT_FILE_TYPE'].includes(err.code)) {
        setStep('personal');
      } else if (['SCHOOL_REQUIRED', 'CLASS_REQUIRED'].includes(err.code)) {
        setStep('academic');
      } else {
        setStep(needsPin ? 'pin' : 'interests');
      }
    }
  };

  // Keeps the parent and phone, clears the child: for registering siblings.
  const registerAnother = () => {
    setRegisteredBy('parent');
    setStudentName('');
    setPhoto(null);
    setClassLevel('');
    setSchoolName('');
    setInterests([]);
    setUsername('');
    setResult(null);
    setError('');
    setStep('personal');
  };

  // The steps a learner fills in, shown as a row of dots above each title.
  const trail = ['personal', 'academic', 'contact', 'interests', ...(needsPin ? ['username', 'pin'] : [])];

  const header = (title, sub) => (
    <>
      {/* Back button and title share one row; the title stays centred. */}
      <div className="la-headrow">
        {step !== 'done' && step !== 'saving' ? (
          <button type="button" className="la-back" onClick={goBack} aria-label="Back"><FiArrowLeft aria-hidden="true" /><span>Back</span></button>
        ) : <span />}
        <h2 className="la-title">{title}</h2>
      </div>
      {trail.includes(step) ? (
        <ol className="la-steps" aria-label={`Step ${trail.indexOf(step) + 1} of ${trail.length}`}>
          {trail.map((s, i) => <li key={s} className={i < trail.indexOf(step) ? 'is-done' : s === step ? 'is-on' : ''} />)}
        </ol>
      ) : null}
      {sub ? <p className="la-lead">{sub}</p> : null}
    </>
  );

  if (step === 'who') {
    return (
      <div className="la-screen">
        {header('Join Learnda', 'Who are we setting up today? Tap one to start.')}
        <AuthRoleChoices onSelect={(role) => {
          if (role === 'teacher') { openTeacherRegistration(); return; }
          setRegisteredBy(role);
          setStep('personal');
        }} />
        <button type="button" className="la-link la-center" onClick={onFindAccount}>Already registered? Find your account</button>
      </div>
    );
  }

  if (step === 'personal') {
    const ready = studentName.trim().length >= 2;
    return (
      <form className="la-screen" onSubmit={(e) => { e.preventDefault(); if (ready) { setError(''); setStep('academic'); } }}>
        {header(byParent ? 'About your child' : 'About you',
          byParent ? 'A smiley photo helps them find their account. Then their name.' : 'Add your best smile, then your name.')}
        <PhotoPicker photo={photo} onChange={setPhoto} name={studentName} />
        <label className="la-field">
          <span>{byParent ? "Child's full name" : 'Your full name'}</span>
          <input type="text" autoComplete={byParent ? 'off' : 'name'} value={studentName} maxLength={80}
            onChange={(e) => setStudentName(e.target.value)} placeholder="e.g. Ama Mensah" required />
        </label>
        {error ? <p className="la-error" role="alert">{error}</p> : null}
        <button className="la-btn la-btn--primary" type="submit" disabled={!ready}>Next</button>
      </form>
    );
  }

  if (step === 'academic') {
    const ready = classLevel && schoolName.trim().length >= 2;
    return (
      <form className="la-screen" onSubmit={(e) => { e.preventDefault(); if (ready) { setError(''); setStep('contact'); } }}>
        {header(byParent ? `${firstName || 'Your child'}'s school` : 'Your school',
          `Pick ${byParent ? 'their' : 'your'} class, so every lesson fits just right.`)}
        <fieldset className="la-field">
          <legend>Class</legend>
          <div className="la-chips">
            {CLASS_LEVELS.map((level) => (
              <button key={level.code} type="button"
                className={`la-chip ${classLevel === level.code ? 'is-on' : ''}`}
                aria-pressed={classLevel === level.code}
                onClick={() => setClassLevel(level.code)}>
                {level.label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="la-field">
          <span>School name</span>
          <SchoolPicker value={schoolName} onChange={(name) => setSchoolName(name)}
            levelGroup={getLevelGroup(classLevel)} placeholder="Type the school's name" required />
        </label>
        {error ? <p className="la-error" role="alert">{error}</p> : null}
        <button className="la-btn la-btn--primary" type="submit" disabled={!ready}>Next</button>
      </form>
    );
  }

  if (step === 'contact') {
    const phoneOk = isGhanaMobile(guardianPhone);
    const ready = phoneOk && (ownContact || guardianName.trim().length >= 2) && (byParent || payer);
    const phoneLabel = byParent || ownContact ? 'Your phone number' : "Parent's phone number";
    return (
      <form className="la-screen" onSubmit={(e) => { e.preventDefault(); if (ready) { setError(''); setStep('interests'); } }}>
        {header(byParent ? 'About you' : 'A phone for help',
          byParent
            ? 'Your phone lets you help if the PIN is forgotten or the account is needed on another device.'
            : 'If you ever forget your PIN or use another device, this phone gets you back in.')}
        {!byParent ? (
          <div className="la-tabs" role="radiogroup" aria-label="Whose phone is it?">
            {[['parent', "My parent's phone"], ['own', 'My own phone']].map(([value, label]) => (
              <button key={value} type="button" role="radio" aria-checked={contact === value}
                className={contact === value ? 'is-active' : ''} onClick={() => setContact(value)}>{label}</button>
            ))}
          </div>
        ) : null}
        {!ownContact ? (
          <label className="la-field">
            <span>{byParent ? 'Your name' : "Parent's or guardian's name"}</span>
            <input type="text" value={guardianName} maxLength={80} autoComplete={byParent ? 'name' : 'off'}
              onChange={(e) => setGuardianName(e.target.value)} placeholder="e.g. Kofi Mensah" required />
          </label>
        ) : null}
        <label className="la-field">
          <span>{phoneLabel}</span>
          <input type="tel" inputMode="tel" autoComplete={byParent || ownContact ? 'tel' : 'off'} value={guardianPhone} placeholder="024 123 4567"
            onChange={(e) => setGuardianPhone(e.target.value.replace(/[^\d+ ]/g, '').slice(0, 16))} required />
        </label>
        {guardianPhone && !phoneOk ? <p className="la-hint">Use a mobile number that starts with 02 or 05, like 024 123 4567.</p> : null}
        {!byParent ? (
          <fieldset className="la-field">
            <legend>Learnda is free to start. If you upgrade, who will pay for you?</legend>
            <div className="la-chips">
              {PAYERS.map((option) => (
                <button key={option.value} type="button"
                  className={`la-chip ${payer === option.value ? 'is-on' : ''}`}
                  aria-pressed={payer === option.value}
                  onClick={() => setPayer(option.value)}>
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}
        {error ? <p className="la-error" role="alert">{error}</p> : null}
        <button className="la-btn la-btn--primary" type="submit" disabled={!ready}>Next</button>
      </form>
    );
  }

  if (step === 'interests') {
    const custom = interests.filter((v) => !INTERESTS.includes(v));
    return (
      <div className="la-screen">
        {header(byParent ? `What does ${firstName || 'your child'} enjoy?` : 'What do you enjoy?',
          'Pick a few. We use them to make lessons and examples more fun.')}
        <div className="la-chips">
          {[...INTERESTS, ...custom].map((value) => (
            <button key={value} type="button"
              className={`la-chip ${interests.includes(value) ? 'is-on' : ''}`}
              aria-pressed={interests.includes(value)}
              onClick={() => toggleInterest(value)}>
              {interests.includes(value) ? <FiCheck aria-hidden="true" /> : null} <span aria-hidden="true">{INTEREST_EMOJI[value] || '✨'}</span> {value}
            </button>
          ))}
        </div>
        <div className="la-inline">
          <input type="text" value={customInterest} maxLength={40} placeholder="Something else?"
            onChange={(e) => setCustomInterest(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomInterest(); } }} />
          <button type="button" className="la-btn la-btn--secondary la-btn--small" onClick={addCustomInterest} disabled={!customInterest.trim()}>
            <FiPlus aria-hidden="true" /> Add
          </button>
        </div>
        <p className="la-hint">{interests.length} of {MAX_INTERESTS} picked</p>
        {error ? <p className="la-error" role="alert">{error}</p> : null}
        <button className="la-btn la-btn--primary" type="button" disabled={!interests.length}
          onClick={() => { setError(''); if (needsPin) setStep('username'); else submit(); }}>
          {needsPin ? 'Next' : 'Create account'}
        </button>
      </div>
    );
  }

  if (step === 'username') {
    return (
      <form className="la-screen" onSubmit={(e) => { e.preventDefault(); if (username) setStep('pin'); }}>
        {header('Make a username', `This is ${byParent ? `${firstName}'s` : 'your'} Learnda username. Keep it short, so it is easy to say and spell!`)}
        <UsernamePicker name={studentName.trim()} value={username} onChange={(value) => { setUsername(value); setError(''); }} />
        {error ? <p className="la-error" role="alert">{error}</p> : null}
        <button className="la-btn la-btn--primary" type="submit" disabled={!username}>Next</button>
      </form>
    );
  }

  if (step === 'pin') {
    return (
      <div className="la-screen">
        {header('Make a PIN', `From Basic 4, accounts are protected with a PIN. ${byParent ? `Make it with ${firstName}.` : ''}`)}
        <PinCreate who={you} error={error} onDone={(pin) => submit(pin)} />
      </div>
    );
  }

  if (step === 'saving') {
    return (
      <div className="la-screen la-center">
        <AccountAvatar name={studentName} />
        <p className="la-lead">Creating {you} account…</p>
      </div>
    );
  }

  // done
  const card = result?.device_account || {};
  const learnerId = result?.learner_id;
  return (
    <div className="la-screen">
      <div className="la-who">
        <AccountAvatar name={card.name || studentName} url={card.avatar_url} size="lg" />
        <h2 className="la-title">Welcome, {firstName}!</h2>
        <p className="la-lead">{classLabel(classLevel)} · {schoolName}</p>
      </div>
      {learnerId ? (
        <div className="la-idcard">
          <span className="la-idcard__label">Learnda username</span>
          <strong className="la-idcard__id">{learnerId}</strong>
          <p>Say it three times so it sticks! With {byParent ? `${firstName}'s` : 'your'} PIN, it opens the account on any phone or computer, even at school.</p>
        </div>
      ) : (
        <p className="la-lead">
          This device will remember {byParent ? firstName : 'you'}. Just tap the photo to start. On another device,
          use the parent&apos;s phone to sign in.
        </p>
      )}
      <div className="la-stack">
        <button type="button" className="la-btn la-btn--primary" onClick={() => onSignedIn(result)}>Start learning</button>
        {byParent ? (
          <button type="button" className="la-btn la-btn--secondary" onClick={registerAnother}>
            <FiPlus aria-hidden="true" /> Register another child
          </button>
        ) : null}
      </div>
    </div>
  );
}

