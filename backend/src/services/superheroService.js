// Superheroes: learners and grown-ups who bring their friends to Learnda.
//
// A friend counts once they have registered through the referrer's invite link
// (users.referred_by_user_id) and finished at least one lesson. Friends who
// have registered but not finished a lesson yet are "on their way".
// The levels themselves live in the frontend (constants/ladders.js); the
// server only counts.
const { sequelize } = require('../models');

// A referred friend who has finished at least one lesson.
const FINISHED_A_LESSON = `EXISTS (
  SELECT 1 FROM content_engagements ce
  JOIN lessons l ON l.id = ce.content_id
  WHERE ce.user_id = f.id AND ce.action = 'complete'
)`;

/** Everyone who has brought in at least one friend, most friends first. */
async function listSuperheroes({ limit = 200 } = {}) {
  const rows = await sequelize.query(
    `SELECT r.id, r.full_name, r.avatar_url, COUNT(f.id)::int AS friends
     FROM users f
     JOIN users r ON r.id = f.referred_by_user_id AND r.deleted_at IS NULL
     WHERE f.deleted_at IS NULL AND f.id <> r.id AND ${FINISHED_A_LESSON}
     GROUP BY r.id, r.full_name, r.avatar_url
     ORDER BY friends DESC, MIN(f.created_at) ASC
     LIMIT :limit`,
    { replacements: { limit }, type: sequelize.QueryTypes.SELECT }
  );
  return rows.map((row) => ({
    id: row.id,
    full_name: row.full_name,
    avatar_url: row.avatar_url,
    friends: Number(row.friends) || 0,
  }));
}

/** The signed-in user's own numbers: friends brought in and friends on the way. */
async function getMyHeroStats(userId) {
  const [row] = await sequelize.query(
    `SELECT
       COUNT(*) FILTER (WHERE ${FINISHED_A_LESSON})::int AS friends,
       COUNT(*) FILTER (WHERE NOT ${FINISHED_A_LESSON})::int AS waiting
     FROM users f
     WHERE f.referred_by_user_id = :userId AND f.deleted_at IS NULL AND f.id <> :userId`,
    { replacements: { userId }, type: sequelize.QueryTypes.SELECT }
  );
  return { friends: Number(row?.friends) || 0, waiting: Number(row?.waiting) || 0 };
}

module.exports = { listSuperheroes, getMyHeroStats };
