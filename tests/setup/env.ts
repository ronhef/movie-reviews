// Runs before every test file (vitest "setupFiles"), before any app code is imported.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_EXPIRES_IN = '1h';
// Placeholder: the real URI comes from mongodb-memory-server in useTestDb().
process.env.MONGO_URI ??= 'mongodb://placeholder';
