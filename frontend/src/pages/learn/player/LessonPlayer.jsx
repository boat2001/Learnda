// Learnda's lesson player (route /learn/lesson/:lessonId).
//
// One step at a time, built to keep a learner going: reading comes in short
// parts they reveal themselves, every few parts there is a question with the
// verdict right in the action bar, stars and a run of right answers to chase,
// a word game for the key words, and the next lesson waiting at the end.
// Kindergarten gets play time instead (KgPages). Progress is saved as you go
// and resumes where you stopped; finishing records completion once, awards XP
// once, and puts the next lesson in front of the learner.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft, FiVolume2, FiVolumeX, FiHeadphones, FiSquare, FiMoon, FiSun, FiBookOpen, FiMenu, FiClipboard, FiLogOut, FiChevronDown } from 'react-icons/fi';
import { useAuth } from '../../../hooks/useAuth';
import { formatDisplayName } from '../../../utils/helpers';
import { useContent } from '../../../hooks/useContent';
import { useGamification } from '../../../hooks/useGamification';
import usePageTitle from '../../../hooks/usePageTitle';
import api from '../../../services/api';
import { offlineOwner } from '../../../services/offlineStore';
import { keepLesson, downloadAhead } from '../../../services/offlineAhead';
import { PlayerSkeleton } from '../../../components/common/Skeletons';
import { getClassLabel } from '../../../constants/education';
import { recordGuestCompletion } from '../../../utils/guestProgress';
import { recordLastActivity, ACTIVITY_TYPES } from '../../../utils/lastActivity';
import { getUiSoundsEnabled, playUiSound, setUiSoundsEnabledLocal } from '../../../utils/uiSounds';
import { buildLessonSteps, lessonLevel, LESSON_FLOW_VERSION } from './buildLessonSteps';
import { lessonSchedule } from '../lessonSchedule';
import { ProgressTrail, Star, Sticker, Tally } from './marks';
import useBeeBuddy from './useBeeBuddy';
import ConfettiOverlay from '../../../components/gamification/ConfettiOverlay';
import { CheckPage, FinishPage, IntroPage, ReadPage, RecapPage, Verdict, WordsPage } from './SchoolPages';
import VoicePicker from '../../../components/voice/VoicePicker';
import { ActivityPage, KgFinish, KgIntro } from './KgPages';
import { canSpeak, stopSpeaking } from './speech';
import { getStoredThemePreference, resolveThemePreference, saveThemePreference } from '../../../utils/theme';
import { describeLessonStep, useBeePageContext } from '../../../components/bee/beeContext';
import LessonPlan from './LessonPlan';
import PlayPage from './PlayPage';
import { FunCorner, FunMenuItems, useFunExtras } from './FunExtras';
import './LessonPlayer.css';
import './LessonLevels.css';

const SAVE_KEY = (id) => `learnda:lesson-player:${offlineOwner()}:${id}`;
const readSaved = (id) => { try { return JSON.parse(localStorage.getItem(SAVE_KEY(id)) || 'null'); } catch { return null; } };
const writeSaved = (id, value) => { try { localStorage.setItem(SAVE_KEY(id), JSON.stringify(value)); } catch { /* storage full or blocked */ } };
const clearSaved = (id) => { try { localStorage.removeItem(SAVE_KEY(id)); } catch { /* ignore */ } };

/** Longest run of checks answered right on the first try, and the run still going. */
function runs(steps, results, upTo) {
  let best = 0;
  let current = 0;
  steps.slice(0, upTo + 1).forEach((step) => {
    if (step.kind !== 'check' || !results[step.id]?.done) return;
    current = results[step.id].correct && results[step.id].tries === 1 ? current + 1 : 0;
    best = Math.max(best, current);
  });
  return { best, current };
}

function xpFor(level, summary) {
  if (level === 'kg') return 10;
  return 20 + summary.firstTry * 4 + (summary.checks - summary.firstTry - summary.missed) * 2 + summary.stars;
}

// Dev only: /learn/lesson/draft-<topic_id> plays a content draft straight from
// backend/content-drafts (served by the vite dev server), without a database.
// A preview saves nothing: no progress, engagement, XP or completion.
const loadDraftLesson = (lessonId) => fetch(`/__draft-lesson/${encodeURIComponent(lessonId.slice('draft-'.length))}`)
  .then((res) => (res.ok ? res.json() : null));

