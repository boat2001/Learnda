// Reads short text aloud. §8: Kindergarten is audio-first and tap-to-listen,
// and Primary learners who are still learning to read use it too.
// Uses the natural voice, falling back to the browser's (see ./voice.js).
import { canSpeak, speak as speakLine } from './voice';

export { canSpeak };

export const speak = (text) => {
  if (!text) return;
  speakLine(text, { rate: 0.85 }); // slower, for early readers
};
