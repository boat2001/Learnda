'use strict';
/**
 * Class tournaments.
 *
 * Every class has two things going on:
 *   - the weekly tournament: every Arena match finished Monday–Sunday adds to
 *     the class board, and the page shows who is playing right now;
 *   - live finals at fixed times (engine.LIVE.slotsUtc): everyone in the class
 *     answers the same question at the same moment, with a shared countdown.
 *
 * Anyone can watch any class (players appear as first name + initial).
 * Only learners whose own class it is can play.
 *
 * Phases come from the clock (engine.livePhase), not from a worker, because
 * the API runs on serverless functions. Pages poll for updates.
 */
const { QueryTypes, UniqueConstraintError } = require('sequelize');
const models = require('../../models');
const { getUnitsTaughtAt } = require('../subjectAccessService');
const { getClassLevel } = require('../../config/educationStructure');
const gamificationService = require('../gamificationService');
const logger = require('../../config/logger');
const engine = require('./engine');
const store = require('./arenaStore');

const { ArenaLiveSession, ArenaLiveEntry, sequelize } = models;

const MIN_LIVE_ITEMS = 3;
// A match counts as "playing now" if it changed this recently.
const PLAYING_NOW_MS = 3 * 60 * 1000;
const ACTIVE_USER = "COALESCE(u.account_status, 'active') NOT IN ('deleted', 'blocked')";

// Many pages poll the same class at once: share the public part briefly per
// function instance. Learner-specific fields are never cached.
const CACHE_MS = 1500;
const cache = new Map();
async function cached(key, build) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = await build();
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return value;
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

async function classPool(classLevel) {
  const units = await getUnitsTaughtAt(models, classLevel);
  return store.loadPool({ classLevel, slugs: units.map((unit) => unit.slug) });
}

/** The final starting at `startsAt` for this class, created the first time it is asked for. */
async function getOrCreateSession(classLevel, startsAt) {
  const existing = await ArenaLiveSession.findOne({ where: { class_level_code: classLevel, starts_at: startsAt } });
  if (existing) return existing;
  const pool = await classPool(classLevel);
  const itemIds = engine.pickItems(pool, { seed: `live:${classLevel}:${startsAt.toISOString()}`, count: engine.LIVE.questions });
  if (itemIds.length < MIN_LIVE_ITEMS) return null;
  try {
    return await ArenaLiveSession.create({
      class_level_code: classLevel,
      starts_at: startsAt,
      item_ids: itemIds,
      gentle: engine.isGentleClass(classLevel),
    });
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) throw error;
    return ArenaLiveSession.findOne({ where: { class_level_code: classLevel, starts_at: startsAt } });
  }
}

/** The running final for a class, else the next one. */
async function currentSession(classLevel, now = new Date()) {
  const gentle = engine.isGentleClass(classLevel);
  const startsAt = engine.currentLiveStart({ now, gentle });
  return startsAt ? getOrCreateSession(classLevel, startsAt) : null;
}

const phaseOf = (session, now = new Date()) => engine.livePhase({
  startsAt: session.starts_at,
  count: session.item_ids.length,
  gentle: session.gentle,
  now,
});

/** A live question as players see it: no answer until the reveal. */
function serializeLiveQuestion(session, item, { reveal }) {
  return {
    item_id: item.id,
    round: item.round,
    round_name: store.roundName(item.round),
    type: item.type,
    prompt: item.prompt,
    options: engine.optionOrder(item, session.id),
    subject_slug: item.subject_slug,
    topic_title: item.topic_title,
    time_limit_seconds: engine.liveQuestionSeconds(session.gentle),
    ...(reveal ? { answer: item.answer, explanation: item.explanation } : {}),
  };
}

/**
 * While a question is open (`hideIndex`), its points are left out, so the
 * board cannot give away who got it right before the reveal.
 */
