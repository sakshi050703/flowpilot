import { Router } from 'express';

// STEP 5 in BUILD_ORDER.md.
export const auditsRouter = Router();

const todo = (step) => (_req, res) =>
  res.status(501).json({ error: { code: 'not_implemented', message: `TODO: ${step}` } });

auditsRouter.post('/websites/:id/runs', todo('audits: enqueue a manual run (idempotent run key)'));
auditsRouter.get('/websites/:id/runs', todo('audits: paginated run history'));
auditsRouter.get('/runs/:runId', todo('audits: one run with report + AI suggestions'));
