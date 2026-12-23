import { ensureDb } from '../data/connect.js';

// Routers that touch the database use this. Health checks and auth rejections
// stay DB-free so a cold database never turns a 401 into a 500.
export function requireDb(req, res, next) {
  ensureDb().then(
    () => next(),
    (error) => next(error),
  );
}
