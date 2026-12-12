// What the Bee can "see". Pages publish a description of what is on screen
// (the lesson, the current step) and the floating Bee sends it with each
// question, so the learner can just ask "what does this mean?".
import { useEffect } from 'react';

let pageContext = null;
const listeners = new Set();

export const getBeePageContext = () => pageContext;

export function subscribeBeePageContext(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setBeePageContext(next) {
  pageContext = next;
  listeners.forEach((listener) => listener(next));
}

/**
 * Publishes `context` while the calling component is mounted. Pass a memoised
 * object; it is re-published whenever it changes.
 */
export function useBeePageContext(context) {
  useEffect(() => {
    if (!context) return undefined;
    setBeePageContext(context);
    return () => { if (pageContext === context) setBeePageContext(null); };
  }, [context]);
}

const OPEN_EVENT = 'learnda:bee-open';

/** Opens the Bee from anywhere, optionally asking a question straight away. */
export function openBee(question) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { question: question || '' } }));
}

export function onBeeOpenRequest(handler) {
  const listener = (event) => handler(event.detail || {});
  window.addEventListener(OPEN_EVENT, listener);
  return () => window.removeEventListener(OPEN_EVENT, listener);
}

const stripHtml = (html) => {
  if (!html) return '';
  const div = document.createElement('div');
  div.innerHTML = html;
  return (div.textContent || '').replace(/\s+/g, ' ').trim();
};

/**
 * Describes a lesson-player step for the Bee. Answers are never included:
 * the Bee is meant to guide the learner to them.
 */
export function describeLessonStep(step) {
  if (!step) return { stepKind: null, stepText: '', assessment: false };
  switch (step.kind) {
    case 'read':
      return { stepKind: 'reading', stepText: [step.heading, stripHtml(step.html)].filter(Boolean).join('\n'), assessment: false };
    case 'check': {
      const { exercise = {} } = step;
      const options = (exercise.options || []).map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('\n');
      const reading = step.context ? `From the reading "${step.context.heading}": ${stripHtml(step.context.html).slice(0, 1200)}` : '';
      return {
        stepKind: 'question',
        stepText: [`Question: ${exercise.prompt}`, options, reading].filter(Boolean).join('\n'),
        assessment: true,
      };
    }
    case 'play': {
      const puzzles = (step.puzzles || []).map((p) => `${p.spec?.left} = ${p.spec?.right}`).join('; ');
      return { stepKind: 'hands-on balance-scale puzzle (the learner keeps the scale level to find x; guide them, do not give x away)', stepText: [step.title, puzzles].filter(Boolean).join('\n'), assessment: true };
    }
    case 'words':
      return { stepKind: 'key words', stepText: (step.terms || []).map((t) => `${t.term}: ${t.meaning}`).join('\n'), assessment: false };
    case 'recap':
      return { stepKind: 'recap', stepText: (step.points || []).join('\n'), assessment: false };
    case 'activity': {
      const a = step.activity || {};
      const lines = [a.heading, ...(a.song_lines || []), ...(a.steps || [])].filter(Boolean).map(String);
      return { stepKind: 'kindergarten activity (an adult reads it with the child)', stepText: lines.join('\n'), assessment: false };
    }
    default:
      return { stepKind: step.kind, stepText: '', assessment: false };
  }
}
