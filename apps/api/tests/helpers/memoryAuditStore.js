// In-memory audit store: same interface as src/services/auditStore.js.
export function createMemoryAuditStore({ websites = [], runs = [] } = {}) {
  let seq = 0;
  const nextId = () => `run_${++seq}`;
  const sites = websites.map((site) => ({ scheduleMinutes: 60, status: 'active', ...site }));
  const runRows = runs.map((run) => ({ _id: nextId(), attempt: 1, status: 'queued', ...run }));

  return {
    sites,
    runs: runRows,
    async createRun(doc) {
      if (runRows.some((row) => row.runKey === doc.runKey)) {
        const error = new Error('duplicate');
        error.code = 'duplicate_run';
        throw error;
      }
      const row = { _id: nextId(), createdAt: new Date(), ...doc };
      runRows.push(row);
      return row;
    },
    async claimRun(id) {
      const row = runRows.find((run) => run._id === id);
      if (!row || row.status !== 'queued') return null;
      row.status = 'running';
      row.startedAt = new Date();
      return row;
    },
    async saveRunResult(id, patch) {
      const row = runRows.find((run) => run._id === id);
      if (!row) return null;
      Object.assign(row, patch);
      return row;
    },
    async getUserPlan(userId) {
      return sites.find((site) => site.userId === userId)?.plan ?? 'free';
    },
    async getWebsite(id) {
      return sites.find((site) => site._id === id) ?? null;
    },
    async updateWebsite(id, patch) {
      const site = sites.find((row) => row._id === id);
      if (!site) return null;
      Object.assign(site, patch);
      return site;
    },
    async listDueWebsites(now, limit) {
      return sites
        .filter((site) => site.status === 'active' && (!site.nextRunAt || new Date(site.nextRunAt) <= now))
        .slice(0, limit);
    },
    async listStaleRuns(cutoff) {
      return runRows.filter(
        (run) => run.status === 'running' && run.startedAt && new Date(run.startedAt) < cutoff,
      );
    },
    async listQueuedRuns(limit) {
      return runRows
        .filter((run) => run.status === 'queued' && (!run.retryAt || new Date(run.retryAt) <= new Date()))
        .slice(0, limit);
    },
  };
}
