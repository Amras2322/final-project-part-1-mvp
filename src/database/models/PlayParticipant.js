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
  },
}, {
  validate: {
    hasUserOrGuest() {
      const hasGuest = typeof this.guest_name === 'string'
        && this.guest_name.trim().length > 0;
      if (!this.user_id && !hasGuest) {
        throw new Error('Participant requires a user_id or a guest_name');
      }
    },
  },
});

module.exports = PlayParticipant;
