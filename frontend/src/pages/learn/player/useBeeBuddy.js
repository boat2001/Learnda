// The progress-bar Bee as a learning companion: it greets the learner, walks
// each step with them, cheers right answers, picks them up after wrong ones
// and nudges them when they go quiet. Each line shows in a speech bubble by
// the Bee and is spoken in the Bee's voice (when sound is on).
import { useCallback, useEffect, useRef, useState } from 'react';
import { playUiSound } from '../../../utils/uiSounds';
import { speakLines } from './speech';
import { textItems } from '../../../utils/speechLanguage';
import { beeLine } from './beeBuddyLines';
import { praiseFor } from './praise';

const IDLE_FIRST_MS = 25000;
const IDLE_AGAIN_MS = 60000;

// flow 'practice' swaps in practice wording for the start, the end and the
// stuck nudge (a quiz has no reading to peek at), and says "halfway" on questions.
const PRACTICE_MOMENTS = { start: 'practiceStart', finish: 'practiceFinish', idleCheck: 'practiceIdleCheck', halfway: 'practiceHalfway' };

export default function useBeeBuddy({ ready, step, index, total, result, level, name, resumeAt, soundOn, readingAloud, flow = 'lesson' }) {
  const [bubble, setBubble] = useState(null);
  const timers = useRef({});
  const halfwaySaid = useRef(false);
  const soundRef = useRef(soundOn);
  const readingRef = useRef(readingAloud);
  soundRef.current = soundOn;
  readingRef.current = readingAloud;

  const clear = (key) => { window.clearTimeout(timers.current[key]); };

  // `line` ({ text, say }) speaks those exact words instead of picking a line.
  const say = useCallback((moment, { mood = 'happy', delay = 0, seed = Date.now(), line = null } = {}) => {
    clear('show');
    timers.current.show = window.setTimeout(() => {
      const picked = line || beeLine(level, (flow === 'practice' && PRACTICE_MOMENTS[moment]) || moment, seed, name);
      setBubble({ ...picked, mood, key: `${moment}-${Date.now()}` });
      playUiSound('beeChirp');
      // Never talk over the lesson being read aloud.
      // Twi in the line ("Ayekoo!") is said by the Twi speaker.
      if (soundRef.current && !readingRef.current) speakLines(textItems(picked.say), { purpose: 'bee', rate: 1 });
      clear('hide');
      timers.current.hide = window.setTimeout(() => setBubble(null), Math.max(4500, picked.text.length * 75));
    }, delay);
  }, [level, name, flow]);

  const dismiss = useCallback(() => { clear('hide'); setBubble(null); }, []);
  const poke = useCallback(() => say('poke', { mood: 'happy' }), [say]);

  // A new step: the Bee says what is coming.
  useEffect(() => {
    if (!ready || !step) return;
    const kind = step.kind;
    let moment = null;
    let mood = 'happy';
    if (kind === 'intro' || kind === 'kg-intro') { moment = resumeAt > 0 ? 'resume' : 'start'; halfwaySaid.current = false; }
    else if (kind === 'read') {
      if (!halfwaySaid.current && total > 4 && index >= Math.floor((total - 1) / 2)) { moment = 'halfway'; halfwaySaid.current = true; }
      else moment = step.page === 1 ? 'readFirst' : 'read';
    } else if (kind === 'check' && !result?.done) {
      // Say what kind of answer it wants (pick, true or false, or type), with a
      // plain encouragement every other question.
      const type = step.exercise?.type;
      const how = ['short_answer', 'fill_in', 'theory'].includes(type) ? 'checkTyped' : type === 'true_false' ? 'checkTrueFalse' : 'checkChoice';
      if (flow === 'practice' && !halfwaySaid.current && step.total >= 6 && step.number === Math.ceil(step.total / 2) + 1) { moment = 'halfway'; halfwaySaid.current = true; }
      else moment = step.number === 1 && flow !== 'practice' ? 'checkFirst' : step.number % 2 === 0 ? how : 'check';
    }
    else if (kind === 'words') moment = 'words';
    else if (kind === 'recap') moment = 'recap';
    else if (kind === 'activity') moment = 'activity';
    else if (kind === 'play') moment = 'play';
    else if (kind === 'finish' || kind === 'kg-finish') { moment = 'finish'; mood = 'party'; }
    if (moment) say(moment, { mood, delay: 500, seed: index });
    // Only when the step changes.
  }, [ready, step?.id]);

  // An answer: cheer (in the feedback's own words), encourage, or comfort.
  const answerKey = result ? `${step?.id}:${result.tries}:${result.done}` : '';
  useEffect(() => {
    if (!answerKey) return;
    const seed = index + result.tries;
    if (result.done && result.correct) {
      // Say the praise the answer feedback shows, so the Bee and the
      // feedback never say two different things.
      const praise = praiseFor(step, result.tries);
      say('right', { mood: 'party', delay: 300, seed, line: { text: praise, say: praise } });
    } else if (!result.done) say('retry', { mood: 'oops', delay: 700, seed });
    else say('missed', { mood: 'oops', delay: 700, seed });
    // Only when an answer lands.
  }, [answerKey]);

  // Gone quiet: a gentle nudge, then one more later. Any activity resets it.
  useEffect(() => {
    if (!ready || !step) return undefined;
    const isEnd = step.kind === 'finish' || step.kind === 'kg-finish';
    if (isEnd) return undefined;
    let nudges = 0;
    const arm = (ms) => {
      clear('idle');
      timers.current.idle = window.setTimeout(() => {
        if (readingRef.current || document.hidden) { arm(IDLE_FIRST_MS); return; }
        const stuckOnQuestion = step.kind === 'check' && !result?.done;
        say(nudges === 0 ? (stuckOnQuestion ? 'idleCheck' : 'idle') : 'idleLong', { mood: 'nudge', seed: index + nudges });
        nudges += 1;
        if (nudges < 2) arm(IDLE_AGAIN_MS);
      }, ms);
    };
    const onActivity = () => { if (nudges < 2) arm(nudges === 0 ? IDLE_FIRST_MS : IDLE_AGAIN_MS); };
    arm(IDLE_FIRST_MS);
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    events.forEach((type) => window.addEventListener(type, onActivity, { passive: true }));
    return () => {
      clear('idle');
      events.forEach((type) => window.removeEventListener(type, onActivity));
    };
  }, [ready, step, result?.done, index, say]);

  // "Read to me" started: step aside so the bubble doesn't cover the words.
  useEffect(() => { if (readingAloud) { clear('show'); dismiss(); } }, [readingAloud, dismiss]);

  useEffect(() => () => Object.values(timers.current).forEach((id) => window.clearTimeout(id)), []);

  return { bubble, dismiss, poke };
}