async function sessionScoreboard(session, { hideIndex = null, limit = 20 } = {}) {
  const rows = await sequelize.query(
    `WITH shown AS (
       SELECT e.user_id, e.created_at, e.answers, u.full_name,
              GREATEST(0, e.score - COALESCE((
                SELECT SUM((a->>'points')::int) FROM jsonb_array_elements(e.answers) a
                WHERE (a->>'index')::int = :hideIndex), 0))::int AS score,
              (e.correct_count - COALESCE((
                SELECT COUNT(*) FROM jsonb_array_elements(e.answers) a
                WHERE (a->>'index')::int = :hideIndex AND (a->>'correct')::boolean), 0))::int AS correct_count
       FROM arena_live_entries e JOIN users u ON u.id = e.user_id
       WHERE e.session_id = :sessionId AND ${ACTIVE_USER}
     )
     SELECT *, RANK() OVER (ORDER BY score DESC) AS rank
     FROM shown ORDER BY score DESC, created_at ASC LIMIT :limit`,
    { replacements: { sessionId: session.id, limit, hideIndex: hideIndex ?? -1 }, type: QueryTypes.SELECT },
  );
  const [{ total }] = await sequelize.query(
    'SELECT COUNT(*)::int AS total FROM arena_live_entries WHERE session_id = :sessionId',
    { replacements: { sessionId: session.id }, type: QueryTypes.SELECT },
  );
  return {
    players: Number(total) || 0,
    entries: rows.map((row) => ({
      // Kindergarten finals show stars without ranks.
      rank: session.gentle ? null : Number(row.rank),
      user_id: row.user_id,
      name: engine.publicName(row.full_name),
      score: Number(row.score) || 0,
      correct: Number(row.correct_count) || 0,
      answered: Array.isArray(row.answers) ? row.answers.length : 0,
    })),
  };
}

/** How many players answered the current question, and how many got it right. */
async function questionTally(session, index) {
  const [row] = await sequelize.query(
    `SELECT COUNT(*)::int AS answered,
            COUNT(*) FILTER (WHERE (a->>'correct')::boolean)::int AS correct
     FROM arena_live_entries e, jsonb_array_elements(e.answers) a
     WHERE e.session_id = :sessionId AND (a->>'index')::int = :index`,
    { replacements: { sessionId: session.id, index }, type: QueryTypes.SELECT },
  );
  return { answered: Number(row?.answered) || 0, correct: Number(row?.correct) || 0 };
}

/** The public view of a final: phase, the live question, the scoreboard. */
async function publicFinal(classLevel, now = new Date()) {
  const session = await currentSession(classLevel, now);
  if (!session) return null;
  const phase = phaseOf(session, now);
  let question = null;
  let tally = null;
  if (phase.phase === 'question' || phase.phase === 'reveal') {
    const items = await store.loadItems([session.item_ids[phase.index]]);
    const item = items.get(session.item_ids[phase.index]);
    if (item) question = serializeLiveQuestion(session, item, { reveal: phase.phase === 'reveal' });
    tally = await questionTally(session, phase.index);
  }
  const board = await sessionScoreboard(session, { hideIndex: phase.phase === 'question' ? phase.index : null });
  return {
    session_id: session.id,
    starts_at: session.starts_at,
    gentle: session.gentle,
    phase: phase.phase,
    index: phase.index,
    total: session.item_ids.length,
    remaining_ms: phase.remainingMs,
    question_seconds: engine.liveQuestionSeconds(session.gentle),
    reveal_seconds: engine.LIVE.revealSeconds,
    lobby_seconds: engine.LIVE.lobbySeconds,
    question,
    tally,
    scoreboard: board,
  };
}

// ---------------------------------------------------------------------------
// Weekly tournament
// ---------------------------------------------------------------------------

