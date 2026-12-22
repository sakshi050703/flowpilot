import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryAuditStore } from './helpers/memoryAuditStore.js';
import {
  enqueueRun,
  processRun,
  recoverStaleRuns,
  tick,
  buildRunKey,
  backoffMinutes,
} from '../src/services/auditQueue.js';

const WEBSITE = { _id: 'w1', userId: 'u1', url: 'https://example.com', plan: 'pro', scheduleMinutes: 60 };
const SLOT = new Date('2026-12-23T02:00:00Z');
const GOOD_REPORT = { overallScore: 82, categories: { performance: 80, seo: 85, content: 80, accessibility: 80 }, checks: [] };

test('the same website and slot can only be queued once', async () => {
  const store = createMemoryAuditStore({ websites: [WEBSITE] });
  const first = await enqueueRun(store, { website: WEBSITE, plan: 'pro', slotStart: SLOT });
  const second = await enqueueRun(store, { website: WEBSITE, plan: 'pro', slotStart: SLOT });
  assert.equal(first.enqueued, true);
  assert.equal(second.enqueued, false);
  assert.equal(second.duplicate, true);
  assert.equal(store.runs.length, 1);
  assert.equal(store.runs[0].runKey, buildRunKey('w1', SLOT));
});

test('a run can only be claimed by one worker', async () => {
  const store = createMemoryAuditStore({ websites: [WEBSITE] });
  const { run } = await enqueueRun(store, { website: WEBSITE, plan: 'pro', slotStart: SLOT });
  const first = await store.claimRun(run._id);
  const second = await store.claimRun(run._id);
  assert.ok(first);
  assert.equal(second, null);
});

test('a successful run stores the report and updates the website', async () => {
  const store = createMemoryAuditStore({ websites: [WEBSITE] });
  const { run } = await enqueueRun(store, { website: WEBSITE, plan: 'pro', slotStart: SLOT });
  const result = await processRun(store, run._id, {
    runAuditFn: async () => ({ report: GOOD_REPORT }),
  });
  assert.equal(result.status, 'success');
  const row = store.runs[0];
  assert.equal(row.status, 'success');
  assert.equal(row.report.overallScore, 82);
  assert.equal(store.sites[0].lastRunStatus, 'success');
});

test('a failing run is retried with backoff on the same row, never a new one', async () => {
  const store = createMemoryAuditStore({ websites: [WEBSITE] });
  const { run } = await enqueueRun(store, { website: WEBSITE, plan: 'pro', slotStart: SLOT });
  const failure = await processRun(store, run._id, {
    runAuditFn: async () => {
      throw Object.assign(new Error('site timed out'), { reason: 'site timed out' });
    },
  });
  assert.equal(failure.status, 'failed');
  assert.equal(store.runs.length, 1, 'retry reuses the same run row');
  assert.equal(store.runs[0].status, 'queued');
  assert.equal(store.runs[0].attempt, 2);
  assert.ok(store.runs[0].retryAt instanceof Date);
  assert.match(store.runs[0].failureReason, /timed out/);
  assert.equal(backoffMinutes(1), 1);
  assert.equal(backoffMinutes(3), 4);
  assert.equal(backoffMinutes(9), 30);
});

test('after the retry limit the run is marked failed', async () => {
  const store = createMemoryAuditStore({ websites: [WEBSITE] });
  const { run } = await enqueueRun(store, { website: WEBSITE, plan: 'pro', slotStart: SLOT });
  store.runs[0].attempt = 3;
  await processRun(store, run._id, {
    runAuditFn: async () => {
      throw Object.assign(new Error('still down'), { reason: 'still down' });
    },
  });
  assert.equal(store.runs[0].status, 'failed');
  assert.equal(store.runs[0].attempt, 4);
});

