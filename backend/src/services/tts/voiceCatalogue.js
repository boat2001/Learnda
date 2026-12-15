// services/tts/voiceCatalogue.js
//
// The English voices a learner can choose for read-aloud. The list comes
// from the ElevenLabs account itself (GET /v1/voices), so it shows only
// voices the account can really use, with the gender, age and accent
// ElevenLabs gives each one. Add a voice to the account (for example a
// child's voice from the Voice Library) and it appears here; nothing in the
// code names a voice.
//
//   ELEVENLABS_VOICE_IDS    optional comma list: offer only these voices
//   ELEVENLABS_VOICE_LIMIT  most voices to offer (default 16)
//
// Cloned voices are left out unless listed in ELEVENLABS_VOICE_IDS: a clone
// is usually a real person's voice and should be offered on purpose.
// A request for a voice not in this list falls back to the default voice, so
// the speech endpoint never pays for a voice the catalogue does not offer.
const logger = require('../../config/logger');

const FRESH_MS = 6 * 60 * 60 * 1000; // the account's voices rarely change
const RETRY_MS = 5 * 60 * 1000; // after a failed fetch
const OFFERED = new Set(['premade', 'professional', 'generated', 'famous', 'high_quality']);

let cache = { at: 0, ttl: 0, voices: null };
let pending = null;

const defaultVoiceId = () => process.env.ELEVENLABS_AFRICAN_VOICE_ID || process.env.ELEVENLABS_VOICE_ID || '';
const allowList = () => String(process.env.ELEVENLABS_VOICE_IDS || '').split(',').map((id) => id.trim()).filter(Boolean);
const limit = () => Math.max(1, Math.min(40, Number(process.env.ELEVENLABS_VOICE_LIMIT) || 16));

const AGE = { young: 'young', 'middle-aged': 'adult', middle_aged: 'adult', 'middle aged': 'adult', old: 'older', child: 'child', teen: 'young' };
const GENDER = { female: 'female', male: 'male', neutral: 'neutral', 'non-binary': 'neutral', nonbinary: 'neutral' };

const clean = (value) => String(value || '').trim().toLowerCase();
const title = (value) => clean(value).replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** One ElevenLabs voice as the app shows it. */
function toVoice(raw) {
  const labels = raw.labels || {};
  return {
    id: raw.voice_id,
    name: String(raw.name || 'Voice').split(/\s+-\s+/)[0].trim().slice(0, 40),
    gender: GENDER[clean(labels.gender)] || null,
    age: AGE[clean(labels.age)] || null,
    accent: labels.accent ? title(labels.accent) : null,
    description: labels.description || labels.descriptive ? title(labels.description || labels.descriptive) : null,
  };
}

// Keep regional accents represented before filling the remaining slots.
const accentGroup = (accent) => {
  const value = clean(accent);
  if (/african american/.test(value)) return 'American';
  if (/african|ghana|nigeria|kenya|south africa|uganda|zimbabwe|tanzania/.test(value)) return 'African';
  if (/american|united states|usa/.test(value)) return 'American';
  if (/british|english|england|london|uk|scottish|welsh|yorkshire|received pronunciation/.test(value)) return 'British';
  return title(accent) || 'Other';
};
const AGE_ORDER = ['child', 'young', 'adult', 'older', null];
function arrange(voices, defaultId) {
  const rank = (v) => (v.id === defaultId ? -1 : AGE_ORDER.indexOf(v.age));
  const sorted = [...voices].sort((a, b) => rank(a) - rank(b) || String(a.gender).localeCompare(String(b.gender)) || a.name.localeCompare(b.name));
  const result = sorted.filter((v) => v.id === defaultId);
  const buckets = new Map();
  for (const voice of sorted.filter((v) => v.id !== defaultId)) {
    const group = `${accentGroup(voice.accent)}|${voice.age || 'unknown'}|${voice.gender || 'unknown'}`;
    if (!buckets.has(group)) buckets.set(group, []);
    buckets.get(group).push(voice);
  }
  const priority = ['African', 'American', 'British'];
  const groups = [...buckets.keys()].sort((a, b) => {
    const rank = (key) => { const i = priority.indexOf(key.split('|')[0]); return i < 0 ? 3 : i; };
    return rank(a) - rank(b);
  });
  while ([...buckets.values()].some((bucket) => bucket.length)) {
    for (const group of groups) {
      const voice = buckets.get(group)?.shift();
      if (voice) result.push(voice);
    }
  }
  return result;
}

async function fetchAccountVoices() {
  const response = await fetch('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`ElevenLabs voices failed with ${response.status}`);
  const body = await response.json();
  return Array.isArray(body?.voices) ? body.voices : [];
}

/** Builds the offered list from the account's voices. */
function buildList(rawVoices) {
  const defaultId = defaultVoiceId();
  const allowed = allowList();
  const picked = rawVoices.filter((v) => v?.voice_id && (allowed.length
    ? allowed.includes(v.voice_id) || v.voice_id === defaultId
    : OFFERED.has(clean(v.category)) || v.voice_id === defaultId));
  let voices = arrange(picked.map(toVoice), defaultId).slice(0, limit());
  if (defaultId && !voices.some((v) => v.id === defaultId)) {
    voices = [{ id: defaultId, name: 'Learnda', gender: null, age: null, accent: null, description: null }, ...voices].slice(0, limit());
  }
  return voices.map((v) => ({ ...v, accent_group: accentGroup(v.accent), is_default: v.id === defaultId }));
}

const defaultOnly = () => (defaultVoiceId()
  ? [{ id: defaultVoiceId(), name: 'Learnda', gender: null, age: null, accent: null, description: null, is_default: true }]
  : []);

/** The voices on offer. Never throws: on failure only the default is offered. */
async function listVoices() {
  if (!process.env.ELEVENLABS_API_KEY || !defaultVoiceId()) return [];
  if (cache.voices && Date.now() - cache.at < cache.ttl) return cache.voices;
  if (pending) return pending;
  pending = fetchAccountVoices()
    .then((raw) => {
      const voices = buildList(raw);
      cache = { at: Date.now(), ttl: FRESH_MS, voices };
      return voices;
    })
    .catch((error) => {
      logger.warn(`TTS: could not list ElevenLabs voices (${error.message})`);
      const voices = defaultOnly();
      cache = { at: Date.now(), ttl: RETRY_MS, voices };
      return voices;
    })
    .finally(() => { pending = null; });
  return pending;
}

/** True when `id` is one of the offered voices. */
async function isOffered(id) {
  if (!id || typeof id !== 'string' || id.length > 64) return false;
  return (await listVoices()).some((v) => v.id === id);
}

const resetCache = () => { cache = { at: 0, ttl: 0, voices: null }; pending = null; };

module.exports = { listVoices, isOffered, buildList, toVoice, resetCache };
