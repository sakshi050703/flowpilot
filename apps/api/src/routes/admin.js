import { Router } from 'express';

// STEP 7 in BUILD_ORDER.md.
export const adminRouter = Router();

const todo = (step) => (_req, res) =>
  res.status(501).json({ error: { code: 'not_implemented', message: `TODO: ${step}` } });

adminRouter.get('/users', todo('admin: list users with plan, website count, last run'));
adminRouter.post('/users/:id/disable', todo('admin: disable an account and revoke its refresh tokens'));
adminRouter.post('/users/:id/enable', todo('admin: re-enable an account'));
adminRouter.get('/runs', todo('admin: recent runs across all users'));
