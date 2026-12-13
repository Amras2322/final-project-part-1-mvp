const { DataTypes } = require('sequelize');
const sequelize = require('../index');

const PlaySession = sequelize.define('PlaySession', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  play_date: {
    // DATEONLY stores YYYY-MM-DD with no time or timezone shift.
    type: DataTypes.DATEONLY,
    allowNull: false,
    validate: {
      notEmpty: { msg: 'Play date is required' },
    },
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  location: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  game_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'Games',
      key: 'id',
    },
  },
  // The User who logged this session. Required for Part 1; Part 2 uses it for ownership checks.
  logged_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'Users',
      key: 'id',
    },
  },
});

module.exports = PlaySession;
