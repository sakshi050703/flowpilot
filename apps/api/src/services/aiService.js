import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

export const SUGGESTION_PROMPT_VERSION = 'v1';

// The model only sees the saved report, never raw HTML. That is a requirement in
// the PDF and it keeps the prompt small and cheap.
export function buildPrompt(report) {
  const failed = report.checks.filter((check) => !check.passed);
  const summary = {
    overallScore: report.overallScore,
    categories: report.categories,
    failingChecks: failed.map((check) => ({
      id: check.id,
      label: check.label,
      category: check.category,
      detail: check.detail,
    })),
  };

  return [
    {
      role: 'system',
      content:
        'You are a website performance and SEO consultant. You receive a JSON audit report. ' +
        'Return ONLY valid JSON: {"items":[{"area":"seo|speed|accessibility|content","priority":"high|medium|low","title":"short imperative title","why":"one sentence","action":"one concrete step"}]}. ' +
        'Give at most 6 items, ordered by impact. No markdown, no commentary.',
    },
    {
      role: 'user',
      content: `Audit report (prompt ${SUGGESTION_PROMPT_VERSION}):\n${JSON.stringify(summary)}`,
    },
  ];
}

export function parseSuggestions(rawText) {
  if (typeof rawText !== 'string' || rawText.trim() === '') {
    throw new Error('AI returned an empty response');
  }
  let text = rawText.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('AI response did not contain JSON');

  let parsed;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch (error) {
    throw new Error(`AI response was not valid JSON: ${error.message}`);
  }

  const items = Array.isArray(parsed.items) ? parsed.items : [];
  const clean = items
    .filter((item) => item && typeof item.title === 'string' && item.title.trim() !== '')
    .slice(0, 6)
    .map((item) => ({
      area: ['seo', 'speed', 'accessibility', 'content'].includes(item.area) ? item.area : 'content',
      priority: ['high', 'medium', 'low'].includes(item.priority) ? item.priority : 'medium',
      title: item.title.trim().slice(0, 120),
      why: String(item.why ?? '').trim().slice(0, 240),
      action: String(item.action ?? '').trim().slice(0, 240),
    }));

  if (clean.length === 0) throw new Error('AI response contained no usable suggestions');
  return clean;
}

// Deterministic fallback so the demo works with no API key at all. It is clearly
// labelled as a mock in the stored suggestion record and in DECISIONS.md.
const MOCK_ADVICE = {
  https: ['speed', 'Serve the site over HTTPS', 'Browsers mark plain HTTP as not secure and some features will not work.'],
  status: ['speed', 'Fix the homepage response', 'The homepage did not return a success status, so nothing else could be measured properly.'],
  response_time: ['speed', 'Make the homepage answer faster', 'Slow first response loses visitors before the page even renders.'],
  page_size: ['speed', 'Shrink the homepage HTML', 'A large document delays the first paint on mobile connections.'],
  title: ['seo', 'Write a proper page title', 'Search results and browser tabs show the title, so it has to name the business.'],
  meta_description: ['seo', 'Add a meta description', 'Search engines use it as the snippet under the link.'],
  internal_links: ['seo', 'Fix the broken internal links', 'Crawlers follow internal links, and dead ends stop them reaching your pages.'],
  robots_txt: ['seo', 'Add a robots.txt', 'Without one you cannot point crawlers at your sitemap or keep them out of admin pages.'],
  sitemap_xml: ['seo', 'Add a sitemap.xml', 'A sitemap tells search engines which pages exist and when they changed.'],
  structured_data: ['seo', 'Add schema.org data', 'Structured data is what lets search results show ratings, prices and opening hours.'],
  h1: ['content', 'Use one H1 per page', 'A single clear H1 tells both readers and search engines what the page is about.'],
  headings: ['content', 'Keep heading levels in order', 'Skipping from H1 to H3 makes the page harder to scan and to read out loud.'],
  image_alt: ['accessibility', 'Write alt text for the images', 'Screen readers read alt text, and search engines index it.'],
};

// Deterministic fallback so the demo works with no API key at all. It reads the
// failing checks and says what to do in plain words; the stored record marks the
// provider as mock so nobody mistakes it for a model answer.
export function mockSuggestions(report) {
  const failing = report.checks.filter((check) => !check.passed);
  if (failing.length === 0) {
    return [
      {
        area: 'content',
        priority: 'low',
        title: 'Nothing broken, so work on content',
        why: 'Every check passed on this run.',
        action: 'Add one new page this month and run the audit again to keep the score honest.',
      },
    ];
  }
  return failing.slice(0, 6).map((check) => {
    const [area, title, why] = MOCK_ADVICE[check.id] ?? ['content', `Fix ${check.label.toLowerCase()}`, check.detail];
    return {
      area,
      priority: check.weight >= 2 ? 'high' : 'medium',
      title,
      why: `${why} ${check.detail}.`,
      action: 'Make the change, then run the audit again and watch this check turn green.',
    };
  });
}

async function callGemini(messages, { apiKey, model, fetchImpl = fetch }) {
  const [system, user] = messages;
  const response = await fetchImpl(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system.content }] },
        contents: [{ role: 'user', parts: [{ text: user.content }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 900, responseMimeType: 'application/json' },
      }),
    },
  );
  if (response.status === 429 || response.status >= 500) {
    const error = new Error(`AI provider returned ${response.status}`);
    error.retryable = true;
    throw error;
  }
  if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
  const body = await response.json();
  return body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
}

async function callOpenRouter(messages, { apiKey, model, fetchImpl = fetch }) {
  const response = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
      'http-referer': env.apiBaseUrl,
      'x-title': 'FlowPilot audit',
    },
    body: JSON.stringify({ model, messages, temperature: 0.2, max_tokens: 800 }),
  });
  if (response.status === 429 || response.status >= 500) {
    const error = new Error(`AI provider returned ${response.status}`);
    error.retryable = true;
    throw error;
  }
  if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
  const body = await response.json();
  return body.choices?.[0]?.message?.content ?? '';
}

export async function generateSuggestions(report, options = {}) {
  const provider = options.provider ?? env.ai.provider;
  const attempts = options.attempts ?? 2;
  const apiKey = options.apiKey ?? env.ai.apiKey;
  const model = options.model ?? env.ai.model;

  if (provider === 'mock' || !apiKey) {
    if (provider !== 'mock') logger.warn('AI key missing, falling back to mock suggestions');
    return {
      provider: 'mock',
      model: 'deterministic',
      generatedAt: new Date(),
      items: mockSuggestions(report),
      raw: null,
    };
  }

  const messages = buildPrompt(report);
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const call = provider === 'gemini' ? callGemini : callOpenRouter;
      const raw = await call(messages, {
        apiKey,
        model,
        fetchImpl: options.fetchImpl,
      });
      return {
        provider,
        model,
        generatedAt: new Date(),
        items: parseSuggestions(raw),
        raw: raw.slice(0, 4000),
      };
    } catch (error) {
      lastError = error;
      if (!error.retryable || attempt === attempts) break;
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }
  throw lastError ?? new Error('AI suggestions failed');
}
