import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

// Serverless functions are reused between requests, so the connection is cached
// on globalThis. A cold start opens one connection, warm invocations reuse it.
const globalForDb = globalThis;

export async function ensureDb() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!globalForDb.__flowpilotDbPromise) {
    globalForDb.__flowpilotDbPromise = mongoose
      .connect(env.mongoUri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 5 })
      .then((instance) => {
        logger.info('mongo connected');
        return instance.connection;
      })
      .catch((error) => {
        globalForDb.__flowpilotDbPromise = undefined;
        throw error;
      });
  }
  return globalForDb.__flowpilotDbPromise;
}

export function dbReady() {
  return mongoose.connection.readyState === 1;
}
