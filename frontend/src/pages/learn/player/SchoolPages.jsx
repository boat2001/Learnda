// Pages of a school lesson (B1–SHS3). The flow and its state live in
// LessonPlayer; these only draw a step and report what the learner did.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import MathText from '../../../components/common/MathText';
import { evaluateExercise } from '../../../utils/lessonAssessment';
import { playUiSound } from '../../../utils/uiSounds';
import { starsForTries } from './buildLessonSteps';
import { canSpeak, speakLines, stopSpeaking } from './speech';
import { RedCross, RedTick, Stamp, Star } from './marks';

const PRAISE_FIRST = ['Well done!', 'Spot on.', 'Exactly right.', "You've got it.", 'Good thinking.', 'Correct!'];
const PRAISE_SECOND = ['Got there!', 'Yes, that one.', 'Second time right.', 'Now you have it.'];
const pick = (list, seed) => list[Math.abs(seed) % list.length];

let katexAutoRender;
const loadAutoRender = () => {
  katexAutoRender ||= import('katex/dist/contrib/auto-render').then((m) => m.default || m);
  return katexAutoRender;
};

/** Typesets $…$ maths inside a container once its HTML is in place. */
function useMath(ref, deps) {
  useEffect(() => {
    let live = true;
    loadAutoRender().then((render) => {
      if (live && ref.current) {
        render(ref.current, {
          delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }],
          throwOnError: false,
          ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code'],
        });
      }
    }).catch(() => {});
    return () => { live = false; };
  }, deps);
}

/**
 * Wraps the first mention of each key term on the page in a button, like a
 * word underlined in pencil. Tapping it shows the meaning on a sticky note.
 */
