import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryBillingStore } from './helpers/memoryBillingStore.js';
import {
  mockBillingProvider,
  handleWebhook,
  applyEvent,
  assertCanAddWebsite,
  signWebhookPayload,
  verifyWebhookSignature,
} from '../src/services/billingService.js';

const USER = { _id: 'user_1', plan: 'free' };

function event(overrides = {}) {
  return {
    id: 'evt_1',
    type: 'subscription.activated',
    data: {
      userId: USER._id,
      plan: 'pro',
      providerSubscriptionId: 'sub_1',
      periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    },
    ...overrides,
  };
}

async function postEvent(store, payload) {
  const rawBody = JSON.stringify(payload);
  return handleWebhook(store, {
    rawBody,
    headers: { 'x-flowpilot-signature': signWebhookPayload(rawBody) },
  });
}

test('a paid checkout activates the plan on the user', async () => {
  const store = createMemoryBillingStore({ users: [USER] });
  const result = await postEvent(store, event());
  assert.equal(result.applied, true);
  assert.equal(result.plan, 'pro');
  assert.equal(store.userPlans.get(USER._id), 'pro');
  assert.equal(store.subscriptions.get(USER._id).status, 'active');
});

test('replaying the same webhook event changes nothing', async () => {
  const store = createMemoryBillingStore({ users: [USER] });
  await postEvent(store, event());
  const replay = await postEvent(store, event());
  assert.equal(replay.applied, false);
  assert.equal(replay.duplicate, true);
  assert.equal(store.subscriptions.get(USER._id).events.length, 1);
});

test('a forged or missing signature is rejected', async () => {
  const store = createMemoryBillingStore({ users: [USER] });
  const rawBody = JSON.stringify(event());
  await assert.rejects(
    () => handleWebhook(store, { rawBody, headers: { 'x-flowpilot-signature': 'deadbeef' } }),
    /signature is invalid/,
  );
  await assert.rejects(() => handleWebhook(store, { rawBody, headers: {} }), /signature is invalid/);
  assert.equal(verifyWebhookSignature(rawBody, 'nope'), false);
});

test('an older event cannot downgrade a newer subscription', async () => {
  const store = createMemoryBillingStore({ users: [USER] });
  await postEvent(store, event());
  const stale = await postEvent(
    store,
    event({
      id: 'evt_old',
      type: 'subscription.plan_changed',
      data: { userId: USER._id, plan: 'free', periodEnd: new Date(Date.now() - 86_400_000).toISOString() },
    }),
  );
  assert.equal(stale.stale, true);
  assert.equal(store.userPlans.get(USER._id), 'pro');
});

test('downgrade pauses every website beyond the new plan limit, keeping the oldest', async () => {
  const sites = [
    { _id: 'w1', userId: USER._id, createdAt: '2026-01-01T00:00:00Z' },
    { _id: 'w2', userId: USER._id, createdAt: '2026-02-01T00:00:00Z' },
    { _id: 'w3', userId: USER._id, createdAt: '2026-03-01T00:00:00Z' },
  ];
  const store = createMemoryBillingStore({ users: [USER], websites: sites });

  await postEvent(store, event({ data: { userId: USER._id, plan: 'business', periodEnd: new Date(Date.now() + 86_400_000).toISOString() } }));
  const downgrade = await postEvent(
    store,
    event({
      id: 'evt_down',
      type: 'subscription.plan_changed',
      data: { userId: USER._id, plan: 'free', periodEnd: new Date(Date.now() + 2 * 86_400_000).toISOString() },
    }),
  );

  assert.equal(downgrade.applied, true);
  assert.deepEqual(downgrade.paused.sort(), ['w2', 'w3']);
  assert.equal(store.sites.find((s) => s._id === 'w1').status, 'active');
  assert.equal(store.sites.find((s) => s._id === 'w2').status, 'paused');
});

test('the free plan is enforced on the server when adding a website', async () => {
  const store = createMemoryBillingStore({
    users: [USER],
    websites: [{ _id: 'w1', userId: USER._id, createdAt: '2026-01-01T00:00:00Z' }],
  });
  await assert.rejects(() => assertCanAddWebsite(store, USER._id), /allows 1 website\./);

  await postEvent(store, event());
  const allowed = await assertCanAddWebsite(store, USER._id);
  assert.equal(allowed.plan, 'pro');
});

test('cancelling drops the account back to free', async () => {
  const store = createMemoryBillingStore({ users: [USER] });
  await postEvent(store, event());
  const cancelled = await applyEvent(store, {
    id: 'evt_cancel',
    type: 'subscription.cancelled',
    userId: USER._id,
    plan: 'free',
  });
  assert.equal(cancelled.plan, 'free');
  assert.equal(store.subscriptions.get(USER._id).status, 'cancelled');
  assert.equal(store.userPlans.get(USER._id), 'free');
});

test('a mock checkout session is signed and cannot be edited', async () => {
  const session = mockBillingProvider.createCheckoutSession({
    userId: USER._id,
    plan: 'pro',
    returnUrl: 'http://localhost:3000/billing',
  });
  const data = mockBillingProvider.readCheckoutSession(session.session);
  assert.equal(data.plan, 'pro');
  assert.equal(data.userId, USER._id);

  const tampered = `${session.session.split('.')[0]}x.${session.session.split('.')[1]}`;
  assert.throws(() => mockBillingProvider.readCheckoutSession(tampered), /signature is invalid/);
  assert.throws(() => mockBillingProvider.createCheckoutSession({ userId: USER._id, plan: 'gold', returnUrl: 'x' }), /Unknown plan/);
});

test('payment failure marks the subscription past due without changing the plan', async () => {
  const store = createMemoryBillingStore({ users: [USER] });
  await postEvent(store, event());
  await postEvent(store, event({ id: 'evt_fail', type: 'payment.failed', data: { userId: USER._id } }));
  assert.equal(store.subscriptions.get(USER._id).status, 'past_due');
  assert.equal(store.userPlans.get(USER._id), 'pro');
});
