// services/tts/ttsService.js
//
// Natural read-aloud for lessons and the Bee. Text is turned into speech by a
// neural voice provider once, then kept on disk under a hash of everything
// that shapes the sound (provider, model, voice, text), so each lesson line is
// paid for a single time and replays are free and instant.
//
// Providers (TTS_PROVIDER):
//   elevenlabs - default when ELEVENLABS_API_KEY is set; the most natural voice.
//   openai     - gpt-4o-mini-tts. OpenAI shuts its speech endpoint models down
//                on 2027-01-06, so treat this as temporary.
//   none       - disabled; the app falls back to the browser's own voice.
//
// ElevenLabs also returns when each character is spoken. Those timings are
// kept beside the audio (<hash>.json) so the lesson player can light up each
// word exactly as the voice says it; other providers give none, and the
// player estimates from how far the audio has played instead.
//
// Asante Twi is read by Khaya (GhanaNLP, api.khaya.ai) whenever KHAYA_API_KEY
// is set, whatever TTS_PROVIDER says: the English voices cannot pronounce it.
// Inside a Twi lesson the English glosses are read by Khaya too ("eng"), so
// the learner hears one voice rather than two taking turns mid-sentence.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const logger = require('../../config/logger');
const voiceCatalogue = require('./voiceCatalogue');
const speechStorage = require('./speechStorage');

const MAX_CHARS = 2000;
const CACHE_DIR = path.resolve(
  process.env.TTS_CACHE_DIR || (process.env.VERCEL
    ? path.join(require('os').tmpdir(), 'learnda-tts-cache')
    : path.join(__dirname, '..', '..', '..', 'storage', 'tts-cache'))
);

// "lesson" lines are pre-generated and replayed for months, so they get the
// richest model; the Bee's live replies favour a fast, cheaper model.
const PROVIDERS = {
  elevenlabs: {
    format: 'mp3',
    isConfigured: () => Boolean(process.env.ELEVENLABS_API_KEY && (process.env.ELEVENLABS_AFRICAN_VOICE_ID || process.env.ELEVENLABS_VOICE_ID)),
    voiceFor: (purpose) => (purpose === 'bee' && process.env.ELEVENLABS_BEE_VOICE_ID) || process.env.ELEVENLABS_AFRICAN_VOICE_ID || process.env.ELEVENLABS_VOICE_ID,
    modelFor: (purpose) => (purpose === 'bee'
      ? process.env.ELEVENLABS_BEE_MODEL || 'eleven_flash_v2_5'
      : process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2'),
    timings: true,
    async synthesize(text, { voice, model }) {
      const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=mp3_44100_128`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'xi-api-key': process.env.ELEVENLABS_API_KEY,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          text,
          model_id: model,
          voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.2, use_speaker_boost: true },
        }),
      });
      if (!response.ok) throw await providerError('ElevenLabs', response);
      const body = await response.json();
      if (!body?.audio_base64) throw new Error('ElevenLabs TTS returned no audio.');
      return { audio: Buffer.from(body.audio_base64, 'base64'), words: wordTimings(text, body.alignment) };
    },
  },
  openai: {
    format: 'mp3',
    isConfigured: () => Boolean(process.env.OPENAI_API_KEY),
    voiceFor: () => process.env.OPENAI_TTS_VOICE || 'coral',
    modelFor: () => process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts',
    async synthesize(text, { voice, model }) {
      const response = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          voice,
          input: text,
          instructions: 'Speak like a warm, patient Ghanaian teacher reading to a pupil: clear, unhurried and encouraging.',
          response_format: 'mp3',
        }),
      });
      if (!response.ok) throw await providerError('OpenAI', response);
      return Buffer.from(await response.arrayBuffer());
    },
  },
  // Khaya returns a WAV file. Speakers: female, male_low, male_high.
  khaya: {
    format: 'wav',
    isConfigured: () => Boolean(process.env.KHAYA_API_KEY),
    voiceFor: () => process.env.KHAYA_SPEAKER || 'female',
    modelFor: (purpose, language) => language,
    async synthesize(text, { voice, model: language }) {
      const base = String(process.env.KHAYA_BASE_URL || 'https://api.khaya.ai').replace(/\/+$/, '');
      const response = await fetch(`${base}/tts/v1/synthesize`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.KHAYA_API_KEY}`,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
        },
        body: JSON.stringify({ text, language, speaker_id: voice }),
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw await providerError('Khaya', response);
      const audio = Buffer.from(await response.arrayBuffer());
      if (audio.subarray(0, 4).toString('latin1') !== 'RIFF') {
        throw new Error('Khaya TTS returned something that is not a WAV file.');
      }
      return audio;
    },
  },
};

