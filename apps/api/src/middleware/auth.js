import { unauthorized, forbidden } from '../lib/httpError.js';
import { verifyAccessToken } from '../services/authService.js';

// Access token travels in an Authorization header (Bearer). Refresh token lives
// in an httpOnly cookie and is only accepted by /auth/refresh and /auth/logout.
export function requireAuth(req, _res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(unauthorized('Missing bearer token'));
  try {
    req.auth = verifyAccessToken(token);
    return next();
  } catch {
    return next(unauthorized('Access token invalid or expired'));
  }
}

export function requireAdmin(req, _res, next) {
  if (req.auth?.role !== 'admin') return next(forbidden('Admin only'));
  return next();
}
