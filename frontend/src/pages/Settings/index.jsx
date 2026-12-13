// Settings, made for children first: a short hello card (photo, name, then
// Learnda ID, class and school), a slim "profile power" bar that shows only
// while something is missing, and big emoji tabs. Grown-up things (plan, payouts, password)
// sit under "Plan & account".
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { getClassLabel } from '../../constants/education';
import Profile from './Profile';
import SchoolAndClass from './SchoolAndClass';
import PinSettings from './PinSettings';
import Preferences from './Preferences';
import AccountManagement from './AccountManagement';
import { TeachingForm } from '../Teach/TeachingModal';
import { isTeacher } from '../../components/layout/navItems';
import ConfettiOverlay from '../../components/gamification/ConfettiOverlay';
import BeeAvatar from '../../components/bee/BeeAvatar';
import api from '../../services/api';
import UserAvatar from '../../components/common/UserAvatar';
import { playUiSound } from '../../utils/uiSounds';
import './Settings.css';
import './SettingsFun.css';


// Older links used ?tab=profile and ?tab=preferences.
const ALIASES = { profile: 'me', preferences: 'looks' };

export default function Settings() {
  const { user, isAuthenticated } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [confettiActive, setConfettiActive] = useState(false);
  const confettiShownRef = useRef(false);

  const hasPin = Boolean(user?.has_pin);
  const teacher = isTeacher(user);
  const tabs = useMemo(() => [
    { id: 'me', emoji: '🙋', label: 'About me', tone: 'amber' },
    teacher
      ? { id: 'teach', emoji: '🍎', label: 'What I teach', tone: 'blue' }
      : { id: 'school', emoji: '🏫', label: 'School & class', tone: 'blue' },
    hasPin && { id: 'pin', emoji: '🔐', label: 'My PIN', tone: 'green' },
    { id: 'looks', emoji: '🎨', label: 'Looks & sounds', tone: 'orange' },
    { id: 'account', emoji: '⭐', label: 'Plan & account', tone: 'navy' },
  ].filter(Boolean), [hasPin, teacher]);

  useEffect(() => {
    const id = setTimeout(() => playUiSound('pageArriveSettings'), 500);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.id || confettiShownRef.current) return;
    api.gamification.getSpotlights().then((resp) => {
      if (!resp?.success) return;
      const isWinner =
        (resp.student?.user_id && String(resp.student.user_id) === String(user.id)) ||
        (resp.contributor?.user_id && String(resp.contributor.user_id) === String(user.id));
      if (isWinner && !confettiShownRef.current) {
        confettiShownRef.current = true;
        setConfettiActive(true);
      }
    }).catch(() => null);
  }, [isAuthenticated, user?.id]);

  const tabsRef = useRef(null);

  const activeTab = useMemo(() => {
    const raw = searchParams.get('tab') || 'me';
    const tab = ALIASES[raw] || raw;
    return tabs.some((item) => item.id === tab) ? tab : 'me';
  }, [searchParams, tabs]);

  // On phones the tabs are a swipeable strip: keep the open one in view.
  useEffect(() => {
    const strip = tabsRef.current;
    const active = strip?.querySelector('.st-tab.is-active');
    if (!strip || !active || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({ left: active.offsetLeft - strip.clientWidth / 2 + active.clientWidth / 2, behavior: 'smooth' });
  }, [activeTab]);

  if (!isAuthenticated) {
    return (
      <div className="st-page">
        <section className="st-signedout">
          <BeeAvatar size={84} mood="speaking" />
          <h1>Make Learnda yours!</h1>
          <p>Get in to add your photo, pick your colours and keep your stars safe.</p>
          <button className="st-btn st-btn--primary" type="button" onClick={() => window.dispatchEvent(new CustomEvent('openAuthModal'))}>
            Get in
          </button>
        </section>
      </div>
    );
  }

  const openTab = (tabId) => {
    if (tabId === activeTab) return;
    playUiSound('tab');
    const next = new URLSearchParams(searchParams);
    next.set('tab', tabId);
    setSearchParams(next, { replace: true });
  };

  // Profile power: one star for each thing that makes the account feel yours.
  const steps = [
    { id: 'photo', label: 'A photo', done: Boolean(user.avatar_url), tab: 'me' },
    { id: 'school', label: 'Your school', done: Boolean(user.school_name), tab: 'school' },
    teacher ? null : { id: 'interests', label: '3 things you love', done: (user.interests?.length || 0) >= 3, tab: 'me' },
    hasPin ? { id: 'pin', label: 'PIN', done: true, tab: 'pin' } : null,
  ].filter(Boolean);
  const doneCount = steps.filter((s) => s.done).length;
  const power = Math.round((doneCount / steps.length) * 100);
  const nextStep = steps.find((step) => !step.done) || null;
  const firstName = (user.full_name || '').trim().split(/\s+/)[0] || 'there';

  const content = {
    me: <Profile />,
    school: <SchoolAndClass />,
    teach: <section className="st-panel"><TeachingForm /></section>,
    pin: <PinSettings />,
    looks: <Preferences />,
    account: <AccountManagement />,
  }[activeTab];

  return (
    <div className="st-page">
      <ConfettiOverlay active={confettiActive} mode="fireworks" onDone={() => setConfettiActive(false)} />

      <section className="st-hero">
        <button type="button" className="st-hero__avatar" onClick={() => openTab('me')} title="Change your photo">
          <UserAvatar src={user.avatar_url} name={user.full_name} fallbackClassName="st-photo__fallback" />
        </button>
        <div className="st-hero__text">
          <h1>Hi, {firstName}! 👋</h1>
          <div className="st-hero__tags">
            {user.learner_id ? <span className="st-tag st-tag--id">🆔 {user.learner_id.toUpperCase()}</span> : null}
            {user.class_level ? <span className="st-tag">🎒 {getClassLabel(user.class_level)}</span> : null}
            {user.school_name
              ? <span className="st-tag st-tag--school" title={user.school_name}>🏫 {user.school_name}</span>
              : <button type="button" className="st-tag st-tag--add" onClick={() => openTab('school')}>🏫 Add your school</button>}
          </div>
        </div>
        {/* Profile power only while something is missing: one button, one next step. */}
        {nextStep ? (
          <button
            type="button"
            className="st-power st-power--slim"
            onClick={() => openTab(nextStep.tab)}
            aria-label={`Profile power ${power}%. Add ${nextStep.label.toLowerCase()}`}
          >
            <span className="st-power__label" aria-hidden="true">⚡ Profile power <strong>{power}%</strong></span>
            <span className="st-power__track" aria-hidden="true"><span style={{ width: `${power}%` }} /></span>
            <span className="st-power__step" aria-hidden="true">＋ Add {nextStep.label.toLowerCase()}</span>
          </button>
        ) : null}
      </section>

      <nav className="st-tabs" aria-label="Settings sections" ref={tabsRef}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`st-tab st-tab--${tab.tone}${activeTab === tab.id ? ' is-active' : ''}`}
            aria-current={activeTab === tab.id ? 'page' : undefined}
            onClick={() => openTab(tab.id)}
          >
            <span className="st-tab__emoji" aria-hidden="true">{tab.emoji}</span>
            <span className="st-tab__label">{tab.label}</span>
          </button>
        ))}
      </nav>

      <div className="st-body">{content}</div>
    </div>
  );
}