/**
 * Word start times from a character alignment: [[charIndex, ms], ...], one
 * per word of `text`. Null when the alignment does not line up with the text.
 */
function wordTimings(text, alignment) {
  const chars = alignment?.characters;
  const starts = alignment?.character_start_times_seconds;
  if (!Array.isArray(chars) || !Array.isArray(starts) || chars.join('') !== text) return null;
  const words = [];
  for (let i = 0; i < chars.length; i += 1) {
    const startsWord = !/\s/.test(chars[i]) && (i === 0 || /\s/.test(chars[i - 1]));
    if (startsWord && Number.isFinite(starts[i])) words.push([i, Math.round(starts[i] * 1000)]);
  }
  return words.length ? words : null;
}

async function providerError(name, response) {
  let detail = '';
  try { detail = (await response.text()).slice(0, 300); } catch (_) { /* body unreadable */ }
  const error = new Error(`${name} TTS failed with ${response.status}: ${detail}`);
  error.status = response.status;
  return error;
}

function activeProviderName() {
  const requested = String(process.env.TTS_PROVIDER || '').trim().toLowerCase();
  if (requested === 'none') return null;
  if (requested && PROVIDERS[requested]) return PROVIDERS[requested].isConfigured() ? requested : null;
  // No explicit choice: use the first provider that has keys.
  return ['elevenlabs', 'openai'].find((name) => PROVIDERS[name].isConfigured()) || null;
}

const isTwiEnabled = () => PROVIDERS.khaya.isConfigured();
const isEnabled = () => Boolean(activeProviderName()) || isTwiEnabled();

/**
 * Which provider and language read a line.
 *   lang "en"     - the main English voice (default)
 *   lang "twi"    - Asante Twi, by Khaya
 *   lang "en-twi" - English inside a Twi lesson, by Khaya's same speaker
 */
const LANGS = new Set(['en', 'twi', 'en-twi']);
function routeFor(lang) {
  if (lang === 'twi') return isTwiEnabled() ? { providerName: 'khaya', language: 'twi' } : null;
  if (lang === 'en-twi' && isTwiEnabled()) return { providerName: 'khaya', language: 'eng' };
  const providerName = activeProviderName();
  return providerName ? { providerName, language: 'en' } : null;
}

/** Collapses whitespace so trivially different copies of a line share one file. */
const normalizeText = (text) => String(text || '').replace(/\s+/g, ' ').trim();

const HASH_PATTERN = /^[a-f0-9]{64}$/;
const FORMATS = { mp3: 'audio/mpeg', wav: 'audio/wav' };
const filePathFor = (hash, format) => path.join(CACHE_DIR, `${hash}.${format}`);

const inFlight = new Map();

const fail = (status, message) => Object.assign(new Error(message), { status });

/**
 * Makes sure the audio for `text` exists and returns its hash and format,
 * which the client fetches it by. Concurrent requests for the same line share
 * one call.
 */
