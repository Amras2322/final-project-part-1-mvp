const { DataTypes } = require('sequelize');
const sequelize = require('../index');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  username: {
    type: DataTypes.STRING(30),
    allowNull: false,
    unique: true,
    validate: {
      notEmpty: { msg: 'Username is required' },
      len: {
        args: [3, 30],
        msg: 'Username must be 3 to 30 characters',
      },
      is: {
        args: /^[a-zA-Z0-9_.-]+$/,
        msg: 'Username may only contain letters, numbers, dot, dash, and underscore',
      },
    },
  },
  display_name: {
    type: DataTypes.STRING(60),
    allowNull: false,
    validate: {
      notEmpty: { msg: 'Display name is required' },
      len: {
        args: [2, 60],
        msg: 'Display name must be 2 to 60 characters',
      },
    },
  },
  // Only a bcrypt hash is stored. The plain password never reaches the database.
  password_hash: {
    type: DataTypes.STRING(72),
    allowNull: false,
    validate: {
      notEmpty: { msg: 'Password hash is required' },
      len: {
        args: [50, 72],
        msg: 'Password hash is not a valid bcrypt hash',
      },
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
  // Logout bumps this value, which invalidates every token issued before it.
  token_version: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
}, {
  // password_hash never leaves the database layer by default.
  // Login uses User.scope('withPassword') to read it.
  defaultScope: {
    attributes: { exclude: ['password_hash'] },
  },
  scopes: {
    withPassword: {},
  },
});

module.exports = User;
