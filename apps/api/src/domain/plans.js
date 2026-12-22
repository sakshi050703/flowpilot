// Plan rules from the assignment PDF, in one place so the server can enforce them
// without trusting the UI. Unit-tested in tests/plans.test.js.

export const PLANS = {
  free: {
    id: 'free',
    name: 'Free',
    priceInr: 0,
    maxWebsites: 1,
    shortestScheduleMinutes: 24 * 60, // daily
    aiSuggestions: false,
    queuePriority: 0,
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceInr: 499,
    maxWebsites: 10,
    shortestScheduleMinutes: 60, // hourly
    aiSuggestions: true,
    queuePriority: 1,
  },
  business: {
    id: 'business',
    name: 'Business',
    priceInr: 1499,
    maxWebsites: Infinity, // enforced with a fair-use cap, see DECISIONS.md
    shortestScheduleMinutes: 15,
    aiSuggestions: true,
    queuePriority: 2,
  },
};

export const PLAN_IDS = Object.keys(PLANS);

export function getPlan(planId) {
  const plan = PLANS[planId];
  if (!plan) throw new Error(`Unknown plan: ${planId}`);
  return plan;
}

export function canAddWebsite(planId, currentWebsiteCount) {
  return currentWebsiteCount < getPlan(planId).maxWebsites;
}

// The server never trusts a client-supplied interval: a Free user asking for
// "every 15 minutes" gets the plan's shortest allowed schedule instead.
export function normalizeScheduleMinutes(planId, requestedMinutes) {
  const plan = getPlan(planId);
  const requested = Number(requestedMinutes);
  if (!Number.isFinite(requested) || requested <= 0) {
    return plan.shortestScheduleMinutes;
  }
  return Math.max(requested, plan.shortestScheduleMinutes);
}

export function aiSuggestionsAllowed(planId) {
  return getPlan(planId).aiSuggestions;
}

// Downgrade behaviour: keep the oldest website active, pause the rest.
// Paused sites keep their history and resume on upgrade.
export function downgradeWebsiteIds(websites) {
  const ordered = [...websites].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  return { keep: ordered.slice(0, 1), pause: ordered.slice(1) };
}
