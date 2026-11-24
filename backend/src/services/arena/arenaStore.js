'use strict';
/**
 * Database side of the Arena: the question pool a learner may play, match
 * serialization and leaderboards. Game rules live in ./engine.js.
 */
const { Op, QueryTypes } = require('sequelize');
const models = require('../../models');
const engine = require('./engine');

const { ArenaItem, ArenaMatch, sequelize } = models;

// An item is playable while its topic's lesson is published. The class filter
// on lessons keeps the sub-query on its (class_level_code) index.
const PUBLISHED_TOPIC = `ai.k12_topic_id IN (
  SELECT l.metadata->>'k12_topic_id' FROM lessons l
  WHERE l.status = 'published' AND l.class_level_code = :classLevel
)`;

/**
 * The learner's playable pool: their own class, their visible subjects only
 * (which already applies SHS pathway rules), optionally one subject and round.
 */
async function loadPool({ classLevel, slugs, subject = null, round = null }) {
  if (!slugs.length) return [];
  return sequelize.query(
    `SELECT ai.id, ai.round, ai.k12_topic_id, ai.subject_slug
     FROM arena_items ai
     WHERE ai.class_level_code = :classLevel AND ai.subject_slug IN (:slugs)
       ${subject ? 'AND ai.subject_slug = :subject' : ''}
       ${round ? 'AND ai.round = :round' : ''}
       AND ${PUBLISHED_TOPIC}`,
    { replacements: { classLevel, slugs, subject, round }, type: QueryTypes.SELECT },
  );
}

/** Playable item counts by subject and round, for the Arena hub. */
async function poolCounts({ classLevel, slugs }) {
  if (!slugs.length) return [];
  const rows = await sequelize.query(
    `SELECT ai.subject_slug, ai.round, COUNT(*)::int AS count
     FROM arena_items ai
     WHERE ai.class_level_code = :classLevel AND ai.subject_slug IN (:slugs) AND ${PUBLISHED_TOPIC}
     GROUP BY ai.subject_slug, ai.round`,
    { replacements: { classLevel, slugs }, type: QueryTypes.SELECT },
  );
  return rows.map((row) => ({ ...row, count: Number(row.count) || 0 }));
}

async function loadItems(ids, transaction) {
  if (!ids.length) return new Map();
  const items = await ArenaItem.findAll({ where: { id: { [Op.in]: ids } }, transaction });
  return new Map(items.map((item) => [item.id, item]));
}

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

const roundName = (round) => (round ? engine.ROUNDS[round]?.name || 'Arena round' : 'Mixed rounds');

function summarize(match) {
  const total = (match.item_ids || []).length;
  return {
    id: match.id,
    mode: match.mode,
    status: match.status,
    class_level_code: match.class_level_code,
    subject_slug: match.subject_slug,
    round: match.round,
    round_name: roundName(match.round),
    daily_key: match.daily_key,
    total,
    answered: (match.answers || []).length,
    score: match.score,
    correct_count: match.correct_count,
    streak: match.streak,
    best_streak: match.best_streak,
    accuracy: total ? Math.round((match.correct_count / total) * 100) : 0,
    xp_awarded: match.xp_awarded,
    challenge_code: match.challenge_code,
    created_at: match.created_at || match.createdAt,
    completed_at: match.completed_at,
  };
}

/** The live question, without its answer. */
function serializeQuestion(match, item, now = new Date()) {
  const index = (match.answers || []).length;
  const limitMs = item.time_limit_seconds * 1000;
  const elapsed = match.served_at ? now - new Date(match.served_at) : 0;
  return {
    index,
    total: match.item_ids.length,
    item_id: item.id,
    round: item.round,
    round_name: roundName(item.round),
    type: item.type,
    prompt: item.prompt,
    options: engine.optionOrder(item, match.id),
    subject_slug: item.subject_slug,
    topic_title: item.topic_title,
    time_limit_seconds: item.time_limit_seconds,
    time_remaining_ms: Math.max(0, limitMs - elapsed),
    max_points: (engine.ROUNDS[item.round] || engine.ROUNDS.general).base + (engine.ROUNDS[item.round] || engine.ROUNDS.general).bonus,
  };
}

/** Every question with the learner's answer, for the results screen. */
function serializeReview(match, items) {
  return (match.answers || []).map((entry, index) => {
    const item = items.get(entry.item_id);
    return {
      index,
      item_id: entry.item_id,
      available: Boolean(item),
      round: item?.round || null,
      round_name: item ? roundName(item.round) : null,
      type: item?.type || null,
      prompt: item?.prompt || 'This question has been removed.',
      options: item ? engine.optionOrder(item, match.id) : [],
      answer: item?.answer || null,
      explanation: item?.explanation || null,
      subject_slug: item?.subject_slug || null,
      given: entry.answer,
      correct: entry.correct,
      timed_out: entry.timed_out,
      points: entry.points,
      elapsed_ms: entry.elapsed_ms,
    };
  });
}

// ---------------------------------------------------------------------------
// Leaderboards
// ---------------------------------------------------------------------------

const ACTIVE_USER = "COALESCE(u.account_status, 'active') NOT IN ('deleted', 'blocked')";

