// models/WordMeaning.js
// A learner-friendly meaning of one word, for one subject and reading level
// (services/glossary/wordMeaning.js). Written once, then served to everyone
// who taps the same word (migrations/20261209_word_meanings.sql).
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('WordMeaning', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  word: { type: DataTypes.STRING(48), allowNull: false },
  // "<subject slug>|<band>": a word can mean different things in Science and
  // in English, and a Basic 2 pupil needs simpler words than a JHS 3 student.
  context_key: { type: DataTypes.STRING(96), allowNull: false },
  headword: { type: DataTypes.STRING(48), allowNull: false },
  word_class: { type: DataTypes.STRING(24), allowNull: true },
  meaning: { type: DataTypes.TEXT, allowNull: false },
  example: { type: DataTypes.TEXT, allowNull: true },
  syllables: { type: DataTypes.STRING(96), allowNull: true },
  source: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'claude' },
}, {
  tableName: 'word_meanings',
  underscored: true,
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [{ unique: true, fields: ['word', 'context_key'] }],
});