/** Matches in this class that moved in the last few minutes. */
async function playingNow(classLevel, now = new Date(), limit = 12) {
  const rows = await sequelize.query(
    `SELECT m.id, m.mode, m.score, m.correct_count, m.answers, m.item_ids, m.updated_at, u.full_name
     FROM arena_matches m JOIN users u ON u.id = m.user_id
     WHERE m.class_level_code = :classLevel AND m.status = 'in_progress'
       AND m.updated_at >= :since AND ${ACTIVE_USER}
     ORDER BY m.updated_at DESC LIMIT :limit`,
    { replacements: { classLevel, since: new Date(now.getTime() - PLAYING_NOW_MS), limit }, type: QueryTypes.SELECT },
  );
  return rows.map((row) => ({
    match_id: row.id,
    name: engine.publicName(row.full_name),
    mode: row.mode,
    score: Number(row.score) || 0,
    correct: Number(row.correct_count) || 0,
    answered: Array.isArray(row.answers) ? row.answers.length : 0,
    total: Array.isArray(row.item_ids) ? row.item_ids.length : 0,
    updated_at: row.updated_at,
  }));
}

/** Everything a tournament page shows for one class (public; cached briefly). */
async function tournamentView(classLevel, now = new Date()) {
  return cached(`view:${classLevel}`, async () => {
    const gentle = engine.isGentleClass(classLevel);
    const [final, week, live] = await Promise.all([
      publicFinal(classLevel, now),
      store.leaderboard({ classLevel, period: 'week', userId: null, limit: 20, now }),
      playingNow(classLevel, now),
    ]);
    return {
      class_level: classLevel,
      class_label: getClassLevel(classLevel)?.label || classLevel,
      gentle,
      final,
      week: {
        since: week.since,
        participants: week.participants,
        entries: week.entries.map(({ is_current_user: _mine, ...entry }) => (gentle ? { ...entry, rank: null } : entry)),
      },
      playing_now: live,
    };
  });
}

/** One row per class for the tournaments list (public; cached briefly). */
async function tournamentsOverview(classCodes, now = new Date()) {
  return cached('overview', async () => {
    const [weekRows, liveRows] = await Promise.all([
      sequelize.query(
        `SELECT class_level_code, COUNT(DISTINCT user_id)::int AS players
         FROM arena_matches WHERE status = 'completed' AND completed_at >= :since
         GROUP BY class_level_code`,
        { replacements: { since: engine.startOfWeek(now) }, type: QueryTypes.SELECT },
      ),
      sequelize.query(
        `SELECT class_level_code, COUNT(*)::int AS playing
         FROM arena_matches WHERE status = 'in_progress' AND updated_at >= :since
         GROUP BY class_level_code`,
        { replacements: { since: new Date(now.getTime() - PLAYING_NOW_MS) }, type: QueryTypes.SELECT },
      ),
    ]);
    const weekBy = new Map(weekRows.map((row) => [row.class_level_code, Number(row.players) || 0]));
    const liveBy = new Map(liveRows.map((row) => [row.class_level_code, Number(row.playing) || 0]));
    return classCodes.map((code) => {
      const gentle = engine.isGentleClass(code);
      const startsAt = engine.currentLiveStart({ now, gentle });
      const phase = startsAt
        ? engine.livePhase({ startsAt, count: engine.LIVE.questions, gentle, now })
        : null;
      return {
        class_level: code,
        class_label: getClassLevel(code)?.label || code,
        gentle,
        week_players: weekBy.get(code) || 0,
        playing_now: liveBy.get(code) || 0,
        final: startsAt ? { starts_at: startsAt, phase: phase.phase, remaining_ms: phase.remainingMs } : null,
      };
    });
  });
}

// ---------------------------------------------------------------------------
// Playing a final
// ---------------------------------------------------------------------------

class LiveError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Awards XP once, after the final is over. */
async function awardLiveXp(entry, session) {
  if (entry.xp_awarded > 0 || !entry.answers.length) return;
  const xp = engine.xpForMatch({ score: entry.score, mode: 'live', class_level_code: session.class_level_code }) + 10;
  const [claimed] = await ArenaLiveEntry.update({ xp_awarded: xp }, { where: { id: entry.id, xp_awarded: 0 } });
  if (!claimed) return;
  try {
    await gamificationService.addXP(entry.user_id, xp, 'arena_live_final', { session_id: session.id, score: entry.score });
  } catch (error) {
    logger.error(`Arena live XP award failed for entry ${entry.id}: ${error.message}`);
    await ArenaLiveEntry.update({ xp_awarded: 0 }, { where: { id: entry.id } });
  }
}

