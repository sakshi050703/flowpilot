import cron from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { tick } from './auditQueue.js';
import { mongoAuditStore } from './auditStore.js';
import { generateSuggestions } from './aiService.js';

// One tick a minute. Per-plan intervals decide what is due; run keys make a
// repeated tick harmless. See DECISIONS.md for why there is no queue service.
let task;

export async function runTick(now = new Date()) {
  try {
    const result = await tick(mongoAuditStore, { now, runAuditFn: undefined, generateSuggestionsFn: generateSuggestions });
    if (result.enqueued || result.processed) {
      logger.info('scheduler tick', { enqueued: result.enqueued, processed: result.processed });
    }
    return result;
  } catch (error) {
    logger.error('scheduler tick failed', { message: error.message });
    return { error: error.message };
  }
}

export function startScheduler() {
  if (!env.cronEnabled) {
    logger.info('scheduler disabled');
    return;
  }
  task = cron.schedule('* * * * *', () => {
    runTick().catch((error) => logger.error('scheduler tick crashed', { message: error.message }));
  });
  logger.info('scheduler started');
}

export function stopScheduler() {
  task?.stop();
  task = undefined;
}
