// One subject's practice for one class: topic quizzes (by term, like the
// lessons) and practice papers. Same hero as the subject's lesson page, and
// cards that show the best score so far and what to try next.
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { MdArrowBack, MdLock, MdPlayArrow, MdRefresh, MdVolumeUp } from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import { useAuth } from '../../hooks/useAuth';
import { getClassLabel, getLevelGroup } from '../../constants/education';
import { getSubjectVisual, subjectColorVars } from '../../constants/subjectVisuals';
import { buildPracticeQuestions, buildPracticeSessionPath, getPracticeTimerSeconds, PRACTICE_PASS_PERCENT } from '../../utils/practiceSession';
import { canGuestOpenPaper, getGuestProgress, openAuth, readGuestClass, readGuestTerm } from '../../utils/guestProgress';
import { openContributionWall } from '../../utils/contributionAppeal';
import { speak } from '../../utils/speech';
import { lessonSchedule } from '../learn/lessonSchedule';
import { LessonPathSkeleton } from '../../components/common/Skeletons';
import { practiceTitle } from './practiceTitle';
import '../learn/SubjectPage.css';
import './Practice.css';

/** Questions in a set. Paper listings carry only a count (contributionAccessService). */
const questionCount = (item) => (
  Number.isFinite(Number(item?.question_count)) && item.question_count !== null
    ? Number(item.question_count)
    : buildPracticeQuestions(item).length
);

/**
 * Who can open a past paper right now:
 *  - 'open'     go straight in
 *  - 'account'  a guest past the free paper; a free account unlocks more
 *  - 'plan'     a Free Learner past the weekly allowance; contribution wall
 */
const paperAccess = (item, { isAuthenticated, allowance }) => {
  if (!isAuthenticated) return canGuestOpenPaper(item.id) ? 'open' : 'account';
  if (!allowance) return 'open'; // contributors are not metered
  if (allowance.unlocked_ids?.includes(String(item.id))) return 'open';
  return allowance.remaining > 0 ? 'open' : 'plan';
};

function PaperAllowanceNote({ isAuthenticated, allowance }) {
  if (!isAuthenticated) {
    return (
      <p className="practice-allowance">
        Your first past paper is free, no account needed. A free account gives you 3 papers every week and saves your scores.
        {' '}<button type="button" className="practice-allowance__link" onClick={() => openAuth('register')}>Create a free account</button>
      </p>
    );
  }
  if (!allowance) return null;
  return (
    <p className={`practice-allowance ${allowance.remaining === 0 ? 'is-used' : ''}`}>
      <strong>{allowance.remaining} of {allowance.limit}</strong> free past papers left this week. Papers you have opened stay open.
      {' '}<button
        type="button"
        className="practice-allowance__link"
        onClick={() => openContributionWall({ reason: 'appeal', source: 'paper_allowance_note' })}
      >Unlimited papers with Helper or Hero</button>
    </p>
  );
}

const TERMS = ['Term 1', 'Term 2', 'Term 3'];

/** Curriculum names arrive as "2. Strand name"; the number is noise on a card. */
const plainStrand = (value) => String(value || '').trim().replace(/^\d+[.)]\s*/, '');