/**
 * `period`: "today" ranks today's Daily Challenge scores; "week" ranks the
 * total of every finished match since Monday. Always one class.
 */
async function leaderboard({ classLevel, period, userId, limit = 20, now = new Date() }) {
  const today = period === 'today';
  const scored = today
    ? `SELECT m.user_id, m.score AS points, m.correct_count AS correct, 1 AS matches, m.completed_at AS reached_at
       FROM arena_matches m
       WHERE m.mode = 'daily' AND m.status = 'completed' AND m.class_level_code = :classLevel AND m.daily_key = :dailyKey`
    : `SELECT m.user_id, SUM(m.score)::int AS points, SUM(m.correct_count)::int AS correct,
              COUNT(*)::int AS matches, MAX(m.completed_at) AS reached_at
       FROM arena_matches m
       WHERE m.status = 'completed' AND m.class_level_code = :classLevel AND m.completed_at >= :since
       GROUP BY m.user_id`;
  const ranked = `WITH scored AS (${scored}),
    ranked AS (
      SELECT s.*, u.full_name, u.avatar_url,
             RANK() OVER (ORDER BY s.points DESC) AS rank,
             ROW_NUMBER() OVER (ORDER BY s.points DESC, s.reached_at ASC) AS position
      FROM scored s JOIN users u ON u.id = s.user_id
      WHERE ${ACTIVE_USER}
    )`;
  const replacements = {
    classLevel,
    dailyKey: engine.dayKey(now),
    since: engine.startOfWeek(now),
    userId: userId || null,
    limit,
  };
  const [rows, mine, [{ total }]] = await Promise.all([
    sequelize.query(`${ranked} SELECT * FROM ranked ORDER BY position LIMIT :limit`, { replacements, type: QueryTypes.SELECT }),
    userId
      ? sequelize.query(`${ranked} SELECT * FROM ranked WHERE user_id = :userId`, { replacements, type: QueryTypes.SELECT })
      : [],
    sequelize.query(`${ranked} SELECT COUNT(*)::int AS total FROM ranked`, { replacements, type: QueryTypes.SELECT }),
  ]);
  const entry = (row) => ({
    rank: Number(row.rank),
    user_id: row.user_id,
    name: engine.publicName(row.full_name),
    avatar_url: row.avatar_url || null,
    points: Number(row.points) || 0,
    correct: Number(row.correct) || 0,
    matches: Number(row.matches) || 0,
    is_current_user: Boolean(userId) && String(row.user_id) === String(userId),
  });
  return {
    period: today ? 'today' : 'week',
    class_level_code: classLevel,
    since: today ? engine.startOfDay(now) : engine.startOfWeek(now),
    participants: Number(total) || 0,
    entries: rows.map(entry),
    me: mine[0] ? entry(mine[0]) : null,
  };
}

/** Lifetime Arena numbers for the hub. */
async function learnerStats(userId) {
  const [row] = await sequelize.query(
    `SELECT COUNT(*)::int AS matches,
            COALESCE(MAX(score), 0)::int AS best_score,
            COALESCE(SUM(correct_count), 0)::int AS correct,
            COALESCE(SUM(jsonb_array_length(item_ids)), 0)::int AS questions,
            COALESCE(SUM(xp_awarded), 0)::int AS xp
     FROM arena_matches WHERE user_id = :userId AND status = 'completed'`,
    { replacements: { userId }, type: QueryTypes.SELECT },
  );
  const dailyKeys = await ArenaMatch.findAll({
    attributes: ['daily_key'],
    where: { user_id: userId, mode: 'daily', status: 'completed' },
    order: [['daily_key', 'DESC']],
    limit: 400,
    raw: true,
  });
  return {
    matches_played: row.matches,
    best_score: row.best_score,
    accuracy: row.questions ? Math.round((row.correct / row.questions) * 100) : 0,
    xp_earned: row.xp,
    daily_streak: engine.dailyStreak(dailyKeys.map((m) => m.daily_key)),
  };
}

/** Everyone who has finished one shared challenge, owner included. */
async function challengeStandings(parent) {
  const rows = await sequelize.query(
    `SELECT m.id, m.user_id, m.score, m.correct_count, m.completed_at, u.full_name,
            RANK() OVER (ORDER BY m.score DESC) AS rank
     FROM arena_matches m JOIN users u ON u.id = m.user_id
     WHERE (m.id = :parentId OR m.parent_match_id = :parentId) AND m.status = 'completed' AND ${ACTIVE_USER}
     ORDER BY m.score DESC, m.completed_at ASC LIMIT 20`,
    { replacements: { parentId: parent.id }, type: QueryTypes.SELECT },
  );
  return rows.map((row) => ({
    rank: Number(row.rank),
    match_id: row.id,
    user_id: row.user_id,
    name: engine.publicName(row.full_name),
    score: row.score,
    correct_count: row.correct_count,
    is_owner: row.id === parent.id,
  }));
}

module.exports = {
  loadPool,
  poolCounts,
  loadItems,
  roundName,
  summarize,
  serializeQuestion,
  serializeReview,
  leaderboard,
  learnerStats,
  challengeStandings,
};
