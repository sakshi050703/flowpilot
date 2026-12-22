import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

// Boots the real app on an ephemeral port, so these tests need no test HTTP
// library and no database (routes under test do not touch Mongo).
async function withServer(run) {
  const app = createApp();
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('health endpoint responds', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
  });
});

test('protected routes reject anonymous callers', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/websites`);
    assert.equal(response.status, 401);
    const body = await response.json();
    assert.equal(body.error.code, 'unauthorized');
  });
});

test('unknown routes return a json 404', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/nope`);
    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(body.error.code, 'not_found');
  });
});
