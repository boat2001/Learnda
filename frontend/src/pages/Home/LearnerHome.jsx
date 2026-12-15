// A learner's home: today, in their class.
//
// Order of the page follows what a learner opens the app to do:
//   1. pick up where they stopped
//   2. choose a subject
//   3. practise (not in KG: §4.1, §7)
//   4. open My Space, their school bag of saved things (not in KG)
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MdArrowForward,
  MdPlayArrow,
  MdEditNote,
  MdRefresh,
  MdEdit,
} from 'react-icons/md';
import api from '../../services/api';
import ClassTermModal from '../learn/ClassTermModal';
import usePageTitle from '../../hooks/usePageTitle';
import { useGamification } from '../../hooks/useGamification';
import SubjectTile from '../../components/learning/SubjectTile';
import HomeMySpace from './HomeMySpace';
import {
  getClassLabel,
  getPresentation,
  getUnitNoun,
  isFeatureEnabled,
  LEVEL_GROUPS,
} from '../../constants/education';
import { getSubjectVisual, subjectColorVars } from '../../constants/subjectVisuals';
import { readLastActivity } from '../../utils/lastActivity';
import { downloadAhead } from '../../services/offlineAhead';
import { speak } from '../../utils/speech';
import { learnerTier } from '../../constants/ladders';

const firstName = (user) => {
  const full = user?.learner_name || user?.full_name || user?.name || '';
  return full.trim().split(/\s+/)[0] || '';
};

