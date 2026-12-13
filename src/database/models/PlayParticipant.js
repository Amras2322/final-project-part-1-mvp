const { DataTypes } = require('sequelize');
const sequelize = require('../index');

const PlayParticipant = sequelize.define('PlayParticipant', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  session_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'PlaySessions',
      key: 'id',
    },
  },
  // Null for guests. A guest row uses guest_name instead.
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'Users',
      key: 'id',
    },
  },
  guest_name: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  score: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      isInt: { msg: 'Score must be a whole number' },
    },
  },
  faction: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  is_winner: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    validate: {
      isIn: { args: [[true, false]], msg: 'Is winner must be true or false' },
    },
  },
}, {
  // One row per player per session. SQLite treats NULLs as distinct,
  // so guest rows (user_id NULL) and user rows (guest_name NULL)
  // do not conflict with each other.
  indexes: [
    { unique: true, fields: ['session_id', 'user_id'] },
    { unique: true, fields: ['session_id', 'guest_name'] },
  ],
  validate: {
    hasUserOrGuest() {
      const hasUser = this.user_id !== null && this.user_id !== undefined;
      const hasGuest = typeof this.guest_name === 'string'
        && this.guest_name.trim().length > 0;
      if (!hasUser && !hasGuest) {
        throw new Error('Participant requires a user_id or a guest_name');
      }
      if (hasUser && hasGuest) {
        throw new Error('Participant must be a user or a guest, not both');
      }
    },
  },
});

module.exports = PlayParticipant;
