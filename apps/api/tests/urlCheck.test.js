import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSiteUrl } from '../src/services/urlCheck.js';

test('accepts a normal https site and normalises it to its origin', () => {
  assert.deepEqual(parseSiteUrl('https://example.com/path?x=1'), {
    ok: true,
    url: 'https://example.com',
  });
});

test('rejects text that is not a URL', () => {
  assert.equal(parseSiteUrl('example').ok, false);
  assert.equal(parseSiteUrl('').ok, false);
});

test('rejects non http protocols', () => {
  assert.equal(parseSiteUrl('ftp://example.com').ok, false);
});

test('rejects localhost and private ranges', () => {
  assert.equal(parseSiteUrl('http://localhost:3000').ok, false);
  assert.equal(parseSiteUrl('http://192.168.1.10').ok, false);
  assert.equal(parseSiteUrl('http://127.0.0.1').ok, false);
});