/** The signed-in learner's part of a final: joined, score, this question's answer. */
async function myFinal(session, userId, now = new Date()) {
  const entry = await ArenaLiveEntry.findOne({ where: { session_id: session.id, user_id: userId } });
  if (!entry) return { joined: false };
  const phase = phaseOf(session, now);
  if (phase.phase === 'finished') await awardLiveXp(entry, session);
  const current = phase.index !== null ? entry.answers.find((a) => a.index === phase.index) || null : null;
  // Like the board, keep this question's points out until the reveal.
  const hidden = phase.phase === 'question' && current;
  return {
    joined: true,
    score: hidden ? Math.max(0, entry.score - current.points) : entry.score,
    correct: hidden && current.correct ? entry.correct_count - 1 : entry.correct_count,
    streak: entry.streak,
    answered_current: Boolean(current),
    // Whether it was right is only shown once the answer is revealed.
    current_result: current && phase.phase !== 'question' ? { correct: current.correct, points: current.points, answer: current.answer } : null,
    xp_awarded: entry.xp_awarded,
  };
}

async function sessionForClass(classLevel, sessionId) {
  const session = await ArenaLiveSession.findByPk(sessionId);
  if (!session || session.class_level_code !== classLevel) throw new LiveError(404, 'That final was not found.');
  return session;
}

async function joinFinal({ classLevel, sessionId, userId, now = new Date() }) {
  const session = await sessionForClass(classLevel, sessionId);
  const { phase } = phaseOf(session, now);
  if (phase === 'upcoming') throw new LiveError(409, 'The lobby opens a couple of minutes before the final starts.');
  if (phase === 'finished') throw new LiveError(409, 'This final has finished. Catch the next one!');
  try {
    await ArenaLiveEntry.create({ session_id: session.id, user_id: userId });
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) throw error;
  }
  return session;
}

async function answerFinal({ classLevel, sessionId, userId, index, answer, now = new Date() }) {
  const session = await sessionForClass(classLevel, sessionId);
  const phase = phaseOf(session, now);
  if (phase.phase !== 'question' || phase.index !== Number(index)) {
    throw new LiveError(409, 'Time is up for that question.');
  }
  const items = await store.loadItems([session.item_ids[phase.index]]);
  const item = items.get(session.item_ids[phase.index]);
  if (!item) throw new LiveError(409, 'That question is no longer available.');

  return sequelize.transaction(async (transaction) => {
    const entry = await ArenaLiveEntry.findOne({
      where: { session_id: session.id, user_id: userId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!entry) throw new LiveError(403, 'Join the final first.');
    if (entry.answers.some((a) => a.index === phase.index)) throw new LiveError(409, 'You have already answered this question.');
    const given = answer === null || answer === undefined ? null : String(answer).slice(0, 200);
    const scored = engine.scoreAnswer({
      round: item.round,
      correct: engine.isCorrect(item, given),
      answered: given !== null && given.trim() !== '',
      elapsedMs: phase.elapsedMs,
      timeLimitSeconds: engine.liveQuestionSeconds(session.gentle),
      // Streaks only continue across consecutive questions.
      streakBefore: entry.answers.some((a) => a.index === phase.index - 1) ? entry.streak : 0,
      gentle: session.gentle,
    });
    entry.answers = [...entry.answers, {
      index: phase.index,
      item_id: item.id,
      answer: given,
      correct: scored.correct,
      points: scored.points,
      elapsed_ms: Math.round(phase.elapsedMs),
    }];
    entry.score = Math.max(0, entry.score + scored.points);
    entry.correct_count += scored.correct ? 1 : 0;
    entry.streak = scored.streak;
    await entry.save({ transaction });
    // The result stays hidden until the reveal, so nobody can pass it on.
    return { recorded: true };
  });
}

module.exports = {
  LiveError,
  tournamentView,
  tournamentsOverview,
  currentSession,
  myFinal,
  joinFinal,
  answerFinal,
};
