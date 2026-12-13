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
      isRealDate(value) {
        // An impossible date such as 2026-02-31 casts to 'Invalid date'.
        // Check the value itself, then confirm the date round-trips unchanged.
        // Thank you chatgippity for helping me figure out this nightmare
        // I hate ISO string shenanigans with a fiery passion.
        const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
        const parsed = new Date(`${text}T00:00:00Z`);
        const valid = /^\d{4}-\d{2}-\d{2}$/.test(text)
          && !Number.isNaN(parsed.getTime())
          && parsed.toISOString().slice(0, 10) === text;
        if (!valid) {
          throw new Error('Play date must be a valid date in YYYY-MM-DD format');
        }
      },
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
