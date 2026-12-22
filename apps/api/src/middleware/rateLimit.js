import { HttpError } from '../lib/httpError.js';

// Small in-process limiter: enough to stop password guessing and signup spam on
// a single instance. Documented as a single-instance limitation in SECURITY.md.
export function rateLimit({ windowMs = 15 * 60_000, max = 20, keyPrefix = 'rl' } = {}) {
  const hits = new Map();

  return function rateLimitMiddleware(req, _res, next) {
    const now = Date.now();
    const key = `${keyPrefix}:${req.ip}`;
    const entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      return next(new HttpError(429, 'rate_limited', `Too many attempts. Try again in ${retryAfter}s`));
    }
    return next();
  };
}
