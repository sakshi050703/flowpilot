import { Router } from 'express';

// STEP 2 in BUILD_ORDER.md. Every handler below is a stub until that step.
export const authRouter = Router();

const todo = (step) => (_req, res) =>
  res.status(501).json({ error: { code: 'not_implemented', message: `TODO: ${step}` } });

authRouter.post('/signup', todo('auth: signup + hash password + issue tokens'));
authRouter.post('/login', todo('auth: login + issue access/refresh pair'));
authRouter.post('/refresh', todo('auth: rotate refresh token, revoke the old one'));
authRouter.post('/logout', todo('auth: revoke refresh token family'));
authRouter.post('/forgot-password', todo('auth: single-use, time-limited reset token (email mocked)'));
authRouter.post('/reset-password', todo('auth: consume reset token, set new password'));
authRouter.get('/me', todo('auth: return current user + plan'));
