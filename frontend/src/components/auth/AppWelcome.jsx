// The first time the installed app opens: three pictures to swipe through,
// then register, log in or look around. Shown once, and never to someone who
// has used an account on this phone. Browsers get the normal Home instead.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { haptic, isInstalledApp } from '../../platform';
import { lockBodyScroll } from '../../utils/bodyScrollLock';
import { hasDeviceAccounts } from '../../utils/deviceAccounts';
import { openAuth } from '../../utils/guestProgress';
import BeeLesson from '../../pages/Home/BeeLesson';
import useWelcomeGreeting from '../../pages/Home/useWelcomeGreeting';
import { dismissClassPrompt } from '../layout/classPromptMemory';
import BeeAvatar from '../bee/BeeAvatar';
import './AppWelcome.css';

const SEEN_KEY = 'learnda_app_welcomed';

const firstOpen = () => {
  try { return isInstalledApp() && !window.localStorage.getItem(SEEN_KEY) && !hasDeviceAccounts(); } catch { return false; }
};

function HelloPicture() {
  return <BeeLesson greeting={useWelcomeGreeting()} />;
}

// A quiz card being answered, with the Bee cheering on top.
function PlayPicture() {
  return (
    <div className="aw-play" aria-hidden="true">
      <BeeAvatar size={104} mood="happy" />
      <div className="aw-quiz">
        <strong>2 + 3 = ?</strong>
        <div><span>4</span><span className="is-right">5</span><span>6</span></div>
        <i><b /></i>
      </div>
    </div>
  );
}

// Lessons dropping into a phone, for learning without data.
function BagPicture() {
  return (
    <svg className="aw-bag" viewBox="0 0 320 270" aria-hidden="true">
      <circle cx="160" cy="140" r="124" fill="var(--tint-green)" />
      <path d="M124 92V74a36 36 0 0 1 72 0v18" fill="none" stroke="var(--brand-navy)" strokeWidth="9" strokeLinecap="round" />
      <g className="aw-bag__books" stroke="var(--brand-navy)" strokeWidth="4" strokeLinejoin="round">
        <rect x="98" y="66" width="36" height="80" rx="6" fill="var(--brand-orange)" transform="rotate(-9 116 106)" />
        <rect x="141" y="56" width="38" height="90" rx="6" fill="var(--brand-amber)" />
        <rect x="187" y="66" width="36" height="80" rx="6" fill="var(--brand-green)" transform="rotate(9 205 106)" />
      </g>
      <path d="M76 132q0-24 24-24h120q24 0 24 24v76q0 28-28 28H104q-28 0-28-28Z" fill="var(--brand-blue)" stroke="var(--brand-navy)" strokeWidth="5" />
      <path d="M76 148q84 46 168 0" fill="none" stroke="var(--brand-navy)" strokeWidth="5" />
      <rect x="112" y="184" width="96" height="36" rx="12" fill="#fff" stroke="var(--brand-navy)" strokeWidth="4" />
      <path d="m146 202 10 9 19-18" fill="none" stroke="var(--brand-green)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="146" y="156" width="28" height="18" rx="6" fill="var(--brand-amber)" stroke="var(--brand-navy)" strokeWidth="4" />
    </svg>
  );
}

const SLIDES = [
  { Picture: HelloPicture, title: 'Hello! I am the Learnda bee', text: 'I have fun lessons for your class, from KG 1 to SHS 3.' },
  { Picture: PlayPicture, title: 'Learn, play and win', text: 'Try questions, collect badges and race your classmates in the Arena.' },
  { Picture: BagPicture, title: 'Learn anywhere', text: 'Your next lessons come to your phone by themselves, so learning keeps going when the network drops.' },
];

export default function AppWelcome() {
  const { isAuthenticated, hasChecked } = useAuth();
  const navigate = useNavigate();
  const railRef = useRef(null);
  const [slide, setSlide] = useState(0);
  // Home's "Which class are you in?" would otherwise open behind this.
  const [open, setOpen] = useState(() => {
    const show = firstOpen();
    if (show) dismissClassPrompt();
    return show;
  });
  const visible = open && hasChecked && !isAuthenticated;

  useEffect(() => (visible ? lockBodyScroll() : undefined), [visible]);

  if (!visible) return null;

  const finish = (next) => {
    haptic('tap');
    try { window.localStorage.setItem(SEEN_KEY, '1'); } catch { /* shown again next time */ }
    setOpen(false);
    next();
  };
  const goTo = (index) => {
    const rail = railRef.current;
    rail?.scrollTo({ left: index * rail.clientWidth, behavior: 'smooth' });
  };

  return createPortal(
    <section className="aw" role="dialog" aria-modal="true" aria-label="Welcome to Learnda">
      <div className="aw__rail" ref={railRef} tabIndex={0} role="group" aria-label="What you can do on Learnda"
        onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {SLIDES.map(({ Picture, title, text }) => (
          <article key={title} className="aw__slide">
            <div className="aw__picture"><Picture /></div>
            <h2>{title}</h2>
            <p>{text}</p>
          </article>
        ))}
      </div>
      <div className="aw__dots">
        {SLIDES.map(({ title }, index) => (
          <button key={title} type="button" className={index === slide ? 'is-on' : ''} aria-label={title} aria-current={index === slide} onClick={() => goTo(index)} />
        ))}
      </div>
      <div className="aw__actions">
        <button type="button" className="aw__btn aw__btn--main" onClick={() => finish(() => openAuth('register'))}>Get started</button>
        <button type="button" className="aw__btn" onClick={() => finish(() => openAuth('login'))}>I have an account</button>
        <button type="button" className="aw__link" onClick={() => finish(() => navigate('/learn'))}>Look around first</button>
      </div>
    </section>,
    document.body,
  );
}
