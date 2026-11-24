// models/ArenaItem.js
//
// One Arena question, imported from a K12 topic draft (import_k12_drafts.js).
// Items have no review status of their own: an item is playable only while
// its topic's lesson is published, so the lesson review covers both.
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ArenaItem = sequelize.define('ArenaItem', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    k12_topic_id: { type: DataTypes.STRING(120), allowNull: false },
    // Order within the topic's draft; (k12_topic_id, position) is unique.
    position: { type: DataTypes.SMALLINT, allowNull: false },
    class_level_code: { type: DataTypes.STRING(10), allowNull: false },
    level_group: { type: DataTypes.STRING(20), allowNull: false },
    subject_slug: { type: DataTypes.STRING(80), allowNull: false },
    learning_unit_id: { type: DataTypes.UUID, allowNull: true },
    topic_title: { type: DataTypes.TEXT, allowNull: true },
    round: { type: DataTypes.STRING(20), allowNull: false },
    type: { type: DataTypes.STRING(20), allowNull: false },
    prompt: { type: DataTypes.TEXT, allowNull: false },
    options: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    answer: { type: DataTypes.TEXT, allowNull: false },
    explanation: { type: DataTypes.TEXT, allowNull: true },
    time_limit_seconds: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 15 },
  }, {
    tableName: 'arena_items',
    underscored: true,
    timestamps: true,
  });

  return ArenaItem;
};
