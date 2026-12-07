// Registering a learner without email or Google: the student's name, photo,
// class, school and interests; the parent's name and phone (checked by SMS);
// and a 4-number PIN from Basic 4 up. A student can do it, or a parent for
// their ward. The account is remembered on this device straight away.
import { useEffect, useMemo, useRef, useState } from 'react';
import { FiArrowLeft, FiCamera, FiCheck, FiImage, FiPlus } from 'react-icons/fi';
import learnerAccessApi from '../../../services/learnerAccessApi';
import { rememberAccount } from '../../../utils/deviceAccounts';
import { CLASS_LEVELS } from '../../../constants/education';
import { SCHOOL_PROFILES } from '../../../pages/academics/schoolProfiles';
import { AccountAvatar, PhoneCheck, PinCreate, classLabel, classNeedsPin } from './pieces';

const INTERESTS = [
  'Football', 'Reading', 'Drawing', 'Music', 'Dancing', 'Science', 'Maths puzzles',
  'Computers', 'Games', 'Cooking', 'Writing stories', 'Animals', 'Nature',
  'Building things', 'Singing', 'Drama', 'Sports', 'Space', 'Languages', 'Fashion',
];
const MAX_INTERESTS = 10;
const PHOTO_SIZE = 512;

/** Shrinks the photo to a 512px square JPEG: smaller uploads on mobile data. */
async function squarePhoto(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = PHOTO_SIZE;
    canvas.height = PHOTO_SIZE;
    canvas.getContext('2d').drawImage(
      bitmap,
      (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side,
      0, 0, PHOTO_SIZE, PHOTO_SIZE,
    );
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file; // older browsers: send it as it is (the server limits size)
  }
}

function PhotoPicker({ photo, onChange, name }) {
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) onChange(await squarePhoto(file));
  };

  return (
    <div className="la-photo">
      {preview
        ? <span className="la-avatar la-avatar--lg"><img src={preview} alt="Profile" /></span>
        : <AccountAvatar name={name} size="lg" />}
      <div className="la-photo__actions">
        <button type="button" className="la-btn la-btn--secondary la-btn--small" onClick={() => cameraRef.current?.click()}>
          <FiCamera aria-hidden="true" /> Take a photo
        </button>
        <button type="button" className="la-btn la-btn--ghost la-btn--small" onClick={() => galleryRef.current?.click()}>
          <FiImage aria-hidden="true" /> Choose a photo
        </button>
        {photo ? (
          <button type="button" className="la-link" onClick={() => onChange(null)}>Remove</button>
        ) : null}
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="user" hidden onChange={pick} />
      <input ref={galleryRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
    </div>
  );
}

