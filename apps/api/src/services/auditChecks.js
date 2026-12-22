import * as cheerio from 'cheerio';

// Pure analysis: HTML in, facts out. No network here, so it is fully unit-tested
// against fixtures in tests/auditChecks.test.js.

export function analyzeHomepage(html, baseUrl) {
  const $ = cheerio.load(html ?? '');
  const base = new URL(baseUrl);

  const title = ($('head title').first().text() || '').trim();
  const metaDescription = ($('meta[name="description"]').attr('content') || '').trim();

  const headings = [];
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    headings.push(Number(el.tagName.slice(1)));
  });

  let imageCount = 0;
  let imagesMissingAlt = 0;
  $('img').each((_, el) => {
    imageCount += 1;
    const alt = $(el).attr('alt');
    if (alt === undefined || alt.trim() === '') imagesMissingAlt += 1;
  });

  const internalLinks = [];
  const seen = new Set();
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
    let absolute;
    try {
      absolute = new URL(href, base);
    } catch {
      return;
    }
    if (absolute.host !== base.host) return;
    if (!['http:', 'https:'].includes(absolute.protocol)) return;
    absolute.hash = '';
    const url = absolute.toString();
    if (seen.has(url)) return;
    seen.add(url);
    internalLinks.push(url);
  });

  const jsonLdTypes = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text();
    try {
      const parsed = JSON.parse(raw);
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of nodes) {
        if (node && typeof node === 'object' && node['@type']) {
          const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
          for (const type of types) jsonLdTypes.push(String(type));
        }
      }
    } catch {
      jsonLdTypes.push('invalid-json-ld');
    }
  });

  return {
    title,
    metaDescription,
    headings,
    h1Count: headings.filter((level) => level === 1).length,
    imageCount,
    imagesMissingAlt,
    internalLinks,
    jsonLdTypes,
  };
}

export function headingsAreOrdered(headings) {
  if (headings.length === 0) return true;
  // A page should open with an H1; starting deeper is a skipped level.
  if (headings[0] > 1) return false;
  let previous = 0;
  for (const level of headings) {
    if (previous !== 0 && level > previous + 1) return false;
    previous = level;
  }
  return true;
}

// Simple robots.txt reader: finds the group that applies to us (a matching
// User-agent or the wildcard group) and returns whether a path is disallowed.
export function parseRobotsTxt(text) {
  const groups = [];
  let current = null;
  let expectingAgents = true;

  for (const rawLine of (text ?? '').split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const [rawKey, ...rest] = line.split(':');
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(':').trim();

    if (key === 'user-agent') {
      if (!expectingAgents || current === null) {
        current = { agents: [], disallow: [], allow: [] };
        groups.push(current);
        expectingAgents = true;
      }
      current.agents.push(value.toLowerCase());
      continue;
    }
    expectingAgents = false;
    if (!current) continue;
    if (key === 'disallow') current.disallow.push(value);
    if (key === 'allow') current.allow.push(value);
  }

  const appliesTo = (group, agentName) =>
    group.agents.some((agent) => agent === '*' || (agentName && agentName.includes(agent)));

  return {
    groups,
    isAllowed(path, agentName = 'flowpilot') {
      const matching = groups.filter((group) => appliesTo(group, agentName));
      if (matching.length === 0) return true;
      const disallowed = matching.flatMap((group) => group.disallow).filter(Boolean);
      const allowed = matching.flatMap((group) => group.allow).filter(Boolean);
      const matches = (rule, value) => value === rule || value.startsWith(rule);
      if (allowed.some((rule) => matches(rule, path))) return true;
      return !disallowed.some((rule) => matches(rule, path));
    },
    blocksEverything(agentName = 'flowpilot') {
      return !this.isAllowed('/', agentName);
    },
  };
}

// The check list from the assignment, with weights. Kept next to the scoring
// logic so the report and DECISIONS.md can be read against the same source.
export const CHECK_DEFINITIONS = [
  { id: 'https', label: 'Serves over HTTPS', category: 'performance', weight: 3 },
  { id: 'status', label: 'Homepage returns a 2xx status', category: 'performance', weight: 3 },
  { id: 'response_time', label: 'Homepage responds under 2 seconds', category: 'performance', weight: 2 },
  { id: 'page_size', label: 'Homepage is under 2 MB', category: 'performance', weight: 1 },
  { id: 'title', label: 'Page title present and 10-60 characters', category: 'seo', weight: 2 },
  { id: 'meta_description', label: 'Meta description present and 50-160 characters', category: 'seo', weight: 2 },
  { id: 'internal_links', label: 'Sampled internal links resolve', category: 'seo', weight: 2 },
  { id: 'robots_txt', label: 'robots.txt present and allows crawling', category: 'seo', weight: 1 },
  { id: 'sitemap_xml', label: 'sitemap.xml present with at least one URL', category: 'seo', weight: 1 },
  { id: 'structured_data', label: 'schema.org structured data present', category: 'seo', weight: 1 },
  { id: 'h1', label: 'Exactly one H1 on the homepage', category: 'content', weight: 2 },
  { id: 'headings', label: 'Heading levels are not skipped', category: 'content', weight: 1 },
  { id: 'image_alt', label: 'Every image has alt text', category: 'accessibility', weight: 2 },
];

