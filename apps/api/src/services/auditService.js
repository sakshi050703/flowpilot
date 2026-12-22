import { crawlSite, AuditFailure } from './crawler.js';
import { evaluateChecks, scoreReport } from './auditChecks.js';

// The assignment's pipeline: crawl -> facts -> checks -> scored report.
export function buildReport(crawlResult) {
  const checks = evaluateChecks(crawlResult);
  const { overallScore, categories } = scoreReport(checks);
  return {
    overallScore,
    categories,
    checks,
    pagesCrawled: crawlResult.pages.map((page) => page.url),
    crawledAt: new Date().toISOString(),
  };
}

export async function runAudit(websiteUrl, options = {}) {
  const crawlResult = await crawlSite(websiteUrl, options);
  return { report: buildReport(crawlResult), crawlResult };
}

export { AuditFailure };
