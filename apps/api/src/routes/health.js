import { Router } from 'express';
import { ensureDb } from '../data/connect.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.json({ ok: true, service: 'flowpilot-api', version: '0.1.0' });
});

// Deployment check: tells you whether the process can reach the database, with
// the driver's error name only. No connection details in the response.
healthRouter.get('/db', async (_req, res) => {
  try {
    await ensureDb();
    res.json({ ok: true, database: 'connected' });
  } catch (error) {
    res.status(503).json({ ok: false, database: 'unreachable', error: error.name ?? 'Error', code: error.code ?? null });
  }
});
