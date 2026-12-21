const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');
require('dotenv').config({ quiet: true });

const storage = process.env.DB_STORAGE || './instance/app.db';

// SQLite needs the storage directory to exist. A fresh clone has no instance/ folder.
if (storage !== ':memory:') {
  const dir = path.dirname(path.resolve(storage));
  fs.mkdirSync(dir, { recursive: true });
}

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage,
  logging: false,
});

module.exports = sequelize;
