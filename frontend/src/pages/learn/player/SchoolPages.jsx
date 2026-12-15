// Pages of a school lesson (B1–SHS3). The flow and its state live in
// LessonPlayer; these only draw a step and report what the learner did.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import LessonFigure, { useFigureFor } from '../../../components/figures/LessonFigure';
import PictureStack, { PictureCredits } from './PictureStack';
import { Link } from 'react-router-dom';
import MathText from '../../../components/common/MathText';
import { evaluateExercise } from '../../../utils/lessonAssessment';
import { playUiSound } from '../../../utils/uiSounds';
import { starsForTries } from './buildLessonSteps';
import { FiVolume2 } from 'react-icons/fi';
import { primeAudio, speak, speakLines, stopSpeaking } from './speech';
import { twiLessonItems } from '../../../utils/speechLanguage';
import { buildReadAlong, readingBlocks } from '../../../utils/readAlong';
import { bandForClass, lookUpWord, markBigWords, sentenceAround } from '../../../utils/bigWords';
import { Bee, RedCross, RedTick, Stamp, Star } from './marks';
import { praiseFor } from './praise';
import { centreNewPart } from './centreNewPart';

const pick = (list, seed) => list[Math.abs(seed) % list.length];

let katexAutoRender;
const loadAutoRender = () => {
  katexAutoRender ||= import('katex/contrib/auto-render').then((m) => m.default || m);
  return katexAutoRender;
};

const KATEX_OPTIONS = {
  delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }],
  throwOnError: false,
  ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code'],
};

/** Typesets $…$ maths inside a container, then runs `after` (also when KaTeX fails to load). */
function typeset(el, after) {
  if (!el) return () => {};
  let live = true;
  loadAutoRender()
    .then((render) => { if (live && el.isConnected) render(el, KATEX_OPTIONS); })
    .catch(() => {})
    .finally(() => { if (live && el.isConnected) after?.(); });
  return () => { live = false; };
}

/**
 * Wraps the first mention of each key term in a button. `used` is shared
 * across the parts of a page so a term is only marked where it first appears.
 */
function markKeyTerms(root, terms, used) {
  if (!root || !terms.length) return;
  const sorted = [...terms].sort((a, b) => b.term.length - a.term.length);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement.closest('.katex, code, .lp-kw, button') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const queue = [];
  while (walker.nextNode()) queue.push(walker.currentNode);
  while (queue.length) {
    const node = queue.shift();
    for (const { term } of sorted) {
      if (used.has(term)) continue;
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = new RegExp(`\\b${escaped}\\b`, 'i').exec(node.nodeValue);
      if (!match) continue;
      used.add(term);
      const word = node.splitText(match.index);
      const rest = word.splitText(match[0].length);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lp-kw';
      button.dataset.term = term;
      button.textContent = word.nodeValue;
      word.replaceWith(button);
      // Both sides may hold other terms. Each pass uses up a term, so this ends.
      queue.unshift(node, rest);
      break;
    }
  }
}

// ---------- cover ----------

export function IntroPage({ lesson, learnerName, subjectName, classLabel, lessonNumber, pageCount, checkCount, wordCount, minutes, resumeAt, completedBefore }) {
  const plan = [
    pageCount > 0 && { n: pageCount, label: pageCount === 1 ? 'short read' : 'short reads' },
    checkCount > 0 && { n: checkCount, label: checkCount === 1 ? 'question' : 'questions' },
    wordCount > 0 && { n: wordCount, label: wordCount === 1 ? 'key word' : 'key words' },
    { n: minutes, label: 'minutes' },
  ].filter(Boolean);
  return (
    <section className="lp-page lp-cover">
      <p className="lp-cover__where">
        <span>{subjectName || 'Lesson'}</span>
        {classLabel && <span>{classLabel}</span>}
        {lessonNumber ? <span>Lesson {lessonNumber}</span> : null}
      </p>
      <h1 className="lp-cover__title">{lesson.title}</h1>
      {lesson.description && <p className="lp-cover__desc">{lesson.description}</p>}
      <ul className="lp-cover__plan" aria-label="What is in this lesson">
        {plan.map((item) => <li key={item.label}><strong>{item.n}</strong><span>{item.label}</span></li>)}
      </ul>
      {lesson.objectives?.length > 0 && (
        <div className="lp-cover__goals">
          <h2>{learnerName ? `${learnerName}, by` : 'By'} the end of the lesson, you will be able to…</h2>
          <ul>{lesson.objectives.map((o, i) => <li key={i}><MathText text={o} /></li>)}</ul>
        </div>
      )}
      {resumeAt > 0 ? (
        <p className="lp-cover__note"><Bee size={26} /> Welcome back. You stopped on read {resumeAt}, so we'll pick up there.</p>
      ) : completedBefore ? (
        <p className="lp-cover__note"><Bee size={26} /> You've done this one before. A second go makes it stick.</p>
      ) : null}
    </section>
  );
}