export default function LessonPlayer() {
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const content = useContent();
  const draftPreview = import.meta.env.DEV && String(lessonId || '').startsWith('draft-');
  const getContentById = draftPreview ? loadDraftLesson : content.getContentById;
  const { trackEngagement } = content;
  const { xp: totalXp } = useGamification();

  const [lesson, setLesson] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | missing | error
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState({});
  const [kgTicks, setKgTicks] = useState({}); // activity id -> step indexes ticked
  const [gathered, setGathered] = useState(() => new Set());
  const [summary, setSummary] = useState(null);
  const [siblings, setSiblings] = useState({ subjectName: '', lessons: [] });
  const [resumeAt, setResumeAt] = useState(0);
  const [cheer, setCheer] = useState(null);
  // Confetti: { mode, emojis, key }. A new key restarts it.
  const [party, setParty] = useState(null);
  const celebrate = useCallback((mode, emojis) => setParty({ mode, emojis, key: Date.now() }), []);
  const [shown, setShown] = useState({}); // read step id -> parts revealed
  const [pageDone, setPageDone] = useState(false); // word game / recap finished
  const [starPop, setStarPop] = useState(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false); // voices expand inside the lesson menu
  const [theme, setTheme] = useState(() => resolveThemePreference(getStoredThemePreference()));
  const [readingAloud, setReadingAloud] = useState(false);
  const readPageRef = useRef(null);
  const [soundOn, setSoundOn] = useState(getUiSoundsEnabled);
  const [furthest, setFurthest] = useState(0);
  const [answerReady, setAnswerReady] = useState(false);
  const startedAt = useRef(Date.now());
  const completedRef = useRef(false);
  const topRef = useRef(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [openPanel, setOpenPanel] = useState(null); // 'menu' | 'words' | 'stars' | null
  const menuRef = useRef(null);
  const wordsRef = useRef(null);
  const starsRef = useRef(null);
  // The bottom bar's real height (it grows on phones when answer feedback
  // shows), so the stage can centre its content in the space above it.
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
  const togglePanel = (name) => { playUiSound('click'); setOpenPanel((open) => (open === name ? null : name)); };

  useEffect(() => {
    if (!openPanel) return undefined;
    const holder = { menu: menuRef, words: wordsRef, stars: starsRef }[openPanel];
    const onDown = (event) => { if (!holder.current?.contains(event.target)) setOpenPanel(null); };
    const onKey = (event) => { if (event.key === 'Escape') setOpenPanel(null); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [openPanel]);

  usePageTitle(lesson?.title || 'Lesson');

  // ---- load ----
  useEffect(() => {
    let live = true;
    setStatus('loading');
    setSummary(null);
    completedRef.current = false;
    startedAt.current = Date.now();
    getContentById(lessonId)
      .then((data) => {
        if (!live) return;
        if (!data) { setStatus('missing'); return; }
        setLesson(data);
        const previous = readSaved(lessonId);
        // Old numeric positions referred to interleaved questions. Restart the
        // teaching flow rather than resuming on an unrelated question.
        const saved = previous?.flowVersion === LESSON_FLOW_VERSION ? previous : null;
        const total = buildLessonSteps(data).length;
        setFurthest(saved?.index > 0 && saved.index < total - 1 ? saved.index : 0);
        setShown({});
        setPlanOpen(false);
        if (saved && saved.index > 0 && saved.index < total - 1) {
          setIndex(0);
          setResumeAt(saved.index);
          setResults(saved.results || {});
          setKgTicks(saved.kgTicks || {});
        } else {
          setIndex(0); setResumeAt(0); setResults({}); setKgTicks({});
        }
        setGathered(new Set());
        setStatus('ready');
      })
      .catch(() => live && setStatus('error'));
    return () => { live = false; stopSpeaking(); };
  }, [getContentById, lessonId, user?.id]);

  const level = useMemo(() => (lesson ? lessonLevel(lesson) : 'jhs'), [lesson]);
  const steps = useMemo(() => (lesson ? buildLessonSteps(lesson) : []), [lesson]);
  const step = steps[index] || null;
  const meta = lesson?.metadata || {};
  const subjectSlug = meta.subject_slug || '';
  const classCode = String(meta.class_level_code || lesson?.class_level_code || '').toUpperCase();
  const terms = useMemo(() => steps.find((s) => s.kind === 'words')?.terms || (meta.key_terms || []), [steps, meta.key_terms]);
  const lessonInfo = useMemo(() => ({ subject: subjectSlug, subjectName: meta.subject_name || '', classCode, topicId: meta.k12_topic_id || '' }), [subjectSlug, meta.subject_name, classCode, meta.k12_topic_id]);
  const backTo = subjectSlug ? `/learn/${subjectSlug}${classCode ? `?class=${encodeURIComponent(classCode)}` : ''}` : '/learn';
  const completedBefore = Boolean(lesson?.user_engagement?.completed);

  // The progress-bar Bee: a companion that talks the learner through the lesson.
  const buddy = useBeeBuddy({
    ready: status === 'ready',
    step,
    index,
    total: steps.length,
    result: step?.kind === 'check' ? results[step.id] : null,
    level,
    name: formatDisplayName(user?.first_name || user?.full_name).split(/\s+/)[0],
    resumeAt,
    soundOn,
    readingAloud,
  });

  // Let the floating Bee see this lesson and the step on screen.
  const beeContext = useMemo(() => (lesson ? {
    lessonTitle: lesson.title,
    subject: siblings.subjectName || meta.subject_name || '',
    classLevel: classCode,
    ...describeLessonStep(step),
  } : null), [lesson, siblings.subjectName, meta.subject_name, classCode, step]);
  useBeePageContext(beeContext);

  // Ask Bee, spot a mistake, share: in the menu, and on the finish page.
  const stepRef = useRef(step);
  stepRef.current = step;
  const extras = useFunExtras({
    contentId: lessonId,
    title: lesson?.title || '',
    kind: 'lesson',
    level,
    where: useCallback(() => {
      const s = stepRef.current;
      if (!s) return '';
      if (s.kind === 'read') return `Page ${s.page}${s.heading ? `: ${s.heading}` : ''}`;
      if (s.kind === 'check') return `Question ${s.number}`;
      if (s.kind === 'play') return `Try it: ${s.title}`;
      if (s.kind === 'activity') return `Activity ${s.number}`;
      return '';
    }, []),
  });

  // ---- the other lessons in this subject, for "up next" ----
  useEffect(() => {
    if (!subjectSlug || !classCode) return undefined;
    let live = true;
    api.subjects.getLessons(subjectSlug, { classLevel: classCode })
      .then((res) => live && setSiblings({ subjectName: res?.data?.subject?.name || '', lessons: (res?.data?.lessons || []).filter((item) => lessonSchedule(item).term === lessonSchedule(lesson).term) }))
      .catch(() => {});
    return () => { live = false; };
  }, [subjectSlug, classCode, lesson]);

  const lessonNumber = lesson?.lesson_number || siblings.lessons.find((l) => l.id === lessonId)?.lesson_number || null;
  const nextLesson = useMemo(() => {
    if (!lessonNumber) return null;
    return [...siblings.lessons]
      .filter((l) => l.id !== lessonId && Number(l.lesson_number) > Number(lessonNumber))
      .sort((a, b) => a.lesson_number - b.lesson_number)[0] || null;
  }, [siblings.lessons, lessonId, lessonNumber]);

  // ---- offline, automatically ----
  // Keep this lesson on the device, and fetch the next few in the background so
  // the learner can carry on without a signal. No button: it just works.
  useEffect(() => {
    if (draftPreview || status !== 'ready' || !user) return;
    keepLesson(lessonId);
  }, [draftPreview, status, lessonId, user]);

  useEffect(() => {
    if (draftPreview || status !== 'ready' || !user || !lessonNumber || !siblings.lessons.length) return;
    const upcoming = [...siblings.lessons]
      .filter((l) => l.id !== lessonId && Number(l.lesson_number) > Number(lessonNumber))
      .sort((a, b) => a.lesson_number - b.lesson_number)
      .map((l) => l.id);
    downloadAhead(upcoming);
  }, [draftPreview, status, user, lessonId, lessonNumber, siblings.lessons]);

  // What the Home "continue" card shows about this lesson.
  const activityPlace = {
    subject: siblings.subjectName || meta.subject_name || '',
    strand: meta.strand || lesson?.strand || '',
    subStrand: meta.sub_strand || meta.substrand || lesson?.sub_strand || '',
  };

  // ---- save as you go ----
  useEffect(() => {
    if (draftPreview || status !== 'ready' || !step || step.kind === 'finish' || step.kind === 'kg-finish') return;
    if (index > 0) writeSaved(lessonId, { flowVersion: LESSON_FLOW_VERSION, index, results, kgTicks, percentage: Math.round(Math.max(index, furthest, resumeAt) / Math.max(1, steps.length - 1) * 100) });
    recordLastActivity({ userId: user?.id, classLevel: classCode, type: ACTIVITY_TYPES.LEARNING, path: `/learn/lesson/${lessonId}`, title: lesson.title, ...activityPlace, progress: Math.round(Math.max(index, furthest, resumeAt) / Math.max(1, steps.length - 1) * 100) });
  }, [status, index, results, kgTicks, lessonId, step, furthest, resumeAt, user?.id, classCode, activityPlace.subject, activityPlace.strand, activityPlace.subStrand]);

  useEffect(() => {
    if (draftPreview || status !== 'ready' || !user || index === 0 || !steps.length) return;
    const percent = Math.round((index / (steps.length - 1)) * 100);
    if (percent >= 100) return;
    trackEngagement(lessonId, 'progress', {
      progress_percentage: percent,
      duration_seconds: Math.round((Date.now() - startedAt.current) / 1000),
      metadata: { lesson_progress: true, player: 'lesson-player.v1', step: index },
    }).catch(() => {});
  }, [index]);

  // ---- finishing ----
  const finish = useCallback(async () => {
    const checks = steps.filter((s) => s.kind === 'check');
    const done = checks.map((s) => results[s.id]).filter(Boolean);
    const seconds = Math.round((Date.now() - startedAt.current) / 1000);
    const base = {
      checks: checks.length,
      answered: done.filter((r) => r.done).length,
      right: done.filter((r) => r.correct).length,
      firstTry: done.filter((r) => r.correct && r.tries === 1).length,
      missed: done.filter((r) => !r.correct).length,
      // Puzzle stars count too, though puzzles are not questions.
      stars: done.reduce((n, r) => n + (r.stars || 0), 0) + steps.filter((s) => s.kind === 'play').reduce((n, s) => n + (results[s.id]?.stars || 0), 0),
      bestRun: runs(steps, results, steps.length).best,
      minutes: Math.max(1, Math.round(seconds / 60)),
      // One entry per question, in order, for the answer row on the finish page.
      questions: checks.map((s, i) => ({ number: i + 1, done: Boolean(results[s.id]?.done), correct: Boolean(results[s.id]?.correct), tries: results[s.id]?.tries || 0 })),
      dateLabel: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(),
    };
    const xp = completedBefore ? 0 : xpFor(level, base);
    const result = { ...base, xp };
    setSummary(result);
    clearSaved(lessonId);
    // Lesson done: confetti cannons. Every answer right first time: the grand show.
    const perfect = base.checks > 0 && base.firstTry === base.checks;
    if (level === 'kg') celebrate('cannons', ['🌟', '🎈', '🐝', '🍭', '🧸']);
    else if (perfect) { celebrate('grand', ['🏆', '⭐', '🎉', '🐝']); window.setTimeout(() => playUiSound('lessonStreak'), 700); }
    else celebrate('cannons', ['🎉', '⭐', '🐝']);
    playUiSound('lessonComplete');
    if (draftPreview) return;
    recordLastActivity({ userId: user?.id, classLevel: classCode, type: ACTIVITY_TYPES.LEARNING, path: `/learn/lesson/${lessonId}`, title: lesson?.title, ...activityPlace, progress: 100 });
    if (completedRef.current) return;
    completedRef.current = true;

    if (!user) {
      recordGuestCompletion({ id: lessonId, kind: 'lesson', title: lesson?.title, durationSeconds: seconds, xp, metadata: { lesson_player: result } });
      return;
    }
    try {
      await trackEngagement(lessonId, 'complete', {
        duration: seconds,
        progress_percentage: 100,
        metadata: { completed: true, lesson_progress: true, player: 'lesson-player.v1', completion_summary: result },
      });
      // The completion and its stars are committed together by the server.
      window.dispatchEvent(new CustomEvent('learnda:learning-progress-updated', { detail: { lessonId, contentId: lessonId, progressPercentage: 100, completed: true } }));
    } catch {
      // Completion is best effort; the learner still sees their result.
    }
  }, [celebrate, completedBefore, draftPreview, lesson?.title, lessonId, level, results, steps, trackEngagement, user]);

  // ---- moving ----
  const goTo = useCallback((next) => {
    stopSpeaking();
    setReadingAloud(false);
    setPlanOpen(false);
    setIndex(next);
    setAnswerReady(false);
    setPageDone(false);
    setFurthest((prev) => Math.max(prev, next));
    setCheer(null);
    topRef.current?.scrollIntoView({ block: 'start' });
    window.scrollTo({ top: 0 });
    const target = steps[next];
    if (target && (target.kind === 'finish' || target.kind === 'kg-finish')) finish();
  }, [finish, steps]);

  // The word game and the recap must be finished to go on; a page already
  // passed can be left again without redoing it.
  const canAdvance = !step ? false
    : step.kind === 'check' || step.kind === 'play' ? Boolean(results[step.id]?.done)
      : step.kind === 'words' || step.kind === 'recap' ? pageDone || index < furthest
        : step.kind !== 'finish' && step.kind !== 'kg-finish';

  const partsOf = (s) => (s?.kind === 'read' ? (s.parts?.length || 1) : 0);
  // A page already passed opens fully; a new one starts with its first part.
  const shownOn = (i) => shown[steps[i]?.id] ?? (i < furthest ? partsOf(steps[i]) : 1);
  const morePartsHere = step?.kind === 'read' && shownOn(index) < partsOf(step);
  const revealMore = useCallback(() => {
    if (!step || step.kind !== 'read') return;
    playUiSound('click');
    setShown((prev) => ({ ...prev, [step.id]: Math.min(partsOf(step), (prev[step.id] ?? shownOn(index)) + 1) }));
  }, [step, index, shown, furthest]);

  const revealAll = useCallback(() => {
    if (!step || step.kind !== 'read') return;
    setShown((prev) => ({ ...prev, [step.id]: partsOf(step) }));
  }, [step]);

  const advance = useCallback(() => {
    if (!canAdvance) return;
    if (morePartsHere) { revealMore(); return; }
    if ((step.kind === 'intro' || step.kind === 'kg-intro') && resumeAt > 0) { playUiSound('lessonSwipeForward'); goTo(resumeAt); setResumeAt(0); return; }
    if (step.kind === 'intro' || step.kind === 'kg-intro') playUiSound('lessonStart');
    else if (step.kind === 'activity') { playUiSound('success'); celebrate('pop', ['🌟', '🎈', '🍭']); }
    else playUiSound('lessonSwipeForward');
    goTo(Math.min(index + 1, steps.length - 1));
  }, [canAdvance, celebrate, goTo, index, morePartsHere, resumeAt, revealMore, step, steps.length]);

  const back = () => { if (index > 0) { playUiSound('lessonSwipeBack'); goTo(index - 1); } };

  const restart = () => {
    clearSaved(lessonId);
    setResults({}); setKgTicks({}); setGathered(new Set()); setSummary(null); setResumeAt(0); setShown({});
    setFurthest(0);
    startedAt.current = Date.now();
    goTo(0);
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.target.closest?.('input, textarea, button, a, select, [contenteditable="true"]') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'Enter' && canAdvance && !planOpen && !openPanel) { event.preventDefault(); advance(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, canAdvance, planOpen, openPanel]);

  const onCheckResult = (id, value) => {
    setResults((prev) => ({ ...prev, [id]: value }));
    if (value.stars > 0) setStarPop({ n: value.stars, key: Date.now() });
    if (value.done && value.correct && value.tries === 1) {
      const { current } = runs(steps, { ...results, [id]: value }, index);
      if (current === 3 || current === 5 || current === 8) { setCheer(current); playUiSound('lessonStreak'); celebrate('pop', ['🔥', '⭐']); }
    }
  };

  // ---- render ----
  if (status === 'loading') {
    return (
      <div className="lp lp--loading" aria-busy="true"><PlayerSkeleton label="Opening your lesson" /></div>
    );
  }
  if (status !== 'ready' || !lesson || !step) {
    return (
      <div className="lp"><div className="lp-stage lp-page lp-missing">
        <h1 className="lp-heading">{status === 'error' ? 'We could not open this lesson' : 'Lesson not found'}</h1>
        <p>{status === 'error' ? 'Check your connection and try again.' : 'It may have moved. Pick it again from your subject.'}</p>
        <Link className="lp-btn lp-btn--go" to="/learn">Back to Learn</Link>
      </div></div>
    );
  }

  const kg = level === 'kg';
  const isEnd = step.kind === 'finish' || step.kind === 'kg-finish';
  const activities = steps.filter((s) => s.kind === 'activity');
  const stickers = activities.filter((a) => steps.indexOf(a) < index).length;
  const streak = runs(steps, results, index).current;
  const backLabel = `Back to ${siblings.subjectName || 'the subject'}`;
  const checkCount = steps.filter((s) => s.kind === 'check').length;
  const pageCount = steps.filter((s) => s.kind === 'read').length;
  const minutes = Math.max(kg ? 10 : 5, Number(lesson.duration_minutes) || 0);
  const earnedStars = Object.values(results).reduce((total, result) => total + (result.stars || 0), 0);
  // Stars count as points: they show on the points card as they are earned and
  // are paid into XP with the lesson (first completion only, like the rest).
  const countsStars = !completedBefore;
  const shownPoints = Number(totalXp || 0) + (countsStars && !summary ? earnedStars : 0);
  const doneChecks = Object.values(results).filter((r) => r.done);
  // Questions only (puzzles are not questions), for "2 of 3 right so far".
  const answeredChecks = steps.filter((s) => s.kind === 'check' && results[s.id]?.done).map((s) => results[s.id]);
  const checkTally = { answered: answeredChecks.length, right: answeredChecks.filter((r) => r.correct).length };
  const paidLater = summary ? 'Added' : 'Added when you finish';
  const starSources = !countsStars ? [] : kg ? [
    { label: 'Finishing the lesson', note: paidLater, stars: 10 },
  ] : [
    { label: 'Question and puzzle stars', note: '3 for right first time, 1 on the second go', stars: earnedStars },
    { label: 'Right-answer bonus', note: paidLater, stars: doneChecks.filter((r) => r.correct).reduce((n, r) => n + (r.tries === 1 ? 4 : 2), 0) },
    { label: 'Finishing the lesson', note: paidLater, stars: 20 },
  ];
  const phase = step.kind === 'check' || step.kind === 'play' ? 'try' : step.kind === 'words' || step.kind === 'recap' ? 'remember' : isEnd ? 'finish' : 'explore';
  const stepLabel = (item) => ({ intro: 'Start', read: item.heading || `Read ${item.page}`, check: `Question ${item.number}`, play: 'Try it', words: 'Key words', recap: 'Before you go', finish: 'Results', 'kg-intro': 'Getting ready', activity: item.activity?.heading || 'Activity', 'kg-finish': 'Finished' }[item.kind]);

  // Curriculum names arrive as "2. Sub-strand name"; split off the number for display.
  const numbered = (value) => { const m = String(value || '').trim().match(/^(\d+)[.)]\s*(.+)$/); return m ? { n: m[1], name: m[2] } : value ? { n: '', name: String(value).trim() } : null; };
  const strand = numbered(meta.strand || lesson.strand);
  const subStrand = numbered(meta.sub_strand || meta.substrand || lesson.sub_strand);
  const positionLabel = planOpen ? 'Lesson plan' : step.kind === 'read' ? `Read ${step.page} of ${step.pages}` : step.kind === 'check' ? `Try ${step.number} of ${step.total}` : step.kind === 'play' ? 'Try it yourself' : step.kind === 'activity' ? `Play ${step.number} of ${step.total}` : ({ intro: 'Get ready', 'kg-intro': 'Get ready', words: 'Key words', recap: 'Review', finish: 'Well done', 'kg-finish': 'Well done' }[step.kind] || 'Lesson');

  const result = step.kind === 'check' ? results[step.id] : null;
  const verdictTone = !result ? '' : !result.done ? 'retry' : result.correct ? 'right' : 'missed';
  const checking = step.kind === 'check' && !canAdvance;

  const primaryLabel = {
    intro: resumeAt > 0 ? 'Pick up where I stopped' : completedBefore ? 'Go again' : "Let's go",
    'kg-intro': resumeAt > 0 ? 'Carry on playing' : "Let's play",
    read: morePartsHere ? 'Continue' : steps[index + 1]?.kind === 'check' ? 'Try a question' : 'Next',
    check: result?.done ? 'Continue' : 'Check',
    play: results[step.id]?.done ? 'Continue' : 'Solve it to go on',
    words: canAdvance ? 'Next' : 'Name every word to go on',
    recap: canAdvance ? 'Finish the lesson' : 'Tick every one to finish',
    activity: step.kind === 'activity' && step.number === step.total ? 'We did it!' : 'Done! Next one',
  }[step.kind];

  const toggleSound = () => { setUiSoundsEnabledLocal(!soundOn); setSoundOn(!soundOn); if (!soundOn) playUiSound('toggleOn'); };
  const toggleTheme = () => { const next = theme === 'dark' ? 'light' : 'dark'; saveThemePreference(next); setTheme(next); };

  // Sound and theme sit in the header on desktop and inside the lesson menu on
  // tablets and phones (CSS shows one copy or the other).
  const settingButtons = (
    <>
      <button type="button" className="lp-hud lp-hud--icon" aria-pressed={soundOn} aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'} title={soundOn ? 'Turn sound off' : 'Turn sound on'} onClick={toggleSound}>{soundOn ? <FiVolume2 aria-hidden="true" /> : <FiVolumeX aria-hidden="true" />}</button>
      <button type="button" className="lp-hud lp-hud--icon" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggleTheme}>{theme === 'dark' ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}</button>
    </>
  );

  return (
    <div className={`lp lp--${level} lp-phase--${phase}`} ref={topRef}>
      <header className="lp-top">
        <Link to="/learn" className="lp-brand" aria-label="Learnda home" title="Learnda home" onClick={() => stopSpeaking()}><img src={`${import.meta.env.BASE_URL}learnda-logo.webp`} width="64" height="64" alt="" /></Link>
        <div className="lp-top__middle">
          <div className="lp-top__tools">
            <div className="lp-top__context" role="group" aria-label="Subject and class">
              <Link to={backTo} className="lp-tag lp-tag--subject" onClick={() => stopSpeaking()}>{siblings.subjectName || meta.subject_name || 'Lesson'}</Link>
              {classCode && <span className="lp-tag">{getClassLabel(classCode)}</span>}
              {lessonNumber && <span className="lp-tag">Lesson {lessonNumber}</span>}
            </div>
            <span className="lp-top__spacer" />
            <div className="lp-top__score">
              <div className="lp-pop" ref={starsRef}>
                <button type="button" className="lp-hud lp-total-points" aria-expanded={openPanel === 'stars'} aria-haspopup="dialog" title="Where your stars came from" aria-label={`${shownPoints.toLocaleString()} stars. See where they came from`} onClick={() => togglePanel('stars')}><Star size={20} /><strong>{shownPoints.toLocaleString()}</strong><span>stars</span>{starPop && countsStars && <span key={starPop.key} className="lp-purse__pop" aria-hidden="true" onAnimationEnd={() => setStarPop(null)}>+{starPop.n}</span>}</button>
                {openPanel === 'stars' && (
                  <div className="lp-pop__panel lp-pop__panel--stars" role="dialog" aria-label="Where your stars came from">
                    <p className="lp-pop__title">{shownPoints.toLocaleString()} stars</p>
                    <p className="lp-pop__note">From this lesson</p>
                    <ul className="lp-sources">
                      {starSources.map((src) => (
                        <li key={src.label}><span>{src.label}<small>{src.note}</small></span><strong>+{src.stars}</strong></li>
                      ))}
                    </ul>
                    <p className="lp-pop__note">{completedBefore ? 'You finished this lesson before, so going again adds no new stars.' : 'Your other lessons and practice add to your total too.'}</p>
                  </div>
                )}
              </div>
              {kg && <span className="lp-hud lp-hud--static lp-kg-stickers" role="img" aria-label={`${stickers} ${stickers === 1 ? 'sticker' : 'stickers'}`}><Sticker n={Math.max(0, stickers - 1)} size={20} earned={stickers > 0} /><strong>{stickers}</strong><span>{stickers === 1 ? 'sticker' : 'stickers'}</span></span>}
              {!kg && streak >= 2 && <span className="lp-streak" title={`${streak} right in a row`}><Tally count={streak} /></span>}
              {terms.length > 0 && (
                <div className="lp-pop" ref={wordsRef}>
                  <button type="button" className="lp-hud" aria-expanded={openPanel === 'words'} aria-haspopup="dialog" onClick={() => togglePanel('words')}><FiBookOpen aria-hidden="true" /><span>Key words</span><strong>{terms.length}</strong></button>
                  {openPanel === 'words' && (
                    <div className="lp-pop__panel lp-pop__panel--words" role="dialog" aria-label="Key words">
                      <p className="lp-pop__title">Key words</p>
                      <dl className="lp-wordlist">
                        {terms.map((t) => <div key={t.term}><dt>{t.term}</dt><dd>{t.meaning}</dd></div>)}
                      </dl>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="lp-top__toggles" role="group" aria-label="Sound and theme">{settingButtons}</div>
          </div>
          <ProgressTrail count={steps.length} index={index} furthest={furthest} labelFor={(i) => stepLabel(steps[i])} locked={(i) => steps[i].kind.includes('finish') && !summary} onJump={(i) => { playUiSound(i < index ? 'lessonSwipeBack' : 'lessonSwipeForward'); goTo(i); }} bubble={buddy.bubble} onBee={buddy.poke} onBubbleClose={buddy.dismiss} />
        </div>
        <div className="lp-pop lp-menu" ref={menuRef}>
          <button type="button" className="lp-menu__button" aria-expanded={openPanel === 'menu'} aria-haspopup="menu" aria-label="Lesson menu" title="Lesson menu" onClick={() => togglePanel('menu')}><FiMenu aria-hidden="true" /></button>
          {openPanel === 'menu' && (
            <div className="lp-pop__panel lp-pop__panel--menu">
              <div className="lp-menu__toggles" role="group" aria-label="Sound and theme">
                <button type="button" role="switch" aria-checked={soundOn} className="lp-menu__setting" onClick={toggleSound}>
                  {soundOn ? <FiVolume2 aria-hidden="true" /> : <FiVolumeX aria-hidden="true" />}<span>Sound</span><span className="lp-switch" aria-hidden="true" />
                </button>
                <button type="button" role="switch" aria-checked={theme === 'dark'} className="lp-menu__setting" onClick={toggleTheme}>
                  {theme === 'dark' ? <FiMoon aria-hidden="true" /> : <FiSun aria-hidden="true" />}<span>Dark mode</span><span className="lp-switch" aria-hidden="true" />
                </button>
              </div>
              {canSpeak() && (
                <div className="lp-menu__lesson">
                  <button type="button" className="lp-menu__head" aria-expanded={voiceOpen} aria-controls="lp-reading-voices" onClick={() => { stopSpeaking(); setVoiceOpen((open) => !open); }}>
                    <span><FiHeadphones aria-hidden="true" /> Reading voice</span><FiChevronDown aria-hidden="true" />
                  </button>
                  {voiceOpen && <div className="lp-menu__voices" id="lp-reading-voices"><VoicePicker compact /></div>}
                </div>
              )}
              <div className="lp-menu__lesson">
                <button type="button" className="lp-menu__head" aria-expanded={detailsOpen} aria-controls="lp-lesson-details" onClick={() => setDetailsOpen((open) => !open)}>
                  <span>Lesson details</span><FiChevronDown aria-hidden="true" />
                </button>
                {detailsOpen && (
                  <div className="lp-menu__details" id="lp-lesson-details">
                    <p className="lp-menu__eyebrow">{[siblings.subjectName || meta.subject_name, getClassLabel(classCode), lessonNumber && `Lesson ${lessonNumber}`].filter(Boolean).join(' · ')}</p>
                    <strong className="lp-menu__title">{lesson.title}</strong>
                    {(strand || subStrand) && (
                      <dl className="lp-menu__curriculum">
                        {strand && <div><dt>Strand</dt><dd>{strand.n && <span className="lp-menu__num">{strand.n}</span>}{strand.name}</dd></div>}
                        {subStrand && <div><dt>Sub-strand</dt><dd>{subStrand.n && <span className="lp-menu__num">{subStrand.n}</span>}{subStrand.name}</dd></div>}
                      </dl>
                    )}
                    <span className="lp-menu__position">Now: {positionLabel}</span>
                  </div>
                )}
              </div>
              <div role="menu" aria-label="Lesson menu">
                <FunMenuItems extras={extras} kind="lesson" onPick={() => { setOpenPanel(null); stopSpeaking(); }} />
                <p className="lp-menu__group" aria-hidden="true">For teachers and parents</p>
                <button type="button" role="menuitem" onClick={() => { setOpenPanel(null); stopSpeaking(); setVoiceOpen(false); setPlanOpen(true); }}><FiClipboard aria-hidden="true" />Lesson plan</button>
                <hr className="lp-menu__rule" role="separator" />
                <Link role="menuitem" to={backTo} onClick={() => stopSpeaking()}><FiLogOut aria-hidden="true" />{backLabel}</Link>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="lp-stage" key={planOpen ? 'plan' : `${step.kind}-${index}`}>
        {planOpen ? (
          <LessonPlan lesson={lesson} lessonNumber={lessonNumber} subjectName={siblings.subjectName || meta.subject_name} onClose={() => setPlanOpen(false)} />
        ) : (
          <>
            {step.kind === 'intro' && (
              <>
                <IntroPage lesson={lesson} learnerName={formatDisplayName(user?.first_name || user?.full_name).split(/\s+/)[0]} subjectName={siblings.subjectName} classLabel={getClassLabel(classCode)} lessonNumber={lessonNumber}
                  pageCount={pageCount} checkCount={checkCount} wordCount={terms.length} minutes={minutes}
                  resumeAt={resumeAt > 0 ? (steps.slice(0, resumeAt + 1).reverse().find((s) => s.kind === 'read')?.page || 1) : 0} completedBefore={completedBefore} />
                <button type="button" className="lp-linkish lp-plan-link" onClick={() => { stopSpeaking(); setPlanOpen(true); }}>Lesson plan for teachers and parents</button>
              </>
            )}
            {step.kind === 'read' && <ReadPage ref={readPageRef} onSpeakingChange={setReadingAloud} step={step} terms={terms} shown={shownOn(index)} onRevealMore={revealMore} onRevealAll={revealAll} speechLang={subjectSlug === 'ghanaian_language' ? 'twi' : null} lessonInfo={lessonInfo} />}
            {step.kind === 'check' && <CheckPage ref={readPageRef} onSpeakingChange={setReadingAloud} step={step} result={result} onReady={setAnswerReady} onResult={(v) => onCheckResult(step.id, v)} tally={checkTally} />}
            {step.kind === 'play' && <PlayPage step={step} result={results[step.id]} onResult={(v) => onCheckResult(step.id, v)} onCelebrate={() => celebrate('pop', ['⭐', '🎉', '🐝'])} />}
            {step.kind === 'words' && <WordsPage terms={step.terms} onComplete={() => setPageDone(true)} />}
            {step.kind === 'recap' && <RecapPage points={step.points} onComplete={() => setPageDone(true)} />}
            {step.kind === 'finish' && summary && (
              <FinishPage summary={summary} nextLesson={nextLesson} credits={step.credits}
                backTo={backTo} backLabel={backLabel} onRestart={restart}>
                <FunCorner contentId={lessonId} engagement={lesson.user_engagement} level={level} extras={extras} kind="lesson" />
              </FinishPage>
            )}
            {step.kind === 'kg-intro' && (
              <KgIntro lesson={lesson} step={step} gathered={gathered}
                onGather={(m) => setGathered((prev) => { const next = new Set(prev); if (next.has(m)) next.delete(m); else next.add(m); return next; })} />
            )}
            {step.kind === 'activity' && (
              <ActivityPage step={step} doneSteps={new Set(kgTicks[step.id] || [])}
                onToggleStep={(i) => setKgTicks((prev) => {
                  const set = new Set(prev[step.id] || []);
                  if (set.has(i)) set.delete(i); else set.add(i);
                  return { ...prev, [step.id]: [...set] };
                })} />
            )}
            {step.kind === 'kg-finish' && (
              <KgFinish stickers={activities.length} total={activities.length} words={step.words} homeConnection={step.homeConnection} homePictures={step.homePictures} credits={step.credits}
                backTo={backTo} backLabel={backLabel} onRestart={restart}>
                <FunCorner contentId={lessonId} engagement={lesson.user_engagement} level={level} extras={extras} kind="lesson" />
              </KgFinish>
            )}
          </>
        )}
      </main>

      {extras.overlays}

      {party && <ConfettiOverlay key={party.key} active mode={party.mode} emojis={party.emojis} onDone={() => setParty(null)} />}

      {cheer && (
        <div className="lp-cheer" role="status" onAnimationEnd={() => setCheer(null)}>
          <Tally count={cheer} /> <span>{cheer} right in a row!</span>
        </div>
      )}

      {!isEnd && !planOpen && (
        <footer ref={barRef} className={`lp-bar${verdictTone ? ` lp-bar--${verdictTone}` : ''}`}>
          <div className="lp-bar__inner">
            <button type="button" className="lp-icon lp-icon--back" aria-label={index > 0 ? 'Previous step' : backLabel} title={index > 0 ? 'Previous step' : backLabel} onClick={() => (index > 0 ? back() : navigate(backTo))}><FiArrowLeft aria-hidden="true" /></button>
            <div className="lp-bar__feedback">
              {verdictTone && <div className="lp-bar__verdict" key={`${step.id}-${result.tries}`} role="status"><Verdict step={step} result={result} showStars /></div>}
            </div>
            <div className="lp-bar__end">
              {(step.kind === 'read' || (step.kind === 'check' && !result?.done)) && canSpeak() && <button type="button" className={`lp-listen lp-bar__listen${readingAloud ? ' is-on' : ''}`} onClick={() => readPageRef.current?.toggleSpeech()} aria-pressed={readingAloud} aria-label={readingAloud ? 'Stop reading aloud' : step.kind === 'check' ? 'Read this question to me' : 'Read this page to me'}>{readingAloud ? <FiSquare aria-hidden="true" /> : <FiHeadphones aria-hidden="true" />}{readingAloud ? 'Stop' : 'Read to me'}</button>}
              <button
                type={checking ? 'submit' : 'button'}
                form={checking ? 'lp-check-form' : undefined}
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
      {isEnd && !planOpen && (
        <footer ref={barRef} className="lp-bar lp-bar--finish">
          <div className="lp-bar__inner">
            <div className="lp-bar__next-copy">
              <span>{nextLesson ? 'Up next' : 'Brilliant work!'}</span>
              <strong>{nextLesson?.title || 'You finished the last lesson here.'}</strong>
            </div>
            <button type="button" className="lp-btn lp-btn--go" onClick={() => { stopSpeaking(); navigate(nextLesson ? `/learn/lesson/${nextLesson.id}` : backTo); }}>
              {nextLesson ? `Continue to Lesson ${nextLesson.lesson_number || Number(lessonNumber || 0) + 1}` : 'Back to lessons'}
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
