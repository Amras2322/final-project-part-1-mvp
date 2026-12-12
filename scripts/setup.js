const { sequelize } = require('../src/database/models');

async function setupDatabase() {
  try {
    await sequelize.authenticate();
    // sync() creates missing tables only. It does not delete data in existing tables.
    await sequelize.sync();
    const tables = await sequelize.getQueryInterface().showAllTables();
    console.log('Database setup complete. Tables:', tables.map((t) => t.tableName || t).join(', '));
  } catch (error) {
    console.error('Database setup failed:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

setupDatabase();
