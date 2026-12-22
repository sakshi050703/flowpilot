import { env } from '../config/env.js';
import { analyzeHomepage, parseRobotsTxt } from './auditChecks.js';

export class AuditFailure extends Error {
  constructor(reason, details) {
    super(reason);
    this.reason = reason;
    this.details = details;
  }
}

async function fetchOnce(url, { timeoutMs, userAgent, method = 'GET', fetchImpl = fetch }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  try {
    const response = await fetchImpl(url, {
      method,
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': userAgent, accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
    });
    const responseTimeMs = Date.now() - startedAt;
    const body = method === 'HEAD' ? '' : await response.text();
    return {
      ok: response.ok,
      status: response.status,
      responseTimeMs,
      finalUrl: response.url || url,
      contentType: response.headers.get('content-type') ?? '',
      bytes: Buffer.byteLength(body ?? '', 'utf8'),
      body,
    };
  } catch (error) {
    if (error.name === 'AbortError') throw new AuditFailure(`Timed out after ${timeoutMs} ms`, { url });
    throw new AuditFailure(`Could not fetch ${url}: ${error.message}`, { url });
  } finally {
    clearTimeout(timer);
  }
}

export async function crawlSite(baseUrl, options = {}) {
  const {
    timeoutMs = env.crawler.timeoutMs,
    maxPages = env.crawler.maxPages,
    userAgent = env.crawler.userAgent,
    fetchImpl = fetch,
    linkSampleSize = 10,
  } = options;

  const base = new URL(baseUrl);
  const origin = base.origin;
  const request = (url, extra = {}) => fetchOnce(url, { timeoutMs, userAgent, fetchImpl, ...extra });

  const homepage = await request(origin);
  if (homepage.status >= 400) {
    throw new AuditFailure(`Homepage returned HTTP ${homepage.status}`, { status: homepage.status });
  }
  if (homepage.contentType && !homepage.contentType.includes('html')) {
    throw new AuditFailure(`Homepage is not HTML (${homepage.contentType})`);
  }

  const pageFacts = analyzeHomepage(homepage.body, homepage.finalUrl);

  // robots.txt
  let robots = { found: false, blocksEverything: false, sitemapRefs: [] };
  let robotsParser = null;
  try {
    const robotsResponse = await request(`${origin}/robots.txt`);
    if (robotsResponse.ok && robotsResponse.body) {
      robotsParser = parseRobotsTxt(robotsResponse.body);
      robots = {
        found: true,
        blocksEverything: robotsParser.blocksEverything(userAgent.toLowerCase()),
        sitemapRefs: (robotsResponse.body.match(/^sitemap:\s*(\S+)/gim) ?? []).map((line) =>
          line.replace(/^sitemap:\s*/i, '').trim(),
        ),
      };
    }
  } catch (error) {
    robots.error = error.reason ?? error.message;
  }

  // sitemap.xml
  let sitemap = { found: false, urlCount: 0 };
  const sitemapUrl = robots.sitemapRefs?.[0] ?? `${origin}/sitemap.xml`;
  try {
    const sitemapResponse = await request(sitemapUrl);
    if (sitemapResponse.ok && sitemapResponse.body) {
      const urlCount = (sitemapResponse.body.match(/<loc>/g) ?? []).length;
      sitemap = { found: true, urlCount, url: sitemapUrl };
    }
  } catch (error) {
    sitemap.error = error.reason ?? error.message;
  }

  // Internal pages, homepage included in the page budget.
  const pages = [{ url: origin, status: homepage.status, responseTimeMs: homepage.responseTimeMs }];
  const errors = [];
  const crawlable = robots.blocksEverything ? [] : pageFacts.internalLinks;
  for (const url of crawlable) {
    if (pages.length >= maxPages) break;
    if (robotsParser && !robotsParser.isAllowed(new URL(url).pathname, userAgent.toLowerCase())) continue;
    try {
      const page = await request(url);
      pages.push({ url, status: page.status, responseTimeMs: page.responseTimeMs });
      if (page.status >= 400) errors.push({ url, reason: `HTTP ${page.status}` });
    } catch (error) {
      errors.push({ url, reason: error.reason ?? error.message });
    }
  }

  // Sample internal links that we have not already fetched.
  const alreadyChecked = new Set(pages.map((page) => page.url));
  const sampleTargets = pageFacts.internalLinks
    .filter((url) => !alreadyChecked.has(url))
    .slice(0, linkSampleSize);
  let failedLinks = 0;
  for (const url of sampleTargets) {
    if (robotsParser && !robotsParser.isAllowed(new URL(url).pathname, userAgent.toLowerCase())) continue;
    try {
      const link = await request(url, { method: 'HEAD' });
      if (link.status >= 400) failedLinks += 1;
    } catch {
      failedLinks += 1;
    }
  }

  return {
    baseUrl: origin,
    finalUrl: homepage.finalUrl,
    https: homepage.finalUrl.startsWith('https://'),
    status: homepage.status,
    responseTimeMs: homepage.responseTimeMs,
    pageSizeBytes: homepage.bytes,
    page: pageFacts,
    robots,
    sitemap,
    linkSample: { checked: sampleTargets.length, failed: failedLinks },
    pages,
    errors,
  };
}