export default function PracticeDetail() {
  const { courseSlug } = useParams();
  const [params] = useSearchParams();
  const { isAuthenticated, user } = useAuth();
  // A guest practises the class they are exploring; a learner defaults to their own.
  const revisionClass = params.get('class') || (isAuthenticated ? null : readGuestClass());
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('quizzes');
  // Terms can be saved as "Term 2" or a bare 2; the quizzes say "Term 2".
  const savedTerm = String(user?.academic_profile?.term || user?.term || readGuestTerm() || 'Term 1');
  const learnerTerm = /^[123]$/.test(savedTerm) ? `Term ${savedTerm}` : savedTerm;
  const [term, setTerm] = useState(null); // null: the learner's term, when it has quizzes
  usePageTitle(state.data?.subject?.name ? `${state.data.subject.name} practice` : 'Practice');

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, data: null, error: '' });
    api.subjects.getPractice(courseSlug, revisionClass)
      .then((response) => {
        if (!response.data?.subject) throw new Error('This subject is not available for your class.');
        if (!cancelled) setState({ loading: false, data: response.data, error: '' });
      })
      .catch((error) => { if (!cancelled) setState({ loading: false, data: null, error: error.message || 'We couldn’t load your practice.' }); });
    return () => { cancelled = true; };
  }, [courseSlug, revisionClass, attempt, isAuthenticated]);

  const data = state.data;
  const classCode = data?.class_level || revisionClass || '';
  const group = getLevelGroup(classCode);
  const kid = group === 'KINDERGARTEN' || group === 'PRIMARY';
  const allowance = data?.paper_allowance || null;
  const { icon: Icon } = getSubjectVisual(courseSlug);
  const lessonsPath = `/learn/${encodeURIComponent(courseSlug)}${revisionClass ? `?class=${encodeURIComponent(revisionClass)}` : ''}`;
  const detailPath = `/practice/${encodeURIComponent(courseSlug)}${revisionClass ? `?class=${encodeURIComponent(revisionClass)}` : ''}`;

  // Scores: from the server for learners; a guest's last go is kept on this device.
  const guestScores = useMemo(() => {
    if (isAuthenticated) return new Map();
    return new Map(getGuestProgress()
      .filter((item) => Number.isFinite(Number(item.metadata?.practice_summary?.percent_score)))
      .map((item) => [String(item.id), Number(item.metadata.practice_summary.percent_score)]));
  }, [isAuthenticated, data]);
  const scoreOf = (item) => {
    if (isAuthenticated) return Number.isFinite(Number(item.best_score)) && item.best_score !== null ? { percent: Number(item.best_score), label: 'best', goes: Number(item.attempts) || 0 } : null;
    return guestScores.has(String(item.id)) ? { percent: guestScores.get(String(item.id)), label: 'last', goes: 1 } : null;
  };

  // Quizzes by term, like the lessons. Opens on the learner's term when it has quizzes.
  const quizzes = data?.quizzes || [];
  const termsWithQuizzes = TERMS.filter((t) => quizzes.some((q) => lessonSchedule(q).term === t));
  const shownTerm = term ?? (termsWithQuizzes.includes(learnerTerm) ? learnerTerm : 'all');
  const items = tab === 'papers'
    ? data?.papers || []
    : shownTerm === 'all' ? quizzes : quizzes.filter((q) => lessonSchedule(q).term === shownTerm);
  const nextUp = items.find((item) => !scoreOf(item) && questionCount(item) > 0) || null;
  const passedCount = quizzes.filter((q) => (scoreOf(q)?.percent ?? -1) >= PRACTICE_PASS_PERCENT).length;
  const tabs = [['quizzes', kid ? '🧩 Quizzes' : 'Quizzes'], ['papers', kid ? '📝 Papers' : 'Papers']];

  const sessionState = (item) => ({ coursePath: detailPath, subjectName: data?.subject?.name || '', best: scoreOf(item) ? { best_score: scoreOf(item).percent } : null });

  const card = (item, i) => {
    const count = questionCount(item);
    const score = scoreOf(item);
    const passed = (score?.percent ?? -1) >= PRACTICE_PASS_PERCENT;
    const access = !count ? 'empty' : tab === 'papers' ? paperAccess(item, { isAuthenticated, allowance }) : 'open';
    const isNext = item === nextUp && access === 'open';
    const strand = plainStrand(item.metadata?.strand || item.strand);
    const minutes = tab === 'papers' ? Math.round(getPracticeTimerSeconds(item, Array.from({ length: count })) / 60) : null;
    const body = (
      <>
        <span className="practice-card__num" aria-hidden="true">{passed ? '🏅' : i + 1}</span>
        <span className="practice-card__body">
          {strand && <span className="practice-card__strand">{strand}</span>}
          <span className="practice-card__title">{practiceTitle(item.title)}</span>
          <span className="practice-card__meta">
            {count ? <span>{count} {count === 1 ? 'question' : 'questions'}</span> : <span>Questions on the way</span>}
            {minutes ? <span>⏱ {minutes} min</span> : null}
            {score && score.goes > 1 && <span>{score.goes} goes</span>}
          </span>
        </span>
        {access === 'account' || access === 'plan' ? (
          <span className="practice-card__lock"><MdLock aria-hidden="true" />{access === 'account' ? 'Free account' : 'Unlock'}</span>
        ) : score ? (
          <span className={`practice-card__score${passed ? ' is-pass' : ''}`}>
            <strong>{score.percent}%</strong><small>{score.label}</small>
          </span>
        ) : count ? (
          <MdPlayArrow className="practice-card__go" aria-hidden="true" />
        ) : null}
      </>
    );
    const className = `practice-card__button${access === 'empty' ? ' is-empty' : ''}`;
    let control;
    if (access === 'open') control = <Link className={className} to={buildPracticeSessionPath(item.id)} state={sessionState(item)}>{body}</Link>;
    else if (access === 'account') control = <button type="button" className={className} onClick={() => openAuth('register')}>{body}</button>;
    else if (access === 'plan') control = <button type="button" className={className} onClick={() => openContributionWall({ reason: 'paper_limit', allowance, source: 'practice_detail' })}>{body}</button>;
    else control = <Link className={className} to={lessonsPath}>{body}</Link>;
    return (
      <li key={item.id} className={`practice-card${isNext ? ' is-next' : ''}${passed ? ' is-passed' : ''}`}>
        {isNext && <span className="lesson-step__tag">{kid ? 'Try this one!' : 'Up next'}</span>}
        {control}
      </li>
    );
  };

  return (
    <div className={`subject-page practice-detail practice-detail--${kid ? 'young' : 'older'}`} style={subjectColorVars(courseSlug)}>
      <Link to="/practice" className="subject-back"><MdArrowBack aria-hidden="true" /> All subjects</Link>

      <header className="subject-hero">
        <span className="subject-hero__art" aria-hidden="true"><Icon /></span>
        <div className="subject-hero__copy">
          <div className="subject-hero__class-row">
            <span className="subject-hero__class">{classCode ? `${getClassLabel(classCode)} · Practice` : 'Practice'}</span>
          </div>
          <h1 className="subject-hero__title">
            {data?.subject?.name || (state.loading ? '…' : 'Practice')}
            {data?.subject && (
              <button type="button" className="subject-hero__listen" onClick={() => speak(`${data.subject.name} practice`)} aria-label={`Hear "${data.subject.name} practice"`}>
                <MdVolumeUp aria-hidden="true" />
              </button>
            )}
          </h1>
          <p className="practice-detail__lead">{kid ? 'Answer questions, earn a stamp and beat your best score!' : 'Test what you know. One go at each question, with the answer straight after.'}</p>
        </div>
        {quizzes.length > 0 && (
          <div className="subject-hero__actions">
            <div className="subject-hero__ring" role="progressbar" aria-label="Quizzes passed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(passedCount / quizzes.length * 100)} aria-valuetext={`${passedCount} of ${quizzes.length} quizzes passed`}>
              <svg viewBox="0 0 80 80" aria-hidden="true"><circle className="subject-hero__ring-track" cx="40" cy="40" r="35" /><circle className="subject-hero__ring-fill" cx="40" cy="40" r="35" pathLength="100" strokeDasharray={`${passedCount / quizzes.length * 100} 100`} /></svg>
              <span aria-hidden="true"><strong>{passedCount}/{quizzes.length}</strong><small>passed</small></span>
            </div>
          </div>
        )}
      </header>

      {state.loading ? (
        <div role="status" aria-busy="true"><span className="sk-sr">Loading practice…</span><LessonPathSkeleton /></div>
      ) : state.error ? (
        <div className="subject-note is-error" role="alert">
          <p>{state.error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => setAttempt((value) => value + 1)}><MdRefresh aria-hidden="true" /> Try again</button>
        </div>
      ) : (
        <>
          <div className="practice-detail__switch" role="tablist" aria-label="Practice type">
            {tabs.map(([key, label]) => (
              <button key={key} type="button" role="tab" id={`practice-tab-${key}`} aria-controls="practice-results" aria-selected={tab === key} onClick={() => setTab(key)}>
                {label} <span>{data?.[key]?.length || 0}</span>
              </button>
            ))}
          </div>

          {tab === 'quizzes' && termsWithQuizzes.length > 1 && (
            <div className="practice-detail__terms" role="group" aria-label="Term">
              {[...termsWithQuizzes, 'all'].map((t) => (
                <button key={t} type="button" aria-pressed={shownTerm === t} onClick={() => setTerm(t)}>{t === 'all' ? 'All terms' : t}</button>
              ))}
            </div>
          )}

          {tab === 'papers' && (data?.papers?.length || 0) > 0 && <PaperAllowanceNote isAuthenticated={isAuthenticated} allowance={allowance} />}

          <div id="practice-results" role="tabpanel" aria-labelledby={`practice-tab-${tab}`}>
            {!items.length ? (
              <div className="subject-note">
                <h2>{tab === 'quizzes' ? (kid ? 'No quizzes here yet' : 'No quizzes published yet') : 'No papers published yet'}</h2>
                <p>New practice for {getClassLabel(classCode) || 'this class'} will appear here. The lessons are ready for you in the meantime.</p>
                <Link className="btn btn-primary" to={lessonsPath}>Open the lessons</Link>
              </div>
            ) : (
              <ol className="practice-cards">{items.map(card)}</ol>
            )}
          </div>

          <p className="practice-detail__note">{kid ? 'Stuck?' : 'Need a refresher?'} <Link to={lessonsPath}>{kid ? 'Read the lessons again' : 'Review the lessons'}</Link> first.</p>
        </>
      )}
    </div>
  );
}
