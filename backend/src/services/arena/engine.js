'use strict';
/**
 * Arena game rules. Pure: no database access, so scoring and answer checking
 * can be tested directly and the routes stay thin.
 *
 * Every score is decided here on the server from server-recorded timings; the
 * client only ever sends the answer it chose.
 */
const crypto = require('crypto');

// How each round scores. `bonus` is the most a fast answer adds on top of
// `base`; it shrinks linearly to 0 as the time limit runs out.
const ROUNDS = {
  general: { name: 'General round', base: 100, bonus: 50, penalty: 0, text: 'Questions from across your subjects. Answer correctly to put points on the board.' },
  speed: { name: 'Speed race', base: 50, bonus: 100, penalty: 0, text: 'Quick-fire questions against the clock. The faster you answer, the more you score.' },
  true_false: { name: 'True or false', base: 100, bonus: 0, penalty: 50, text: 'Decide fast. Every right call earns points; every wrong one costs you.' },
  problem: { name: 'Problem round', base: 200, bonus: 100, penalty: 0, text: 'Harder questions that need a little working out before time runs out.' },
  riddle: { name: 'Riddles', base: 150, bonus: 50, penalty: 0, text: 'Read the clues and work out the answer.' },
};
const ROUND_KEYS = Object.keys(ROUNDS);

const MATCH_LENGTH = 10;
// Network and rendering delay we forgive before an answer counts as too late.
const GRACE_MS = 2000;
// A mixed match (and the Daily Challenge) aims for this spread of rounds.
const MIXED_PLAN = { general: 4, true_false: 2, speed: 2, problem: 2 };
const STREAK_STEP = 10;
const STREAK_CAP = 50;
const CHALLENGE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

// ---------------------------------------------------------------------------
// Answer checking
// ---------------------------------------------------------------------------