export function evaluateChecks(facts) {
  const {
    https = false,
    status = 0,
    responseTimeMs = 0,
    pageSizeBytes = 0,
    page = {},
    robots = { found: false, blocksEverything: false },
    sitemap = { found: false, urlCount: 0 },
    linkSample = { checked: 0, failed: 0 },
  } = facts;

  const results = {
    https: {
      passed: Boolean(https),
      detail: https ? 'Homepage is served over HTTPS' : 'Homepage is not served over HTTPS',
    },
    status: {
      passed: status >= 200 && status < 300,
      detail: `Homepage returned HTTP ${status}`,
    },
    response_time: {
      passed: responseTimeMs > 0 && responseTimeMs <= 2000,
      detail: `Homepage responded in ${Math.round(responseTimeMs)} ms`,
    },
    page_size: {
      passed: pageSizeBytes > 0 && pageSizeBytes <= 2 * 1024 * 1024,
      detail: `Homepage HTML is ${(pageSizeBytes / 1024).toFixed(0)} KB`,
    },
    title: {
      passed: page.title.length >= 10 && page.title.length <= 60,
      detail: page.title ? `Title is ${page.title.length} characters` : 'No page title found',
    },
    meta_description: {
      passed: page.metaDescription.length >= 50 && page.metaDescription.length <= 160,
      detail: page.metaDescription
        ? `Meta description is ${page.metaDescription.length} characters`
        : 'No meta description found',
    },
    internal_links: {
      passed: linkSample.checked === 0 ? true : linkSample.failed / linkSample.checked <= 0.1,
      detail:
        linkSample.checked === 0
          ? 'No internal links to sample'
          : `${linkSample.checked - linkSample.failed} of ${linkSample.checked} sampled internal links resolved`,
    },
    robots_txt: {
      passed: robots.found && !robots.blocksEverything,
      detail: !robots.found
        ? 'No robots.txt found'
        : robots.blocksEverything
          ? 'robots.txt blocks crawling'
          : 'robots.txt found and allows crawling',
    },
    sitemap_xml: {
      passed: Boolean(sitemap.found) && sitemap.urlCount > 0,
      detail: sitemap.found ? `sitemap.xml lists ${sitemap.urlCount} URLs` : 'No sitemap.xml found',
    },
    structured_data: {
      passed: (page.jsonLdTypes ?? []).length > 0,
      detail:
        (page.jsonLdTypes ?? []).length > 0
          ? `Structured data found: ${page.jsonLdTypes.slice(0, 4).join(', ')}`
          : 'No schema.org JSON-LD found',
    },
    h1: {
      passed: page.h1Count === 1,
      detail: `${page.h1Count ?? 0} H1 heading(s) on the homepage`,
    },
    headings: {
      passed: headingsAreOrdered(page.headings ?? []),
      detail: headingsAreOrdered(page.headings ?? [])
        ? 'Heading levels are in order'
        : 'Heading levels skip a level (for example H1 then H3)',
    },
    image_alt: {
      passed: (page.imageCount ?? 0) === 0 ? true : (page.imagesMissingAlt ?? 0) === 0,
      detail:
        (page.imageCount ?? 0) === 0
          ? 'No images on the homepage'
          : `${page.imageCount - (page.imagesMissingAlt ?? 0)} of ${page.imageCount} images have alt text`,
    },
  };

  return CHECK_DEFINITIONS.map((definition) => ({
    ...definition,
    passed: Boolean(results[definition.id].passed),
    detail: results[definition.id].detail,
  }));
}

const CATEGORY_WEIGHTS = { performance: 0.3, seo: 0.3, content: 0.2, accessibility: 0.2 };

export function scoreReport(checks) {
  const categories = {};
  for (const category of Object.keys(CATEGORY_WEIGHTS)) {
    const inCategory = checks.filter((check) => check.category === category);
    const total = inCategory.reduce((sum, check) => sum + check.weight, 0);
    const passed = inCategory.reduce((sum, check) => sum + (check.passed ? check.weight : 0), 0);
    categories[category] = total === 0 ? 0 : Math.round((passed / total) * 100);
  }

  const overall = Math.round(
    Object.entries(CATEGORY_WEIGHTS).reduce((sum, [category, weight]) => sum + categories[category] * weight, 0),
  );

  return { overallScore: overall, categories };
}
