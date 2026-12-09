// services/glossary/wordMeaning.js
//
// "What does this word mean?" for the lesson player. A learner taps a big
// word in a reading and gets a meaning in words their class can follow, the
// word class, an example sentence and the word split into syllables.
//
// Each answer is written once per (word, subject, reading band) and saved, so
// a word is only ever looked up once for everyone in that class range.
//   1. Saved meaning                    -> served at once
//   2. Claude (ANTHROPIC_API_KEY set)   -> meaning shaped for the learner's
//                                          level and the sentence it is in
//   3. Free Dictionary API              -> a plain dictionary meaning, when
//                                          Claude is not configured
const Anthropic = require('@anthropic-ai/sdk');
const models = require('../../models');
const logger = require('../../config/logger');
const { normalizeClassLevelCode } = require('../../config/educationStructure');

const MODEL = process.env.GLOSSARY_MODEL || 'claude-opus-5-5';
const WORD_CLASSES = ['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'preposition', 'conjunction', 'determiner', 'interjection'];

const isClaudeConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client;
const getClient = () => {
  if (!client) {
    const Client = Anthropic.default || Anthropic;
    client = new Client(); // reads ANTHROPIC_API_KEY
  }
  return client;
};

const fail = (status, message) => Object.assign(new Error(message), { status });

/** A single English word, lower case, or null. Hyphens and apostrophes allowed inside. */
function normalizeWord(raw) {
  const word = String(raw || '').trim().toLowerCase().replace(/[’‘]/g, "'");
  return /^[a-z](?:[a-z'-]{0,38}[a-z])?$/.test(word) ? word : null;
}

/** The reading band for a class: how simple the meaning must be. */
function bandFor(classLevel) {
  const code = String(normalizeClassLevelCode(classLevel) || classLevel || '').toUpperCase();
  if (/^KG/.test(code) || /^B[1-3]$/.test(code)) return 'lower-primary';
  if (/^B[4-6]$/.test(code)) return 'upper-primary';
  if (/^SHS/.test(code)) return 'shs';
  return 'jhs';
}

const BAND_READERS = {
  'lower-primary': 'a 6 to 8 year old in Basic 1 to 3 who is still learning to read. Use very short, everyday words (no word in your meaning should be harder than the word itself).',
  'upper-primary': 'a 9 to 11 year old in Basic 4 to 6. Use simple, everyday words.',
  jhs: 'a 12 to 15 year old in Junior High School. Use clear, plain English.',
  shs: 'a 15 to 18 year old in Senior High School. Be precise but plain.',
};

const cleanSlug = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) || 'general';
const clip = (value, max) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);

// ---------------------------------------------------------------- storage

let tableReady;
/** The table is created on first use, as production runs without DB_SYNC. */
function ensureTable() {
  if (!tableReady) {
    tableReady = models.WordMeaning.sync().catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  return tableReady;
}

const toEntry = (row) => ({
  word: row.word,
  headword: row.headword,
  word_class: row.word_class || null,
  meaning: row.meaning,
  example: row.example || null,
  syllables: row.syllables || null,
  source: row.source,
});

async function findSaved(word, contextKey) {
  try {
    await ensureTable();
    const row = await models.WordMeaning.findOne({ where: { word, context_key: contextKey } });
    return row ? toEntry(row) : null;
  } catch (error) {
    logger.warn(`Word meanings: lookup failed, carrying on without the store: ${error.message}`);
    return null;
  }
}

async function save(word, contextKey, entry) {
  try {
    await ensureTable();
    await models.WordMeaning.upsert({ ...entry, word, context_key: contextKey });
  } catch (error) {
    logger.warn(`Word meanings: could not save "${word}": ${error.message}`);
  }
}

// ---------------------------------------------------------------- Claude

const SCHEMA = {
  type: 'object',
  properties: {
    found: { type: 'boolean', description: 'false when this is not an English word that a dictionary would define (a name, a Twi word, a typo).' },
    headword: { type: 'string', description: 'The dictionary form: "photosynthesis", "evaporate" for "evaporated", "child" for "children".' },
    word_class: { type: 'string', enum: WORD_CLASSES },
    meaning: { type: 'string', description: 'One or two short sentences, the sense used in the sentence given.' },
    example: { type: 'string', description: 'A new example sentence using the word as written.' },
    syllables: { type: 'string', description: 'The word as written, split into spoken syllables with "·", e.g. "pho·to·syn·the·sis".' },
  },
  required: ['found', 'headword', 'word_class', 'meaning', 'example', 'syllables'],
  additionalProperties: false,
};

function systemPrompt(band) {
  return [
    "You write entries for Learnda's picture-free children's dictionary. Learners in Ghana tap a word they find hard while reading a lesson, and your entry appears in a small card beside it.",
    `The reader is ${BAND_READERS[band]}`,
    'Explain the word in the sense it has in the sentence and subject given, not every sense it can have. Do not use the word itself (or its family, such as "evaporation" for "evaporate") to explain it.',
    'Write the example sentence fresh, about everyday life a Ghanaian child would know (market, school, home, farm, football, weather), and do not copy the lesson sentence. Use British spelling.',
    'Split syllables the way the word is said aloud, so a learner can sound it out.',
  ].join('\n');
}

async function defineWithClaude({ word, sentence, subject, band }) {
  const content = [
    `Word: ${word}`,
    sentence ? `Sentence it appears in: "${sentence}"` : null,
    subject ? `Subject: ${subject}` : null,
  ].filter(Boolean).join('\n');

  const response = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    system: systemPrompt(band),
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content }],
  });

  if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') return null;
  const text = response.content.find((block) => block.type === 'text')?.text;
  if (!text) return null;
  const parsed = JSON.parse(text);
  if (!parsed.found || !parsed.meaning) return null;
  return {
    headword: clip(parsed.headword || word, 48).toLowerCase(),
    word_class: WORD_CLASSES.includes(parsed.word_class) ? parsed.word_class : null,
    meaning: clip(parsed.meaning, 400),
    example: clip(parsed.example, 300) || null,
    syllables: clip(parsed.syllables, 96) || null,
    source: 'claude',
  };
}