const STEPS = ['who', 'student', 'interests', 'parent', 'pin', 'saving', 'done'];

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
  const [proof, setProof] = useState(null);
  const [maskedPhone, setMaskedPhone] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const byParent = registeredBy === 'parent';
  const firstName = studentName.trim().split(/\s+/)[0] || '';
  const needsPin = classNeedsPin(classLevel);
  const you = byParent ? `${firstName || 'your child'}'s` : 'your';

  const goBack = () => {
    setError('');
    const order = STEPS.filter((s) => s !== 'pin' || needsPin);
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
        proof,
        student_name: studentName.trim(),
        school_name: schoolName.trim(),
        class_level: classLevel,
        interests,
        guardian_name: guardianName.trim(),
        pin: needsPin ? pin : undefined,
        registered_by: registeredBy,
      }, photo);
      rememberAccount(response.device_account);
      setResult(response);
      setStep('done');
    } catch (err) {
      setError(err.message);
      if (err.code === 'PROOF_EXPIRED' || err.code === 'PROOF_REQUIRED') {
        setProof(null);
        setStep('parent');
      } else if (err.code === 'PIN_INVALID') {
        setStep('pin');
      } else if (['NAME_REQUIRED', 'SCHOOL_REQUIRED', 'CLASS_REQUIRED'].includes(err.code) || err.code === 'LIMIT_FILE_TYPE') {
        setStep('student');
      } else if (err.code === 'GUARDIAN_REQUIRED') {
        setStep('parent');
      } else {
        setStep(needsPin ? 'pin' : 'parent');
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
    setResult(null);
    setError('');
    setStep('student');
  };

  // The steps a learner fills in, shown as a row of dots above each title.
  const trail = ['student', 'interests', 'parent', ...(needsPin ? ['pin'] : [])];

  const header = (title, sub) => (
    <>
      {step !== 'done' && step !== 'saving' ? (
        <button type="button" className="la-back" onClick={goBack}><FiArrowLeft aria-hidden="true" /> Back</button>
      ) : null}
      {trail.includes(step) ? (
        <ol className="la-steps" aria-label={`Step ${trail.indexOf(step) + 1} of ${trail.length}`}>
          {trail.map((s, i) => <li key={s} className={i < trail.indexOf(step) ? 'is-done' : s === step ? 'is-on' : ''} />)}
        </ol>
      ) : null}
      <h2 className="la-title">{title}</h2>
      {sub ? <p className="la-lead">{sub}</p> : null}
    </>
  );

  if (step === 'who') {
    return (
      <div className="la-screen">
        {header('Join Learnda', 'Who is filling this in?')}
        <div className="la-stack">
          <button type="button" className="la-choice" onClick={() => { setRegisteredBy('student'); setStep('student'); }}>
            <strong>I am a student</strong>
            <span>I will set up my own account. I need my parent&apos;s phone nearby for a code.</span>
          </button>
          <button type="button" className="la-choice" onClick={() => { setRegisteredBy('parent'); setStep('student'); }}>
            <strong>I am a parent or guardian</strong>
            <span>I am setting up an account for my child or ward.</span>
          </button>
        </div>
        <button type="button" className="la-link la-center" onClick={onFindAccount}>Already registered? Find your account</button>
      </div>
    );
  }

  if (step === 'student') {
    const ready = studentName.trim().length >= 2 && classLevel && schoolName.trim().length >= 2;
    return (
      <form className="la-screen" onSubmit={(e) => { e.preventDefault(); if (ready) { setError(''); setStep('interests'); } }}>
        {header(byParent ? 'About your child' : 'About you')}
        <PhotoPicker photo={photo} onChange={setPhoto} name={studentName} />
        <label className="la-field">
          <span>{byParent ? "Child's full name" : 'Your full name'}</span>
          <input type="text" autoComplete="name" value={studentName} maxLength={80}
            onChange={(e) => setStudentName(e.target.value)} placeholder="e.g. Ama Mensah" required />
        </label>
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
          <input type="text" list="la-schools" value={schoolName} maxLength={160}
            onChange={(e) => setSchoolName(e.target.value)} placeholder="Type the school's name" required />
          <datalist id="la-schools">
            {SCHOOL_PROFILES.map((school) => <option key={school.slug} value={school.name} />)}
          </datalist>
        </label>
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
              {interests.includes(value) ? <FiCheck aria-hidden="true" /> : null} {value}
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
        <button className="la-btn la-btn--primary" type="button" disabled={!interests.length} onClick={() => setStep('parent')}>Next</button>
      </div>
    );
  }

  if (step === 'parent') {
    const nameReady = guardianName.trim().length >= 2;
    return (
      <div className="la-screen">
        {header(byParent ? 'About you' : "Your parent or guardian",
          byParent
            ? 'Your phone lets you help if the PIN is forgotten or the account is needed on another device.'
            : 'Their phone gets a code now, and can help you later if you forget your PIN.')}
        <label className="la-field">
          <span>{byParent ? 'Your name' : "Parent's or guardian's name"}</span>
          <input type="text" value={guardianName} maxLength={80}
            onChange={(e) => setGuardianName(e.target.value)} placeholder="e.g. Kofi Mensah" required />
        </label>
        {proof ? (
          <div className="la-form">
            <p className="la-lead"><FiCheck aria-hidden="true" /> Phone checked: <strong>{maskedPhone}</strong></p>
            {error ? <p className="la-error" role="alert">{error}</p> : null}
            <button className="la-btn la-btn--primary" type="button" disabled={!nameReady}
              onClick={() => (needsPin ? setStep('pin') : submit())}>
              {needsPin ? 'Next' : 'Create account'}
            </button>
            <button type="button" className="la-link" onClick={() => setProof(null)}>Use a different phone</button>
          </div>
        ) : nameReady ? (
          <>
            {error ? <p className="la-error" role="alert">{error}</p> : null}
            <PhoneCheck
              purpose="register"
              onVerified={(data) => {
                setProof(data.proof);
                setMaskedPhone(data.masked_phone);
                setError('');
                if (needsPin) setStep('pin');
              }}
            />
          </>
        ) : (
          <p className="la-hint">Enter the name first, then the phone number.</p>
        )}
      </div>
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
          <span className="la-idcard__label">Learnda ID</span>
          <strong className="la-idcard__id">{learnerId.toUpperCase()}</strong>
          <p>Write this down. With {byParent ? `${firstName}'s` : 'your'} PIN, it opens the account on any phone or computer, even at school.</p>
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

