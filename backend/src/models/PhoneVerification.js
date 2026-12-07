// models/PhoneVerification.js
// An SMS code sent to a parent's phone (migrations/20261207_learner_access.sql).
// Once the code is entered, a short-lived proof token stands for "this phone
// was verified" for registering children or finding their accounts.
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('PhoneVerification', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  phone: { type: DataTypes.STRING(20), allowNull: false },
  purpose: { type: DataTypes.STRING(20), allowNull: false },
  code_hash: { type: DataTypes.CHAR(64), allowNull: false },
  attempts: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
  expires_at: { type: DataTypes.DATE, allowNull: false },
  verified_at: { type: DataTypes.DATE, allowNull: true },
  proof_hash: { type: DataTypes.CHAR(64), allowNull: true, unique: true },
  proof_expires_at: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'phone_verifications',
  underscored: true,
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
});
