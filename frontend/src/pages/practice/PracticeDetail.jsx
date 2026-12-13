// One subject's practice for one class: topic quizzes for the learner's term
// (like the lessons) and practice papers. Same hero as the subject's lesson
// page: class and term with Edit, a ring and Start/Continue. The term is
// changed from the header, not on the page.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MdArrowBack, MdEdit, MdLock, MdPlayArrow, MdRefresh, MdVolumeUp } from 'react-icons/md';
import api from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import { useAuth } from '../../hooks/useAuth';
import { getClassLabel, getLevelGroup } from '../../constants/education';
import { getSubjectVisual, subjectColorVars } from '../../constants/subjectVisuals';
import { buildPracticeQuestions, buildPracticeSessionPath, getPracticeTimerSeconds, PRACTICE_PASS_PERCENT } from '../../utils/practiceSession';
import { canGuestOpenPaper, getGuestProgress, openAuth, readGuestClass, readGuestTerm, writeGuestClass, writeGuestTerm } from '../../utils/guestProgress';
import ClassTermModal from '../learn/ClassTermModal';
import { openContributionWall } from '../../utils/contributionAppeal';
import { speak } from '../../utils/speech';
import { lessonSchedule } from '../learn/lessonSchedule';
import { LessonPathSkeleton } from '../../components/common/Skeletons';
import { practiceTitle } from './practiceTitle';
import { navBand } from '../../components/layout/navItems';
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

/** Curriculum names arrive as "2. Strand name"; the number is noise on a card. */
const plainStrand = (value) => String(value || '').trim().replace(/^\d+[.)]\s*/, '');

