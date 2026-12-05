// One voice for all of Learnda: lessons, Kindergarten songs and the Bee.
//
// Prefers the natural neural voice served by the backend (/tts), which is
// synthesised once per line and then cached by the server and the browser.
// Falls back to the browser's own speech engine when the natural voice is not
// configured, the learner is offline, or a request fails, so read-aloud never
// just stops working.
import { API_BASE_URL } from '../services/api';
import api from '../services/api';

const hasBrowserVoice = () =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

// ---------------------------------------------------------------- natural voice

let statusPromise;
let naturalBroken = false; // set after repeated failures, until reload
let failures = 0;

const NO_VOICES = { english: false, twi: false };

/** Which natural voices the server offers: { english, twi }. */
function naturalVoices() {
  if (naturalBroken || typeof fetch === 'undefined' || !API_BASE_URL) return Promise.resolve(NO_VOICES);
  if (!statusPromise) {
    statusPromise = fetch(`${API_BASE_URL}/tts/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => ({ english: Boolean(body?.data?.provider), twi: Boolean(body?.data?.twi) }))
      .catch(() => NO_VOICES);
  }
  return statusPromise;
}

/**
 * The server language for a line, or null for the browser voice.
 *   "twi"    Asante Twi (Khaya)
 *   "en-twi" English inside a Twi lesson: Khaya's same speaker when it is on
 *   "en"     everything else
 */
function serverLangFor(lang, voices) {
  if (lang === 'twi') return voices.twi ? 'twi' : null;
  if (lang === 'en-twi') return voices.twi ? 'en-twi' : (voices.english ? 'en' : null);
  return voices.english ? 'en' : null;
}

const urlCache = new Map(); // `${purpose}|${lang}|${text}` -> Promise<string>

/** Resolves to a playable URL for one line, synthesising it on first use. */
function audioUrlFor(text, purpose, lang = 'en') {
  const key = `${purpose}|${lang}|${text}`;
  if (!urlCache.has(key)) {
    const job = fetch(`${API_BASE_URL}/tts`, {
      method: 'POST',
      headers: api.getHeaders(),
      body: JSON.stringify({ text, purpose, lang }),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(`tts ${r.status}`);
        const body = await r.json();
        failures = 0;
        return `${API_BASE_URL}${body.data.url}`;
      })
      .catch((error) => {
        urlCache.delete(key);
        failures += 1;
        if (failures >= 3) naturalBroken = true;
        throw error;
      });
    urlCache.set(key, job);
  }
  return urlCache.get(key);
}

let sharedAudio;
const audioElement = () => {
  if (!sharedAudio && typeof Audio !== 'undefined') {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
  }
  return sharedAudio;
};

// A valid 50 ms silent WAV, built once.
let silentWavUrl;
function silentWav() {
  if (silentWavUrl) return silentWavUrl;
  const samples = 400; // 8 kHz, 8-bit mono
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const ascii = (at, str) => [...str].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, 'RIFF'); view.setUint32(4, 36 + samples, true); ascii(8, 'WAVE');
  ascii(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 8000, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  ascii(36, 'data'); view.setUint32(40, samples, true);
  bytes.fill(128, 44); // 8-bit silence is the midpoint
  silentWavUrl = `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
  return silentWavUrl;
}

/**
 * Call inside a tap/click handler before speech that starts later (after a
 * network wait), so mobile browsers allow the audio to play.
 */
export function primeAudio() {
  const audio = audioElement();
  if (!audio || !audio.paused) return;
  audio.src = silentWav();
  audio.play().catch(() => {});
}

// Natural MP3s play at normal speed; requests below 0.9 (slow, for
// early readers) slow the audio down gently instead of matching exactly.
const playbackRateFor = (rate) => (rate >= 0.9 ? 1 : Math.max(0.7, rate + 0.1));

// ---------------------------------------------------------------- queue

// The server reads at most 2000 characters at once; split longer lines at
// sentence ends (or spaces, for a run-on sentence) to stay under it. Khaya's
// limit is not published, so Twi lines are kept short.
const MAX_LINE = { en: 1800, twi: 400, 'en-twi': 400 };
function splitLong(text, max = MAX_LINE.en) {
  if (text.length <= max) return [text];
  const out = [];
  let current = '';
  for (const sentence of text.match(/[^.!?]+[.!?]*\s*/g) || [text]) {
    if (current && (current + sentence).length > max) { out.push(current.trim()); current = ''; }
    current += sentence;
    while (current.length > max) {
      const cut = current.lastIndexOf(' ', max) > 0 ? current.lastIndexOf(' ', max) : max;
      out.push(current.slice(0, cut).trim());
      current = current.slice(cut);
    }
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

let activeQueue = null;

/**
 * A queue of lines spoken one after another. Lines can be added while it is
 * playing, which is how the Bee speaks its reply as it streams in. A line is a
 * string (English) or { text, lang } with lang "en", "twi" or "en-twi".
 *   onLine(i)  fires as the i-th added line starts; onLine(-1) when
 *   everything has finished or been stopped.
 */
export function createSpeechQueue({ rate = 0.95, purpose = 'lesson', onLine = () => {} } = {}) {
  if (activeQueue) activeQueue.stop();
  const lines = []; // { text, lang, source }
  let added = 0;
  let index = 0;
  let playing = false;
  let stopped = false;
  let closed = false; // no more lines will be added
  let voices = null; // fetched before the first line

  const finish = () => {
    if (stopped) return;
    stopped = true;
    if (activeQueue === queue) activeQueue = null;
    onLine(-1);
  };

  const speakBrowser = (text) => new Promise((resolve) => {
    if (!hasBrowserVoice()) { resolve(); return; }
    const utterance = new window.SpeechSynthesisUtterance(text);
    const voice = pickBrowserVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'en-GB';
    utterance.rate = rate;
    utterance.onend = resolve;
    utterance.onerror = resolve;
    window.speechSynthesis.speak(utterance);
  });

  const speakNatural = async (i, lang) => {
    const url = await audioUrlFor(lines[i].text, purpose, lang);
    // Warm the next line while this one plays.
    const next = lines[i + 1];
    const nextLang = next && serverLangFor(next.lang, voices);
    if (nextLang) audioUrlFor(next.text, purpose, nextLang).catch(() => {});
    if (stopped) return;
    const audio = audioElement();
    await new Promise((resolve, reject) => {
      audio.onended = resolve;
      audio.onerror = () => reject(new Error('audio failed'));
      audio.src = url;
      audio.playbackRate = playbackRateFor(rate);
      audio.play().catch(reject);
    });
  };

  const pump = async () => {
    if (playing || stopped) return;
    if (index >= lines.length) { if (closed) finish(); return; }
    playing = true;
    if (!voices) voices = await naturalVoices();
    const i = index;
    const line = lines[i];
    if (!stopped && (i === 0 || lines[i - 1].source !== line.source)) onLine(line.source);
    const lang = naturalBroken ? null : serverLangFor(line.lang, voices);
    try {
      if (lang) await speakNatural(i, lang);
      else await speakBrowser(line.text);
    } catch (_) {
      // The natural voice failed for this line: say it with the browser voice.
      if (!stopped) await speakBrowser(line.text);
    }
    playing = false;
    index = i + 1;
    if (!stopped) pump();
  };

  const queue = {
    add(line) {
      const source = added;
      added += 1;
      const lang = (line && typeof line === 'object' && line.lang) || 'en';
      const text = String((line && typeof line === 'object' ? line.text : line) || '').replace(/\s+/g, ' ').trim();
      if (!text || stopped) return;
      splitLong(text, MAX_LINE[lang] || MAX_LINE.en).forEach((part) => lines.push({ text: part, lang, source }));
      pump();
    },
    close() { closed = true; if (!playing) pump(); },
    stop() {
      if (stopped) return;
      const audio = sharedAudio;
      if (audio) { audio.onended = null; audio.onerror = null; audio.pause(); }
      if (hasBrowserVoice()) window.speechSynthesis.cancel();
      finish();
    },
    get done() { return stopped; },
  };
  activeQueue = queue;
  return queue;
}

// ---------------------------------------------------------------- browser voice

let cachedVoice;
function pickBrowserVoice() {
  if (cachedVoice !== undefined) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null; // not loaded yet; try again next time
  cachedVoice = voices.find((v) => /en[-_]GH/i.test(v.lang))
    || voices.find((v) => /en[-_]NG/i.test(v.lang))
    || voices.find((v) => /en[-_]GB/i.test(v.lang))
    || voices.find((v) => /^en/i.test(v.lang))
    || null;
  return cachedVoice;
}

// ---------------------------------------------------------------- public API

/** True when some voice can read aloud (natural or the browser's). */
export const canSpeak = () => hasBrowserVoice() || Boolean(API_BASE_URL);

export function stopSpeaking() {
  if (activeQueue) activeQueue.stop();
  else if (hasBrowserVoice()) window.speechSynthesis.cancel();
}

/**
 * Speaks lines one after another: strings, or { text, lang } items (see
 * utils/speechLanguage.js). onLine(i) reports the index in `lines`. Returns a
 * stop function.
 */
export function speakLines(lines, { rate = 0.92, onLine = () => {}, purpose = 'lesson' } = {}) {
  const all = lines || [];
  const hasText = (l) => String((l && typeof l === 'object' ? l.text : l) || '').trim();
  if (!all.some(hasText)) return () => {};
  const queue = createSpeechQueue({ rate, purpose, onLine });
  all.forEach((line) => queue.add(line)); // empty lines keep their index
  queue.close();
  return () => queue.stop();
}

export const speak = (line, options) => speakLines([line], options);
