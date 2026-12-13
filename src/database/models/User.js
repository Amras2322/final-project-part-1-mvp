const { DataTypes } = require('sequelize');
const sequelize = require('../index');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  username: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      notEmpty: { msg: 'Username is required' },
    },
  },
  display_name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: { msg: 'Display name is required' },
    },
  },
  // Auth arrives in Part 2. Store the hash field now to avoid a migration then.
  password_hash: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: { msg: 'Password hash is required' },
    },
  },
  role: {
    type: DataTypes.ENUM('user', 'admin'),
    allowNull: false,
    defaultValue: 'user',
    validate: {
      // SQLite stores ENUM as text and does not enforce the list. Validate here.
      isIn: {
        args: [['user', 'admin']],
        msg: 'Role must be user or admin',
      },
    },
  },
});

module.exports = User;
