import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError, unauthorized, badRequest, conflict, forbidden } from '../lib/httpError.js';

const BCRYPT_COST = 12;
const MIN_PASSWORD_LENGTH = 8;
const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  '12345678',
  '123456789',
  'qwerty123',
  'iloveyou',
  'letmein1',
  'admin123',
  'welcome1',
]);

// ---------- tokens ----------

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function randomToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function signAccessToken(user) {
  return jwt.sign(
    { sub: String(user._id ?? user.id), role: user.role, type: 'access' },
    env.jwt.accessSecret,
    { algorithm: 'HS256', expiresIn: `${env.jwt.accessTtlMinutes}m` },
  );
}

export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.jwt.accessSecret, { algorithms: ['HS256'] });
  if (payload.type !== 'access') throw new Error('Wrong token type');
  return payload;
}

export function accessTokenExpiresAt(now = Date.now()) {
  return new Date(now + env.jwt.accessTtlMinutes * 60_000);
}

// ---------- passwords ----------

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    throw badRequest('That password is too common. Choose something less guessable');
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    throw badRequest('Password must contain at least one letter and one number');
  }
  return password;
}

export function validateEmail(email) {
  const value = String(email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) throw badRequest('Enter a valid email address');
  return value;
}

export async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password, passwordHash) {
  if (!passwordHash) return false;
  return bcrypt.compare(password, passwordHash);
}

// ---------- session helpers ----------

async function issueSession(store, user, meta = {}) {
  const rawRefresh = randomToken();
  const expiresAt = new Date(Date.now() + env.jwt.refreshTtlDays * 86_400_000);
  await store.createRefreshToken({
    userId: user._id ?? user.id,
    tokenHash: hashToken(rawRefresh),
    familyId: meta.familyId ?? crypto.randomUUID(),
    expiresAt,
    userAgent: meta.userAgent,
    ip: meta.ip,
  });
  return {
    accessToken: signAccessToken(user),
    accessTokenExpiresAt: accessTokenExpiresAt(),
    refreshToken: rawRefresh,
    refreshTokenExpiresAt: expiresAt,
  };
}

// ---------- public API ----------

export async function signup(store, { email, password, name, userAgent, ip }) {
  const cleanEmail = validateEmail(email);
  validatePassword(password);

  const existing = await store.findUserByEmail(cleanEmail);
  if (existing) throw conflict('An account with that email already exists');

  const user = await store.createUser({
    email: cleanEmail,
    passwordHash: await hashPassword(password),
    name: typeof name === 'string' ? name.trim().slice(0, 80) : undefined,
    role: env.adminEmails.includes(cleanEmail) ? 'admin' : 'user',
  });

  const session = await issueSession(store, user, { userAgent, ip });
  return { user, ...session };
}

export async function login(store, { email, password, userAgent, ip }) {
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const user = await store.findUserByEmail(cleanEmail);

  // Same error for "no such user" and "wrong password": no account enumeration.
  const passwordOk = user ? await verifyPassword(password ?? '', user.passwordHash) : false;
  if (!user || !passwordOk) throw unauthorized('Email or password is incorrect');
  if (user.disabled) throw forbidden('This account has been disabled');

  await store.updateUser(user._id ?? user.id, { lastLoginAt: new Date() });
  const session = await issueSession(store, user, { userAgent, ip });
  return { user, ...session };
}

// Rotation with reuse detection: presenting an already-rotated token means the
// token was stolen or replayed, so the whole family is revoked and everyone
// using it has to log in again.
export async function refreshSession(store, { rawToken, userAgent, ip }) {
  if (!rawToken) throw unauthorized('No refresh token');
  const row = await store.findRefreshTokenByHash(hashToken(rawToken));
  if (!row) throw unauthorized('Refresh token not recognised');
  if (row.revokedAt) throw unauthorized('Session has been revoked');

  if (row.rotatedAt) {
    await store.revokeFamily(row.familyId, new Date());
    throw unauthorized('Refresh token reuse detected. All sessions were signed out');
  }
  if (new Date(row.expiresAt).getTime() <= Date.now()) throw unauthorized('Session expired');

  const user = await store.findUserById(row.userId);
  if (!user) throw unauthorized('Account no longer exists');
  if (user.disabled) {
    await store.revokeFamily(row.familyId, new Date());
    throw forbidden('This account has been disabled');
  }

  const session = await issueSession(store, user, { familyId: row.familyId, userAgent, ip });
  await store.updateRefreshToken(row._id ?? row.id, {
    rotatedAt: new Date(),
    replacedByHash: hashToken(session.refreshToken),
  });
  return { user, ...session };
}

export async function logout(store, { rawToken }) {
  if (!rawToken) return { revoked: false };
  const row = await store.findRefreshTokenByHash(hashToken(rawToken));
  if (!row) return { revoked: false };
  await store.revokeFamily(row.familyId, new Date());
  return { revoked: true };
}

export async function requestPasswordReset(store, { email, sendEmail }) {
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const user = await store.findUserByEmail(cleanEmail);
  // Always report success so this endpoint cannot be used to discover accounts.
  if (!user || user.disabled) return { sent: true };

  const rawToken = randomToken(32);
  await store.createResetToken({
    userId: user._id ?? user.id,
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(Date.now() + 30 * 60_000),
  });
  await sendEmail({
    to: user.email,
    subject: 'Reset your FlowPilot password',
    text: `Open this link within 30 minutes: ${env.apiBaseUrl}/reset-password?token=${rawToken}`,
  });
  return { sent: true };
}

export async function resetPassword(store, { rawToken, newPassword }) {
  validatePassword(newPassword);
  if (!rawToken) throw badRequest('Reset link is missing its token');

  const row = await store.findResetTokenByHash(hashToken(rawToken));
  if (!row) throw badRequest('This reset link is not valid');
  if (row.usedAt) throw badRequest('This reset link has already been used');
  if (new Date(row.expiresAt).getTime() <= Date.now()) throw badRequest('This reset link has expired');

  const user = await store.findUserById(row.userId);
  if (!user) throw badRequest('This reset link is not valid');

  await store.updateUser(user._id ?? user.id, { passwordHash: await hashPassword(newPassword) });
  await store.updateResetToken(row._id ?? row.id, { usedAt: new Date() });
  // A password change signs out every existing session.
  await store.revokeAllForUser(user._id ?? user.id, new Date());
  return { reset: true };
}

export async function currentUser(store, userId) {
  const user = await store.findUserById(userId);
  if (!user) throw unauthorized('Account no longer exists');
  if (user.disabled) throw forbidden('This account has been disabled');
  return user;
}

export { HttpError };