export default function PracticeDetail() {
  const { courseSlug } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  // A guest practises the class they are exploring; a learner defaults to their own.
  const revisionClass = params.get('class') || (isAuthenticated ? null : readGuestClass());
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('quizzes');
  const [editing, setEditing] = useState(false);
  // Bumped when a guest changes term, so the header and list re-read it.
  const [, setGuestTermTick] = useState(0);
  // Terms can be saved as "Term 2" or a bare 2; the quizzes say "Term 2".
  const savedTerm = String(user?.academic_profile?.term || user?.term || readGuestTerm() || 'Term 1');
  const learnerTerm = /^[123]$/.test(savedTerm) ? `Term ${savedTerm}` : savedTerm;
  const pageWord = navBand(state.data?.class_level || revisionClass || user?.class_level || readGuestClass()) === 'early' ? 'Quiz' : 'Practice';
  usePageTitle(state.data?.subject?.name ? `${state.data.subject.name} ${pageWord.toLowerCase()}` : pageWord);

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
  // KG1–B3 call this Quiz and only have topic quizzes; from B4 the page has
  // Exercise (topic quizzes), CAT, Project and Exams (papers).
  const early = navBand(classCode) === 'early';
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

  // Quizzes for the learner's term, like the lessons. Change the term from the header.
  const quizzes = (data?.quizzes || []).filter((q) => lessonSchedule(q).term === learnerTerm);
  const homeClass = user?.academic_profile?.class_level || user?.class_level || null;
  const isRevision = Boolean(isAuthenticated && revisionClass && homeClass && revisionClass !== homeClass);
  const soon = tab === 'cat' || tab === 'project';
  const items = early ? quizzes : tab === 'papers' ? data?.papers || [] : soon ? [] : quizzes;
  const nextUp = items.find((item) => !scoreOf(item) && questionCount(item) > 0) || null;
  // The hero's Start/Continue always means the next topic quiz, whichever tab is open.
  const quizNext = quizzes.find((item) => !scoreOf(item) && questionCount(item) > 0) || null;
  const passedCount = quizzes.filter((q) => (scoreOf(q)?.percent ?? -1) >= PRACTICE_PASS_PERCENT).length;
  const tabs = early ? [] : [
    ['quizzes', '✏️ Exercise', quizzes.length],
    ['cat', '🗒️ CAT', null],
    ['project', '🛠️ Project', null],
    ['papers', '🎓 Exams', data?.papers?.length || 0],
  ];
  const SOON = {
    cat: ['Class tests are on the way', 'Continuous assessment tests for each term will appear here.'],
    project: ['Projects are on the way', 'Hands-on projects to do at home or in class will appear here.'],
  };

  const sessionState = (item) => ({ coursePath: detailPath, subjectName: data?.subject?.name || '', best: scoreOf(item) ? { best_score: scoreOf(item).percent } : null });

  const card = (item, i) => {
    const count = questionCount(item);
    const score = scoreOf(item);
    const passed = (score?.percent ?? -1) >= PRACTICE_PASS_PERCENT;
    const access = !count ? 'empty' : !early && tab === 'papers' ? paperAccess(item, { isAuthenticated, allowance }) : 'open';
    const isNext = item === nextUp && access === 'open';
    const strand = plainStrand(item.metadata?.strand || item.strand);
    const minutes = !early && tab === 'papers' ? Math.round(getPracticeTimerSeconds(item, Array.from({ length: count })) / 60) : null;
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

      <ClassTermModal
        isOpen={editing}
        isAuthenticated={isAuthenticated}
        classLevel={isAuthenticated ? homeClass || classCode : classCode}
        onPlaced={() => { setEditing(false); setParams({}, { replace: true }); setAttempt((value) => value + 1); }}
        onGuestDone={({ classLevel, term: nextTerm }) => {
          writeGuestClass(classLevel);
          writeGuestTerm(nextTerm);
          setEditing(false);
          setGuestTermTick((value) => value + 1);
          setParams({ class: classLevel }, { replace: true });
        }}
        onClose={() => setEditing(false)}
      />

      <header className="subject-hero">
        <span className="subject-hero__art" aria-hidden="true"><Icon /></span>
        <div className="subject-hero__copy">
          <div className="subject-hero__class-row">
            <span className="subject-hero__class">
              {classCode ? `${getClassLabel(classCode)} · ${learnerTerm}${isRevision ? ' · Revision' : ''}` : learnerTerm}
            </span>
            <button type="button" className="subject-hero__change" aria-label="Edit class and term" onClick={() => setEditing(true)}><MdEdit aria-hidden="true" /> Edit</button>
          </div>
          <h1 className="subject-hero__title">
            {data?.subject?.name || (state.loading ? '…' : 'Practice')}
            {data?.subject && (
              <button type="button" className="subject-hero__listen" onClick={() => speak(`${data.subject.name} practice`)} aria-label={`Hear "${data.subject.name} practice"`}>
                <MdVolumeUp aria-hidden="true" />
              </button>
            )}
          </h1>
        </div>
        {quizzes.length > 0 && !state.loading && (
          <div className="subject-hero__actions">
            <div className="subject-hero__ring" role="progressbar" aria-label="Quizzes passed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(passedCount / quizzes.length * 100)} aria-valuetext={`${passedCount} of ${quizzes.length} quizzes passed`}>
              <svg viewBox="0 0 80 80" aria-hidden="true"><circle className="subject-hero__ring-track" cx="40" cy="40" r="35" /><circle className="subject-hero__ring-fill" cx="40" cy="40" r="35" pathLength="100" strokeDasharray={`${passedCount / quizzes.length * 100} 100`} /></svg>
              <span aria-hidden="true"><strong>{passedCount}/{quizzes.length}</strong><small>passed</small></span>
            </div>
            {quizNext && (
              <button type="button" className="btn btn-accent btn-lg subject-hero__cta" onClick={() => navigate(buildPracticeSessionPath(quizNext.id), { state: sessionState(quizNext) })}>
                <MdPlayArrow aria-hidden="true" /> {quizzes.some((q) => scoreOf(q)) ? 'Continue' : 'Start'}
              </button>
            )}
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
          {tabs.length > 0 && (
            <div className="practice-detail__switch" role="tablist" aria-label="Practice type">
              {tabs.map(([key, label, count]) => (
                <button key={key} type="button" role="tab" id={`practice-tab-${key}`} aria-controls="practice-results" aria-selected={tab === key} onClick={() => setTab(key)}>
                  {label} <span>{count === null ? 'Soon' : count}</span>
                </button>
              ))}
            </div>
          )}

          {!early && tab === 'papers' && (data?.papers?.length || 0) > 0 && <PaperAllowanceNote isAuthenticated={isAuthenticated} allowance={allowance} />}

          <div id="practice-results" role={tabs.length ? 'tabpanel' : undefined} aria-labelledby={tabs.length ? `practice-tab-${tab}` : undefined}>
            {!early && soon ? (
              <div className="subject-note practice-soon">
                <span className="practice-soon__emoji" aria-hidden="true">{tab === 'cat' ? '🗒️' : '🛠️'}</span>
                <h2>{SOON[tab][0]}</h2>
                <p>{SOON[tab][1]} Until then, try the exercises.</p>
                <button type="button" className="btn btn-primary" onClick={() => setTab('quizzes')}>✏️ Go to Exercise</button>
              </div>
            ) : !items.length ? (
              <div className="subject-note">
                <h2>{early || tab === 'quizzes' ? (kid ? 'No quizzes here yet' : 'No exercises published yet') : 'No exam papers published yet'}</h2>
                <p>New practice for {getClassLabel(classCode) || 'this class'}{early || tab === 'quizzes' ? `, ${learnerTerm},` : ''} will appear here. The lessons are ready for you in the meantime.</p>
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
