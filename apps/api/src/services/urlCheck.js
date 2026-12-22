import dns from 'node:dns/promises';

// STEP 4, part 1: format check, DNS resolve, live test request.
// Kept as a pure-ish module so it can be unit-tested without Mongo.

const PRIVATE_HOST = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[::1\])/i;

export function parseSiteUrl(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    return { ok: false, reason: 'Not a valid URL. Include https:// and the domain, for example https://example.com' };
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    return { ok: false, reason: 'Only http and https URLs are supported' };
  }
  if (PRIVATE_HOST.test(url.hostname)) {
    return { ok: false, reason: 'That address is private or local, not a public website' };
  }
  if (!url.hostname.includes('.')) {
    return { ok: false, reason: 'That does not look like a public domain' };
  }
  return { ok: true, url: `${url.protocol}//${url.hostname}${url.port ? `:${url.port}` : ''}` };
}

export async function domainResolves(hostname) {
  try {
    const records = await dns.lookup(hostname, { all: true });
    return records.length > 0;
  } catch {
    return false;
  }
}

export async function siteResponds(baseUrl, { timeoutMs = 15000, userAgent } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  try {
    const response = await fetch(baseUrl, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': userAgent ?? 'FlowPilotAuditBot/0.1' },
    });
    return {
      ok: response.ok,
      status: response.status,
      responseTimeMs: Date.now() - startedAt,
      finalUrl: response.url,
      contentType: response.headers.get('content-type') ?? '',
      body: response.ok ? await response.text() : undefined,
    };
  } finally {
    clearTimeout(timer);
  }
}

// STEP 4, part 2 (not built yet): scoreSite(html, pageResults) -> structured report.
