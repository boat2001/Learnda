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
import { FiArrowLeft, FiVolume2, FiVolumeX, FiHeadphones, FiSquare, FiMoon, FiSun, FiAward } from 'react-icons/fi';
import { useAuth } from '../../../hooks/useAuth';
import { useContent } from '../../../hooks/useContent';
import { useGamification } from '../../../hooks/useGamification';
import usePageTitle from '../../../hooks/usePageTitle';
import api from '../../../services/api';
import { getClassLabel } from '../../../constants/education';
import { recordGuestCompletion } from '../../../utils/guestProgress';
import { recordLastActivity, ACTIVITY_TYPES } from '../../../utils/lastActivity';
import { getUiSoundsEnabled, playUiSound, setUiSoundsEnabledLocal } from '../../../utils/uiSounds';
import { buildLessonSteps, lessonLevel } from './buildLessonSteps';
import { lessonSchedule } from '../lessonSchedule';
import { ProgressTrail, Star, Sticker, Tally } from './marks';
import { CheckPage, FinishPage, IntroPage, ReadPage, RecapPage, Verdict, WordsPage } from './SchoolPages';
import { ActivityPage, KgFinish, KgIntro } from './KgPages';
import { canSpeak, stopSpeaking } from './speech';
import { getStoredThemePreference, resolveThemePreference, saveThemePreference } from '../../../utils/theme';
import { describeLessonStep, useBeePageContext } from '../../../components/bee/beeContext';
import LessonPlan from './LessonPlan';
import './LessonPlayer.css';

const SAVE_KEY = (id) => `learnda:lesson-player:${id}`;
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
  return 20 + summary.firstTry * 4 + (summary.checks - summary.firstTry - summary.missed) * 2;
}

