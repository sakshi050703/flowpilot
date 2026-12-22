// In-memory billing store: same interface as src/services/billingStore.js.
export function createMemoryBillingStore({ websites = [], users = [] } = {}) {
  const subscriptions = new Map();
  const userPlans = new Map(users.map((user) => [user._id, user.plan ?? 'free']));
  const sites = websites.map((site) => ({ status: 'active', ...site }));

  return {
    subscriptions,
    userPlans,
    sites,
    async findSubscriptionByUserId(userId) {
      return subscriptions.get(userId) ?? null;
    },
    async saveSubscription(doc) {
      subscriptions.set(doc.userId, { ...doc });
      return subscriptions.get(doc.userId);
    },
    async setUserPlan(userId, plan) {
      userPlans.set(userId, plan);
    },
    async listWebsitesByUserId(userId) {
      return sites.filter((site) => site.userId === userId);
    },
    async setWebsiteStatus(websiteId, status) {
      const site = sites.find((row) => row._id === websiteId);
      if (site) site.status = status;
    },
  };
}