// ---------------------------------------------------------------- fallback

async function defineWithDictionary(word) {
  const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Dictionary lookup failed with ${response.status}`);
  const entries = await response.json();
  const entry = Array.isArray(entries) ? entries[0] : null;
  const sense = entry?.meanings?.find((m) => m?.definitions?.length);
  const definition = sense?.definitions?.find((d) => d.example) || sense?.definitions?.[0];
  if (!definition?.definition) return null;
  const wordClass = String(sense.partOfSpeech || '').toLowerCase();
  return {
    headword: clip(entry.word || word, 48).toLowerCase(),
    word_class: WORD_CLASSES.includes(wordClass) ? wordClass : null,
    meaning: clip(definition.definition, 400),
    example: clip(definition.example, 300) || null,
    syllables: null,
    source: 'dictionary',
  };
}

// ---------------------------------------------------------------- public

const inFlight = new Map();

/**
 * The meaning of `word` for a learner. Resolves to
 * { word, headword, word_class, meaning, example, syllables, source }.
 * Throws 400 for something that is not a word, 404 when nothing is known.
 */
async function defineWord({ word: rawWord, sentence, subject, subjectName, classLevel } = {}) {
  const word = normalizeWord(rawWord);
  if (!word) throw fail(400, 'That is not a word we can look up.');
  const band = bandFor(classLevel);
  const contextKey = `${cleanSlug(subject)}|${band}`;

  const saved = await findSaved(word, contextKey);
  // A plain dictionary meaning is replaced once Claude is available.
  if (saved && !(saved.source === 'dictionary' && isClaudeConfigured())) return saved;

  const key = `${word}|${contextKey}`;
  if (!inFlight.has(key)) {
    const job = (async () => {
      let entry = null;
      if (isClaudeConfigured()) {
        try {
          entry = await defineWithClaude({ word, sentence: clip(sentence, 400), subject: clip(subjectName || subject, 60), band });
        } catch (error) {
          logger.error(`Word meanings: Claude failed for "${word}":`, error);
        }
      }
      if (!entry && !saved) {
        try {
          entry = await defineWithDictionary(word);
        } catch (error) {
          logger.warn(`Word meanings: dictionary failed for "${word}": ${error.message}`);
        }
      }
      if (!entry) return saved;
      await save(word, contextKey, entry);
      return { word, ...entry };
    })().finally(() => inFlight.delete(key));
    inFlight.set(key, job);
  }
  const result = await inFlight.get(key);
  if (!result) throw fail(404, "We don't have a meaning for this word yet.");
  return result;
}

module.exports = { defineWord, normalizeWord, bandFor, isClaudeConfigured };
