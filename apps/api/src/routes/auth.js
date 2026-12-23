import { Router } from 'express';
import { env } from '../config/env.js';
import { mongoAuthStore } from '../services/authStore.js';
import {
  signup,
  login,
  refreshSession,
  logout,
  requestPasswordReset,
  resetPassword,
  currentUser,
} from '../services/authService.js';
import { sendEmail } from '../lib/mockEmail.js';
import { requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { badRequest } from '../lib/httpError.js';
import { requireDb } from '../middleware/ensureDb.js';

export const authRouter = Router();

// Every route below touches MongoDB, so the connection is ensured per request.
authRouter.use(requireDb);

const REFRESH_COOKIE = 'fp_refresh';
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.nodeEnv === 'production',
  path: '/api/auth',
  maxAge: env.jwt.refreshTtlDays * 86_400_000,
};

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, cookieOptions);
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, { ...cookieOptions, maxAge: undefined });
}

function publicUser(user) {
  return {
    id: String(user._id ?? user.id),
    email: user.email,
    name: user.name,
    role: user.role,
    plan: user.plan,
  };
}

function sessionMeta(req) {
  return { userAgent: req.get('user-agent'), ip: req.ip };
}

authRouter.post('/signup', rateLimit({ keyPrefix: 'signup', max: 10 }), async (req, res, next) => {
  try {
    const { email, password, name } = req.body ?? {};
    const result = await signup(mongoAuthStore, { email, password, name, ...sessionMeta(req) });
    setRefreshCookie(res, result.refreshToken);
    res.status(201).json({
      user: publicUser(result.user),
      accessToken: result.accessToken,
      accessTokenExpiresAt: result.accessTokenExpiresAt,
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/login', rateLimit({ keyPrefix: 'login', max: 10 }), async (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};
    const result = await login(mongoAuthStore, { email, password, ...sessionMeta(req) });
    setRefreshCookie(res, result.refreshToken);
    res.json({
      user: publicUser(result.user),
      accessToken: result.accessToken,
      accessTokenExpiresAt: result.accessTokenExpiresAt,
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/refresh', rateLimit({ keyPrefix: 'refresh', max: 60 }), async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE];
    const result = await refreshSession(mongoAuthStore, { rawToken, ...sessionMeta(req) });
    setRefreshCookie(res, result.refreshToken);
    res.json({
      user: publicUser(result.user),
      accessToken: result.accessToken,
      accessTokenExpiresAt: result.accessTokenExpiresAt,
    });
  } catch (error) {
    clearRefreshCookie(res);
    next(error);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE];
    await logout(mongoAuthStore, { rawToken });
    clearRefreshCookie(res);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

authRouter.post(
  '/forgot-password',
  rateLimit({ keyPrefix: 'forgot', max: 5 }),
  async (req, res, next) => {
    try {
      const { email } = req.body ?? {};
      if (!email) throw badRequest('Email is required');
      await requestPasswordReset(mongoAuthStore, { email, sendEmail });
      res.json({ ok: true, message: 'If that email exists, a reset link has been sent' });
    } catch (error) {
      next(error);
    }
  },
);

authRouter.post('/reset-password', rateLimit({ keyPrefix: 'reset', max: 10 }), async (req, res, next) => {
  try {
    const { token, password } = req.body ?? {};
    await resetPassword(mongoAuthStore, { rawToken: token, newPassword: password });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await currentUser(mongoAuthStore, req.auth.sub);
    res.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});
