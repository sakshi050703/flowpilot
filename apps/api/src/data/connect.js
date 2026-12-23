import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

// Serverless containers are reused but their sockets are not, so a cached
// "connected" promise goes stale when the host freezes the instance. Reconnect
// whenever the connection is not actually open, and never let model calls queue
// behind a dead connection (bufferCommands is off, so they fail fast instead of
// hanging until the function times out).
mongoose.set('bufferCommands', false);

const globalForDb = globalThis;

export async function ensureDb() {
  const state = mongoose.connection.readyState;
  if (state === 1) return mongoose.connection;
  if (state === 2 && globalForDb.__flowpilotDbPromise) return globalForDb.__flowpilotDbPromise;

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
  return globalForDb.__flowpilotDbPromise;
}

export function dbReady() {
  return mongoose.connection.readyState === 1;
}
