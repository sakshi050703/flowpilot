import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryAuthStore } from './helpers/memoryAuthStore.js';
import {
  signup,
  login,
  refreshSession,
  logout,
  requestPasswordReset,
  resetPassword,
  verifyAccessToken,
  hashToken,
} from '../src/services/authService.js';

const CREDS = { email: 'sakshi@example.com', password: 'GoodPass123', name: 'Sakshi' };

async function signedUpUser() {
  const store = createMemoryAuthStore();
  const result = await signup(store, CREDS);
  return { store, result };
}

test('signup stores a bcrypt hash, never the raw password', async () => {
  const { store, result } = await signedUpUser();
  const user = await store.findUserByEmail(CREDS.email);
  assert.match(user.passwordHash, /^\$2[aby]\$/);
  assert.notEqual(user.passwordHash, CREDS.password);
  assert.equal(result.user.role, 'user');
  assert.equal(result.user.plan, 'free');
  assert.ok(result.accessToken);
  assert.ok(result.refreshToken);
});

test('signup rejects a duplicate email and a weak password', async () => {
  const { store } = await signedUpUser();
  await assert.rejects(() => signup(store, CREDS), /already exists/);
  await assert.rejects(() => signup(store, { ...CREDS, email: 'other@example.com', password: 'short' }), /at least 8/);
  await assert.rejects(() => signup(store, { ...CREDS, email: 'x@example.com', password: 'password' }), /common/i);
});

test('login succeeds with the right password and gives the same error otherwise', async () => {
  const { store } = await signedUpUser();
  const ok = await login(store, { email: CREDS.email, password: CREDS.password });
  assert.ok(ok.accessToken);

  const wrongPassword = await login(store, { email: CREDS.email, password: 'WrongPass123' }).catch((e) => e);
  const unknownUser = await login(store, { email: 'nobody@example.com', password: CREDS.password }).catch((e) => e);
  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownUser.status, 401);
  assert.equal(wrongPassword.message, unknownUser.message);
});

test('access token verifies and carries role and subject', async () => {
  const { result } = await signedUpUser();
  const payload = verifyAccessToken(result.accessToken);
  assert.equal(payload.type, 'access');
  assert.equal(payload.role, 'user');
  assert.equal(payload.sub, result.user._id);
});

test('refresh rotates the token and the old one stops working', async () => {
  const { store, result } = await signedUpUser();
  const rotated = await refreshSession(store, { rawToken: result.refreshToken });
  assert.notEqual(rotated.refreshToken, result.refreshToken);

  const oldRow = await store.findRefreshTokenByHash(hashToken(result.refreshToken));
  assert.ok(oldRow.rotatedAt, 'old token is marked rotated');
  assert.equal(oldRow.replacedByHash, hashToken(rotated.refreshToken));

  // Reusing the rotated token is treated as theft and kills the whole family.
  await assert.rejects(() => refreshSession(store, { rawToken: result.refreshToken }), /reuse detected/);
  await assert.rejects(() => refreshSession(store, { rawToken: rotated.refreshToken }), /revoked/);
});

test('logout revokes the session family', async () => {
  const { store, result } = await signedUpUser();
  const { revoked } = await logout(store, { rawToken: result.refreshToken });
  assert.equal(revoked, true);
  await assert.rejects(() => refreshSession(store, { rawToken: result.refreshToken }), /revoked/);
});

test('a disabled account cannot log in and its refresh tokens are killed', async () => {
  const { store, result } = await signedUpUser();
  await store.updateUser(result.user._id, { disabled: true });

  await assert.rejects(() => login(store, { email: CREDS.email, password: CREDS.password }), /disabled/);
  await assert.rejects(() => refreshSession(store, { rawToken: result.refreshToken }), /disabled/);
  const row = await store.findRefreshTokenByHash(hashToken(result.refreshToken));
  assert.ok(row.revokedAt);
});

test('forgot password issues one single-use token and hides unknown emails', async () => {
  const { store } = await signedUpUser();
  const sent = [];
  await requestPasswordReset(store, { email: CREDS.email, sendEmail: async (msg) => sent.push(msg) });
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /token=/);

  const unknown = await requestPasswordReset(store, {
    email: 'nobody@example.com',
    sendEmail: async (msg) => sent.push(msg),
  });
  assert.equal(unknown.sent, true);
  assert.equal(sent.length, 1, 'no email is sent for an unknown address');
});

test('reset password works once, then the link is dead and old sessions are revoked', async () => {
  const { store, result } = await signedUpUser();
  let rawToken;
  await requestPasswordReset(store, {
    email: CREDS.email,
    sendEmail: async (msg) => {
      rawToken = new URL(msg.text.split(' ').find((part) => part.startsWith('http'))).searchParams.get('token');
    },
  });
  assert.ok(rawToken);

  await resetPassword(store, { rawToken, newPassword: 'NewPass456' });
  await assert.rejects(() => resetPassword(store, { rawToken, newPassword: 'ThirdPass789' }), /already been used/);
  await assert.rejects(() => refreshSession(store, { rawToken: result.refreshToken }), /revoked/);

  const relogin = await login(store, { email: CREDS.email, password: 'NewPass456' });
  assert.ok(relogin.accessToken);
  await assert.rejects(() => login(store, { email: CREDS.email, password: CREDS.password }), /incorrect/);
});

test('an expired reset token is rejected', async () => {
  const { store } = await signedUpUser();
  let rawToken;
  await requestPasswordReset(store, {
    email: CREDS.email,
    sendEmail: async (msg) => {
      rawToken = new URL(msg.text.split(' ').find((part) => part.startsWith('http'))).searchParams.get('token');
    },
  });
  const row = await store.findResetTokenByHash(hashToken(rawToken));
  await store.updateResetToken(row._id, { expiresAt: new Date(Date.now() - 1000) });
  await assert.rejects(() => resetPassword(store, { rawToken, newPassword: 'NewPass456' }), /expired/);
});
