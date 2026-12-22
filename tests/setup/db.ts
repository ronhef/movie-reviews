import { randomUUID } from 'node:crypto';
import { inject } from 'vitest';
import mongoose from 'mongoose';

/**
 * Call at the top of an integration/API test file.
 * Connects to the server chosen in globalSetup using a temporary database unique to this
 * file (never the one named in MONGO_URI), and empties every collection between tests.
 */
export function useTestDb() {
  // Short on purpose: Atlas free clusters limit database names to 38 bytes
  const dbName = `test-${randomUUID().slice(0, 13)}`;

  beforeAll(async () => {
    await mongoose.connect(inject('mongoUri'), { dbName });
    // Build unique indexes now, so duplicate-key tests don't race the background build.
    await mongoose.connection.syncIndexes();
  });

  afterEach(async () => {
    const collections = Object.values(mongoose.connection.collections);
    await Promise.all(collections.map((c) => c.deleteMany({})));
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}
