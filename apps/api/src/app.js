import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { websitesRouter } from './routes/websites.js';
import { auditsRouter } from './routes/audits.js';
import { billingRouter } from './routes/billing.js';
import { adminRouter } from './routes/admin.js';
import { cronRouter } from './routes/cron.js';
import { requireAuth, requireAdmin } from './middleware/auth.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: env.webOrigin, credentials: true }));
  // Raw body is kept for webhook signature verification; see routes/billing.js.
  app.use(express.json({ limit: '1mb', verify: (req, _res, buf) => { req.rawBody = buf; } }));
  app.use(cookieParser());

  app.use('/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/cron', cronRouter);
  app.use('/api/billing', billingRouter);
  app.use('/api/websites', requireAuth, websitesRouter);
  app.use('/api', requireAuth, auditsRouter);
  app.use('/api/admin', requireAuth, requireAdmin, adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