function markKeyTerms(root, terms) {
  if (!root || !terms.length) return;
  const sorted = [...terms].sort((a, b) => b.term.length - a.term.length);
  const used = new Set();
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

export function IntroPage({ lesson, subjectName, classLabel, lessonNumber, checkCount, minutes, resumeAt, completedBefore }) {
  return (
    <section className="lp-page lp-cover">
      <div className="lp-cover__label">
        <div><span>Subject</span><strong>{subjectName || 'Lesson'}</strong></div>
        <div><span>Class</span><strong>{classLabel}</strong></div>
        {lessonNumber ? <div><span>Lesson</span><strong>{lessonNumber}</strong></div> : null}
      </div>
      <h1 className="lp-cover__title">{lesson.title}</h1>
      {lesson.description && <p className="lp-cover__desc">{lesson.description}</p>}
      {lesson.objectives?.length > 0 && (
        <div className="lp-cover__goals">
          <h2>By the end you will</h2>
          <ul>{lesson.objectives.map((o, i) => <li key={i}><MathText text={o} /></li>)}</ul>
        </div>
      )}
      <p className="lp-cover__meta">
        About {minutes} min · {checkCount} quick {checkCount === 1 ? 'check' : 'checks'} along the way
        {completedBefore ? ' · You have done this one before' : ''}
      </p>
      {resumeAt > 0 && <p className="lp-cover__resume">You stopped on page {resumeAt}. We will take you back there.</p>}
    </section>
  );
}

// ---------- reading ----------

export function ReadPage({ step, terms, readAloud }) {
  const ref = useRef(null);
  const [note, setNote] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const meanings = useMemo(() => new Map(terms.map((t) => [t.term.toLowerCase(), t])), [terms]);

  useMath(ref, [step.id]);
  useEffect(() => {
    setNote(null);
    // Run after KaTeX so maths is left alone.
    const id = window.setTimeout(() => markKeyTerms(ref.current, terms), 60);
    return () => { window.clearTimeout(id); stopSpeaking(); setSpeaking(false); };
  }, [step.id, terms]);

  const onClick = (event) => {
    const button = event.target.closest('.lp-kw');
    if (!button) return;
    const found = meanings.get(button.dataset.term.toLowerCase());
    if (found) { setNote(found); playUiSound('click'); }
  };

  const toggleSpeech = () => {
    if (speaking) { stopSpeaking(); setSpeaking(false); return; }
    const lines = [step.heading, ...(ref.current?.innerText || '').split(/\n+/)].map((l) => l.trim()).filter(Boolean);
    setSpeaking(true);
    speakLines(lines, { rate: 0.92, onLine: (i) => { if (i < 0) setSpeaking(false); } });
  };

  return (
    <section className="lp-page lp-read">
      <p className="lp-kicker">Page {step.page} of {step.pages}</p>
      <h2 className="lp-heading"><span>{step.heading}</span></h2>
      {readAloud && canSpeak() && (
        <button type="button" className={`lp-listen${speaking ? ' is-on' : ''}`} onClick={toggleSpeech}>
          {speaking ? 'Stop reading' : 'Read it to me'}
        </button>
      )}
      {step.illustration?.image_url && (
        <figure className="lp-figure">
          <img src={step.illustration.image_url} alt={step.illustration.alt || ''} loading="lazy" />
          {step.illustration.caption && <figcaption>{step.illustration.caption}</figcaption>}
        </figure>
      )}
      {/* Lesson HTML comes from our own reviewed content pipeline. */}
      <div ref={ref} className="lp-prose" onClick={onClick} dangerouslySetInnerHTML={{ __html: step.html }} />
      {note && (
        <aside className="lp-note" role="note">
          <button type="button" className="lp-note__close" onClick={() => setNote(null)} aria-label="Close">×</button>
          <strong>{note.term}</strong>
          <span><MathText text={note.meaning} /></span>
        </aside>
      )}
      {terms.length > 0 && <p className="lp-hint">Tap an underlined word to see what it means.</p>}
    </section>
  );
}

// ---------- quick check ----------

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export function CheckPage({ step, result, onResult, level }) {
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

  useEffect(() => { setChoice(''); setTyped(''); }, [step.id]);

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
    <section className={`lp-page lp-check${done ? (result.correct ? ' is-correct' : ' is-missed') : ''}`}>
      <p className="lp-kicker lp-kicker--check">Quick check {step.number} of {step.total}</p>
      <h2 className="lp-question"><MathText text={exercise.prompt} /></h2>

      {exercise.type === 'short_answer' ? (
        <form className="lp-answer" onSubmit={(e) => { e.preventDefault(); check(); }}>
          <input
            key={`${step.id}-${tries}`}
            className={`lp-answer__input${shake ? ' lp-shake' : ''}`}
            value={done ? result.choice : typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Write your answer"
            disabled={done}
            autoComplete="off"
            aria-label="Your answer"
          />
        </form>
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
                onClick={() => { setChoice(option); playUiSound('quizOptionSelect'); }}
              >
                <span className="lp-option__letter">{LETTERS[i]}</span>
                <span className="lp-option__text"><MathText text={option} /></span>
                {state === 'is-right' && <RedTick size={34} className="lp-option__mark" />}
                {state === 'is-struck' && <span className="lp-option__mark"><RedCross size={26} /></span>}
              </button>
            );
          })}
        </div>
      )}

      {!done && (
        <div className="lp-check__actions">
          {tries > 0 && <p className="lp-feedback lp-feedback--retry">Not quite. Have another go.</p>}
          <button type="button" className="lp-btn lp-btn--ink" onClick={check} disabled={!String(response).trim()}>Check</button>
        </div>
      )}

      {done && (
        <div className={`lp-feedback-card${result.correct ? ' is-correct' : ''}`} role="status">
          {result.correct ? (
            <>
              <div className="lp-feedback-card__head">
                <RedTick size={44} />
                <strong>{result.tries === 1 ? pick(PRAISE_FIRST, step.number + exercise.prompt.length) : pick(PRAISE_SECOND, step.number)}</strong>
                {level === 'primary' && result.stars > 0 && (
                  <span className="lp-stars" aria-label={`${result.stars} stars`}>
                    {Array.from({ length: 3 }).map((_, i) => <Star key={i} filled={i < result.stars} />)}
                  </span>
                )}
              </div>
              {exercise.explanation && <p><MathText text={exercise.explanation} /></p>}
            </>
          ) : (
            <>
              <div className="lp-feedback-card__head"><strong>Here is the answer</strong></div>
              <p className="lp-feedback-card__answer"><MathText text={exercise.correctAnswer} /></p>
              {exercise.explanation && <p><MathText text={exercise.explanation} /></p>}
              <p className="lp-feedback-card__soft">That one is worth another look later.</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}

// ---------- key words ----------

export function WordsPage({ terms }) {
  const [flipped, setFlipped] = useState(() => new Set());
  const flip = (i) => {
    playUiSound('click');
    setFlipped((prev) => { const next = new Set(prev); if (next.has(i)) next.delete(i); else next.add(i); return next; });
  };
  return (
    <section className="lp-page lp-words">
      <p className="lp-kicker">Key words</p>
      <h2 className="lp-heading"><span>Can you say what each one means?</span></h2>
      <p className="lp-sub">Think of the meaning first, then tap the card to check.</p>
      <div className="lp-cards">
        {terms.map((t, i) => (
          <button key={t.term} type="button" className={`lp-card${flipped.has(i) ? ' is-flipped' : ''}`} onClick={() => flip(i)} aria-pressed={flipped.has(i)}>
            <span className="lp-card__face lp-card__front"><MathText text={t.term} /></span>
            <span className="lp-card__face lp-card__back"><MathText text={t.meaning} /></span>
          </button>
        ))}
      </div>
      <p className="lp-hint">{flipped.size} of {terms.length} turned over</p>
    </section>
  );
}

// ---------- recap ----------

export function RecapPage({ points }) {
  const [ticked, setTicked] = useState(() => new Set());
  return (
    <section className="lp-page lp-recap">
      <p className="lp-kicker">Remember</p>
      <h2 className="lp-heading"><span>Say each one out loud, then tick it</span></h2>
      <ul className="lp-recap__list">
        {points.map((point, i) => (
          <li key={i}>
            <button
              type="button"
              className={`lp-recap__item${ticked.has(i) ? ' is-ticked' : ''}`}
              onClick={() => { playUiSound('click'); setTicked((prev) => new Set(prev).add(i)); }}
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

export function FinishPage({ summary, level, nextLesson, onNext, backTo, backLabel, onRestart }) {
  const score = summary.checks ? summary.right / summary.checks : null;
  return (
    <section className="lp-page lp-finish">
      <Stamp label={stampFor(score)} bottom={summary.dateLabel} />
      <h2 className="lp-finish__title">Lesson done!</h2>
      <dl className="lp-finish__stats">
        {summary.checks > 0 && (
          <div><dt>Right first time</dt><dd>{summary.firstTry} / {summary.checks}</dd></div>
        )}
        {level === 'primary' && summary.checks > 0 ? (
          <div><dt>Stars</dt><dd>{summary.stars} <Star size={20} /></dd></div>
        ) : (
          summary.xp > 0 && <div><dt>XP</dt><dd>+{summary.xp}</dd></div>
        )}
        <div><dt>Time</dt><dd>{summary.minutes} min</dd></div>
        {summary.bestRun >= 3 && <div><dt>Best run</dt><dd>{summary.bestRun} in a row</dd></div>}
      </dl>
      {summary.missed > 0 && (
        <p className="lp-finish__soft">{summary.missed} {summary.missed === 1 ? 'question needs' : 'questions need'} another look. Try the lesson again any time.</p>
      )}

      {nextLesson ? (
        <div className="lp-next">
          <p className="lp-next__kicker">Up next · Lesson {nextLesson.lesson_number}</p>
          <h3>{nextLesson.title}</h3>
          {nextLesson.description && <p>{nextLesson.description}</p>}
          <button type="button" className="lp-btn lp-btn--go" onClick={onNext}>Start next lesson</button>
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