const greetingFor = (date = new Date()) => {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

/** A cheerful line under the greeting, different each visit. */
const CHEERS = [
  'Ready to learn something new today? 🚀',
  'Your brain is a muscle. Let’s flex it! 💪',
  'One lesson a day keeps the worries away 🌈',
  'Small steps, big wins 🏅',
  'Let’s make today a gold-star day ⭐',
  'Curious minds go far. Where to today? 🧭',
];

const EXAM_FOR = { JHS: 'BECE', SHS: 'WASSCE' };

/** How many subjects to show on Home before "See all". */
const HOME_SUBJECT_LIMIT = { playful: 8, visual: 6, structured: 5 };

function ContinueCard({ activity, fallbackSubject, classLevel }) {
  if (activity) {
    const percent = Number.isFinite(activity.progress) ? Math.round(Math.max(0, Math.min(100, activity.progress))) : null;
    return (
      <Link to={activity.path} className="continue-card">
        <span className="continue-card__play" aria-hidden="true"><MdPlayArrow /></span>
        <span className="continue-card__body">
          <span className="continue-card__eyebrow">{percent ? 'Keep going! 💪' : 'Jump back in 🎒'}</span>
          <strong className="continue-card__title">{activity.title || 'Your last lesson'}</strong>
          {(activity.subject || activity.subtitle) && (
            <span className="continue-card__meta">{activity.subject || activity.subtitle}</span>
          )}
          {(activity.strand || activity.subStrand) && (
            <span className="continue-card__place">
              {activity.strand && <span><span className="continue-card__place-label">Strand</span> {activity.strand}</span>}
              {activity.subStrand && <span><span className="continue-card__place-label">Sub-strand</span> {activity.subStrand}</span>}
            </span>
          )}
          {percent !== null && (
            <span className="continue-card__progress">
              <span className="continue-card__track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Current lesson progress">
                <span style={{ width: `${percent}%` }} />
              </span>
              <span className="continue-card__progress-label">{percent}%</span>
            </span>
          )}
        </span>
        <MdArrowForward className="continue-card__arrow" aria-hidden="true" />
      </Link>
    );
  }

  if (!fallbackSubject) return null;
  const { icon: Icon } = getSubjectVisual(fallbackSubject.slug);
  return (
    <Link to={`/learn/${fallbackSubject.slug}?class=${encodeURIComponent(classLevel || '')}`} className="continue-card is-start" style={subjectColorVars(fallbackSubject.slug)}>
      <span className="continue-card__play is-subject" aria-hidden="true"><Icon /></span>
      <span className="continue-card__body">
        <span className="continue-card__eyebrow">Start here 🚀</span>
        <strong className="continue-card__title">Your first {fallbackSubject.name} lesson</strong>
        <span className="continue-card__meta">⏱️ About 10 minutes</span>
      </span>
      <MdArrowForward className="continue-card__arrow" aria-hidden="true" />
    </Link>
  );
}

/** Class progress as a little adventure track the bee walks along. */
const TRACK_STOPS = [
  { at: 0, emoji: '🌱' },
  { at: 25, emoji: '🌿' },
  { at: 50, emoji: '🌳' },
  { at: 75, emoji: '⛰️' },
  { at: 100, emoji: '🏆' },
];

function ClassTrack({ progress, classLabel }) {
  const percent = Math.max(0, Math.min(100, Number(progress.percentage) || 0));
  const cheer = percent >= 100 ? 'You finished the whole class! 🎉'
    : percent >= 75 ? 'The top is in sight!'
      : percent >= 50 ? 'Over halfway. Brilliant!'
        : percent >= 25 ? 'Great start, keep climbing!'
          : percent > 0 ? 'Your adventure has begun!' : 'Your adventure starts with one lesson.';
  return (
    <section className="home-track" aria-labelledby="home-track-title">
      <div className="home-track__head">
        <h2 id="home-track-title">{classLabel ? `${classLabel} adventure` : 'Class adventure'}</h2>
        <strong className="home-track__percent">{percent}%</strong>
      </div>
      <div className="home-track__road" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Lessons completed in your class">
        <span className="home-track__fill" style={{ width: `${percent}%` }} />
        {TRACK_STOPS.map((stop) => (
          <span key={stop.at} className={`home-track__stop${percent >= stop.at ? ' is-reached' : ''}`} style={{ left: `${stop.at}%` }} aria-hidden="true">{stop.emoji}</span>
        ))}
        <span className="home-track__bee" style={{ left: `${percent}%` }} aria-hidden="true">🐝</span>
      </div>
      <p title="Includes lessons you have started.">{cheer} <span>{progress.completed} of {progress.total} lessons done</span></p>
    </section>
  );
}

function PlacementCard({ needsPathway, isGuardian }) {
  return (
    <section className="home-placement">
      <span className="home-placement__icon" aria-hidden="true">🎒</span>
      <div>
        <h2>{needsPathway ? 'Choose a learning area' : isGuardian ? 'Which class is your child in?' : 'Which class are you in?'}</h2>
        <p>
          {needsPathway
            ? 'Tell us your SHS learning area so we can show your elective subjects.'
            : 'Tell us once, and we will show the lessons for your class.'}
        </p>
      </div>
      <Link to="/learn" className="btn btn-primary">
        {needsPathway ? 'Choose learning area' : isGuardian ? 'Set up my child’s class' : 'Choose my class'}
      </Link>
    </section>
  );
}

export default function LearnerHome({ user }) {
  usePageTitle('Home');
  const { streak, xp } = useGamification();
  const [editingClass, setEditingClass] = useState(false);
  const [cheer] = useState(() => CHEERS[Math.floor(Math.random() * CHEERS.length)]);
  const [state, setState] = useState({ loading: true, error: '', data: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const res = await api.subjects.getAll();
      setState({ loading: false, error: '', data: res?.data || null });
    } catch (err) {
      setState({ loading: false, error: err?.message || 'Could not load your subjects.', data: null });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const data = state.data;
  const classLevel = data?.class_level || user?.class_level || null;
  const levelGroup = data?.level_group || user?.level_group || null;
  const presentation = getPresentation(levelGroup);
  const mode = presentation.mode;
  // Subjects use the Learn page's picture tiles at every level.
  const tileMode = 'playful';
  const isKG = levelGroup === LEVEL_GROUPS.KINDERGARTEN;
  const unitNoun = data?.unit_noun || getUnitNoun(levelGroup);
  const subjects = data?.subjects || [];
  const shownSubjects = subjects.slice(0, HOME_SUBJECT_LIMIT[tileMode] || 8);
  const lastActivity = useMemo(() => {
    const activity = readLastActivity({ userId: user?.id, classLevel });
    if (!activity) return null;
    const id = activity.path.match(/\/learn\/lesson\/([^/?]+)/)?.[1];
    if (id) {
      try {
        const saved = JSON.parse(localStorage.getItem('learnda:lesson-player:' + id) || 'null');
        if (saved?.percentage != null) return { ...activity, progress: saved.percentage };
      } catch { /* Saved progress is optional. */ }
    }
    return { ...activity, progress: Number(activity.progress) || 0 };
  }, [user?.id, classLevel]);

  // The lesson the Continue card opens is the one most likely needed next, so
  // make sure it is on the device even if the signal drops before it is tapped.
  const continueLessonId = lastActivity?.path?.match(/\/learn\/lesson\/([^/?]+)/)?.[1];
  useEffect(() => {
    if (user?.id && continueLessonId) downloadAhead([continueLessonId], { limit: 1 });
  }, [user?.id, continueLessonId]);
  const stars = Math.max(0, Number(xp) || 0);
  const tier = learnerTier(stars);
  const name = firstName(user);
  const exam = EXAM_FOR[levelGroup];
  const showPractice = levelGroup && isFeatureEnabled('quizzes', levelGroup);
  const needsPlacement = data?.needs_class_placement || (!state.loading && !classLevel);

  const greeting = isKG ? `Hello${name ? `, ${name}` : ''}!` : `${greetingFor()}${name ? `, ${name}` : ''}`;
  // The name and the wave stay on one line, so the emoji never wraps alone.
  const greetingLead = isKG ? `Hello${name ? ',' : '!'}` : `${greetingFor()}${name ? ',' : ''}`;
  const greetingTail = isKG ? (name ? `${name}!` : '') : name;
  const schoolLine = [getClassLabel(classLevel), data?.term || user?.term, user?.academic_year || data?.academic_year]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className={`learner-home learner-home--${mode}`} data-level-group={levelGroup || undefined}>
      <ClassTermModal
        isOpen={editingClass}
        isAuthenticated
        classLevel={classLevel}
        onPlaced={async () => { setEditingClass(false); await load(); }}
        onClose={() => setEditingClass(false)}
      />
      <header className="learner-home__hello">
        <div className="learner-home__hi">
          {schoolLine && <button type="button" className="learner-home__school" onClick={() => setEditingClass(true)} aria-label="Change class or term"><span aria-hidden="true">🏫</span> {schoolLine} <MdEdit aria-hidden="true" /> <span>Change class</span></button>}
          <h1 className="learner-home__greeting">
            <span>
              {greetingLead}{' '}
              <span className="learner-home__name">
                {greetingTail}{greetingTail ? ' ' : ''}<span className="learner-home__wave" aria-hidden="true">👋</span>
              </span>
            </span>
            {isKG && (
              <button
                type="button"
                className="learner-home__say"
                onClick={() => speak(`${greeting} What shall we learn today?`)}
                aria-label="Hear this"
              >
                <MdPlayArrow aria-hidden="true" />
              </button>
            )}
          </h1>
          <p className="learner-home__tone">
            {isKG ? 'What shall we learn today? 🎈' : cheer}
          </p>
        </div>
        {!isKG && (
          <div className="learner-home__stats">
            <Link to="/progress" className="home-stat home-stat--tier" style={{ '--tier-color': tier.current.color }} aria-label={`${tier.current.name}, ${stars.toLocaleString()} stars`}>
              <span className="home-stat__emoji" aria-hidden="true">{tier.current.emoji}</span>
              <span className="home-stat__text">
                <small>{tier.current.name}</small>
                <strong>⭐ {stars.toLocaleString()}</strong>
              </span>
              <span className="home-stat__bar" aria-hidden="true"><span style={{ width: `${tier.percent}%` }} /></span>
            </Link>
            <span className={`home-stat home-stat--streak${streak > 0 ? ' is-lit' : ''}`} title={streak > 0 ? `${streak}-day learning streak` : 'Learn today to start a streak'}>
              <span className="home-stat__emoji home-stat__flame" aria-hidden="true">🔥</span>
              <span className="home-stat__text">
                <small>{streak > 0 ? 'Streak' : 'Start a streak'}</small>
                <strong>{streak > 0 ? `${streak} day${streak === 1 ? '' : 's'}` : 'Today!'}</strong>
              </span>
            </span>
          </div>
        )}
      </header>

      {needsPlacement || data?.needs_pathway ? (
        <PlacementCard needsPathway={Boolean(data?.needs_pathway)} isGuardian={user?.account_type === 'guardian'} />
      ) : (
        <>
          {!isKG && (
            <ContinueCard activity={lastActivity} fallbackSubject={subjects[0]} classLevel={classLevel} />
          )}

          {!isKG && data?.learning_progress && <ClassTrack progress={data.learning_progress} classLabel={getClassLabel(classLevel)} />}
          <section className="home-block" aria-labelledby="home-subjects">
            <div className="home-block__head">
              <h2 id="home-subjects">{isKG ? 'Tap a picture' : `Your ${unitNoun.plural.toLowerCase()}`}</h2>
              {subjects.length > shownSubjects.length && (
                <Link to="/learn" className="home-block__more">
                  See all {subjects.length} <MdArrowForward aria-hidden="true" />
                </Link>
              )}
            </div>

            {state.loading ? (
              <div className={`home-subjects home-subjects--${tileMode}`} aria-busy="true">
                {Array.from({ length: 4 }).map((_, i) => <span key={i} className="home-skeleton-tile" />)}
              </div>
            ) : state.error ? (
              <div className="home-error">
                <p>{state.error}</p>
                <button type="button" className="btn btn-secondary" onClick={load}>
                  <MdRefresh aria-hidden="true" /> Try again
                </button>
              </div>
            ) : (
              <div className={`home-subjects home-subjects--${tileMode}`}>
                {(isKG ? subjects : shownSubjects).map((subject) => (
                  <SubjectTile key={subject.id || subject.slug} subject={subject} mode={tileMode} />
                ))}
              </div>
            )}
          </section>

          {!isKG && <HomeMySpace />}

          {showPractice && (
            <section className="practice-banner">
              <span className="practice-banner__icon" aria-hidden="true"><MdEditNote /></span>
              <div className="practice-banner__copy">
                <h2>{exam ? `Get ready for ${exam}` : 'Quick practice'}</h2>
                <p>
                  {exam
                    ? `Practise ${getClassLabel(classLevel)} questions in the style of the ${exam}.`
                    : 'A few questions on what you learnt this week. No pressure!'}
                </p>
              </div>
              <Link to="/practice" className="btn btn-accent">
                Practise now
              </Link>
            </section>
          )}
        </>
      )}
    </div>
  );
}
