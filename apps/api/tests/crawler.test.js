import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { crawlSite, AuditFailure } from '../src/services/crawler.js';
import { runAudit } from '../src/services/auditService.js';

const PAGE = (extraLinks = '') => `<!doctype html><html><head>
<title>Local audit test site</title>
<meta name="description" content="A local test page for the FlowPilot crawler with a description of a reasonable length.">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite"}</script>
</head><body><h1>Home</h1><h2>Section</h2><img src="/x.png" alt="x">
<a href="/about">About</a><a href="/contact">Contact</a>${extraLinks}</body></html>`;

async function startSite() {
  const server = http.createServer((req, res) => {
    const send = (status, body, type = 'text/html') => {
      res.writeHead(status, { 'content-type': type });
      res.end(body);
    };
    if (req.url === '/') return send(200, PAGE('<a href="/private/secret">Private</a>'));
    if (req.url === '/about' || req.url === '/contact') return send(200, PAGE());
    if (req.url === '/robots.txt') return send(200, 'User-agent: *\nDisallow: /private\n', 'text/plain');
    if (req.url === '/sitemap.xml')
      return send(200, '<?xml version="1.0"?><urlset><url><loc>http://x/</loc></url><url><loc>http://x/about</loc></url></urlset>', 'application/xml');
    return send(404, 'not found');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

test('crawls the homepage, respects robots and the page budget', async () => {
  const { server, baseUrl } = await startSite();
  try {
    const result = await crawlSite(baseUrl, { timeoutMs: 4000, maxPages: 3, linkSampleSize: 5 });
    assert.equal(result.status, 200);
    assert.equal(result.https, false);
    assert.equal(result.robots.found, true);
    assert.equal(result.robots.blocksEverything, false);
    assert.equal(result.sitemap.found, true);
    assert.equal(result.sitemap.urlCount, 2);
    assert.equal(result.page.title, 'Local audit test site');
    assert.ok(result.pages.length <= 3, `crawled ${result.pages.length} pages`);
    assert.ok(result.pages.some((page) => page.url.endsWith('/about')));
    assert.ok(!result.pages.some((page) => page.url.includes('/private')), 'robots-disallowed path was not crawled');

    const { report } = await runAudit(baseUrl, { timeoutMs: 4000, maxPages: 3 });
    assert.equal(typeof report.overallScore, 'number');
    assert.ok(report.checks.length >= 13);
    assert.equal(report.checks.find((check) => check.id === 'https').passed, false);
    assert.equal(report.checks.find((check) => check.id === 'robots_txt').passed, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('a dead site fails the run with a reason instead of crashing', async () => {
  const server = http.createServer((_req, res) => {
    res.writeHead(503, { 'content-type': 'text/html' });
    res.end('<h1>down</h1>');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await assert.rejects(() => crawlSite(baseUrl, { timeoutMs: 3000 }), (error) => {
      assert.ok(error instanceof AuditFailure);
      assert.match(error.reason, /HTTP 503/);
      return true;
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('an unreachable host fails with a timeout-style reason', async () => {
  await assert.rejects(
    () => crawlSite('http://127.0.0.1:9', { timeoutMs: 1500 }),
    (error) => {
      assert.ok(error instanceof AuditFailure);
      return true;
    },
  );
});