// ---------- reading, one part at a time ----------

// bigWords: { band, used, skip } to mark hard words, or null (Twi lessons).
function Part({ html, terms, used, bigWords, onSettled }) {
  const ref = useRef(null);
  useEffect(() => typeset(ref.current, () => {
    markKeyTerms(ref.current, terms, used);
    if (bigWords) markBigWords(ref.current, bigWords);
    onSettled?.(ref.current);
  }), [html]);
  return <div ref={ref} className="lp-part" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** The card for a tapped word: a key term, or a big word being looked up. */
function WordNote({ note, onClose }) {
  const word = note.kind === 'term' ? note.term : note.word;
  const entry = note.entry;
  const say = () => speak(word, { rate: 0.75 });
  return (
    <aside className="lp-note" role="note" aria-live="polite">
      <button type="button" className="lp-note__close" onClick={onClose} aria-label="Close">×</button>
      <div className="lp-note__head">
        <strong><MathText text={word} /></strong>
        <button type="button" className="lp-note__say" onClick={say} aria-label={`Say ${word}`}><FiVolume2 aria-hidden="true" />Say it</button>
      </div>
      {note.kind === 'term' && <span><MathText text={note.meaning} /></span>}
      {note.kind === 'word' && note.status === 'loading' && <span className="lp-note__wait">Looking it up…</span>}
      {note.kind === 'word' && note.status === 'error' && <span className="lp-note__wait">{note.error}</span>}
      {note.kind === 'word' && entry && (
        <>
          {(entry.syllables || entry.word_class) && (
            <span className="lp-note__meta">
              {entry.syllables && <span className="lp-note__syll">{entry.syllables}</span>}
              {entry.word_class && <em className="lp-note__class">{entry.word_class}</em>}
            </span>
          )}
          <span>{entry.meaning}</span>
          {entry.example && <span className="lp-note__eg">“{entry.example}”</span>}
        </>
      )}
    </aside>
  );
}

// speechLang "twi": an Asante Twi lesson, read by the Twi voice (Khaya).
// lessonInfo: { subject, subjectName, classCode } for big-word meanings.
/**
 * A reading page's pictures: its drawing (an image, or else a code-drawn
 * figure) first, then any real photos, as one stack to swipe through.
 * Primary learners can tap a picture to hear its caption.
 */
function PagePictures({ step, lessonInfo }) {
  const concept = useFigureFor(lessonInfo.topicId, step.heading, step.illustration?.figure);
  const hasDrawing = Boolean(step.illustration?.image_url);
  const lead = !hasDrawing && concept ? <LessonFigure topicId={lessonInfo.topicId} heading={step.heading} explicit={concept} /> : null;
  return <PictureStack key={step.id} pictures={step.pictures} lead={lead} speakCaptions={/^B[1-6]$/.test(lessonInfo.classCode || '')} />;
}

export const ReadPage = forwardRef(function ReadPage({ step, terms, shown, onRevealMore, onRevealAll, speechLang = null, onSpeakingChange, lessonInfo = {} }, listenRef) {
  const [note, setNote] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const used = useMemo(() => new Set(), [step.id]);
  const proseRef = useRef(null);
  const headingRef = useRef(null);
  const alongRef = useRef(null);
  const runRef = useRef(0);
  const meanings = useMemo(() => new Map(terms.map((t) => [t.term.toLowerCase(), t])), [terms]);
  const lookupRef = useRef(0);
  // Big words are English-only, so Twi lessons do not mark them.
  const bigWords = useMemo(() => (speechLang === 'twi' ? null : {
    band: bandForClass(lessonInfo.classCode),
    used: new Set(),
    skip: new Set(terms.flatMap((t) => [t.term.toLowerCase(), ...t.term.toLowerCase().split(/\s+/)])),
  }), [step.id, speechLang, lessonInfo.classCode, terms]);
  const parts = step.parts?.length ? step.parts : [step.html];
  const visible = Math.min(shown, parts.length);
  const left = parts.length - visible;

  const endReadAlong = useCallback(() => { alongRef.current?.clear(); alongRef.current = null; }, []);
  useEffect(() => () => { runRef.current += 1; stopSpeaking(); endReadAlong(); setSpeaking(false); setNote(null); }, [step.id, endReadAlong]);

  const onClick = (event) => {
    const term = event.target.closest('.lp-kw');
    if (term) {
      const found = meanings.get(term.dataset.term.toLowerCase());
      if (found) { lookupRef.current += 1; setNote({ kind: 'term', ...found }); playUiSound('click'); }
      return;
    }
    const big = event.target.closest('.lp-bw');
    if (!big) return;
    playUiSound('click');
    const word = big.dataset.word;
    const ticket = ++lookupRef.current;
    setNote({ kind: 'word', word, status: 'loading' });
    lookUpWord({ word, sentence: sentenceAround(big), subject: lessonInfo.subject, subjectName: lessonInfo.subjectName, classCode: lessonInfo.classCode })
      .then((entry) => { if (ticket === lookupRef.current) setNote({ kind: 'word', word, status: 'ready', entry }); })
      .catch((error) => { if (ticket === lookupRef.current) setNote({ kind: 'word', word, status: 'error', error: error.message }); });
  };

  // "Read to me": open the whole reading, then read it aloud with each word
  // lighting up as it is spoken.
  const toggleSpeech = useCallback(async () => {
    if (speaking) { runRef.current += 1; stopSpeaking(); endReadAlong(); setSpeaking(false); return; }
    const run = ++runRef.current;
    primeAudio(); // phones allow the voice to start after the wait below
    setSpeaking(true);
    if (visible < parts.length) {
      onRevealAll?.();
      // Wait for the new parts to render and their maths to typeset.
      for (let waited = 0; waited < 1500; waited += 50) {
        await new Promise((r) => setTimeout(r, 50));
        if ((proseRef.current?.children.length || 0) >= parts.length) break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    if (run !== runRef.current) return;
    const done = (i) => { if (i < 0 && run === runRef.current) { setSpeaking(false); endReadAlong(); } };
    const along = buildReadAlong([headingRef.current, ...readingBlocks(proseRef.current)].filter(Boolean));
    alongRef.current = along;
    if (speechLang === 'twi') {
      // Twi lessons speak each language run separately; find each run on
      // screen so its words light up too.
      const items = twiLessonItems(proseRef.current, step.heading);
      const places = along.locate(items);
      speakLines(items, {
        rate: 0.92,
        onLine: done,
        onWord: (i, at) => { const place = places[i]; if (place && run === runRef.current) along.show(place.line, place.offset + at); },
      });
      return;
    }
    speakLines(along.lines, {
      rate: 0.92,
      onLine: done,
      onWord: (i, at) => { if (run === runRef.current) along.show(i, at); },
    });
  }, [speaking, speechLang, step.heading, visible, parts.length, onRevealAll, endReadAlong]);
  useImperativeHandle(listenRef, () => ({ toggleSpeech }), [toggleSpeech]);
  useEffect(() => { onSpeakingChange?.(speaking); }, [speaking, onSpeakingChange]);
  useEffect(() => () => onSpeakingChange?.(false), [onSpeakingChange]);

  // One more part revealed ("Tap to read on" or Continue): once it has
  // rendered, move it to the middle of the screen and slide the earlier
  // parts up. Not when "Read to me" opens the whole page at once.
  const sectionRef = useRef(null);
  const lastVisible = useRef(visible);
  const centreNext = useRef(false);
  if (visible !== lastVisible.current) {
    centreNext.current = visible === lastVisible.current + 1;
    lastVisible.current = visible;
  }
  const onSettled = (el) => {
    if (centreNext.current && el === proseRef.current?.lastElementChild) {
      centreNext.current = false;
      centreNewPart(el, sectionRef.current);
    }
  };

  return (
    <section ref={sectionRef} className={`lp-page lp-read${speaking ? ' is-reading-aloud' : ''}`}>
      <h2 ref={headingRef} className="lp-heading">{step.heading}</h2>
      <PagePictures step={step} lessonInfo={lessonInfo} />
      <div ref={proseRef} className="lp-prose" onClick={onClick}>
        {parts.slice(0, visible).map((html, i) => (
          <Part key={`${step.id}-${i}`} html={html} terms={terms} used={used} bigWords={bigWords} onSettled={onSettled} />
        ))}
      </div>
      {left > 0 && (
        <button type="button" className="lp-more" onClick={onRevealMore}>
          <span className="lp-more__dots" aria-hidden="true">{parts.map((_, i) => <i key={i} className={i < visible ? 'is-read' : ''} />)}</span>
          <span>Tap to read on</span>
        </button>
      )}
      {left === 0 && (used.size > 0 || bigWords?.used.size > 0) && <p className="lp-hint">Underlined words have a meaning behind them. Tap one to see what it means and hear it said.</p>}
      {note && <WordNote note={note} onClose={() => { lookupRef.current += 1; setNote(null); }} />}
    </section>
  );
});

// ---------- question ----------

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function ReadingContext({ context }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => (open ? typeset(ref.current) : undefined), [open, context.html]);
  return (
    <details className="lp-lookback" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Peek at the reading</summary>
      <div ref={ref}><h3>{context.heading}</h3><div className="lp-prose" dangerouslySetInnerHTML={{ __html: context.html }} /></div>
    </details>
  );
}

export const CheckPage = forwardRef(function CheckPage({ step, result, onResult, onReady, onSpeakingChange, tally = null }, listenRef) {
  const { exercise } = step;
  const [choice, setChoice] = useState('');
  const [typed, setTyped] = useState('');
  const [shake, setShake] = useState(0);
  const done = Boolean(result?.done);
  const tries = result?.tries || 0;
  const struck = result?.struck || [];
  const maxTries = exercise.type === 'true_false' ? 1 : 2;
  const options = exercise.type === 'true_false' ? (exercise.options.length ? exercise.options : ['True', 'False']) : exercise.options;
  const response = exercise.type === 'short_answer' ? typed : choice;

  useEffect(() => { onReady?.(!done && Boolean(String(response).trim())); }, [response, done, onReady]);
  useEffect(() => { setChoice(''); setTyped(''); }, [step.id]);

  const choose = (option) => {
    if (done || struck.includes(option)) return;
    setChoice(option);
    playUiSound('quizOptionSelect');
  };

  // 1–5 or A–E picks an answer.
  useEffect(() => {
    if (exercise.type === 'short_answer' || done) return undefined;
    const onKey = (event) => {
      if (event.target.closest?.('input, textarea') || event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key.toUpperCase();
      const at = /^[1-5]$/.test(key) ? Number(key) - 1 : LETTERS.indexOf(key);
      if (at >= 0 && options[at]) { event.preventDefault(); choose(options[at]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const check = () => {
    if (done || !String(response).trim()) return;
    const verdict = evaluateExercise(exercise, response);
    const nextTries = tries + 1;
    if (verdict.correct) {
      playUiSound('answerRight');
      onResult({ tries: nextTries, correct: true, done: true, stars: starsForTries(nextTries, true), choice: response, struck });
    } else if (nextTries >= maxTries) {
      playUiSound('answerMissed');
      onResult({ tries: nextTries, correct: false, done: true, stars: 0, choice: response, struck: [...struck, response] });
    } else {
      playUiSound('answerRetry');
      setShake((n) => n + 1);
      onResult({ tries: nextTries, correct: false, done: false, stars: 0, choice: response, struck: [...struck, response] });
      setChoice('');
    }
  };

  // "Read to me": the question, then each answer still in play, with every
  // word lit up as it is spoken (the same read-along as the reading pages).
  const formRef = useRef(null);
  const alongRef = useRef(null);
  const runRef = useRef(0);
  const [speaking, setSpeaking] = useState(false);
  const endReadAlong = useCallback(() => { alongRef.current?.clear(); alongRef.current = null; }, []);
  useEffect(() => () => { runRef.current += 1; stopSpeaking(); endReadAlong(); setSpeaking(false); }, [step.id, endReadAlong]);
  const toggleSpeech = useCallback(() => {
    if (speaking) { runRef.current += 1; stopSpeaking(); endReadAlong(); setSpeaking(false); return; }
    const form = formRef.current;
    if (!form) return;
    const run = ++runRef.current;
    primeAudio();
    setSpeaking(true);
    const blocks = [form.querySelector('.lp-question'), ...form.querySelectorAll('.lp-option:not(.is-struck)')].filter(Boolean);
    const along = buildReadAlong(blocks);
    alongRef.current = along;
    speakLines(along.lines, {
      rate: 0.92,
      onLine: (i) => { if (i < 0 && run === runRef.current) { setSpeaking(false); endReadAlong(); } },
      onWord: (i, at) => { if (run === runRef.current) along.show(i, at); },
    });
  }, [speaking, endReadAlong]);
  useImperativeHandle(listenRef, () => ({ toggleSpeech }), [toggleSpeech]);
  useEffect(() => { onSpeakingChange?.(speaking); }, [speaking, onSpeakingChange]);
  useEffect(() => () => onSpeakingChange?.(false), [onSpeakingChange]);

  const optionState = (option) => {
    if (done && option === exercise.correctAnswer) return 'is-right';
    if (struck.includes(option)) return 'is-struck';
    if (!done && option === choice) return 'is-chosen';
    return '';
  };

  return (
    <form id="lp-check-form" ref={formRef} onSubmit={(event) => { event.preventDefault(); check(); }} className={`lp-page lp-check${done ? (result.correct ? ' is-correct' : ' is-missed') : ''}${speaking ? ' is-reading-aloud' : ''}`}>
      <p className="lp-kicker">Question {step.number} of {step.total}{tally?.answered > 0 && <span className="lp-kicker__tally"> · {tally.right} of {tally.answered} right so far</span>}</p>
      <h2 className="lp-question"><MathText text={exercise.prompt} /></h2>

      {exercise.type === 'short_answer' ? (
        <input
          key={`${step.id}-${tries}`}
          className={`lp-answer${shake ? ' lp-shake' : ''}${done ? (result.correct ? ' is-right' : ' is-struck') : ''}`}
          value={done ? result.choice : typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Type your answer"
          disabled={done}
          autoComplete="off"
          aria-label="Your answer"
        />
      ) : (
        <div key={shake} className={`lp-options${shake ? ' lp-shake' : ''}${options.length === 2 ? ' lp-options--two' : ''}`} role="radiogroup" aria-label="Answers">
          {options.map((option, i) => {
            const state = optionState(option);
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={choice === option}
                className={`lp-option ${state}`}
                disabled={done || struck.includes(option)}
                onClick={() => choose(option)}
              >
                <span className="lp-option__key" aria-hidden="true" data-say={`Option ${options.length === 2 ? i + 1 : LETTERS[i]},`}>{options.length === 2 ? i + 1 : LETTERS[i]}</span>
                <span className="lp-option__text"><MathText text={option} /></span>
                {state === 'is-right' && <RedTick size={34} className="lp-option__mark" />}
                {state === 'is-struck' && <span className="lp-option__mark"><RedCross size={26} /></span>}
              </button>
            );
          })}
        </div>
      )}
      {step.context && <ReadingContext context={step.context} />}
    </form>
  );
});

const CHEER_EMOJI = ['🎉', '🌟', '🙌', '🥳', '🔥', '💪'];
const CONFETTI = 10;

/**
 * What the bottom bar says once a question is answered (or needs a second go).
 * The tick or cross stays on the answer itself; here a big emoji pops in
 * instead (with confetti when right), and the words sit beside it.
 */
export function Verdict({ step, result, showStars }) {
  const { exercise } = step;
  const tone = !result?.done ? 'retry' : result.correct ? 'right' : 'missed';
  const emoji = tone === 'right' ? pick(CHEER_EMOJI, step.number + exercise.prompt.length) : tone === 'retry' ? '🤔' : '💡';
  let title;
  let note = exercise.explanation;
  if (tone === 'retry') {
    title = 'Not quite. One more go!';
    note = exercise.type === 'short_answer' ? 'Check your working and type it again.' : 'The crossed-out answer is not it.';
  } else if (tone === 'right') {
    title = praiseFor(step, result.tries);
  } else {
    title = <>The answer is <MathText text={exercise.correctAnswer} /></>;
  }
  return (
    <div className={`lp-verdict lp-verdict--${tone}`}>
      <span className="lp-verdict__burst" aria-hidden="true">
        <span className="lp-verdict__emoji">{emoji}</span>
        {tone === 'right' && Array.from({ length: CONFETTI }, (_, i) => <i key={i} style={{ '--i': i }} />)}
      </span>
      <div className="lp-verdict__text">
        <strong>
          <span>{title}</span>
          {tone === 'right' && showStars && result.stars > 0 && <span className="lp-verdict__stars">+{result.stars} <Star size={18} /></span>}
        </strong>
        {note && <p><MathText text={note} /></p>}
      </div>
    </div>
  );
}

// ---------- key words: name it ----------

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A meaning is shown; the learner taps the word it belongs to. */
export function WordsPage({ terms, onComplete }) {
  const order = useMemo(() => shuffled(terms.map((_, i) => i)), [terms]);
  const chips = useMemo(() => shuffled(terms.map((_, i) => i)), [terms]);
  const [at, setAt] = useState(0);
  const [solved, setSolved] = useState(() => new Set());
  const [wrong, setWrong] = useState(() => new Set());
  const [firstTry, setFirstTry] = useState(0);
  const [justSolved, setJustSolved] = useState(null);
  // The chip that was just tapped wrongly; its × shows briefly, then goes.
  const [miss, setMiss] = useState(null);
  const missTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(missTimer.current), []);
  const finished = solved.size === terms.length;
  const target = order[at];

  useEffect(() => { if (finished) onComplete?.(); }, [finished]);

  const tap = (i) => {
    if (finished || solved.has(i) || justSolved !== null) return;
    if (i === target) {
      playUiSound('success');
      if (!wrong.size) setFirstTry((n) => n + 1);
      setJustSolved(i);
      window.setTimeout(() => {
        setSolved((prev) => new Set(prev).add(i));
        setWrong(new Set());
        setJustSolved(null);
        setAt((n) => n + 1);
      }, 650);
    } else {
      playUiSound('error');
      setWrong((prev) => new Set(prev).add(i));
      setMiss((prev) => ({ i, n: (prev?.n || 0) + 1 }));
      window.clearTimeout(missTimer.current);
      missTimer.current = window.setTimeout(() => setMiss(null), 1100);
    }
  };

  return (
    <section className="lp-page lp-words">
      <p className="lp-kicker">Key words · {Math.min(solved.size + 1, terms.length)} of {terms.length}</p>
      {!finished ? (
        <>
          <h2 className="lp-heading">Which word means…</h2>
          <blockquote className="lp-meaning" key={target}><MathText text={terms[target].meaning} /></blockquote>
        </>
      ) : (
        <>
          <h2 className="lp-heading">All {terms.length} words named</h2>
          <p className="lp-sub">{firstTry === terms.length ? 'Every one on the first tap. Brilliant.' : `${firstTry} on the first tap. The rest will come with practice.`}</p>
        </>
      )}
      <div className="lp-chips">
        {chips.map((i) => {
          const state = solved.has(i) ? 'is-solved' : justSolved === i ? 'is-hit' : wrong.has(i) ? 'is-wrong' : '';
          return (
            <button key={terms[i].term} type="button" className={`lp-chip ${state}`} onClick={() => tap(i)} disabled={solved.has(i)}>
              {(solved.has(i) || justSolved === i) && <RedTick size={22} />}
              {miss?.i === i && <span className="lp-chip__x" key={miss.n}><RedCross size={22} /></span>}
              <MathText text={terms[i].term} />
            </button>
          );
        })}
      </div>
      {finished && (
        <dl className="lp-glossary">
          {terms.map((t) => <div key={t.term}><dt><MathText text={t.term} /></dt><dd><MathText text={t.meaning} /></dd></div>)}
        </dl>
      )}
    </section>
  );
}

// ---------- recap ----------

export function RecapPage({ points, onComplete }) {
  const [ticked, setTicked] = useState(() => new Set());
  useEffect(() => { if (ticked.size === points.length) onComplete?.(); }, [ticked.size]);
  return (
    <section className="lp-page lp-recap">
      <p className="lp-kicker">Before you go</p>
      <h2 className="lp-heading">Say it to yourself, then tick it</h2>
      <ul className="lp-recap__list">
        {points.map((point, i) => (
          <li key={i}>
            <button
              type="button"
              className={`lp-recap__item${ticked.has(i) ? ' is-ticked' : ''}`}
              onClick={() => { playUiSound('click'); setTicked((prev) => { const next = new Set(prev); if (next.has(i)) next.delete(i); else next.add(i); return next; }); }}
              aria-pressed={ticked.has(i)}
            >
              <span className="lp-recap__box">{ticked.has(i) && <RedTick size={30} />}</span>
              <span><MathText text={point} /></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- finish ----------

function stampFor(score) {
  if (score === null) return 'WELL DONE';
  if (score >= 0.8) return 'VERY GOOD';
  if (score >= 0.5) return 'GOOD WORK';
  return 'WELL TRIED';
}

/** Counts up from 0 so the result lands rather than just appears. */
export function CountUp({ to }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!to) { setN(0); return undefined; }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 700);
      setN(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return n;
}

export function FinishPage({ summary, nextLesson, credits = [], backTo, backLabel, onRestart, children }) {
  const score = summary.checks ? summary.right / summary.checks : null;
  return (
    <section className="lp-page lp-finish">
      <Stamp label={stampFor(score)} bottom={summary.dateLabel} />
      <h2 className="lp-finish__title">Lesson done!</h2>
      {summary.checks > 0 && summary.firstTry === summary.checks && (
        <p className="lp-finish__perfect"><span aria-hidden="true">🏆</span> Perfect! Every answer right first time</p>
      )}
      <dl className="lp-finish__stats">
        {summary.checks > 0 && <div><dt>Answered</dt><dd><CountUp to={summary.answered ?? summary.checks} /><small>/{summary.checks}</small></dd></div>}
        {summary.checks > 0 && <div className="is-right"><dt>Right</dt><dd><CountUp to={summary.right} /></dd></div>}
        {summary.missed > 0 && <div className="is-wrong"><dt>Wrong</dt><dd><CountUp to={summary.missed} /></dd></div>}
        {/* Stars are Learnda's points: everything this lesson paid in, or the question stars on a repeat. */}
        {(summary.xp || summary.stars) > 0 && <div><dt>Stars</dt><dd>+<CountUp to={summary.xp || summary.stars} /> <Star size={22} /></dd></div>}
        <div><dt>Time</dt><dd>{summary.minutes}<small> min</small></dd></div>
        {summary.bestRun >= 3 && <div><dt>Best run</dt><dd>{summary.bestRun}<small> in a row</small></dd></div>}
      </dl>
      {summary.questions?.length > 0 && (
        <ol className="lp-finish__answers" aria-label="Your answers">
          {summary.questions.map((q) => (
            <li key={q.number} className={q.correct ? 'is-right' : q.done ? 'is-wrong' : 'is-skipped'}>
              <span className="lp-finish__qnum">Q{q.number}</span>
              {q.correct ? <RedTick size={22} /> : q.done ? <RedCross size={18} /> : <span aria-hidden="true">–</span>}
              <span className="lp-sr">{q.correct ? (q.tries === 1 ? 'right first time' : 'right on the second go') : q.done ? 'wrong' : 'not answered'}</span>
              {q.correct && q.tries > 1 && <small aria-hidden="true">2nd go</small>}
            </li>
          ))}
        </ol>
      )}
      {summary.missed > 0 && (
        <p className="lp-finish__soft">{summary.missed} {summary.missed === 1 ? 'question is' : 'questions are'} worth another look. Do the lesson again any time.</p>
      )}

      {!nextLesson && (
        <p className="lp-finish__soft">That was the last lesson here. Brilliant work.</p>
      )}
      {children}
      <PictureCredits credits={credits} />
      <div className="lp-finish__links">
        <Link to={backTo}>{backLabel}</Link>
        <button type="button" className="lp-linkish" onClick={onRestart}>Do it again</button>
      </div>
    </section>
  );
}
