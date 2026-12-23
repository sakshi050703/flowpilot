import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { badRequest, forbidden, planLimit, HttpError } from '../lib/httpError.js';
import { PLANS, PLAN_IDS, getPlan } from '../domain/plans.js';

// One interface, two implementations (mock now, real gateway later). Routes and
// the webhook handler only ever talk to this interface, which is the point:
// swapping in Razorpay/Stripe test mode changes one file, not the sync logic.

export function signWebhookPayload(rawBody, secret = env.billing.webhookSecret) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function verifyWebhookSignature(rawBody, signature, secret = env.billing.webhookSecret) {
  if (!secret) throw new HttpError(500, 'config_error', 'Webhook secret is not configured');
  if (typeof signature !== 'string' || signature.length === 0) return false;
  const expected = signWebhookPayload(rawBody, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export const mockBillingProvider = {
  name: 'mock',

  // A mock "hosted checkout": we sign a short-lived token that the in-app mock
  // pay page posts back, which then raises the same webhook event a real
  // gateway would send.
  createCheckoutSession({ userId, plan, returnUrl }) {
    if (!PLAN_IDS.includes(plan)) throw badRequest(`Unknown plan: ${plan}`);
    const payload = Buffer.from(
      JSON.stringify({ userId, plan, iat: Date.now(), nonce: crypto.randomUUID() }),
    ).toString('base64url');
    const signature = signWebhookPayload(payload);
    return {
      provider: 'mock',
      plan,
      session: `${payload}.${signature}`,
      checkoutUrl: `${returnUrl}?mock_session=${encodeURIComponent(`${payload}.${signature}`)}`,
    };
  },

  readCheckoutSession(session) {
    if (typeof session !== 'string' || !session.includes('.')) {
      throw badRequest('Checkout session is malformed');
    }
    const [payload, signature] = session.split('.');
    if (!verifyWebhookSignature(payload, signature)) throw forbidden('Checkout session signature is invalid');
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (Date.now() - data.iat > 30 * 60_000) throw badRequest('Checkout session expired');
    return data;
  },

  // The event a real gateway would POST to us after a successful payment.
  activationEvent({ userId, plan, session }) {
    return {
      id: `evt_mock_${crypto.createHash('sha256').update(session).digest('hex').slice(0, 24)}`,
      type: 'subscription.activated',
      created: Date.now(),
      data: {
        userId,
        plan,
        providerSubscriptionId: `sub_mock_${userId.slice(-6)}_${plan}`,
        periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      },
    };
  },
};

export function getBillingProvider(name = env.billing.provider) {
  if (name === 'mock') return mockBillingProvider;
  throw new HttpError(500, 'config_error', `Billing provider not implemented: ${name}`);
}

// ---------- webhook -> subscription state ----------

const EVENT_TYPES = new Set([
  'subscription.activated',
  'subscription.plan_changed',
  'subscription.cancelled',
  'payment.failed',
]);

export function normalizeEvent(rawEvent) {
  if (!rawEvent || typeof rawEvent !== 'object') throw badRequest('Event body must be an object');
  if (!EVENT_TYPES.has(rawEvent.type)) throw badRequest(`Unsupported event type: ${rawEvent.type}`);
  const { id, type, data = {} } = rawEvent;
  if (!id) throw badRequest('Event id is required');
  if (!data.userId) throw badRequest('Event is missing data.userId');
  if (type === 'subscription.activated' || type === 'subscription.plan_changed') {
    if (!PLAN_IDS.includes(data.plan)) throw badRequest(`Unknown plan in event: ${data.plan}`);
  }
  return {
    id,
    type,
    userId: data.userId,
    plan: data.plan,
    providerSubscriptionId: data.providerSubscriptionId,
    periodEnd: data.periodEnd ? new Date(data.periodEnd) : undefined,
  };
}

export async function handleWebhook(store, { rawBody, headers, provider }) {
  const signature = headers['x-flowpilot-signature'];
  if (!verifyWebhookSignature(rawBody, signature)) {
    throw forbidden('Webhook signature is invalid');
  }
  let parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw badRequest('Webhook body is not valid JSON');
  }
  const event = normalizeEvent(parsed);
  return applyEvent(store, event, { provider: provider ?? 'mock' });
}

// Idempotent by event id: replaying an event changes nothing. Out-of-order
// events are resolved by period end, never by arrival order.
export async function applyEvent(store, event, { provider = 'mock' } = {}) {
  const existing = await store.findSubscriptionByUserId(event.userId);
  const appliedEventIds = existing?.events?.map((e) => e.providerEventId) ?? [];
  if (appliedEventIds.includes(event.id)) {
    return { applied: false, duplicate: true, subscription: existing };
  }

  const previousPlan = existing?.plan ?? 'free';
  const previousPeriodEnd = existing?.periodEnd ? new Date(existing.periodEnd).getTime() : 0;
  const eventRecord = {
    type: event.type,
    providerEventId: event.id,
    receivedAt: new Date(),
  };

  let plan = previousPlan;
  let status = existing?.status ?? 'active';

  if (event.type === 'subscription.activated' || event.type === 'subscription.plan_changed') {
    // A late event for an older period must not downgrade a newer subscription.
    if (event.periodEnd && event.periodEnd.getTime() < previousPeriodEnd) {
      const unchanged = await store.saveSubscription({
        ...(existing ?? { userId: event.userId }),
        provider,
        events: [...(existing?.events ?? []), eventRecord],
      });
      return { applied: false, stale: true, subscription: unchanged };
    }
    plan = event.plan;
    status = 'active';
  } else if (event.type === 'subscription.cancelled') {
    plan = 'free';
    status = 'cancelled';
  } else if (event.type === 'payment.failed') {
    status = 'past_due';
  }

  const subscription = await store.saveSubscription({
    ...(existing ?? { userId: event.userId }),
    provider,
    plan,
    status,
    periodEnd: event.periodEnd ?? existing?.periodEnd,
    providerSubscriptionId: event.providerSubscriptionId ?? existing?.providerSubscriptionId,
    events: [...(existing?.events ?? []), eventRecord],
  });

  await store.setUserPlan(event.userId, plan);

  let paused = [];
  if (getPlan(plan).maxWebsites < getPlan(previousPlan).maxWebsites) {
    paused = await enforceWebsiteLimit(store, event.userId, plan);
  }

  return { applied: true, subscription, previousPlan, plan, paused };
}

// Downgrade: keep the oldest website active, pause the rest. Nothing is deleted,
// so upgrading again restores them.
export async function enforceWebsiteLimit(store, userId, plan) {
  const websites = await store.listWebsitesByUserId(userId);
  const limit = getPlan(plan).maxWebsites;
  if (websites.length <= limit) return [];

  const ordered = [...websites].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  const toPause = ordered.slice(limit).filter((site) => site.status !== 'paused');
  for (const site of toPause) {
    await store.setWebsiteStatus(site._id ?? site.id, 'paused');
  }
  return toPause.map((site) => site._id ?? site.id);
}

// Server-side gate for adding a website. Reads the plan from the subscription,
// never from the client or from the token.
export async function assertCanAddWebsite(store, userId) {
  const subscription = await store.findSubscriptionByUserId(userId);
  const plan = subscription?.plan ?? 'free';
  const websites = await store.listWebsitesByUserId(userId);
  const activeCount = websites.filter((site) => site.status !== 'deleted').length;
  const limit = getPlan(plan).maxWebsites;
  if (activeCount >= limit) {
    throw planLimit(
      `The ${getPlan(plan).name} plan allows ${limit} website${limit === 1 ? '' : 's'}. Upgrade to add more.`,
      { plan, limit, current: activeCount },
    );
  }
  return { plan, activeCount };
}

export { PLANS };