test('a run left running by a crash is re-queued, not duplicated', async () => {
  const store = createMemoryAuditStore({ websites: [WEBSITE] });
  const { run } = await enqueueRun(store, { website: WEBSITE, plan: 'pro', slotStart: SLOT });
  await store.claimRun(run._id);
  store.runs[0].startedAt = new Date(Date.now() - 30 * 60_000);
  const recovered = await recoverStaleRuns(store, { olderThanMs: 10 * 60_000 });
  assert.equal(recovered, 1);
  assert.equal(store.runs.length, 1);
  assert.equal(store.runs[0].status, 'queued');
  assert.equal(store.runs[0].attempt, 2);
});

test('a tick queues due websites in plan priority order and sets the next run', async () => {
  const sites = [
    { _id: 'free1', userId: 'u1', url: 'https://free.example', plan: 'free', scheduleMinutes: 1440 },
    { _id: 'biz1', userId: 'u2', url: 'https://biz.example', plan: 'business', scheduleMinutes: 15 },
    { _id: 'pro1', userId: 'u3', url: 'https://pro.example', plan: 'pro', scheduleMinutes: 60 },
  ];
  const store = createMemoryAuditStore({ websites: sites });
  const order = [];
  const result = await tick(store, {
    now: SLOT,
    runAuditFn: async (url) => {
      order.push(url);
      return { report: GOOD_REPORT };
    },
  });
  assert.equal(result.enqueued, 3);
  assert.deepEqual(order, ['https://biz.example', 'https://pro.example', 'https://free.example']);
  assert.ok(store.sites.every((site) => site.nextRunAt instanceof Date));
  assert.equal(store.sites.find((s) => s._id === 'biz1').nextRunAt.getTime(), SLOT.getTime() + 15 * 60_000);
});

test('a tick does not double-queue a website inside the same minute', async () => {
  const store = createMemoryAuditStore({ websites: [WEBSITE] });
  await tick(store, { now: SLOT, runAuditFn: async () => ({ report: GOOD_REPORT }) });
  store.sites[0].nextRunAt = SLOT; // pretend the schedule says "due again now"
  await tick(store, { now: SLOT, runAuditFn: async () => ({ report: GOOD_REPORT }) });
  assert.equal(store.runs.length, 1);
});

test('AI suggestions are generated for paid plans only, and never fail the run', async () => {
  const freeSite = { _id: 'w_free', userId: 'u_free', url: 'https://free.example', plan: 'free', scheduleMinutes: 1440 };
  const proSite = { _id: 'w_pro', userId: 'u_pro', url: 'https://pro.example', plan: 'pro', scheduleMinutes: 60 };
  const store = createMemoryAuditStore({ websites: [freeSite, proSite] });

  const suggestions = { provider: 'mock', model: 'deterministic', generatedAt: new Date(), items: [{ title: 'Fix the title' }] };
  let aiCalls = 0;
  const generateSuggestionsFn = async () => {
    aiCalls += 1;
    return suggestions;
  };

  const freeRun = await enqueueRun(store, { website: freeSite, plan: 'free', slotStart: SLOT });
  await processRun(store, freeRun.run._id, { runAuditFn: async () => ({ report: GOOD_REPORT }), generateSuggestionsFn });
  assert.equal(aiCalls, 0, 'free plan gets no AI call');
  assert.equal(store.runs.find((r) => r._id === freeRun.run._id).aiSuggestions, undefined);

  const proRun = await enqueueRun(store, { website: proSite, plan: 'pro', slotStart: SLOT });
  await processRun(store, proRun.run._id, { runAuditFn: async () => ({ report: GOOD_REPORT }), generateSuggestionsFn });
  assert.equal(aiCalls, 1);
  assert.equal(store.runs.find((r) => r._id === proRun.run._id).aiSuggestions.items.length, 1);

  const failingAiRun = await enqueueRun(store, { website: proSite, plan: 'pro', slotStart: new Date(SLOT.getTime() + 3600_000) });
  const result = await processRun(store, failingAiRun.run._id, {
    runAuditFn: async () => ({ report: GOOD_REPORT }),
    generateSuggestionsFn: async () => {
      throw new Error('provider exploded');
    },
  });
  assert.equal(result.status, 'success', 'AI failure does not fail the audit');
});
