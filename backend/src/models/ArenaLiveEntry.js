// models/ArenaLiveEntry.js
//
// One learner playing one live final. `answers` holds one entry per question
// they answered: { index, item_id, answer, correct, points, elapsed_ms }.
// Scores are decided on the server from the shared question clock.
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ArenaLiveEntry = sequelize.define('ArenaLiveEntry', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    session_id: { type: DataTypes.UUID, allowNull: false },
    user_id: { type: DataTypes.UUID, allowNull: false },
    answers: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    score: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    correct_count: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
    streak: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
    xp_awarded: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  }, {
    tableName: 'arena_live_entries',
    underscored: true,
    timestamps: true,
  });

  ArenaLiveEntry.associate = (models) => {
    ArenaLiveEntry.belongsTo(models.User, { foreignKey: 'user_id', as: 'user', constraints: false });
    ArenaLiveEntry.belongsTo(models.ArenaLiveSession, { foreignKey: 'session_id', as: 'session', constraints: false });
  };

  return ArenaLiveEntry;
};