const ARABIC_MARKS = /[ً-ٰٟـ]/g;
const LEADING_ARTICLE = /^(a|an|the|le|la|les|l'|un|une|des)\s+/;

/** Lower-cases, strips accents, Arabic vowel marks, punctuation and extra spaces. */
function normalizeAnswer(value) {
  return String(value ?? '')
    .replace(/\$/g, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(ARABIC_MARKS, '')
    .toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/[“”"'‘’`.,;:!?()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(LEADING_ARTICLE, '')
    .trim();
}

/** The leading number of an answer like "53 cm", "45°" or "20%", or null. */
function leadingNumber(value) {
  const match = /^-?\d+(\.\d+)?/.exec(normalizeAnswer(value).replace(/\s+/g, ''));
  return match ? Number(match[0]) : null;
}

/**
 * Every written form we accept for a short answer: the answer itself, the
 * part before a bracket, alternatives written "(or X, Y)", an abbreviation in
 * brackets "Oral rehydration solution (ORS)", and the value of "x = 5".
 */
function acceptedForms(answer) {
  const raw = String(answer ?? '').trim();
  const forms = new Set([raw]);
  const bracket = /^(.*?)\s*\((.*)\)\s*$/.exec(raw);
  if (bracket) {
    forms.add(bracket[1]);
    const inside = bracket[2].replace(/^or\s+/i, '');
    inside.split(/,|\bor\b/i).map((part) => part.trim()).filter(Boolean).forEach((part) => forms.add(part));
  }
  const equation = /^\$?\s*[a-z]\s*=\s*(.+?)\s*\$?$/i.exec(raw);
  if (equation) forms.add(equation[1]);
  return [...forms].map(normalizeAnswer).filter(Boolean);
}

function editDistance(a, b) {
  if (a === b) return 0;
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j];
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return previous[b.length];
}

// Small typos are forgiven on longer words only: "Transpiraton" passes, but
// "Ga" must be exactly "Ga".
const typoAllowance = (length) => (length >= 9 ? 2 : length >= 5 ? 1 : 0);

function isCorrect(item, given) {
  if (given === null || given === undefined || String(given).trim() === '') return false;
  if (item.type === 'multiple_choice' || item.type === 'true_false') {
    return normalizeAnswer(given) === normalizeAnswer(item.answer);
  }
  const answer = normalizeAnswer(given);
  const forms = acceptedForms(item.answer);
  if (forms.includes(answer)) return true;
  const expectedNumber = leadingNumber(item.answer);
  if (expectedNumber !== null && /^-?\d+(\.\d+)?$/.test(answer.replace(/\s+/g, ''))) {
    return Number(answer.replace(/\s+/g, '')) === expectedNumber;
  }
  if (/\d/.test(answer)) return false; // numbers must match exactly
  return forms.some((form) => !/\d/.test(form) && editDistance(form, answer) <= typoAllowance(form.length));
}

/** Short answers longer than this many words cannot be typed in a timed round. */
const MAX_SHORT_ANSWER_WORDS = 5;
function isPlayable(question) {
  if (question.type !== 'short_answer') return true;
  const primary = String(question.answer || '').replace(/\(.*\)/, '').trim();
  return primary.split(/\s+/).filter(Boolean).length <= MAX_SHORT_ANSWER_WORDS;
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/**
 * Scores one answer. `elapsedMs` is measured by the server from when the
 * question was served. Returns the points (negative for a wrong true/false)
 * and the streak after this answer. No answer (the clock ran out on the
 * learner's screen) scores like a late one: nothing, and no penalty.
 */
function scoreAnswer({ round, correct, answered = true, elapsedMs, timeLimitSeconds, streakBefore = 0, gentle = false }) {
  const rules = ROUNDS[round] || ROUNDS.general;
  const limitMs = Math.max(1, timeLimitSeconds) * 1000;
  const timedOut = !answered || elapsedMs > limitMs + GRACE_MS;
  // Kindergarten: one star per right answer. No penalties, no speed or streak
  // bonuses, and a slow answer still counts – it is play, not a race.
  if (gentle) {
    const right = answered && correct;
    return { points: right ? 1 : 0, correct: right, timedOut: !answered, streak: right ? streakBefore + 1 : 0, speedBonus: 0, streakBonus: 0 };
  }
  if (timedOut || !correct) {
    // Running out of time is not a wrong call, so it costs nothing.
    return { points: timedOut || !rules.penalty ? 0 : -rules.penalty, correct: false, timedOut, streak: 0, speedBonus: 0, streakBonus: 0 };
  }
  const remaining = Math.max(0, 1 - Math.max(0, elapsedMs) / limitMs);
  const speedBonus = Math.round(rules.bonus * remaining);
  const streak = streakBefore + 1;
  const streakBonus = Math.min(STREAK_CAP, Math.max(0, streak - 2) * STREAK_STEP);
  return { points: rules.base + speedBonus + streakBonus, correct: true, timedOut: false, streak, speedBonus, streakBonus };
}

/** XP a finished match earns towards the learner's level. */
function xpForMatch({ score, mode, class_level_code: classLevel }) {
  // Kindergarten scores are stars (0–10), so they earn a flat amount per star.
  if (isGentleClass(classLevel)) return Math.min(40, 10 + Math.max(0, score) * 3);
  const xp = Math.min(60, 10 + Math.round(Math.max(0, score) / 25));
  return mode === 'daily' ? xp + 20 : xp;
}

/** Kindergarten plays the gentle way: stars, no penalties, no ranks. */
const isGentleClass = (classLevel) => /^KG\d$/.test(String(classLevel || ''));

// ---------------------------------------------------------------------------
// Live finals: scheduled class tournaments where everyone answers the same
// question at the same moment. The phase is worked out from the clock alone,
// so no background worker is needed (the API runs on serverless functions).
// ---------------------------------------------------------------------------

const LIVE = {
  // Two finals a day per class, in Ghana time (UTC): after school and evening.
  slotsUtc: [16, 19],
  lobbySeconds: 120,
  questionSeconds: 20,
  gentleQuestionSeconds: 30,
  revealSeconds: 8,
  questions: 10,
};

/** The scheduled starts of today's and tomorrow's finals, earliest first. */
function liveStarts(now = new Date()) {
  const today = startOfDay(now);
  const starts = [];
  for (const offset of [-1, 0, 1]) {
    for (const hour of LIVE.slotsUtc) {
      const start = new Date(today);
      start.setUTCDate(start.getUTCDate() + offset);
      start.setUTCHours(hour, 0, 0, 0);
      starts.push(start);
    }
  }
  return starts;
}

const liveQuestionSeconds = (gentle) => (gentle ? LIVE.gentleQuestionSeconds : LIVE.questionSeconds);
const liveStepMs = (gentle) => (liveQuestionSeconds(gentle) + LIVE.revealSeconds) * 1000;
const liveDurationMs = (count, gentle) => count * liveStepMs(gentle);

/**
 * Where a live final is at `now`:
 *   upcoming (more than the lobby time away) | lobby | question | reveal | finished
 * with the current question index and the ms left in this phase.
 */
function livePhase({ startsAt, count, gentle = false, now = new Date() }) {
  const start = new Date(startsAt).getTime();
  const t = now.getTime() - start;
  if (t < -LIVE.lobbySeconds * 1000) return { phase: 'upcoming', index: null, remainingMs: -t };
  if (t < 0) return { phase: 'lobby', index: null, remainingMs: -t };
  const step = liveStepMs(gentle);
  const index = Math.floor(t / step);
  if (index >= count) return { phase: 'finished', index: count, remainingMs: 0 };
  const within = t - index * step;
  const questionMs = liveQuestionSeconds(gentle) * 1000;
  return within < questionMs
    ? { phase: 'question', index, remainingMs: questionMs - within, elapsedMs: within }
    : { phase: 'reveal', index, remainingMs: step - within };
}

/** The final to show for a class right now: a running one, else the next. */
function currentLiveStart({ now = new Date(), count = LIVE.questions, gentle = false } = {}) {
  const starts = liveStarts(now);
  const running = starts.find((start) => {
    const { phase } = livePhase({ startsAt: start, count, gentle, now });
    return phase === 'lobby' || phase === 'question' || phase === 'reveal';
  });
  return running || starts.find((start) => start.getTime() > now.getTime());
}

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

function hashSeed(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

/** A deterministic random generator, so a seed always gives the same match. */
function seededRandom(seed) {
  let a = hashSeed(String(seed));
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Picks the questions for a match from `pool` ({id, round, k12_topic_id}).
 * One round: up to MATCH_LENGTH of that round. Mixed: the MIXED_PLAN spread,
 * topped up from any round when a round runs short. Topics are spread out so
 * one topic does not fill a match. Returns item ids in play order.
 */
function pickItems(pool, { round = null, seed, count = MATCH_LENGTH } = {}) {
  const random = seededRandom(seed);
  const candidates = shuffle(round ? pool.filter((item) => item.round === round) : pool, random);
  const usedTopics = new Map();
  const chosen = [];
  const take = (item) => {
    chosen.push(item);
    usedTopics.set(item.k12_topic_id, (usedTopics.get(item.k12_topic_id) || 0) + 1);
  };
  // Prefer one question per topic, then allow repeats if the pool is small.
  const fill = (filter, limit) => {
    for (const maxPerTopic of [1, 2, Infinity]) {
      for (const item of candidates) {
        if (chosen.length >= count || limit() <= 0) return;
        if (chosen.includes(item) || !filter(item)) continue;
        if ((usedTopics.get(item.k12_topic_id) || 0) >= maxPerTopic) continue;
        take(item);
      }
    }
  };
  if (!round) {
    for (const [key, wanted] of Object.entries(MIXED_PLAN)) {
      const start = chosen.length;
      fill((item) => item.round === key, () => wanted - (chosen.length - start));
    }
  }
  fill(() => true, () => count - chosen.length);
  // Mixed matches play rounds in shuffled order rather than grouped.
  return (round ? chosen : shuffle(chosen, random)).map((item) => item.id);
}

/** Option order for one question in one match: shuffled, but stable on reload. */
function optionOrder(item, matchId) {
  const options = Array.isArray(item.options) ? item.options : [];
  if (item.type !== 'multiple_choice') return options;
  return shuffle(options, seededRandom(`${matchId}:${item.id}`));
}

// ---------------------------------------------------------------------------
// Dates, names, codes
// ---------------------------------------------------------------------------

// Ghana keeps UTC all year, so the school day and the UTC day agree.
const dayKey = (date = new Date()) => date.toISOString().slice(0, 10);

/** Monday 00:00 UTC of the week containing `date`. */
function startOfWeek(date = new Date()) {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
}

const startOfDay = (date = new Date()) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

/**
 * Consecutive days, ending today or yesterday, on which a Daily Challenge was
 * finished. `keys` are YYYY-MM-DD strings.
 */
function dailyStreak(keys, today = new Date()) {
  const played = new Set(keys);
  const cursor = startOfDay(today);
  if (!played.has(dayKey(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (played.has(dayKey(cursor))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

/** Learners appear on leaderboards as first name and last initial only. */
function publicName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Learner';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

function challengeCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i += 1) code += CHALLENGE_ALPHABET[crypto.randomInt(CHALLENGE_ALPHABET.length)];
  return code;
}

const normalizeChallengeCode = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const isChallengeCode = (value) => new RegExp(`^[${CHALLENGE_ALPHABET}]{6}$`).test(value);

module.exports = {
  ROUNDS,
  ROUND_KEYS,
  MATCH_LENGTH,
  GRACE_MS,
  MIXED_PLAN,
  normalizeAnswer,
  acceptedForms,
  isCorrect,
  isPlayable,
  scoreAnswer,
  xpForMatch,
  isGentleClass,
  LIVE,
  liveStarts,
  liveQuestionSeconds,
  liveDurationMs,
  livePhase,
  currentLiveStart,
  seededRandom,
  pickItems,
  optionOrder,
  dayKey,
  startOfDay,
  startOfWeek,
  dailyStreak,
  publicName,
  challengeCode,
  normalizeChallengeCode,
  isChallengeCode,
};
