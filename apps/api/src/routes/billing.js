import { Router } from 'express';
import { env } from '../config/env.js';
import { PLANS, PLAN_IDS } from '../domain/plans.js';
import {
  getBillingProvider,
  handleWebhook,
  signWebhookPayload,
  applyEvent,
  mockBillingProvider,
} from '../services/billingService.js';
import { mongoBillingStore } from '../services/billingStore.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, forbidden } from '../lib/httpError.js';
import { requireDb } from '../middleware/ensureDb.js';

export const billingRouter = Router();

// Every route below touches MongoDB, so the connection is ensured per request.
billingRouter.use(requireDb);

const provider = getBillingProvider();

billingRouter.get('/plans', (_req, res) => {
  res.json({
    plans: PLAN_IDS.map((id) => ({
      ...PLANS[id],
      maxWebsites: PLANS[id].maxWebsites === Infinity ? null : PLANS[id].maxWebsites,
    })),
    provider: provider.name,
  });
});

billingRouter.post('/checkout', requireAuth, (req, res, next) => {
  try {
    const { plan, returnUrl } = req.body ?? {};
    if (!PLAN_IDS.includes(plan)) throw badRequest(`Unknown plan: ${plan}`);
    if (plan === 'free') throw badRequest('The Free plan needs no checkout');
    const session = provider.createCheckoutSession({
      userId: req.auth.sub,
      plan,
      returnUrl: returnUrl ?? `${env.webOrigin}/billing`,
    });
    res.status(201).json(session);
  } catch (error) {
    next(error);
  }
});

// Mock gateway callback. A real provider would redirect the browser to its own
// hosted page; here the "pay" button posts the signed session back to us and we
// raise the same event the gateway would send, through the same webhook path.
billingRouter.post('/mock/pay', requireAuth, async (req, res, next) => {
  try {
    if (provider.name !== 'mock') throw badRequest('Mock pay is only available with the mock provider');
    const { session } = req.body ?? {};
    const data = mockBillingProvider.readCheckoutSession(session);
    if (data.userId !== req.auth.sub) throw forbidden('That checkout session belongs to another account');

    const event = mockBillingProvider.activationEvent({ userId: data.userId, plan: data.plan, session });
    const rawBody = JSON.stringify(event);
    const result = await handleWebhook(mongoBillingStore, {
      rawBody,
      headers: { 'x-flowpilot-signature': signWebhookPayload(rawBody) },
      provider: 'mock',
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

billingRouter.post('/webhook', async (req, res, next) => {
  try {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body ?? {});
    const result = await handleWebhook(mongoBillingStore, { rawBody, headers: req.headers });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

billingRouter.get('/subscription', requireAuth, async (req, res, next) => {
  try {
    const subscription = await mongoBillingStore.findSubscriptionByUserId(req.auth.sub);
    res.json({
      plan: subscription?.plan ?? 'free',
      status: subscription?.status ?? 'active',
      periodEnd: subscription?.periodEnd ?? null,
      provider: subscription?.provider ?? provider.name,
    });
  } catch (error) {
    next(error);
  }
});

billingRouter.post('/cancel', requireAuth, async (req, res, next) => {
  try {
    const existing = await mongoBillingStore.findSubscriptionByUserId(req.auth.sub);
    if (!existing || existing.plan === 'free') throw badRequest('There is no paid plan to cancel');
    const result = await applyEvent(
      mongoBillingStore,
      {
        id: `evt_cancel_${req.auth.sub}_${Date.now()}`,
        type: 'subscription.cancelled',
        userId: req.auth.sub,
        plan: 'free',
      },
      { provider: provider.name },
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
});
