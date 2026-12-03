// Learnda's lesson player (route /learn/lesson/:lessonId).
//
// One step at a time, styled like a Ghanaian exercise book: read a short
// page, try a quick check, get the teacher's red tick, and see the beads fill.
// Kindergarten gets play time instead (KgPages). Progress is saved as you go
// and resumes where you stopped; finishing records completion once, awards XP
// once, and puts the next lesson in front of the learner.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { useContent } from '../../../hooks/useContent';
import { useGamification } from '../../../hooks/useGamification';
import usePageTitle from '../../../hooks/usePageTitle';
import api from '../../../services/api';
import { getClassLabel } from '../../../constants/education';
import { recordGuestCompletion } from '../../../utils/guestProgress';
import { playUiSound } from '../../../utils/uiSounds';
import { buildLessonSteps, lessonLevel } from './buildLessonSteps';
import { BeadTrail, Sticker, Tally } from './marks';
import { CheckPage, FinishPage, IntroPage, ReadPage, RecapPage, WordsPage } from './SchoolPages';
import { ActivityPage, KgFinish, KgIntro } from './KgPages';
import { stopSpeaking } from './speech';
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
  const { addXp } = useGamification();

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

  // ---- the other lessons in this subject, for "up next" ----
  useEffect(() => {
    if (!subjectSlug || !classCode) return undefined;
    let live = true;
    api.subjects.getLessons(subjectSlug, { classLevel: classCode })
      .then((res) => live && setSiblings({ subjectName: res?.data?.subject?.name || '', lessons: res?.data?.lessons || [] }))
      .catch(() => {});
    return () => { live = false; };
  }, [subjectSlug, classCode]);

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
    if (index > 0) writeSaved(lessonId, { index, results, kgTicks });
  }, [status, index, results, kgTicks, lessonId, step]);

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
    setIndex(next);
    setCheer(null);
    topRef.current?.scrollIntoView({ block: 'start' });
    window.scrollTo({ top: 0 });
    const target = steps[next];
    if (target && (target.kind === 'finish' || target.kind === 'kg-finish')) finish();
  }, [finish, steps]);

  const canAdvance = !step ? false
    : step.kind === 'check' ? Boolean(results[step.id]?.done)
      : step.kind !== 'finish' && step.kind !== 'kg-finish';

  const advance = useCallback(() => {
    if (!canAdvance) return;
    if ((step.kind === 'intro' || step.kind === 'kg-intro') && resumeAt > 0) { playUiSound('lessonSwipeForward'); goTo(resumeAt); setResumeAt(0); return; }
    if (step.kind === 'activity') playUiSound('success');
    else playUiSound('lessonSwipeForward');
    goTo(Math.min(index + 1, steps.length - 1));
  }, [canAdvance, goTo, index, resumeAt, step, steps.length]);

  const back = () => { if (index > 0) { playUiSound('lessonSwipeBack'); goTo(index - 1); } };

  const restart = () => {
    clearSaved(lessonId);
    setResults({}); setKgTicks({}); setGathered(new Set()); setSummary(null); setResumeAt(0);
    startedAt.current = Date.now();
    goTo(0);
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.target.closest?.('input, textarea')) return;
      if (event.key === 'Enter' && canAdvance) { event.preventDefault(); advance(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, canAdvance]);

  const onCheckResult = (id, value) => {
    setResults((prev) => {
      const next = { ...prev, [id]: value };
      if (value.done && value.correct && value.tries === 1) {
        const { current } = runs(steps, next, index);
        if (current === 3 || current === 5 || current === 8) setCheer(current);
      }
      return next;
    });
  };

  // ---- render ----
  if (status === 'loading') {
    return <div className="lp lp--loading" aria-busy="true"><div className="lp-sheet"><div className="lp-skeleton" /><div className="lp-skeleton lp-skeleton--short" /></div></div>;
  }
  if (status !== 'ready' || !lesson || !step) {
    return (
      <div className="lp"><div className="lp-sheet lp-page lp-missing">
        <h1 className="lp-heading"><span>{status === 'error' ? 'We could not open this lesson' : 'Lesson not found'}</span></h1>
        <p>{status === 'error' ? 'Check your connection and try again.' : 'It may have moved. Pick it again from your subject.'}</p>
        <Link className="lp-btn lp-btn--ink" to="/learn">Back to Learn</Link>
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
  const minutes = Math.max(kg ? 10 : 5, Number(lesson.duration_minutes) || 0);

  const primaryLabel = {
    intro: resumeAt > 0 ? 'Carry on' : completedBefore ? 'Go through it again' : 'Open the lesson',
    'kg-intro': resumeAt > 0 ? 'Carry on playing' : "Let's play",
    read: 'Next',
    check: results[step.id]?.done ? 'Continue' : 'Answer to continue',
    words: 'Next',
    recap: 'Finish the lesson',
    activity: step.kind === 'activity' && step.number === step.total ? 'We did it!' : 'Done! Next one',
  }[step.kind];

  return (
    <div className={`lp lp--${level}`} ref={topRef}>
      <header className="lp-top">
        <Link to={backTo} className="lp-close" aria-label={backLabel} onClick={() => stopSpeaking()}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
        </Link>
        {kg ? (
          <div className="lp-stickers" aria-label={`${stickers} of ${activities.length} stickers`}>
            {activities.map((a, i) => <Sticker key={a.id} n={i} size={30} earned={i < stickers} />)}
          </div>
        ) : (
          <BeadTrail steps={steps} index={index} results={results} />
        )}
        {!kg && streak >= 2 && <Tally count={streak} />}
      </header>

      <main className={`lp-sheet${step.kind === 'read' ? ' lp-sheet--ruled' : ''}`} key={`${step.kind}-${index}`}>
        {step.kind === 'intro' && (
          <IntroPage lesson={lesson} subjectName={siblings.subjectName} classLabel={getClassLabel(classCode)} lessonNumber={lessonNumber}
            checkCount={checkCount} minutes={minutes} resumeAt={resumeAt > 0 ? (steps.slice(0, resumeAt + 1).reverse().find((s) => s.kind === 'read')?.page || 1) : 0} completedBefore={completedBefore} />
        )}
        {step.kind === 'read' && <ReadPage step={step} terms={terms} readAloud={level === 'primary'} />}
        {step.kind === 'check' && <CheckPage step={step} level={level} result={results[step.id]} onResult={(v) => onCheckResult(step.id, v)} />}
        {step.kind === 'words' && <WordsPage terms={step.terms} />}
        {step.kind === 'recap' && <RecapPage points={step.points} />}
        {step.kind === 'finish' && summary && (
          <FinishPage summary={summary} level={level} nextLesson={nextLesson} onNext={() => navigate(`/learn/lesson/${nextLesson.id}`)}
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
      </main>

      {cheer && (
        <div className="lp-cheer" role="status" onAnimationEnd={() => setCheer(null)}>
          <Tally count={cheer} /> {cheer} right in a row!
        </div>
      )}

      {!isEnd && (
        <footer className="lp-bar">
          <div className="lp-bar__inner">
            {index > 0 ? (
              <button type="button" className="lp-btn lp-btn--ghost" onClick={back}>Back</button>
            ) : <span />}
            <button type="button" className={`lp-btn ${step.kind === 'check' && !canAdvance ? 'lp-btn--waiting' : 'lp-btn--go'}`} onClick={advance} disabled={!canAdvance}>
              {primaryLabel}
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
