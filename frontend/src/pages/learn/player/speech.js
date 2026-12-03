// Read-aloud through the browser's own speech engine: no audio files, works
// offline on most phones. Prefers a British or Ghanaian English voice.

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

let cachedVoice;
function pickVoice() {
  if (cachedVoice !== undefined) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null; // not loaded yet; try again next time
  cachedVoice = voices.find((v) => /en[-_]GH/i.test(v.lang))
    || voices.find((v) => /en[-_]GB/i.test(v.lang))
    || voices.find((v) => /^en/i.test(v.lang))
    || null;
  return cachedVoice;
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

/**
 * Speaks lines one after another. onLine(i) fires as each line starts and
 * onLine(-1) when all are done or stopped. Returns a stop function.
 */
export function speakLines(lines, { rate = 0.9, onLine = () => {} } = {}) {
  if (!canSpeak() || !lines.length) return () => {};
  stopSpeaking();
  let stopped = false;
  const say = (i) => {
    if (stopped) return;
    if (i >= lines.length) { onLine(-1); return; }
    const utterance = new window.SpeechSynthesisUtterance(lines[i]);
    const voice = pickVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'en-GB';
    utterance.rate = rate;
    utterance.onstart = () => onLine(i);
    utterance.onend = () => say(i + 1);
    utterance.onerror = () => onLine(-1);
    window.speechSynthesis.speak(utterance);
  };
  say(0);
  return () => { stopped = true; stopSpeaking(); onLine(-1); };
}

export const speak = (line, options) => speakLines([line], options);
