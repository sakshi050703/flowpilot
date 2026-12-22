import { Router } from 'express';

// STEP 4 in BUILD_ORDER.md.
export const websitesRouter = Router();

const todo = (step) => (_req, res) =>
  res.status(501).json({ error: { code: 'not_implemented', message: `TODO: ${step}` } });

websitesRouter.get('/', todo('websites: list for current user'));
websitesRouter.post('/', todo('websites: validate URL (format + DNS + test request) then save with plan limit check'));
websitesRouter.get('/:id', todo('websites: detail with latest report + run history'));
websitesRouter.patch('/:id', todo('websites: edit url/label/schedule (clamp schedule to plan)'));
websitesRouter.post('/:id/pause', todo('websites: pause/resume (downgrade support)'));
websitesRouter.delete('/:id', todo('websites: delete website and its runs'));
