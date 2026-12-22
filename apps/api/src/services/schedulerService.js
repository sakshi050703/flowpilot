import cron from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

// STEP 5. A single tick every minute finds due websites and enqueues runs.
// Per-plan intervals decide what is due; the run key makes a tick safe to repeat.
let task;

export function startScheduler() {
  if (!env.cronEnabled) {
    logger.info('scheduler disabled');
    return;
  }
  task = cron.schedule('* * * * *', async () => {
    // TODO: findDueWebsites() -> enqueueRun() with priority by plan
  });
  logger.info('scheduler started');
}

export function stopScheduler() {
  task?.stop();
  task = undefined;
}
