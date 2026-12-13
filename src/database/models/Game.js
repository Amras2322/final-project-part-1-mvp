const { DataTypes } = require('sequelize');
const sequelize = require('../index');

const Game = sequelize.define('Game', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      notEmpty: { msg: 'Game title is required' },
    },
  },
  publisher: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  min_players: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: {
      isInt: { msg: 'Minimum players must be a whole number' },
      min: { args: [1], msg: 'Minimum players must be at least 1' },
    },
  },
  max_players: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: {
      isInt: { msg: 'Maximum players must be a whole number' },
      min: { args: [1], msg: 'Maximum players must be at least 1' },
    },
  },
  is_cooperative: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    validate: {
      isIn: { args: [[true, false]], msg: 'Is cooperative must be true or false' },
    },
  },
}, {
  validate: {
    maxAtLeastMin() {
      if (this.max_players !== null && this.min_players !== null
        && this.max_players < this.min_players) {
        throw new Error('Maximum players must not be less than minimum players');
      }
    },
  },
});

module.exports = Game;
