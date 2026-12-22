import mongoose from 'mongoose';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { startScheduler } from './services/schedulerService.js';

async function main() {
  await mongoose.connect(env.mongoUri);
  logger.info('mongo connected');

  const app = createApp();
  app.listen(env.port, () => logger.info('api listening', { port: env.port }));
  startScheduler();
}

main().catch((error) => {
  logger.error('failed to start', { message: error.message, stack: error.stack });
  process.exit(1);
});
