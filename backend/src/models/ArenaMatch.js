// models/ArenaMatch.js
//
// One learner's run through a set of Arena questions. The server keeps the
// whole game state here (which question is live, when it was served, every
// answer and its points) so scores cannot be decided by the client.
//
//   mode       training | daily | challenge
//   item_ids   the questions in play order
//   answers    [{ item_id, answer, correct, timed_out, points, elapsed_ms }]
//   served_at  when the current question was first shown; null between questions
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ArenaMatch = sequelize.define('ArenaMatch', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id: { type: DataTypes.UUID, allowNull: false },
    mode: { type: DataTypes.STRING(20), allowNull: false },
    class_level_code: { type: DataTypes.STRING(10), allowNull: false },
    subject_slug: { type: DataTypes.STRING(80), allowNull: true },
    round: { type: DataTypes.STRING(20), allowNull: true },
    item_ids: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    answers: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    served_at: { type: DataTypes.DATE, allowNull: true },
    score: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    correct_count: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
    streak: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
    best_streak: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'in_progress' },
    // Daily Challenge only: the YYYY-MM-DD (UTC) day it belongs to.
    daily_key: { type: DataTypes.STRING(10), allowNull: true },
    // Set when the owner shares this finished match as a challenge.
    challenge_code: { type: DataTypes.STRING(12), allowNull: true },
    // Challenge mode only: the shared match this one replays.
    parent_match_id: { type: DataTypes.UUID, allowNull: true },
    xp_awarded: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    completed_at: { type: DataTypes.DATE, allowNull: true },
  }, {
    tableName: 'arena_matches',
    underscored: true,
    timestamps: true,
  });

  ArenaMatch.associate = (models) => {
    ArenaMatch.belongsTo(models.User, { foreignKey: 'user_id', as: 'user', constraints: false });
    ArenaMatch.belongsTo(models.ArenaMatch, { foreignKey: 'parent_match_id', as: 'parent', constraints: false });
  };

  return ArenaMatch;
};
