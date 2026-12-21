const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');
const { config } = require('../config');

let sequelize;

if (config.databaseUrl) {
  // Production: PostgreSQL on Render. DATABASE_URL turns SQLite off.
  sequelize = new Sequelize(config.databaseUrl, {
    dialect: 'postgres',
    logging: false,
    dialectOptions: config.dbSsl
      ? { ssl: { require: true, rejectUnauthorized: false } }
      : {},
  });
} else {
  // Local development and tests use SQLite.
  const storage = config.dbStorage;

  // SQLite needs the storage directory to exist. A fresh clone has no instance/ folder.
  if (storage !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(storage)), { recursive: true });
  }

  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage,
    logging: false,
  });
}

module.exports = sequelize;
