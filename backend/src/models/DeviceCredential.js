// models/DeviceCredential.js
// An account remembered on one device (migrations/20261207_learner_access.sql).
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('DeviceCredential', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  user_id: { type: DataTypes.UUID, allowNull: false },
  token_hash: { type: DataTypes.CHAR(64), allowNull: false, unique: true },
  device_id: { type: DataTypes.STRING(64), allowNull: true },
  label: { type: DataTypes.STRING(120), allowNull: true },
  last_used_at: { type: DataTypes.DATE, allowNull: true },
  revoked_at: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'device_credentials',
  underscored: true,
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
});
