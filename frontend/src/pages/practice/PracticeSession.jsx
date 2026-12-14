// A topic quiz or practice paper, in the lesson player's look and feel.
// One go at each question with the answer shown straight away; papers run
// against the clock (quizzes do not). The Bee rides the progress trail, the
// score saves like before, and the end has the same "How was it?" corner as
// lessons. Wording and size follow the class (KG/Primary vs JHS/SHS).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft, FiChevronDown, FiFlag, FiHeadphones, FiLogOut, FiMenu, FiMoon, FiSquare, FiSun, FiVolume2, FiVolumeX, FiClock } from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
import SaveOfflineButton from '../../components/common/SaveOfflineButton';
import LoadingBuddy from '../../components/common/LoadingBuddy';
import usePageTitle from '../../hooks/usePageTitle';
import { useSubscription } from '../../hooks/useSubscription';
import { useAnalytics } from '../../hooks/useAnalytics';
import { getClassLabel } from '../../constants/education';
import { canGuestOpenPaper, markGuestPaperOpened, recordGuestCompletion } from '../../utils/guestProgress';
import ContributionWallPanel, { isContributionRequired } from '../../components/subscription/ContributionWallPanel';
import UpgradePrompt from '../../components/subscription/UpgradePrompt';
import ConfettiOverlay from '../../components/gamification/ConfettiOverlay';
import MathText from '../../components/common/MathText';
import contentService from '../../services/contentService';
import { PRACTICE_PASS_PERCENT, buildPracticeQuestions, getPracticeTimerSeconds } from '../../utils/practiceSession';
import { findSamplePracticeById } from '../../utils/samplePracticePapers';
import { getStoredThemePreference, resolveThemePreference, saveThemePreference } from '../../utils/theme';
import { getUiSoundsEnabled, playUiSound, setUiSoundsEnabledLocal } from '../../utils/uiSounds';
import { lessonLevel } from '../learn/player/buildLessonSteps';
import { Bee, ProgressTrail, RedCross, RedTick, Stamp, Tally } from '../learn/player/marks';
import { CountUp } from '../learn/player/SchoolPages';
import { praiseFor } from '../learn/player/praise';
import useBeeBuddy from '../learn/player/useBeeBuddy';
import { canSpeak, stopSpeaking } from '../learn/player/speech';
import { FunCorner, FunMenuItems, useFunExtras } from '../learn/player/FunExtras';
import { describeLessonStep, useBeePageContext } from '../../components/bee/beeContext';
import PracticeQuestion from './PracticeQuestion';
import { practiceTitle } from './practiceTitle';
import { buildPersistencePayload, getBackTarget } from './practiceSessionHelpers';
import '../learn/player/LessonPlayer.css';
import '../learn/player/LessonLevels.css';
import './PracticePlayer.css';

const CHEER_EMOJI = ['🎉', '🌟', '🙌', '🥳', '🔥', '💪'];
const CONFETTI = 10;


