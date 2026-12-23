import { Router } from 'express';
import { env } from '../config/env.js';
import { requireDb } from '../middleware/ensureDb.js';
import { runTick } from '../services/schedulerService.js';
import { forbidden } from '../lib/httpError.js';

export const cronRouter = Router();

// Serverless hosts cannot keep node-cron alive, so an external scheduler calls
// this endpoint on a fixed interval. Same tick function as the local cron.
cronRouter.get('/tick', requireDb, async (req, res, next) => {
  try {
    const secret = req.get('x-cron-secret') ?? req.query.secret;
    if (!env.cronSecret || secret !== env.cronSecret) throw forbidden('Bad cron secret');
    const result = await runTick();
    res.json(result);
  } catch (error) {
    next(error);
  }
});
