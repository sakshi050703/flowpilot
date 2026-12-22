// STEP 3. One interface, two implementations: a real gateway in test mode and a
// mock. Routes and the webhook handler only talk to this interface, which is
// what DECISIONS.md has to explain.

export class MockBillingProvider {
  name = 'mock';

  async createCheckout({ userId, plan, returnUrl }) {
    return {
      checkoutUrl: `${returnUrl}?mock_checkout=1&plan=${plan}&user=${userId}`,
      sessionId: `mock_${userId}_${plan}_${Date.now()}`,
    };
  }

  verifyWebhook(rawBody, headers) {
    // Mock provider: a shared secret header instead of a signature.
    const secret = headers['x-mock-signature'];
    return secret === process.env.BILLING_WEBHOOK_SECRET;
  }

  normalizeEvent(payload) {
    // Map provider payload -> { id, type, plan, providerSubscriptionId, userId, periodEnd }
    return payload;
  }
}

export function getBillingProvider(providerName) {
  if (providerName === 'mock') return new MockBillingProvider();
  throw new Error(`Billing provider not implemented yet: ${providerName}`);
}