async function ensureSpeech(rawText, { purpose = 'lesson', lang = 'en', voiceId = null } = {}) {
  const route = routeFor(LANGS.has(lang) ? lang : 'en');
  if (!route) throw fail(503, lang === 'twi' ? 'The Twi voice is not configured.' : 'Natural voice is not configured.');
  const text = normalizeText(rawText);
  if (!text) throw fail(400, 'Nothing to read.');
  if (text.length > MAX_CHARS) throw fail(413, `Text is longer than ${MAX_CHARS} characters.`);

  const { providerName, language } = route;
  const provider = PROVIDERS[providerName];
  const { format } = provider;
  // A learner's chosen voice reads English lesson lines; the Bee keeps its own.
  // Only voices the catalogue offers are used, so a request cannot pay for any other.
  const chosen = voiceId && providerName === 'elevenlabs' && purpose === 'lesson' && language === 'en'
    && await voiceCatalogue.isOffered(voiceId);
  const voice = chosen ? voiceId : provider.voiceFor(purpose);
  const model = provider.modelFor(purpose, language);
  const hash = crypto.createHash('sha256').update([providerName, model, voice, text].join('\u0000')).digest('hex');
  const file = filePathFor(hash, format);

  const timingsFile = filePathFor(hash, 'json');
  // Existing audio remains reusable even when older files lack word timings.
  if (!speechStorage.configured() && fs.existsSync(file)) {
    return { hash, format, cached: true, words: readTimings(timingsFile) };
  }
  if (inFlight.has(hash)) return inFlight.get(hash);

  const job = (async () => {
    try {
      // Cache hits need no database connection. Misses are checked again
      // under the shared lock before a paid synthesis call is made.
      if (speechStorage.configured()) {
        const saved = await speechStorage.read(hash, format);
        if (saved) return { hash, format, cached: true, words: saved.words };
      }
      const generate = async () => {
        if (speechStorage.configured()) {
          const saved = await speechStorage.read(hash, format);
          if (saved) return { hash, format, cached: true, words: saved.words };
        } else if (process.env.VERCEL) {
          throw fail(503, 'Shared voice storage must be configured before generating speech.');
        }
        // Promote an existing local recording rather than generating it again.
        if (speechStorage.configured() && fs.existsSync(file)) {
          const words = readTimings(timingsFile);
          await speechStorage.write(hash, format, await fs.promises.readFile(file), words);
          return { hash, format, cached: true, words };
        }
        // Check write permission before spending on a new recording.
        if (speechStorage.configured()) await speechStorage.ensureWritable();
        const result = await provider.synthesize(text, { voice, model });
        const audio = Buffer.isBuffer(result) ? result : result.audio;
        const words = Buffer.isBuffer(result) ? null : result.words;
        if (speechStorage.configured()) {
          await speechStorage.write(hash, format, audio, words);
        } else {
          await fs.promises.mkdir(CACHE_DIR, { recursive: true });
          // Write then rename, so a half-written file is never served.
          await writeAtomic(file, audio);
          if (provider.timings) await writeAtomic(timingsFile, JSON.stringify({ words }));
        }
        logger.info(`TTS: synthesised ${text.length} chars with ${providerName}/${model}`);
        return { hash, format, cached: false, words };
      };
      return await (speechStorage.configured() ? speechStorage.withLock(hash, generate) : generate());
    } finally {
      inFlight.delete(hash);
    }
  })();
  inFlight.set(hash, job);
  return job;
}

async function writeAtomic(file, data) {
  const temp = `${file}.${process.pid}.tmp`;
  await fs.promises.writeFile(temp, data);
  await fs.promises.rename(temp, file);
}

/** Saved word timings for a line, or null. */
function readTimings(file) {
  try {
    const words = JSON.parse(fs.readFileSync(file, 'utf8'))?.words;
    return Array.isArray(words) ? words : null;
  } catch (_) {
    return null;
  }
}

/** The cached file and its content type for "<hash>.<format>", or null. */
async function audioFileFor(name) {
  const match = /^([a-f0-9]{64})\.(mp3|wav)$/.exec(String(name || ''));
  if (!match || !HASH_PATTERN.test(match[1])) return null;
  if (speechStorage.configured()) {
    const saved = await speechStorage.read(match[1], match[2]);
    if (saved) return { audio: saved.audio, type: FORMATS[match[2]] };
  }
  const file = filePathFor(match[1], match[2]);
  return fs.existsSync(file) ? { file, type: FORMATS[match[2]] } : null;
}

module.exports = {
  MAX_CHARS,
  isEnabled,
  isTwiEnabled,
  activeProviderName,
  ensureSpeech,
  audioFileFor,
  normalizeText,
  wordTimings,
  listVoices: () => (activeProviderName() === 'elevenlabs' ? voiceCatalogue.listVoices() : Promise.resolve([])),
};
