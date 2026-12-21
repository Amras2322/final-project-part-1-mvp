require('dotenv').config({ quiet: true });
const app = require('./app');
const { sequelize } = require('./database/models');
const { config, assertAuthConfig } = require('./config');

const PORT = config.port;

async function startServer() {
  try {
    assertAuthConfig();
    await sequelize.authenticate();
    // Creates missing tables. Never drops data, so it is safe on every boot
    // and a fresh PostgreSQL database is ready without a separate setup step.
    await sequelize.sync();
    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT} (${config.env})`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exitCode = 1;
  }
}

startServer();