export default function LessonPlayer() {
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { getContentById, trackEngagement } = useContent();
  const { addXp, xp: totalXp } = useGamification();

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
  const [shown, setShown] = useState({}); // read step id -> parts revealed
  const [pageDone, setPageDone] = useState(false); // word game / recap finished
  const [starPop, setStarPop] = useState(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [theme, setTheme] = useState(() => resolveThemePreference(getStoredThemePreference()));
  const [readingAloud, setReadingAloud] = useState(false);
  const readPageRef = useRef(null);
  const [soundOn, setSoundOn] = useState(getUiSoundsEnabled);
  const [furthest, setFurthest] = useState(0);
  const [answerReady, setAnswerReady] = useState(false);
  const startedAt = useRef(Date.now());
  const completedRef = useRef(false);
  const topRef = useRef(null);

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
        const saved = readSaved(lessonId);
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
  }, [getContentById, lessonId]);

  const level = useMemo(() => (lesson ? lessonLevel(lesson) : 'jhs'), [lesson]);
  const steps = useMemo(() => (lesson ? buildLessonSteps(lesson) : []), [lesson]);
  const step = steps[index] || null;
  const meta = lesson?.metadata || {};
  const subjectSlug = meta.subject_slug || '';
  const classCode = String(meta.class_level_code || lesson?.class_level_code || '').toUpperCase();
  const terms = useMemo(() => steps.find((s) => s.kind === 'words')?.terms || (meta.key_terms || []), [steps, meta.key_terms]);
  const backTo = subjectSlug ? `/learn/${subjectSlug}${classCode ? `?class=${encodeURIComponent(classCode)}` : ''}` : '/learn';
  const completedBefore = Boolean(lesson?.user_engagement?.completed);

  // Let the floating Bee see this lesson and the step on screen.
  const beeContext = useMemo(() => (lesson ? {
    lessonTitle: lesson.title,
    subject: siblings.subjectName || meta.subject_name || '',
    classLevel: classCode,
    ...describeLessonStep(step),
  } : null), [lesson, siblings.subjectName, meta.subject_name, classCode, step]);
  useBeePageContext(beeContext);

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

  // ---- save as you go ----
  useEffect(() => {
    if (status !== 'ready' || !step || step.kind === 'finish' || step.kind === 'kg-finish') return;
    if (index > 0) writeSaved(lessonId, { index, results, kgTicks, percentage: Math.round(Math.max(index, furthest, resumeAt) / Math.max(1, steps.length - 1) * 100) });
    recordLastActivity({ userId: user?.id, classLevel: classCode, type: ACTIVITY_TYPES.LEARNING, path: `/learn/lesson/${lessonId}`, title: lesson.title, progress: Math.round(Math.max(index, furthest, resumeAt) / Math.max(1, steps.length - 1) * 100) });
  }, [status, index, results, kgTicks, lessonId, step, furthest, resumeAt, user?.id, classCode]);

  useEffect(() => {
    if (status !== 'ready' || !user || index === 0 || !steps.length) return;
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
      right: done.filter((r) => r.correct).length,
      firstTry: done.filter((r) => r.correct && r.tries === 1).length,
      missed: done.filter((r) => !r.correct).length,
      stars: done.reduce((n, r) => n + (r.stars || 0), 0),
      bestRun: runs(steps, results, steps.length).best,
      minutes: Math.max(1, Math.round(seconds / 60)),
      dateLabel: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(),
    };
    const xp = completedBefore ? 0 : xpFor(level, base);
    const result = { ...base, xp };
    setSummary(result);
    clearSaved(lessonId);
    recordLastActivity({ userId: user?.id, classLevel: classCode, type: ACTIVITY_TYPES.LEARNING, path: `/learn/lesson/${lessonId}`, title: lesson?.title, progress: 100 });
    playUiSound('lessonComplete');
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
      // XP only the first time, so replaying a lesson is not a way to farm it.
      if (xp > 0) await addXp(xp, `lesson:${lessonId}`);
      window.dispatchEvent(new CustomEvent('learnda:learning-progress-updated', { detail: { lessonId, contentId: lessonId, progressPercentage: 100, completed: true } }));
    } catch {
      // Completion is best effort; the learner still sees their result.
    }
  }, [addXp, completedBefore, lesson?.title, lessonId, level, results, steps, trackEngagement, user]);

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

  const canAdvance = !step ? false
    : step.kind === 'check' ? Boolean(results[step.id]?.done)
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

  const advance = useCallback(() => {
    if (!canAdvance) return;
    if (morePartsHere) { revealMore(); return; }
    if ((step.kind === 'intro' || step.kind === 'kg-intro') && resumeAt > 0) { playUiSound('lessonSwipeForward'); goTo(resumeAt); setResumeAt(0); return; }
    if (step.kind === 'intro' || step.kind === 'kg-intro') playUiSound('lessonStart');
    else if (step.kind === 'activity') playUiSound('success');
    else playUiSound('lessonSwipeForward');
    goTo(Math.min(index + 1, steps.length - 1));
  }, [canAdvance, goTo, index, morePartsHere, resumeAt, revealMore, step, steps.length]);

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
      if (event.key === 'Enter' && canAdvance) { event.preventDefault(); advance(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, canAdvance]);

  const onCheckResult = (id, value) => {
    setResults((prev) => ({ ...prev, [id]: value }));
    if (value.stars > 0) setStarPop({ n: value.stars, key: Date.now() });
    if (value.done && value.correct && value.tries === 1) {
      const { current } = runs(steps, { ...results, [id]: value }, index);
      if (current === 3 || current === 5 || current === 8) { setCheer(current); playUiSound('lessonStreak'); }
    }
  };

  // ---- render ----
  if (status === 'loading') {
    return (
      <div className="lp lp--loading" aria-busy="true">
        <div className="lp-stage"><div className="lp-skeleton" /><div className="lp-skeleton lp-skeleton--short" /><div className="lp-skeleton" /></div>
      </div>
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
  const phase = step.kind === 'check' ? 'try' : step.kind === 'words' || step.kind === 'recap' ? 'remember' : isEnd ? 'finish' : 'explore';
  const stepLabel = (item) => ({ intro: 'Start', read: item.heading || `Read ${item.page}`, check: `Question ${item.number}`, words: 'Key words', recap: 'Before you go', finish: 'Results', 'kg-intro': 'Getting ready', activity: item.activity?.heading || 'Activity', 'kg-finish': 'Finished' }[item.kind]);

  const curriculumPath = [meta.strand || lesson.strand, meta.sub_strand || meta.substrand || lesson.sub_strand].filter(Boolean).join(' / ') || lesson.title;
  const positionLabel = planOpen ? 'Lesson plan' : step.kind === 'read' ? `Read ${step.page} of ${step.pages}` : step.kind === 'check' ? `Try ${step.number} of ${step.total}` : step.kind === 'activity' ? `Play ${step.number} of ${step.total}` : ({ intro: 'Get ready', 'kg-intro': 'Get ready', words: 'Key words', recap: 'Review', finish: 'Well done', 'kg-finish': 'Well done' }[step.kind] || 'Lesson');

  const result = step.kind === 'check' ? results[step.id] : null;
  const verdictTone = !result ? '' : !result.done ? 'retry' : result.correct ? 'right' : 'missed';
  const checking = step.kind === 'check' && !canAdvance;

  const primaryLabel = {
    intro: resumeAt > 0 ? 'Pick up where I stopped' : completedBefore ? 'Go again' : "Let's go",
    'kg-intro': resumeAt > 0 ? 'Carry on playing' : "Let's play",
    read: morePartsHere ? 'Continue' : steps[index + 1]?.kind === 'check' ? 'Try a question' : 'Next',
    check: result?.done ? 'Continue' : 'Check',
    words: pageDone ? 'Next' : 'Skip for now',
    recap: 'Finish the lesson',
    activity: step.kind === 'activity' && step.number === step.total ? 'We did it!' : 'Done! Next one',
  }[step.kind];

  return (
    <div className={`lp lp--${level} lp-phase--${phase}`} ref={topRef}>
      <header className="lp-top">
        <div className="lp-top__identity">
          <Link to="/learn" className="lp-brand" aria-label="Learnda home" onClick={() => stopSpeaking()}><img src={`${import.meta.env.BASE_URL}learnda-logo.webp`} width="40" height="40" alt="" /><span>Learnda</span></Link>
          <div className="lp-context">
            <Link to={backTo} className="lp-context__subject">{siblings.subjectName || meta.subject_name || 'Lesson'}<span>{getClassLabel(classCode)}</span></Link>
            <p className="lp-context__path" title={curriculumPath}>{curriculumPath}</p>
          </div>
          <span className="lp-total-points" title="Total learning points" aria-label={`${Number(totalXp || 0).toLocaleString()} total points`}><FiAward aria-hidden="true" /><strong>{Number(totalXp || 0).toLocaleString()}</strong><span>points</span></span>
          <div className="lp-settings" role="group" aria-label="Lesson settings">
            <button type="button" className="lp-icon" aria-pressed={soundOn} aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'} title={soundOn ? 'Turn sound off' : 'Turn sound on'} onClick={() => { setUiSoundsEnabledLocal(!soundOn); setSoundOn(!soundOn); if (!soundOn) playUiSound('toggleOn'); }}>{soundOn ? <FiVolume2 aria-hidden="true" /> : <FiVolumeX aria-hidden="true" />}</button>
            <button type="button" className="lp-icon" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => { const next = theme === 'dark' ? 'light' : 'dark'; saveThemePreference(next); setTheme(next); }}>{theme === 'dark' ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}</button>
          </div>
        </div>
        <div className="lp-top__journey">
          <button type="button" className="lp-icon lp-top__back" aria-label={planOpen ? 'Back to lesson' : index > 0 ? 'Previous step' : backLabel} title={planOpen ? 'Back to lesson' : index > 0 ? 'Previous step' : backLabel} onClick={() => planOpen ? setPlanOpen(false) : index > 0 ? back() : navigate(backTo)}><FiArrowLeft aria-hidden="true" /></button>
          <span className="lp-top__position">{positionLabel}</span>
          <ProgressTrail count={steps.length} index={index} furthest={furthest} labelFor={(i) => stepLabel(steps[i])} locked={(i) => steps[i].kind.includes('finish') && !summary} onJump={(i) => { playUiSound(i < index ? 'lessonSwipeBack' : 'lessonSwipeForward'); goTo(i); }} />
          {kg ? <span className="lp-purse lp-purse--kg" aria-label={`${stickers} stickers`}><Sticker n={Math.max(0, stickers - 1)} size={26} earned={stickers > 0} />{stickers}</span> : <span className="lp-purse" title="Stars earned in this lesson" aria-label={`${earnedStars} lesson stars`}><Star size={18} />{earnedStars}{starPop && <span key={starPop.key} className="lp-purse__pop" onAnimationEnd={() => setStarPop(null)}>+{starPop.n}</span>}</span>}
          {!kg && streak >= 2 && <span className="lp-streak" title={`${streak} right in a row`}><Tally count={streak} /></span>}
        </div>
      </header>

      <main className="lp-stage" key={planOpen ? 'plan' : `${step.kind}-${index}`}>
        {planOpen ? (
          <LessonPlan lesson={lesson} steps={steps} onClose={() => setPlanOpen(false)} />
        ) : (
          <>
            {step.kind === 'intro' && (
              <>
                <IntroPage lesson={lesson} subjectName={siblings.subjectName} classLabel={getClassLabel(classCode)} lessonNumber={lessonNumber}
                  pageCount={pageCount} checkCount={checkCount} wordCount={terms.length} minutes={minutes}
                  resumeAt={resumeAt > 0 ? (steps.slice(0, resumeAt + 1).reverse().find((s) => s.kind === 'read')?.page || 1) : 0} completedBefore={completedBefore} />
                <button type="button" className="lp-linkish lp-plan-link" onClick={() => { stopSpeaking(); setPlanOpen(true); }}>Lesson plan for teachers and parents</button>
              </>
            )}
            {step.kind === 'read' && <ReadPage ref={readPageRef} onSpeakingChange={setReadingAloud} step={step} terms={terms} shown={shownOn(index)} onRevealMore={revealMore} speechLang={subjectSlug === 'ghanaian_language' ? 'twi' : null} />}
            {step.kind === 'check' && <CheckPage step={step} result={result} onReady={setAnswerReady} onResult={(v) => onCheckResult(step.id, v)} />}
            {step.kind === 'words' && <WordsPage terms={step.terms} onComplete={() => setPageDone(true)} />}
            {step.kind === 'recap' && <RecapPage points={step.points} onComplete={() => setPageDone(true)} />}
            {step.kind === 'finish' && summary && (
              <FinishPage summary={summary} nextLesson={nextLesson} onNext={() => navigate(`/learn/lesson/${nextLesson.id}`)}
                backTo={backTo} backLabel={backLabel} onRestart={restart} />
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
              <KgFinish stickers={activities.length} total={activities.length} words={step.words} nextLesson={nextLesson}
                onNext={() => navigate(`/learn/lesson/${nextLesson.id}`)} backTo={backTo} backLabel={backLabel} onRestart={restart} />
            )}
          </>
        )}
      </main>

      {cheer && (
        <div className="lp-cheer" role="status" onAnimationEnd={() => setCheer(null)}>
          <Tally count={cheer} /> <span>{cheer} right in a row!</span>
        </div>
      )}

      {!isEnd && !planOpen && (
        <footer className={`lp-bar${verdictTone ? ` lp-bar--${verdictTone}` : ''}`}>
          <div className="lp-bar__inner">
            {verdictTone && <div className="lp-bar__verdict" key={`${step.id}-${result.tries}`} role="status"><Verdict step={step} result={result} showStars /></div>}
            <div className="lp-bar__actions">
              {step.kind === 'read' && canSpeak() ? <button type="button" className={`lp-listen lp-bar__listen${readingAloud ? ' is-on' : ''}`} onClick={() => readPageRef.current?.toggleSpeech()} aria-pressed={readingAloud} aria-label={readingAloud ? 'Stop reading aloud' : 'Listen to this reading'}>{readingAloud ? <FiSquare aria-hidden="true" /> : <FiHeadphones aria-hidden="true" />}{readingAloud ? 'Stop' : 'Listen'}</button> : <span className="lp-bar__hint">{getClassLabel(classCode)}{lessonNumber ? ` · Lesson ${lessonNumber}` : ''}</span>}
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
    </div>
  );
}