const clock = (seconds) => {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

const minutesLabel = (seconds) => {
  const m = Math.max(1, Math.round(seconds / 60));
  return m === 1 ? '1 min' : `${m} min`;
};

function stampFor(summary) {
  if (summary.timedOut) return 'TIME UP';
  if (summary.percentScore >= 90) return 'EXCELLENT';
  if (summary.percentScore >= 80) return 'VERY GOOD';
  if (summary.percentScore >= PRACTICE_PASS_PERCENT) return 'PASSED';
  if (summary.percentScore >= 50) return 'GOOD TRY';
  return 'KEEP GOING';
}

/** The longest run of right answers, in question order. */
function bestRun(questions, answers) {
  let best = 0;
  let run = 0;
  questions.forEach((q) => {
    if (answers[q.id]?.correct) { run += 1; best = Math.max(best, run); } else run = 0;
  });
  return best;
}

/** Right answers in a row, counting back from question `at`. */
function runEndingAt(questions, answers, at) {
  let run = 0;
  for (let i = at; i >= 0; i -= 1) {
    if (answers[questions[i].id]?.correct) run += 1; else break;
  }
  return run;
}

/** What the bottom bar says once a question is answered. */
function PracticeVerdict({ question, outcome, number, kid }) {
  const { exercise } = question;
  const right = outcome.correct;
  const emoji = right ? CHEER_EMOJI[(number + exercise.prompt.length) % CHEER_EMOJI.length] : '💡';
  const answer = exercise.correctAnswer || outcome.result?.expectedAnswer || '';
  let title;
  if (right) title = praiseFor({ number, exercise }, 1);
  else if (exercise.type === 'theory') title = answer ? <>A good answer says: <MathText text={answer} /></> : (kid ? 'Nice try!' : 'Not quite.');
  else title = answer ? <>The answer is <MathText text={answer} /></> : (kid ? 'Nice try!' : 'Not quite.');
  const note = exercise.explanation || outcome.result?.explanation || '';
  return (
    <div className={`lp-verdict lp-verdict--${right ? 'right' : 'missed'}`}>
      <span className="lp-verdict__burst" aria-hidden="true">
        <span className="lp-verdict__emoji">{emoji}</span>
        {right && Array.from({ length: CONFETTI }, (_, i) => <i key={i} style={{ '--i': i }} />)}
      </span>
      <div className="lp-verdict__text">
        <strong><span>{title}</span></strong>
        {note && <p><MathText text={note} /></p>}
      </div>
    </div>
  );
}

/** The score as a ring that fills up. */
function ScoreDial({ percent, passed }) {
  const [shown, setShown] = useState(0);
  useEffect(() => { const t = window.setTimeout(() => setShown(percent), 120); return () => window.clearTimeout(t); }, [percent]);
  return (
    <div className={`pq-dial${passed ? ' is-pass' : ''}`} style={{ '--pq-p': shown }} role="img" aria-label={`${percent} percent`}>
      <div className="pq-dial__face">
        <strong><CountUp to={percent} />%</strong>
        <span>{passed ? 'passed' : `${PRACTICE_PASS_PERCENT}% to pass`}</span>
      </div>
    </div>
  );
}

function AnswerReview({ summary, kid }) {
  const missed = summary.evaluations.filter((e) => !e.result.correct);
  const [onlyMissed, setOnlyMissed] = useState(missed.length > 0);
  const list = onlyMissed ? missed : summary.evaluations;
  return (
    <section className="pq-review" aria-labelledby="pq-review-title">
      <div className="pq-review__head">
        <h3 id="pq-review-title">{kid ? 'Look at your answers' : 'Check your answers'}</h3>
        {missed.length > 0 && missed.length < summary.evaluations.length && (
          <div className="pq-review__filter" role="group" aria-label="Which answers to show">
            <button type="button" aria-pressed={onlyMissed} onClick={() => setOnlyMissed(true)}>To learn ({missed.length})</button>
            <button type="button" aria-pressed={!onlyMissed} onClick={() => setOnlyMissed(false)}>All ({summary.evaluations.length})</button>
          </div>
        )}
      </div>
      {!missed.length && <p className="pq-review__all">{kid ? 'Every single one right! 🏆' : 'Every answer right. 🏆'}</p>}
      <ol className="pq-review__list">
        {list.map((e) => {
          const n = summary.evaluations.indexOf(e) + 1;
          const right = e.result.correct;
          const answer = e.exercise.correctAnswer || e.result.expectedAnswer;
          return (
            <li key={e.id} className={`pq-review__item ${right ? 'is-right' : 'is-missed'}`}>
              <span className="pq-review__num">{n}</span>
              <div className="pq-review__body">
                <MathText as="p" className="pq-review__q" text={e.exercise.prompt} />
                <p className="pq-review__line">
                  <span>{kid ? 'You said' : 'Your answer'}</span>
                  {String(e.response || '').trim() ? <MathText text={e.response} /> : <em>{e.result.missing ? 'Not answered' : 'Blank'}</em>}
                </p>
                {!right && answer && (
                  <p className="pq-review__line pq-review__line--answer">
                    <span>{e.exercise.type === 'theory' ? 'Key points' : 'Answer'}</span>
                    <MathText text={answer} />
                  </p>
                )}
                {e.exercise.explanation && <MathText as="p" className="pq-review__why" text={`💡 ${e.exercise.explanation}`} />}
              </div>
              <span className="pq-review__mark">{right ? <RedTick size={30} /> : <RedCross size={24} />}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function PracticeSession() {
  const { practiceId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { hasFeature } = useSubscription();
  const { trackEvent } = useAnalytics();

  const seededPractice = location.state?.practiceItem || null;
  const matchedSamplePractice = useMemo(() => findSamplePracticeById(practiceId), [practiceId]);
  const [practice, setPractice] = useState(seededPractice);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paywall, setPaywall] = useState(null); // { reason, allowance } when a plan or account is needed
  const [phase, setPhase] = useState('intro'); // intro | active | done
  const [at, setAt] = useState(0);
  const [furthest, setFurthest] = useState(0);
  const [answers, setAnswers] = useState({}); // question id -> { response, result, correct }
  const [summary, setSummary] = useState(null);
  const [remaining, setRemaining] = useState(0);
  const [answerReady, setAnswerReady] = useState(false);
  const [readingAloud, setReadingAloud] = useState(false);
  const [soundOn, setSoundOn] = useState(getUiSoundsEnabled);
  const [theme, setTheme] = useState(() => resolveThemePreference(getStoredThemePreference()));
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [cheer, setCheer] = useState(null);
  const [party, setParty] = useState(null);
  const celebrate = useCallback((mode, emojis) => setParty({ mode, emojis, key: Date.now() }), []);

  const startedAtRef = useRef(null);
  const submittingRef = useRef(false);
  const listenRef = useRef(null);
  const menuRef = useRef(null);
  const topRef = useRef(null);

  // The bottom bar's real height, so the stage centres in the space above it.
  const barWatch = useRef({ observer: null, root: null });
  const barRef = useCallback((bar) => {
    const watch = barWatch.current;
    watch.observer?.disconnect();
    watch.observer = null;
    if (!bar) { watch.root?.style.setProperty('--bar-space', '0px'); return; }
    watch.root = bar.closest('.lp');
    const update = () => watch.root?.style.setProperty('--bar-space', `${bar.offsetHeight}px`);
    update();
    if (typeof ResizeObserver !== 'undefined') {
      watch.observer = new ResizeObserver(update);
      watch.observer.observe(bar);
    }
  }, []);
  useEffect(() => () => barWatch.current.observer?.disconnect(), []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (event) => { if (!menuRef.current?.contains(event.target)) setMenuOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [menuOpen]);

  const title = practiceTitle(practice?.title);
  usePageTitle(practice ? title : 'Practice');

  const meta = practice?.metadata || {};
  const isPaper = String(practice?.type || practice?.subtype || '').toLowerCase() === 'past_question';
  const noun = isPaper ? 'paper' : 'quiz';
  const questions = useMemo(() => buildPracticeQuestions(practice || {}), [practice]);
  const total = questions.length;
  const timerSeconds = useMemo(() => (isPaper ? getPracticeTimerSeconds(practice || {}, questions) : 0), [isPaper, practice, questions]);
  const level = useMemo(() => (practice ? lessonLevel(practice) : 'jhs'), [practice]);
  const kid = level === 'kg' || level === 'primary';
  const classCode = String(meta.class_level_code || practice?.class_level_code || '').toUpperCase();
  // Quizzes carry the subject's slug, not its name: "social_studies" reads as "Social Studies".
  const slugName = String(meta.subject_slug || '').split(/[_-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  const subjectName = location.state?.subjectName || meta.subject_name || slugName;
  const year = (String(meta.sitting_date || meta.session_label || meta.source_label || practice?.title || '').match(/\b(19|20)\d{2}\b/) || [''])[0];
  const canAccess = !practice?.is_premium || hasFeature('premium_content');
  const previousBest = Number.isFinite(Number(location.state?.best?.best_score)) ? Number(location.state.best.best_score) : null;

  // Back to this subject's practice list when we know it, else to Practice.
  const backTarget = useMemo(() => {
    const fromState = getBackTarget(location.state || {});
    if (location.state?.coursePath || location.state?.fromCoursePath) return fromState;
    if (meta.subject_slug) return { to: `/practice/${encodeURIComponent(meta.subject_slug)}${classCode ? `?class=${encodeURIComponent(classCode)}` : ''}`, state: undefined };
    return fromState;
  }, [location.state, meta.subject_slug, classCode]);
  const backLabel = subjectName ? `Back to ${subjectName} practice` : 'Back to practice';
  const handleBack = useCallback(() => { stopSpeaking(); navigate(backTarget.to, { state: backTarget.state }); }, [backTarget, navigate]);
  const lessonsPath = meta.subject_slug ? `/learn/${encodeURIComponent(meta.subject_slug)}${classCode ? `?class=${encodeURIComponent(classCode)}` : ''}` : '/learn';

  // ---- load ----
  useEffect(() => {
    let isMounted = true;
    const loadPractice = async () => {
      if (seededPractice && String(seededPractice?.id || '') === String(practiceId || '')) {
        setPractice(seededPractice); setError(''); setLoading(false);
        return;
      }
      if (matchedSamplePractice) {
        setPractice(matchedSamplePractice); setError(''); setLoading(false);
        return;
      }
      try {
        setLoading(true);
        setError('');
        setPaywall(null);
        const response = await contentService.getContentById(practiceId);
        if (!isMounted) return;
        if (!response?.success || !response.content) throw new Error(response?.error || 'Practice item not found.');
        // A guest's first past paper is free; the next one asks for a free account.
        if (!user?.id && response.content.type === 'past_question') {
          if (!canGuestOpenPaper(practiceId)) { setPaywall({ reason: 'guest_paper' }); return; }
          markGuestPaperOpened(practiceId);
        }
        setPractice(response.content);
      } catch (loadError) {
        if (!isMounted) return;
        if (isContributionRequired(loadError)) {
          setPaywall({ reason: loadError.data.reason, allowance: loadError.data.allowance || null });
          return;
        }
        setError(loadError?.message || 'Failed to load this practice item.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadPractice();
    return () => { isMounted = false; };
  }, [matchedSamplePractice, practiceId, seededPractice, user?.id]);

  useEffect(() => { setRemaining(timerSeconds); }, [timerSeconds]);

  // ---- the steps the trail and the Bee follow: start, each question, score ----
  const steps = useMemo(() => [
    { kind: 'intro', id: 'intro' },
    ...questions.map((q, i) => ({ kind: 'check', id: q.id, number: i + 1, total, exercise: q.exercise })),
    { kind: 'finish', id: 'finish' },
  ], [questions, total]);
  const trailIndex = phase === 'intro' ? 0 : phase === 'done' ? total + 1 : at + 1;
  const step = steps[trailIndex] || null;
  const question = phase === 'active' ? questions[at] : null;
  const outcome = question ? answers[question.id] || null : null;
  const answeredCount = Object.keys(answers).length;
  const rightCount = Object.values(answers).filter((a) => a.correct).length;
  const allAnswered = total > 0 && answeredCount >= total;
  const streak = phase === 'active' ? runEndingAt(questions, answers, at) : 0;

  const buddy = useBeeBuddy({
    ready: Boolean(practice) && total > 0,
    step,
    index: trailIndex,
    total: steps.length,
    result: step?.kind === 'check' && answers[step.id] ? { tries: 1, done: true, correct: answers[step.id].correct } : null,
    level,
    name: String(user?.first_name || user?.full_name || '').trim().split(/\s+/)[0] || '',
    resumeAt: 0,
    soundOn,
    readingAloud,
    flow: 'practice',
  });

  // Let the floating Bee see the question on screen.
  const beeContext = useMemo(() => (practice ? {
    lessonTitle: title,
    subject: subjectName,
    classLevel: classCode,
    ...(question ? describeLessonStep({ kind: 'check', exercise: question.exercise, number: at + 1, total }) : {}),
  } : null), [practice, title, subjectName, classCode, question, at, total]);
  useBeePageContext(beeContext);

  const atRef = useRef(at);
  atRef.current = phase === 'active' ? at : -1;
  const extras = useFunExtras({
    contentId: practiceId,
    title,
    kind: noun,
    level,
    where: useCallback(() => (atRef.current >= 0 ? `Question ${atRef.current + 1}` : ''), []),
  });

  // ---- saving ----
  const persistCompletion = useCallback(async (result, evaluations) => {
    const metadata = buildPersistencePayload({ summary: result, timerDurationSeconds: timerSeconds, evaluations, practiceType: practice?.type || 'quiz' });
    if (!user?.id) {
      // Kept on this device; GuestProgressHost offers to save it to an account.
      recordGuestCompletion({ id: practiceId, kind: isPaper ? 'paper' : 'quiz', title: practice?.title, durationSeconds: result.durationSeconds, metadata });
      return;
    }
    await contentService.completeContent(practiceId, { duration_seconds: result.durationSeconds, metadata });
    window.dispatchEvent(new CustomEvent('learnda:learning-progress-updated', {
      detail: { practiceId, courseId: location.state?.course?.id || practice?.course?.id || null, completed: true, percentScore: result.percentScore },
    }));
  }, [isPaper, location.state?.course?.id, practice?.course?.id, practice?.title, practice?.type, practiceId, timerSeconds, user?.id]);

  // ---- finishing ----
  const finish = useCallback(async ({ timedOut = false } = {}) => {
    if (submittingRef.current || !total) return;
    submittingRef.current = true;
    stopSpeaking();
    setReadingAloud(false);
    const durationSeconds = startedAtRef.current ? Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000)) : 0;
    const evaluations = questions.map((q) => {
      const answer = answers[q.id];
      return {
        ...q,
        response: answer?.response ?? '',
        result: answer?.result ?? { correct: false, isReady: false, missing: true, expectedAnswer: q.exercise?.correctAnswer || '', explanation: q.exercise?.explanation || '' },
      };
    });
    const correctCount = evaluations.filter((e) => e.result.correct).length;
    const percentScore = Math.round((correctCount / evaluations.length) * 100);
    const result = {
      isReady: true,
      evaluations,
      correctCount,
      totalQuestions: evaluations.length,
      unansweredCount: evaluations.filter((e) => e.result.missing).length,
      percentScore,
      durationSeconds,
      passed: percentScore >= PRACTICE_PASS_PERCENT,
      timedOut,
      submittedAt: new Date().toISOString(),
      bestRun: bestRun(questions, answers),
      dateLabel: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(),
    };
    setSummary(result);
    setPhase('done');
    setFurthest(total + 1);
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
    playUiSound('lessonComplete');
    if (percentScore === 100) { celebrate('grand', ['🏆', '⭐', '🎉', '🐝']); window.setTimeout(() => playUiSound('lessonStreak'), 700); }
    else if (result.passed) celebrate('cannons', ['🎉', '⭐', '🐝']);
    else if (kid) celebrate('pop', ['🌟', '🐝']);

    try {
      await persistCompletion(result, evaluations);
    } catch {
      // Keep the result on screen even if saving fails.
    } finally {
      submittingRef.current = false;
    }
    trackEvent('practice_session_submitted', {
      practice_id: practiceId,
      practice_type: practice?.type || 'quiz',
      score_percent: result.percentScore,
      correct_count: result.correctCount,
      total_questions: result.totalQuestions,
      unanswered_count: result.unansweredCount,
      timed_out: timedOut,
      duration_seconds: result.durationSeconds,
    });
  }, [answers, celebrate, kid, persistCompletion, practice?.type, practiceId, questions, total, trackEvent]);

  // Papers only: the clock. At zero the paper hands itself in.
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (phase !== 'active' || !isPaper || !timerSeconds) return undefined;
    const tick = () => {
      if (!startedAtRef.current) return;
      const left = Math.max(0, timerSeconds - Math.round((Date.now() - startedAtRef.current) / 1000));
      setRemaining(left);
      if (left <= 0) finishRef.current({ timedOut: true });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [isPaper, phase, timerSeconds]);

  // ---- moving ----
  const goToQuestion = useCallback((next) => {
    stopSpeaking();
    setReadingAloud(false);
    setAt(next);
    setAnswerReady(false);
    setCheer(null);
    setFurthest((prev) => Math.max(prev, next + 1));
    topRef.current?.scrollIntoView({ block: 'start' });
    window.scrollTo({ top: 0 });
  }, []);

  const start = useCallback(() => {
    if (!canAccess || !total) return;
    playUiSound('lessonStart');
    setAnswers({});
    setSummary(null);
    setRemaining(timerSeconds);
    setFurthest(1);
    setPhase('active');
    goToQuestion(0);
    startedAtRef.current = Date.now();
    submittingRef.current = false;
    contentService.trackContentView(practiceId, {
      duration_seconds: 0,
      progress_percentage: 5,
      metadata: { practice_started_at: new Date().toISOString(), practice_type: practice?.type || 'quiz' },
    }).catch(() => {});
    trackEvent('practice_session_started', {
      practice_id: practiceId,
      practice_type: practice?.type || 'quiz',
      timer_duration_seconds: timerSeconds,
      total_questions: total,
    });
  }, [canAccess, goToQuestion, practice?.type, practiceId, timerSeconds, total, trackEvent]);

  const retry = useCallback(() => {
    stopSpeaking();
    setPhase('intro');
    setAnswers({});
    setSummary(null);
    setAt(0);
    setFurthest(0);
    setRemaining(timerSeconds);
    startedAtRef.current = null;
    submittingRef.current = false;
    window.scrollTo({ top: 0 });
    trackEvent('practice_session_restarted', { practice_id: practiceId, practice_type: practice?.type || 'quiz' });
  }, [practice?.type, practiceId, timerSeconds, trackEvent]);

  /** The next question still to answer after this one (wrapping round), or -1. */
  const nextOpen = useCallback((from) => {
    for (let k = 1; k <= total; k += 1) {
      const i = (from + k) % total;
      if (!answers[questions[i].id]) return i;
    }
    return -1;
  }, [answers, questions, total]);

  const advance = useCallback(() => {
    if (phase === 'intro') { start(); return; }
    if (phase !== 'active' || !outcome) return;
    if (allAnswered) { finish(); return; }
    playUiSound('lessonSwipeForward');
    // Straight on to the next question; after the last, back to any skipped.
    const next = at + 1 < total && !answers[questions[at + 1].id] ? at + 1 : nextOpen(at);
    if (next >= 0) goToQuestion(next);
  }, [allAnswered, answers, at, finish, goToQuestion, nextOpen, outcome, phase, questions, start, total]);

  const skip = () => {
    const next = nextOpen(at);
    if (next >= 0 && next !== at) { playUiSound('lessonSwipeForward'); goToQuestion(next); }
  };

  const back = () => {
    if (phase === 'active' && at > 0) { playUiSound('lessonSwipeBack'); goToQuestion(at - 1); return; }
    handleBack();
  };

  const onAnswer = (value) => {
    const next = { ...answers, [question.id]: value };
    setAnswers(next);
    if (value.correct) {
      const run = runEndingAt(questions, next, at);
      if (run === 3 || run === 5 || run === 8 || run === 12) { setCheer(run); playUiSound('lessonStreak'); celebrate('pop', ['🔥', '⭐']); }
    }
  };

  const canAdvance = phase === 'intro' ? canAccess && total > 0 : phase === 'active' && Boolean(outcome);
  useEffect(() => {
    const onKey = (event) => {
      if (event.target.closest?.('input, textarea, button, a, select, [contenteditable="true"]') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'Enter' && canAdvance) { event.preventDefault(); advance(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, canAdvance]);

  const toggleSound = () => { setUiSoundsEnabledLocal(!soundOn); setSoundOn(!soundOn); if (!soundOn) playUiSound('toggleOn'); };
  const toggleTheme = () => { const next = theme === 'dark' ? 'light' : 'dark'; saveThemePreference(next); setTheme(next); };

  // ---- render ----
  if (loading) {
    return (
      <div className="lp lp--loading" aria-busy="true">
          <div className="lp-stage"><LoadingBuddy label="Getting your practice ready" /><div className="lp-skeleton" /><div className="lp-skeleton lp-skeleton--short" /><div className="lp-skeleton" /></div>
      </div>
    );
  }

  if (paywall || error || !total) {
    return (
      <div className={`lp lp--${level}`}>
        <div className="lp-stage lp-page lp-missing pq-missing">
          {paywall ? (
            <ContributionWallPanel reason={paywall.reason} allowance={paywall.allowance} source="practice_session" />
          ) : (
            <>
              <Bee size={64} />
              <h1 className="lp-heading">{error ? 'We could not open this practice' : 'No questions here yet'}</h1>
              <p>{error ? 'Check your connection and try again.' : 'This practice is on its way. Try the lessons for now.'}</p>
            </>
          )}
          <button type="button" className="lp-btn lp-btn--go" onClick={handleBack}><FiArrowLeft aria-hidden="true" /> {backLabel}</button>
        </div>
      </div>
    );
  }

  const isEnd = phase === 'done';
  const playPhase = phase === 'intro' ? 'explore' : phase === 'active' ? 'try' : 'finish';
  const lowTime = isPaper && phase === 'active' && remaining <= 60;
  const stepLabel = (i) => (i === 0 ? 'Start' : i === total + 1 ? 'Your score' : `Question ${i}${answers[questions[i - 1].id] ? (answers[questions[i - 1].id].correct ? ' (right)' : ' (missed)') : ''}`);
  const primaryLabel = phase === 'intro'
    ? (kid ? "Let's go!" : `Start the ${noun}`)
    : outcome ? (allAnswered ? (kid ? 'See my score!' : 'See my score') : 'Next') : 'Check';
  const checking = phase === 'active' && !outcome;
  const settingButtons = (
    <>
      <SaveOfflineButton content={practice} id={practiceId} />
      <button type="button" className="lp-hud lp-hud--icon" aria-pressed={soundOn} aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'} title={soundOn ? 'Turn sound off' : 'Turn sound on'} onClick={toggleSound}>{soundOn ? <FiVolume2 aria-hidden="true" /> : <FiVolumeX aria-hidden="true" />}</button>
      <button type="button" className="lp-hud lp-hud--icon" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggleTheme}>{theme === 'dark' ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}</button>
    </>
  );

  return (
    <div className={`lp lp--${level} lp-phase--${playPhase} pq`} ref={topRef}>
      <header className="lp-top">
        <Link to="/learn" className="lp-brand" aria-label="Learnda home" title="Learnda home" onClick={() => stopSpeaking()}><img src={`${import.meta.env.BASE_URL}learnda-logo.webp`} width="64" height="64" alt="" /></Link>
        <div className="lp-top__middle">
          <div className="lp-top__tools">
            <div className="lp-top__context" role="group" aria-label="Subject and class">
              <Link to={backTarget.to} state={backTarget.state} className="lp-tag lp-tag--subject" onClick={() => stopSpeaking()}>{subjectName || 'Practice'}</Link>
              {classCode && <span className="lp-tag">{getClassLabel(classCode)}</span>}
              <span className="lp-tag">{isPaper ? `Paper${year ? ` ${year}` : ''}` : 'Quiz'}</span>
            </div>
            <span className="lp-top__spacer" />
            <div className="lp-top__score">
              {phase !== 'intro' && (
                <span className="lp-hud lp-hud--static pq-right" role="img" aria-label={`${rightCount} right so far`}>
                  <RedTick size={20} /><strong>{rightCount}</strong><span>right</span>
                </span>
              )}
              {streak >= 2 && <span className="lp-streak" title={`${streak} right in a row`}><Tally count={streak} /></span>}
              {isPaper && phase !== 'done' && (
                <span className={`lp-hud lp-hud--static pq-timer${lowTime ? ' is-low' : ''}`} role="timer" aria-label={`${clock(phase === 'active' ? remaining : timerSeconds)} left`}>
                  <FiClock aria-hidden="true" /><span>{clock(phase === 'active' ? remaining : timerSeconds)}</span>
                </span>
              )}
            </div>
            <div className="lp-top__toggles" role="group" aria-label="Sound and theme">{settingButtons}</div>
          </div>
          <ProgressTrail
            label="Practice progress"
            count={steps.length}
            index={trailIndex}
            furthest={phase === 'done' ? 0 : furthest}
            labelFor={stepLabel}
            locked={(i) => i === 0 || i === total + 1 || phase !== 'active'}
            onJump={(i) => { playUiSound(i - 1 < at ? 'lessonSwipeBack' : 'lessonSwipeForward'); goToQuestion(i - 1); }}
            bubble={buddy.bubble}
            onBee={buddy.poke}
            onBubbleClose={buddy.dismiss}
          />
        </div>
        <div className="lp-pop lp-menu" ref={menuRef}>
          <button type="button" className="lp-menu__button" aria-expanded={menuOpen} aria-haspopup="menu" aria-label="Practice menu" title="Practice menu" onClick={() => { playUiSound('click'); setMenuOpen((open) => !open); }}><FiMenu aria-hidden="true" /></button>
          {menuOpen && (
            <div className="lp-pop__panel lp-pop__panel--menu">
              <div className="lp-menu__toggles" role="group" aria-label="Sound and theme">
                <button type="button" role="switch" aria-checked={soundOn} className="lp-menu__setting" onClick={toggleSound}>
                  {soundOn ? <FiVolume2 aria-hidden="true" /> : <FiVolumeX aria-hidden="true" />}<span>Sound</span><span className="lp-switch" aria-hidden="true" />
                </button>
                <button type="button" role="switch" aria-checked={theme === 'dark'} className="lp-menu__setting" onClick={toggleTheme}>
                  {theme === 'dark' ? <FiMoon aria-hidden="true" /> : <FiSun aria-hidden="true" />}<span>Dark mode</span><span className="lp-switch" aria-hidden="true" />
                </button>
              </div>
              <div className="lp-menu__lesson">
                <button type="button" className="lp-menu__head" aria-expanded={detailsOpen} aria-controls="pq-details" onClick={() => setDetailsOpen((open) => !open)}>
                  <span>{isPaper ? 'Paper details' : 'Quiz details'}</span><FiChevronDown aria-hidden="true" />
                </button>
                {detailsOpen && (
                  <div className="lp-menu__details" id="pq-details">
                    <p className="lp-menu__eyebrow">{[subjectName, getClassLabel(classCode), isPaper ? 'Practice paper' : 'Topic quiz'].filter(Boolean).join(' · ')}</p>
                    <strong className="lp-menu__title">{title}</strong>
                    <span className="lp-menu__position">{phase === 'active' ? `Question ${at + 1} of ${total} · ${answeredCount} answered` : phase === 'done' ? 'Finished' : 'Get ready'}</span>
                  </div>
                )}
              </div>
              <div role="menu" aria-label="Practice menu">
                <FunMenuItems extras={extras} kind={noun} onPick={() => { setMenuOpen(false); stopSpeaking(); }} />
                {phase === 'active' && answeredCount > 0 && !allAnswered && (
                  <>
                    <p className="lp-menu__group" aria-hidden="true">Done for now?</p>
                    <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); finish(); }}><FiFlag aria-hidden="true" />Finish and see my score</button>
                  </>
                )}
                <hr className="lp-menu__rule" role="separator" />
                <Link role="menuitem" to={backTarget.to} state={backTarget.state} onClick={() => stopSpeaking()}><FiLogOut aria-hidden="true" />{backLabel}</Link>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="lp-stage" key={`${phase}-${phase === 'active' ? at : 0}`}>
        {phase === 'intro' && (
          <section className="lp-page lp-cover pq-cover">
            <p className="lp-cover__where">
              <span>{subjectName || 'Practice'}</span>
              {classCode && <span>{getClassLabel(classCode)}</span>}
              <span>{isPaper ? 'Practice paper' : 'Topic quiz'}</span>
            </p>
            <h1 className="lp-cover__title">{title}</h1>
            {practice.description && practiceTitle(practice.description) !== title && <p className="lp-cover__desc">{practice.description}</p>}
            <ul className="lp-cover__plan" aria-label={`What is in this ${noun}`}>
              <li><strong>{total}</strong><span>{total === 1 ? 'question' : 'questions'}</span></li>
              {isPaper
                ? <li><strong>{Math.max(1, Math.round(timerSeconds / 60))}</strong><span>minutes on the clock</span></li>
                : <li><strong>~{Math.max(2, Math.round(total * (kid ? 0.75 : 1)))}</strong><span>minutes</span></li>}
              <li><strong>{PRACTICE_PASS_PERCENT}%</strong><span>to pass</span></li>
            </ul>
            <ul className="pq-rules" aria-label="How it works">
              <li><span aria-hidden="true">👆</span>{kid ? 'One go at each question. Think first!' : 'One go at each question.'}</li>
              <li><span aria-hidden="true">💡</span>{kid ? 'Then I show you the right answer.' : 'See the right answer straight after.'}</li>
              <li><span aria-hidden="true">{isPaper ? '⏱️' : '🐢'}</span>{isPaper ? `The clock starts when you press Start. You have ${minutesLabel(timerSeconds)}.` : (kid ? 'No clock. Take your time.' : 'No clock. Work at your own pace.')}</li>
            </ul>
            {previousBest !== null && (
              <p className="lp-cover__note"><Bee size={26} /> {previousBest >= 100 ? 'You got 100% last time. Can you do it again?' : `Your best so far is ${previousBest}%. Can you beat it?`}</p>
            )}
            {!canAccess && (
              <UpgradePrompt requiredPlan="Serious Student" feature="premium practice sessions" onUpgrade={() => window.dispatchEvent(new CustomEvent('openUpgradeModal'))} />
            )}
          </section>
        )}

        {phase === 'active' && question && (
          <PracticeQuestion
            ref={listenRef}
            question={question}
            number={at + 1}
            total={total}
            outcome={outcome}
            onAnswer={onAnswer}
            onReady={setAnswerReady}
            onSpeakingChange={setReadingAloud}
            kid={kid}
          />
        )}

        {phase === 'done' && summary && (
          <section className="lp-page lp-finish pq-results">
            <Stamp label={stampFor(summary)} bottom={summary.dateLabel} />
            <h2 className="lp-finish__title">
              {summary.percentScore === 100 ? (kid ? 'Perfect score!' : 'Full marks!')
                : summary.passed ? (kid ? 'You passed!' : 'Passed!')
                  : summary.timedOut ? 'Time is up!'
                    : (kid ? 'Good effort!' : `${isPaper ? 'Paper' : 'Quiz'} done`)}
            </h2>
            <ScoreDial percent={summary.percentScore} passed={summary.passed} />
            {previousBest !== null && summary.percentScore > previousBest && (
              <p className="lp-finish__perfect"><span aria-hidden="true">🚀</span> New best! Up from {previousBest}%</p>
            )}
            <dl className="lp-finish__stats">
              <div><dt>Right</dt><dd><CountUp to={summary.correctCount} /><small>/{summary.totalQuestions}</small></dd></div>
              <div><dt>Time</dt><dd>{Math.max(1, Math.round(summary.durationSeconds / 60))}<small> min</small></dd></div>
              {summary.bestRun >= 3 && <div><dt>Best run</dt><dd>{summary.bestRun}<small> in a row</small></dd></div>}
              {summary.unansweredCount > 0 && <div><dt>Not answered</dt><dd>{summary.unansweredCount}</dd></div>}
            </dl>
            <p className="lp-finish__soft">
              {summary.passed
                ? (kid ? 'Brilliant work! Have a look at any you missed, then try another one.' : 'Well done. Look over the ones you missed so they stick.')
                : (kid ? `You need ${PRACTICE_PASS_PERCENT}% to pass. Look at the answers, then have another go!` : `${PRACTICE_PASS_PERCENT}% passes. Go through the answers below, then try again.`)}
            </p>
            <div className="pq-actions">
              <button type="button" className="lp-btn lp-btn--go" onClick={retry}>{kid ? 'Play again' : 'Try again'}</button>
              {!summary.passed && <Link className="lp-btn pq-btn--soft" to={lessonsPath}>{kid ? 'Read the lessons' : 'Review the lessons'}</Link>}
            </div>
            <AnswerReview summary={summary} kid={kid} />
            <FunCorner contentId={practiceId} engagement={practice.user_engagement} level={level} extras={extras} kind={noun} />
            <div className="lp-finish__links">
              <Link to={backTarget.to} state={backTarget.state}>{backLabel}</Link>
            </div>
          </section>
        )}
      </main>

      {extras.overlays}

      {party && <ConfettiOverlay key={party.key} active mode={party.mode} emojis={party.emojis} onDone={() => setParty(null)} />}

      {cheer && (
        <div className="lp-cheer" role="status" onAnimationEnd={() => setCheer(null)}>
          <Tally count={cheer} /> <span>{cheer} right in a row!</span>
        </div>
      )}

      {!isEnd && (
        <footer ref={barRef} className={`lp-bar${outcome ? ` lp-bar--${outcome.correct ? 'right' : 'missed'}` : ''}`}>
          <div className="lp-bar__inner">
            <button type="button" className="lp-icon lp-icon--back" aria-label={phase === 'active' && at > 0 ? 'Previous question' : backLabel} title={phase === 'active' && at > 0 ? 'Previous question' : backLabel} onClick={back}><FiArrowLeft aria-hidden="true" /></button>
            <div className="lp-bar__feedback">
              {outcome && <div className="lp-bar__verdict" key={question.id} role="status"><PracticeVerdict question={question} outcome={outcome} number={at + 1} kid={kid} /></div>}
            </div>
            <div className="lp-bar__end">
              {checking && canSpeak() && <button type="button" className={`lp-listen lp-bar__listen${readingAloud ? ' is-on' : ''}`} onClick={() => listenRef.current?.toggleSpeech()} aria-pressed={readingAloud} aria-label={readingAloud ? 'Stop reading aloud' : 'Read this question to me'}>{readingAloud ? <FiSquare aria-hidden="true" /> : <FiHeadphones aria-hidden="true" />}{readingAloud ? 'Stop' : 'Read to me'}</button>}
              {checking && isPaper && total > 1 && <button type="button" className="lp-linkish pq-skip" onClick={skip}>Skip</button>}
              <button
                type={checking ? 'submit' : 'button'}
                form={checking ? 'pq-form' : undefined}
                className={`lp-btn ${checking && !answerReady ? 'lp-btn--waiting' : 'lp-btn--go'}`}
                onClick={checking ? undefined : advance}
                disabled={checking ? !answerReady : !canAdvance}
              >
                {primaryLabel}
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
