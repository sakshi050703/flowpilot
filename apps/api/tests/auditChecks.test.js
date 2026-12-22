import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeHomepage,
  evaluateChecks,
  scoreReport,
  headingsAreOrdered,
  parseRobotsTxt,
} from '../src/services/auditChecks.js';

const GOOD_HTML = `<!doctype html><html><head>
<title>FlowPilot audit example site</title>
<meta name="description" content="A short example page used to test the FlowPilot audit checks, with a description of the right length.">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Example"}</script>
</head><body>
<h1>Welcome to the example site</h1>
<h2>What we do</h2>
<img src="/a.png" alt="A diagram">
<a href="/about">About</a><a href="/contact">Contact</a>
<a href="https://other.example.com/x">External</a>
</body></html>`;

test('analyzeHomepage pulls the facts the checks need', () => {
  const facts = analyzeHomepage(GOOD_HTML, 'https://example.com');
  assert.equal(facts.title, 'FlowPilot audit example site');
  assert.ok(facts.metaDescription.length >= 50);
  assert.equal(facts.h1Count, 1);
  assert.deepEqual(facts.headings, [1, 2]);
  assert.equal(facts.imageCount, 1);
  assert.equal(facts.imagesMissingAlt, 0);
  assert.deepEqual(facts.internalLinks, ['https://example.com/about', 'https://example.com/contact']);
  assert.deepEqual(facts.jsonLdTypes, ['Organization']);
});

test('a healthy page passes every check and scores 100', () => {
  const page = analyzeHomepage(GOOD_HTML, 'https://example.com');
  const checks = evaluateChecks({
    https: true,
    status: 200,
    responseTimeMs: 400,
    pageSizeBytes: 12_000,
    page,
    robots: { found: true, blocksEverything: false },
    sitemap: { found: true, urlCount: 12 },
    linkSample: { checked: 2, failed: 0 },
  });
  assert.equal(checks.filter((check) => !check.passed).length, 0);
  const report = scoreReport(checks);
  assert.equal(report.overallScore, 100);
  assert.deepEqual(report.categories, { performance: 100, seo: 100, content: 100, accessibility: 100 });
});

test('specific failures are reported with a readable detail', () => {
  const html = `<!doctype html><html><head><title>Short</title></head>
    <body><h3>Skipped</h3><h1>One</h1><img src="/a.png"><a href="/broken">Broken</a></body></html>`;
  const page = analyzeHomepage(html, 'http://example.com');
  const checks = evaluateChecks({
    https: false,
    status: 200,
    responseTimeMs: 5200,
    pageSizeBytes: 3 * 1024 * 1024,
    page,
    robots: { found: false, blocksEverything: false },
    sitemap: { found: false, urlCount: 0 },
    linkSample: { checked: 4, failed: 2 },
  });
  const failed = Object.fromEntries(checks.map((check) => [check.id, check]));
  assert.equal(failed.https.passed, false);
  assert.equal(failed.response_time.passed, false);
  assert.equal(failed.page_size.passed, false);
  assert.equal(failed.title.passed, false);
  assert.equal(failed.meta_description.passed, false);
  assert.equal(failed.image_alt.passed, false);
  assert.equal(failed.robots_txt.passed, false);
  assert.equal(failed.sitemap_xml.passed, false);
  assert.equal(failed.structured_data.passed, false);
  assert.equal(failed.internal_links.passed, false);
  assert.equal(failed.headings.passed, false);
  assert.match(failed.response_time.detail, /5200 ms/);
  const report = scoreReport(checks);
  assert.ok(report.overallScore < 60, `score was ${report.overallScore}`);
});

test('heading order detects a skipped level', () => {
  assert.equal(headingsAreOrdered([1, 2, 3, 2]), true);
  assert.equal(headingsAreOrdered([1, 3]), false);
  assert.equal(headingsAreOrdered([3, 1]), false, 'a page that opens with H3 is a skipped level');
  assert.equal(headingsAreOrdered([]), true);
});

test('robots.txt rules are applied per user agent', () => {
  const robots = parseRobotsTxt(`
User-agent: *
Disallow: /private
Allow: /private/public

User-agent: flowpilot
Disallow: /blocked
  `);
  assert.equal(robots.isAllowed('/about'), true);
  assert.equal(robots.isAllowed('/private/secret'), false);
  assert.equal(robots.isAllowed('/private/public/page'), true);
  assert.equal(robots.isAllowed('/blocked'), false);
  assert.equal(robots.blocksEverything(), false);
});

test('a full disallow is recognised as blocking everything', () => {
  const robots = parseRobotsTxt('User-agent: *\nDisallow: /\n');
  assert.equal(robots.blocksEverything(), true);
  assert.equal(robots.isAllowed('/'), false);
});
