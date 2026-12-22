// STEP 5. buildReport() is the heart of the assignment: turn crawled pages into
// a scored, stored report. Signature fixed now so the UI and jobs can be built
// against it.

export const CHECK_DEFINITIONS = [
  { id: 'https', label: 'Serves over HTTPS', category: 'performance', weight: 3 },
  { id: 'status', label: 'Homepage returns 2xx', category: 'performance', weight: 3 },
  { id: 'response_time', label: 'Responds under 2s', category: 'performance', weight: 2 },
  { id: 'page_size', label: 'Homepage under 2 MB', category: 'performance', weight: 1 },
  { id: 'title', label: 'Has a page title (10-60 chars)', category: 'seo', weight: 2 },
  { id: 'meta_description', label: 'Has a meta description (50-160 chars)', category: 'seo', weight: 2 },
  { id: 'h1', label: 'Has exactly one H1', category: 'content', weight: 2 },
  { id: 'headings', label: 'Headings used in order (no skipped levels)', category: 'content', weight: 1 },
  { id: 'image_alt', label: 'All images have alt text', category: 'accessibility', weight: 2 },
  { id: 'internal_links', label: 'Internal links resolve (sample of 10)', category: 'seo', weight: 2 },
  { id: 'robots_txt', label: 'robots.txt present and allows crawling', category: 'seo', weight: 1 },
  { id: 'sitemap_xml', label: 'sitemap.xml present and valid', category: 'seo', weight: 1 },
  { id: 'structured_data', label: 'Structured data (schema.org JSON-LD) present', category: 'seo', weight: 1 },
];

export function buildReport() {
  throw new Error('TODO: buildReport not implemented yet');
}
