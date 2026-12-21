// Central configuration. Every environment read lives here, so the rest of the
// code never touches process.env directly.
require('dotenv').config({ quiet: true });

const env = process.env.NODE_ENV || 'development';

function positiveInt(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

const config = {
  env,
  isTest: env === 'test',
  isProduction: env === 'production',
  port: positiveInt(process.env.PORT, 3000),

  // Auth
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  bcryptRounds: positiveInt(process.env.BCRYPT_ROUNDS, 10),

  // Database. DATABASE_URL switches the app from SQLite to PostgreSQL.
  databaseUrl: process.env.DATABASE_URL || '',
  dbStorage: process.env.DB_STORAGE || './instance/app.db',
  dbSsl: process.env.DB_SSL === 'true',
};

// Called at server start and whenever a token is signed or verified.
// Setup and seed stay usable before .env exists.
function assertAuthConfig() {
  if (config.jwtSecret.length < 16) {
    throw new Error(
      'JWT_SECRET is missing or shorter than 16 characters. '
      + 'Copy .env.example to .env and set a long random value.',
    );
  }
}

module.exports = { config, assertAuthConfig };
