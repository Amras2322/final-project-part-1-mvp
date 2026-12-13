// Runs before each test file loads any app code.
// Tests use a private in-memory database. The dev database stays untouched.
process.env.DB_STORAGE = ':memory:';
process.env.NODE_ENV = 'test';
