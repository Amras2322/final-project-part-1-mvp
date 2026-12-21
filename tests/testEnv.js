// Runs before each test file loads any app code.
// Tests use a private in-memory database. The dev database stays untouched.
process.env.DB_STORAGE = ':memory:';
process.env.NODE_ENV = 'test';
// A fixed secret, so suites do not depend on a local .env file.
process.env.JWT_SECRET = 'test-secret-value-that-is-long-enough';
process.env.JWT_EXPIRES_IN = '1h';
