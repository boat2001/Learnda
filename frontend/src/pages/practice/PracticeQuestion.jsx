// One practice question in the lesson player's look. One go only: the learner
// picks or types, presses Check, and sees the right answer straight away.
// Handles multiple choice, true/false, fill-in and written (theory) answers.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import MathText from '../../components/common/MathText';
import { evaluateExercise } from '../../utils/lessonAssessment';
import { playUiSound } from '../../utils/uiSounds';
import { primeAudio, speakLines, stopSpeaking } from '../learn/player/speech';
import { buildReadAlong } from '../../utils/readAlong';
import { RedCross, RedTick } from '../learn/player/marks';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const same = (a, b) => String(a ?? '').replace(/\s+/g, ' ').trim().toLowerCase() === String(b ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

export const isTyped = (type) => type === 'fill_in' || type === 'theory' || type === 'short_answer';

export const optionsFor = (exercise) => (
  exercise.type === 'true_false' && !exercise.options?.length ? ['True', 'False'] : exercise.options || []
);

const PracticeQuestion = forwardRef(function PracticeQuestion({ question, number, total, outcome, onAnswer, onReady, onSpeakingChange, kid }, listenRef) {
  const { exercise } = question;
  const typed = isTyped(exercise.type);
  const options = typed ? [] : optionsFor(exercise);
  const [choice, setChoice] = useState('');
  const [text, setText] = useState('');
  const done = Boolean(outcome);
  const response = typed ? text : choice;

  useEffect(() => { setChoice(''); setText(''); }, [question.id]);
  useEffect(() => { onReady?.(!done && Boolean(response.trim())); }, [response, done, onReady]);

  const choose = (option) => {
    if (done) return;
    setChoice(option);
    playUiSound('quizOptionSelect');
  };

  // 1–6 or A–F picks an answer.
  useEffect(() => {
    if (typed || done) return undefined;
    const onKey = (event) => {
      if (event.target.closest?.('input, textarea') || event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key.toUpperCase();
      const at = /^[1-6]$/.test(key) ? Number(key) - 1 : LETTERS.indexOf(key);
      if (at >= 0 && options[at]) { event.preventDefault(); choose(options[at]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const check = () => {
    if (done || !response.trim()) return;
    const result = evaluateExercise(exercise, response);
    playUiSound(result.correct ? 'answerRight' : 'answerMissed');
    onAnswer({ response, result, correct: Boolean(result.correct) });
  };

  // "Read to me": the question, then each answer, lit up word by word.
  const formRef = useRef(null);
  const alongRef = useRef(null);
  const runRef = useRef(0);
  const [speaking, setSpeaking] = useState(false);
  const endReadAlong = useCallback(() => { alongRef.current?.clear(); alongRef.current = null; }, []);
  useEffect(() => () => { runRef.current += 1; stopSpeaking(); endReadAlong(); setSpeaking(false); }, [question.id, endReadAlong]);
  const toggleSpeech = useCallback(() => {
    if (speaking) { runRef.current += 1; stopSpeaking(); endReadAlong(); setSpeaking(false); return; }
    const form = formRef.current;
    if (!form) return;
    const run = ++runRef.current;
    primeAudio();
    setSpeaking(true);
    const blocks = [form.querySelector('.lp-question'), ...form.querySelectorAll('.lp-option')].filter(Boolean);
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
    if (!done) return option === choice ? 'is-chosen' : '';
    if (same(option, exercise.correctAnswer)) return 'is-right';
    if (same(option, outcome.response)) return 'is-struck';
    return '';
  };

  const hint = exercise.type === 'theory'
    ? (kid ? 'Write your answer in your own words.' : 'Write a short answer. Use the key words.')
    : exercise.type === 'fill_in' ? (kid ? 'Type the missing word.' : 'Type your answer.') : '';

  return (
    <form id="pq-form" ref={formRef} onSubmit={(event) => { event.preventDefault(); check(); }}
      className={`lp-page lp-check pq-question${done ? (outcome.correct ? ' is-correct' : ' is-missed') : ''}${speaking ? ' is-reading-aloud' : ''}`}>
      <p className="lp-kicker">Question {number} of {total}</p>
      <h2 className="lp-question"><MathText text={exercise.prompt} /></h2>

      {typed ? (
        <div className="pq-typed">
          {hint && !done && <p className="pq-typed__hint">{hint}</p>}
          {exercise.type === 'theory' ? (
            <textarea
              key={question.id}
              className={`lp-answer pq-answer--long${done ? (outcome.correct ? ' is-right' : ' is-missed') : ''}`}
              value={done ? outcome.response : text}
              onChange={(e) => setText(e.target.value)}
              placeholder={exercise.placeholder || 'Type your answer'}
              readOnly={done}
              rows={5}
              aria-label="Your answer"
            />
          ) : (
            <input
              key={question.id}
              className={`lp-answer${done ? (outcome.correct ? ' is-right' : ' is-struck') : ''}`}
              value={done ? outcome.response : text}
              onChange={(e) => setText(e.target.value)}
              placeholder={exercise.placeholder || 'Type your answer'}
              disabled={done}
              autoComplete="off"
              aria-label="Your answer"
            />
          )}
        </div>
      ) : (
        <div className={`lp-options${options.length === 2 ? ' lp-options--two' : ''}`} role="radiogroup" aria-label="Answers">
          {options.map((option, i) => {
            const state = optionState(option);
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={done ? same(option, outcome.response) : choice === option}
                className={`lp-option ${state}`}
                disabled={done}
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
    </form>
  );
});

export default PracticeQuestion;
