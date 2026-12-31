// Runs before every test file (vitest "setupFiles"), before any app code is imported.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_EXPIRES_IN = '1h';
// Placeholder: the real URI comes from mongodb-memory-server in useTestDb().
process.env.MONGO_URI ??= 'mongodb://placeholder';
// Tests register and log in many times from the same IP; the limit itself has its own test.
process.env.AUTH_RATE_LIMIT_MAX = '10000';
// Never a real model, whatever .env says.
process.env.ANALYZER = 'rules';
// Whatever .env says, the tests choose the search themselves.
process.env.RETRIEVER = 'none';
