import { MongoMemoryServer } from 'mongodb-memory-server';

const results = [];
const check = (name, ok, extra = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`);
};

const mongod = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongod.getUri('flowpilot');
process.env.NODE_ENV = 'development';
process.env.BILLING_WEBHOOK_SECRET = 'e2e-secret';
process.env.AI_PROVIDER = 'mock';
process.env.CRAWL_TIMEOUT_MS = '12000';

const mongoose = (await import('mongoose')).default;
const { createApp } = await import('../src/app.js');
await mongoose.connect(process.env.MONGODB_URI);

const app = createApp();
const server = app.listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

let cookie = '';
async function call(path, { method = 'GET', body, token, withCookie = true } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (withCookie && cookie) headers.cookie = cookie;
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = response.headers.getSetCookie?.() ?? [];
  for (const value of setCookie) {
    if (value.startsWith('fp_refresh=')) cookie = value.split(';')[0];
  }
  const text = await response.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: response.status, body: json };
}

try {
  const email = 'sakshi.e2e@example.com';
  const password = 'GoodPass123';

  const signup = await call('/api/auth/signup', { method: 'POST', body: { email, password, name: 'Sakshi' } });
  check('signup returns 201 with a token', signup.status === 201 && Boolean(signup.body?.accessToken));
  const firstAccess = signup.body?.accessToken;
  const firstRefreshCookie = cookie;

  const me = await call('/api/auth/me', { token: firstAccess });
  check('GET /me works with the access token', me.status === 200 && me.body?.user?.email === email);

  const refreshed = await call('/api/auth/refresh', { method: 'POST' });
  check('refresh rotates and returns a new access token', refreshed.status === 200 && Boolean(refreshed.body?.accessToken));
  const rotatedCookie = cookie;

  cookie = firstRefreshCookie;
  const reuse = await call('/api/auth/refresh', { method: 'POST' });
  check('reusing the old refresh token is rejected', reuse.status === 401);
  cookie = rotatedCookie;
  const afterReuse = await call('/api/auth/refresh', { method: 'POST' });
  check('reuse detection revoked the family', afterReuse.status === 401);

  const relogin = await call('/api/auth/login', { method: 'POST', body: { email, password } });
  check('login after a revoked family works', relogin.status === 200 && Boolean(relogin.body?.accessToken));
  const token = relogin.body.accessToken;

  const freeLimit = await call('/api/websites', { method: 'POST', token, body: { url: 'https://example.com' } });
  check('free plan allows the first website', freeLimit.status === 201, `status ${freeLimit.status}`);
  const secondSite = await call('/api/websites', { method: 'POST', token, body: { url: 'https://www.iana.org' } });
  check('free plan blocks a second website with 402', secondSite.status === 402, `status ${secondSite.status}`);

  const badDomain = await call('/api/websites', { method: 'POST', token, body: { url: 'https://this-domain-does-not-exist-9f8a7b.com' } });
  check('a non-existent domain is rejected', badDomain.status === 400, `status ${badDomain.status}`);

  const checkout = await call('/api/billing/checkout', { method: 'POST', token, body: { plan: 'pro' } });
  check('checkout creates a signed mock session', checkout.status === 201 && Boolean(checkout.body?.session));

  const paid = await call('/api/billing/mock/pay', { method: 'POST', token, body: { session: checkout.body.session } });
  check('mock payment activates the plan through the webhook path', paid.status === 200 && paid.body?.plan === 'pro');

  const subscription = await call('/api/billing/subscription', { token });
  check('subscription reads back as pro', subscription.body?.plan === 'pro');

  const secondNow = await call('/api/websites', { method: 'POST', token, body: { url: 'https://www.iana.org' } });
  check('pro plan allows a second website', secondNow.status === 201, `status ${secondNow.status}`);

  const list = await call('/api/websites', { token });
  const siteId = list.body.websites[0].id;

  const run = await call(`/api/websites/${siteId}/runs`, { method: 'POST', token });
  check('manual audit run is accepted', run.status === 202 && Boolean(run.body?.runId), `status ${run.status}`);

  let detail = null;
  const started = Date.now();
  while (Date.now() - started < 60_000) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    detail = await call(`/api/websites/${siteId}`, { token });
    const latest = detail.body?.runs?.[0];
    if (latest && (latest.status === 'success' || latest.status === 'failed')) break;
  }
  const latest = detail?.body?.runs?.[0];
  check('the audit finished', latest && ['success', 'failed'].includes(latest.status), `status ${latest?.status}`);
  check('the report has an overall score and checks', latest?.report?.overallScore !== undefined && latest?.report?.checks?.length >= 13,
    `score ${latest?.report?.overallScore}`);
  check('AI suggestions are stored for the pro plan', Array.isArray(latest?.aiSuggestions) && latest.aiSuggestions.length > 0,
    `${latest?.aiSuggestions?.length ?? 0} items`);

  const downgrade = await call('/api/billing/cancel', { method: 'POST', token });
  check('cancelling returns the account to free', downgrade.body?.plan === 'free');
  const afterCancel = await call('/api/websites', { token });
  const paused = afterCancel.body.websites.filter((site) => site.status === 'paused').length;
  check('downgrade paused the extra website instead of deleting it', paused >= 1, `${paused} paused`);

  const logout = await call('/api/auth/logout', { method: 'POST', token });
  const afterLogout = await call('/api/auth/refresh', { method: 'POST' });
  check('logout revokes the session', logout.status === 200 && afterLogout.status === 401);

  const failed = results.filter((row) => !row.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) console.log('FAILED:', failed.map((row) => row.name).join('; '));
} finally {
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
}
