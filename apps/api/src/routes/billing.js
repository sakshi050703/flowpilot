import { Router } from 'express';

// STEP 3 in BUILD_ORDER.md.
export const billingRouter = Router();

const todo = (step) => (_req, res) =>
  res.status(501).json({ error: { code: 'not_implemented', message: `TODO: ${step}` } });

billingRouter.get('/plans', todo('billing: public plan catalogue'));
billingRouter.post('/checkout', todo('billing: create test-mode checkout session for a plan'));
billingRouter.post('/webhook', todo('billing: verify signature, apply event idempotently, sync subscription'));
billingRouter.get('/subscription', todo('billing: current subscription state'));
billingRouter.post('/cancel', todo('billing: cancel at period end'));
