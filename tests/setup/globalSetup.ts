import dotenv from 'dotenv';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    mongoUri: string;
  }
}

/**
 * One in-memory MongoDB for the whole test run (its binary is downloaded on the first run),
 * or the MONGO_URI server from .env with `npm run test:atlas` (vitest --mode atlas).
 * Either way each test file uses its own temporary database — see useTestDb().
 */
export default async function setup(project: TestProject) {
  if (project.vite.config.mode === 'atlas') {
    const uri = dotenv.config({ quiet: true }).parsed?.MONGO_URI;
    if (!uri) throw new Error('test:atlas needs MONGO_URI in .env');
    project.provide('mongoUri', uri);
    return;
  }

  const mongo = await MongoMemoryServer.create();
  project.provide('mongoUri', mongo.getUri());
  return async () => {
    await mongo.stop();
  };
}
