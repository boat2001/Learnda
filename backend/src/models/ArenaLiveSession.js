// models/ArenaLiveSession.js
//
// One scheduled live final for one class: everyone in the class answers the
// same questions at the same moment. Which question is live is worked out
// from `starts_at` and the clock (services/arena/engine.js livePhase), so the
// row only needs the questions. Created on first request, one per
// (class_level_code, starts_at).
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ArenaLiveSession = sequelize.define('ArenaLiveSession', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    class_level_code: { type: DataTypes.STRING(10), allowNull: false },
    starts_at: { type: DataTypes.DATE, allowNull: false },
    item_ids: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    // Kindergarten finals play the gentle way: stars, longer timers, no ranks.
    gentle: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  }, {
    tableName: 'arena_live_sessions',
    underscored: true,
    timestamps: true,
  });

  return ArenaLiveSession;
};
