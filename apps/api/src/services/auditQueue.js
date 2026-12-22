import { getPlan, aiSuggestionsAllowed } from '../domain/plans.js';
import { runAudit } from './auditService.js';
import { logger } from '../lib/logger.js';

// Run keys make the queue idempotent: one row per website per scheduled slot.
// A duplicate cron tick, a double click or a retry all resolve to the same row.
export function buildRunKey(websiteId, slotStart) {
  const slot = new Date(slotStart);
  slot.setSeconds(0, 0);
  return `${websiteId}:${slot.toISOString()}`;
}

export function backoffMinutes(attempt) {
  // 1, 2, 4, 8, 16, capped at 30 minutes.
  return Math.min(2 ** Math.max(0, attempt - 1), 30);
}

// Business runs go first, then Pro, then Free.
export function byPriority(a, b) {
  return getPlan(b.plan ?? 'free').queuePriority - getPlan(a.plan ?? 'free').queuePriority;
}

export async function enqueueRun(store, { website, slotStart, trigger = 'schedule' }) {
  const runKey = buildRunKey(website._id ?? website.id, slotStart);
  try {
    const run = await store.createRun({
      websiteId: website._id ?? website.id,
      userId: website.userId,
      runKey,
      trigger,
      status: 'queued',
      attempt: 1,
      queuedAt: new Date(),
    });
    return { enqueued: true, run };
  } catch (error) {
    if (error.code === 'duplicate_run') return { enqueued: false, duplicate: true, runKey };
    throw error;
  }
}

// Claim before work: only one worker can move a run from queued to running.
export async function processRun(
  store,
  runId,
  { runAuditFn = runAudit, crawlOptions, generateSuggestionsFn, aiOptions } = {},
) {
  const run = await store.claimRun(runId);
  if (!run) return { processed: false, reason: 'already claimed or not queued' };

  try {
    const website = await store.getWebsite(run.websiteId);
    const { report } = await runAuditFn(run.websiteUrl ?? website?.url, crawlOptions);

    // The AI step runs only for plans that include it, and a failure there must
    // never fail the audit: the report is the deliverable.
    let aiSuggestions;
    if (generateSuggestionsFn) {
      const plan = website?.plan ?? (await store.getUserPlan?.(run.userId)) ?? 'free';
      if (aiSuggestionsAllowed(plan)) {
        try {
          aiSuggestions = await generateSuggestionsFn(report, aiOptions);
        } catch (error) {
          logger.warn('ai suggestions failed, audit kept', { runId, reason: error.message });
          aiSuggestions = undefined;
        }
      }
    }

    await store.saveRunResult(runId, {
      status: 'success',
      report,
      ...(aiSuggestions ? { aiSuggestions } : {}),
      finishedAt: new Date(),
      failureReason: null,
    });
    await store.updateWebsite(run.websiteId, {
      lastRunAt: new Date(),
      lastRunStatus: 'success',
    });
    return { processed: true, status: 'success', overallScore: report.overallScore };
  } catch (error) {
    const attempt = (run.attempt ?? 1) + 1;
    const retryAt = new Date(Date.now() + backoffMinutes(attempt) * 60_000);
    const reason = error.reason ?? error.message ?? 'Audit failed';
    await store.saveRunResult(runId, {
      status: attempt > 3 ? 'failed' : 'queued',
      attempt,
      retryAt: attempt > 3 ? undefined : retryAt,
      failureReason: reason,
      finishedAt: new Date(),
    });
    await store.updateWebsite(run.websiteId, { lastRunAt: new Date(), lastRunStatus: 'failed' });
    logger.warn('audit run failed', { runId, reason, attempt, retryAt: retryAt.toISOString() });
    return { processed: true, status: 'failed', reason, retryAt, attempt };
  }
}

// A run that was mid-flight when the process died is recovered here: it is put
// back in the queue with the same run key, so no duplicate report is created.
export async function recoverStaleRuns(store, { olderThanMs = 10 * 60_000 } = {}) {
  const cutoff = new Date(Date.now() - olderThanMs);
  const stale = await store.listStaleRuns(cutoff);
  for (const run of stale) {
    await store.saveRunResult(run._id ?? run.id, {
      status: 'queued',
      attempt: (run.attempt ?? 1) + 1,
      failureReason: 'Run was interrupted and has been re-queued',
    });
  }
  return stale.length;
}

// One tick: recover stale runs, then queue everything that is due, in plan order.
export async function tick(store, { now = new Date(), limit = 50, runAuditFn } = {}) {
  await recoverStaleRuns(store);
  const due = (await store.listDueWebsites(now, limit)).sort(byPriority);
  const enqueued = [];
  for (const website of due) {
    const result = await enqueueRun(store, {
      website,
      plan: website.plan,
      slotStart: now,
      trigger: 'schedule',
    });
    await store.updateWebsite(website._id ?? website.id, {
      nextRunAt: new Date(now.getTime() + website.scheduleMinutes * 60_000),
    });
    if (result.enqueued) enqueued.push(result.run);
  }
  const queued = await store.listQueuedRuns(limit);
  const results = [];
  for (const run of queued) {
    results.push(await processRun(store, run._id ?? run.id, { runAuditFn }));
  }
  return { enqueued: enqueued.length, processed: results.length, results };
}
