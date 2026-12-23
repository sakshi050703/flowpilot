import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, parseSuggestions, mockSuggestions, generateSuggestions } from '../src/services/aiService.js';

const REPORT = {
  overallScore: 64,
  categories: { performance: 70, seo: 50, content: 80, accessibility: 60 },
  checks: [
    { id: 'https', label: 'Serves over HTTPS', category: 'performance', weight: 3, passed: true, detail: 'ok' },
    { id: 'meta_description', label: 'Meta description present', category: 'seo', weight: 2, passed: false, detail: 'No meta description found' },
    { id: 'image_alt', label: 'Every image has alt text', category: 'accessibility', weight: 2, passed: false, detail: '2 of 5 images have alt text' },
  ],
};

test('the prompt carries the report, not the raw HTML', () => {
  const messages = buildPrompt(REPORT);
  const userContent = messages[1].content;
  assert.match(userContent, /overallScore/);
  assert.match(userContent, /meta_description/);
  assert.ok(!userContent.includes('Serves over HTTPS'), 'passing checks are left out of the prompt');
  assert.ok(!/<html|<div/i.test(userContent), 'no HTML in the prompt');
});

test('JSON is extracted from plain, fenced and chatty responses', () => {
  const payload = JSON.stringify({ items: [{ area: 'seo', priority: 'high', title: 'Add a meta description', why: 'Missing', action: 'Add one' }] });
  assert.equal(parseSuggestions(payload).length, 1);
  assert.equal(parseSuggestions('```json\n' + payload + '\n```').length, 1);
  assert.equal(parseSuggestions('Here you go: ' + payload + ' hope that helps').length, 1);
});

test('bad AI output is rejected instead of stored', () => {
  assert.throws(() => parseSuggestions(''), /empty response/);
  assert.throws(() => parseSuggestions('no json here'), /did not contain JSON/);
  assert.throws(() => parseSuggestions('{broken}'), /not valid JSON/);
  assert.throws(() => parseSuggestions('{"items":[]}'), /no usable suggestions/);
});

test('unknown areas and priorities are normalised', () => {
  const [item] = parseSuggestions(
    JSON.stringify({ items: [{ area: 'wizardry', priority: 'urgent', title: ' Do a thing ', why: 1, action: 2 }] }),
  );
  assert.equal(item.area, 'content');
  assert.equal(item.priority, 'medium');
  assert.equal(item.title, 'Do a thing');
});

test('the mock provider turns failed checks into suggestions', async () => {
  const items = mockSuggestions(REPORT);
  assert.equal(items.length, 2);
  assert.match(items[0].title, /meta description/i);
  assert.equal(items[0].priority, 'high');
  assert.match(items[0].why, /No meta description found/);

  const result = await generateSuggestions(REPORT, { provider: 'mock' });
  assert.equal(result.provider, 'mock');
  assert.equal(result.items.length, 2);
});

test('a rate-limited provider is retried once and then succeeds', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    if (calls === 1) return { status: 429, ok: false, json: async () => ({}) };
    return {
      status: 200,
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '{"items":[{"area":"seo","priority":"high","title":"Add a meta description","why":"missing","action":"add"}]}' } }],
      }),
    };
  };
  const result = await generateSuggestions(REPORT, {
    provider: 'openrouter',
    apiKey: 'test-key',
    model: 'test-model',
    fetchImpl,
  });
  assert.equal(calls, 2);
  assert.equal(result.items.length, 1);
  assert.equal(result.provider, 'openrouter');
});

test('the gemini adapter sends the report and parses its reply', async () => {
  let seenUrl = '';
  let seenBody = null;
  const fetchImpl = async (url, init) => {
    seenUrl = url;
    seenBody = JSON.parse(init.body);
    return {
      status: 200,
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"items":[{"area":"speed","priority":"high","title":"Compress images","why":"page is heavy","action":"use webp"}]}' }] } }],
      }),
    };
  };
  const result = await generateSuggestions(REPORT, {
    provider: 'gemini',
    apiKey: 'test-key',
    model: 'gemini-2.0-flash',
    fetchImpl,
  });
  assert.match(seenUrl, /generativelanguage\.googleapis\.com.*gemini-2\.0-flash/);
  assert.ok(seenBody.systemInstruction.parts[0].text.includes('JSON'));
  assert.match(seenBody.contents[0].parts[0].text, /overallScore/);
  assert.equal(result.items[0].title, 'Compress images');
});
