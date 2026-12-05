// Pages of a school lesson (B1–SHS3). The flow and its state live in
// LessonPlayer; these only draw a step and report what the learner did.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import MathText from '../../../components/common/MathText';
import { evaluateExercise } from '../../../utils/lessonAssessment';
import { playUiSound } from '../../../utils/uiSounds';
import { starsForTries } from './buildLessonSteps';
import { speakLines, stopSpeaking } from './speech';
import { twiLessonItems } from '../../../utils/speechLanguage';
import { Bee, RedCross, RedTick, Stamp, Star } from './marks';

const PRAISE_FIRST = ['Well done!', 'Spot on.', 'Exactly right.', "You've got it.", 'Good thinking.', 'Correct!', 'Sharp!', 'Ayekoo!'];
const PRAISE_SECOND = ['Got there!', 'Yes, that one.', 'Second time right.', 'Now you have it.'];
const pick = (list, seed) => list[Math.abs(seed) % list.length];

let katexAutoRender;
const loadAutoRender = () => {
  katexAutoRender ||= import('katex/dist/contrib/auto-render.js').then((m) => m.default || m);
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

export function IntroPage({ lesson, subjectName, classLabel, lessonNumber, pageCount, checkCount, wordCount, minutes, resumeAt, completedBefore }) {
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
          <h2>By the end, you can</h2>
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

function Part({ html, terms, used, onSettled }) {
  const ref = useRef(null);
  useEffect(() => typeset(ref.current, () => { markKeyTerms(ref.current, terms, used); onSettled?.(ref.current); }), [html]);
  return <div ref={ref} className="lp-part" dangerouslySetInnerHTML={{ __html: html }} />;
}

// speechLang "twi": an Asante Twi lesson, read by the Twi voice (Khaya).
export const ReadPage = forwardRef(function ReadPage({ step, terms, shown, onRevealMore, speechLang = null, onSpeakingChange }, listenRef) {
  const [note, setNote] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const used = useMemo(() => new Set(), [step.id]);
  const proseRef = useRef(null);
  const meanings = useMemo(() => new Map(terms.map((t) => [t.term.toLowerCase(), t])), [terms]);
  const parts = step.parts?.length ? step.parts : [step.html];
  const visible = Math.min(shown, parts.length);
  const left = parts.length - visible;

  useEffect(() => () => { stopSpeaking(); setSpeaking(false); setNote(null); }, [step.id]);

  const onClick = (event) => {
    const button = event.target.closest('.lp-kw');
    if (!button) return;
    const found = meanings.get(button.dataset.term.toLowerCase());
    if (found) { setNote(found); playUiSound('click'); }
  };

  const toggleSpeech = useCallback(() => {
    if (speaking) { stopSpeaking(); setSpeaking(false); return; }
    const lines = speechLang === 'twi'
      ? twiLessonItems(proseRef.current, step.heading)
      : [step.heading, ...(proseRef.current?.innerText || '').split(/\n+/)].map((l) => l.trim()).filter(Boolean);
    setSpeaking(true);
    speakLines(lines, { rate: 0.92, onLine: (i) => { if (i < 0) setSpeaking(false); } });
  }, [speaking, speechLang, step.heading]);
  useImperativeHandle(listenRef, () => ({ toggleSpeech }), [toggleSpeech]);
  useEffect(() => { onSpeakingChange?.(speaking); }, [speaking, onSpeakingChange]);
  useEffect(() => () => onSpeakingChange?.(false), [onSpeakingChange]);

  // Bring a newly revealed part into view without jumping past it.
  const onSettled = (el) => {
    if (visible > 1 && el === proseRef.current?.lastElementChild) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  return (
    <section className="lp-page lp-read">
      <h2 className="lp-heading">{step.heading}</h2>
      {step.illustration?.image_url && (
        <figure className="lp-figure">
          <img src={step.illustration.image_url} alt={step.illustration.alt || ''} loading="lazy" />
          {step.illustration.caption && <figcaption>{step.illustration.caption}</figcaption>}
        </figure>
      )}
      <div ref={proseRef} className="lp-prose" onClick={onClick}>
        {parts.slice(0, visible).map((html, i) => (
          <Part key={`${step.id}-${i}`} html={html} terms={terms} used={used} onSettled={onSettled} />
        ))}
      </div>
      {left > 0 && (
        <button type="button" className="lp-more" onClick={onRevealMore}>
          <span className="lp-more__dots" aria-hidden="true">{parts.map((_, i) => <i key={i} className={i < visible ? 'is-read' : ''} />)}</span>
          <span>Tap to read on</span>
        </button>
      )}
      {left === 0 && terms.length > 0 && used.size > 0 && <p className="lp-hint">Dotted words have a meaning behind them. Tap one.</p>}
      {note && (
        <aside className="lp-note" role="note">
          <button type="button" className="lp-note__close" onClick={() => setNote(null)} aria-label="Close">×</button>
          <strong>{note.term}</strong>
          <span><MathText text={note.meaning} /></span>
        </aside>
      )}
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

export function CheckPage({ step, result, onResult, onReady }) {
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
      playUiSound('success');
      onResult({ tries: nextTries, correct: true, done: true, stars: starsForTries(nextTries, true), choice: response, struck });
    } else if (nextTries >= maxTries) {
      playUiSound('error');
      onResult({ tries: nextTries, correct: false, done: true, stars: 0, choice: response, struck: [...struck, response] });
    } else {
      playUiSound('error');
      setShake((n) => n + 1);
      onResult({ tries: nextTries, correct: false, done: false, stars: 0, choice: response, struck: [...struck, response] });
      setChoice('');
    }
  };

  const optionState = (option) => {
    if (done && option === exercise.correctAnswer) return 'is-right';
    if (struck.includes(option)) return 'is-struck';
    if (!done && option === choice) return 'is-chosen';
    return '';
  };

  return (
    <form id="lp-check-form" onSubmit={(event) => { event.preventDefault(); check(); }} className={`lp-page lp-check${done ? (result.correct ? ' is-correct' : ' is-missed') : ''}`}>
      <p className="lp-kicker">Question {step.number} of {step.total}</p>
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
                <span className="lp-option__key" aria-hidden="true">{options.length === 2 ? i + 1 : LETTERS[i]}</span>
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
}

/** What the bottom bar says once a question is answered (or needs a second go). */
export function Verdict({ step, result, showStars }) {
  const { exercise } = step;
  if (!result?.done) {
    const hint = exercise.type === 'short_answer' ? 'Check your working and type it again.' : 'The crossed-out answer is not it.';
    return <div className="lp-verdict"><RedCross size={30} /><div><strong>Not quite. One more go.</strong><p>{hint}</p></div></div>;
  }
  if (result.correct) {
    return (
      <div className="lp-verdict">
        <RedTick size={42} />
        <div>
          <strong>
            {result.tries === 1 ? pick(PRAISE_FIRST, step.number + exercise.prompt.length) : pick(PRAISE_SECOND, step.number)}
            {showStars && result.stars > 0 && <span className="lp-verdict__stars">+{result.stars} <Star size={18} /></span>}
          </strong>
          {exercise.explanation && <p><MathText text={exercise.explanation} /></p>}
        </div>
      </div>
    );
  }
  return (
    <div className="lp-verdict">
      <div>
        <strong>The answer is <MathText text={exercise.correctAnswer} /></strong>
        {exercise.explanation && <p><MathText text={exercise.explanation} /></p>}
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
      <h2 className="lp-heading">Say each one out loud, then tick it</h2>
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
function CountUp({ to }) {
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

export function FinishPage({ summary, nextLesson, onNext, backTo, backLabel, onRestart }) {
  const score = summary.checks ? summary.right / summary.checks : null;
  return (
    <section className="lp-page lp-finish">
      <Stamp label={stampFor(score)} bottom={summary.dateLabel} />
      <h2 className="lp-finish__title">Lesson done!</h2>
      <dl className="lp-finish__stats">
        {summary.checks > 0 && <div><dt>First try</dt><dd><CountUp to={summary.firstTry} /><small>/{summary.checks}</small></dd></div>}
        {summary.stars > 0 && <div><dt>Stars</dt><dd><CountUp to={summary.stars} /> <Star size={22} /></dd></div>}
        {summary.xp > 0 && <div><dt>XP</dt><dd>+<CountUp to={summary.xp} /></dd></div>}
        <div><dt>Time</dt><dd>{summary.minutes}<small> min</small></dd></div>
        {summary.bestRun >= 3 && <div><dt>Best run</dt><dd>{summary.bestRun}<small> in a row</small></dd></div>}
      </dl>
      {summary.missed > 0 && (
        <p className="lp-finish__soft">{summary.missed} {summary.missed === 1 ? 'question is' : 'questions are'} worth another look. Do the lesson again any time.</p>
      )}

      {nextLesson ? (
        <div className="lp-next">
          <p className="lp-next__kicker">Up next · Lesson {nextLesson.lesson_number}</p>
          <h3>{nextLesson.title}</h3>
          {nextLesson.description && <p>{nextLesson.description}</p>}
          <button type="button" className="lp-btn lp-btn--go" onClick={onNext}>Keep going</button>
        </div>
      ) : (
        <p className="lp-finish__soft">That was the last lesson here. Brilliant work.</p>
      )}
      <div className="lp-finish__links">
        <Link to={backTo}>{backLabel}</Link>
        <button type="button" className="lp-linkish" onClick={onRestart}>Do it again</button>
      </div>
    </section>
  );
}
