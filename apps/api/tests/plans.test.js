import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAddWebsite,
  normalizeScheduleMinutes,
  aiSuggestionsAllowed,
  downgradeWebsiteIds,
} from '../src/domain/plans.js';

test('free plan allows one website only', () => {
  assert.equal(canAddWebsite('free', 0), true);
  assert.equal(canAddWebsite('free', 1), false);
});

test('pro plan allows ten websites', () => {
  assert.equal(canAddWebsite('pro', 9), true);
  assert.equal(canAddWebsite('pro', 10), false);
});

test('server clamps a free user asking for 15 minute audits to daily', () => {
  assert.equal(normalizeScheduleMinutes('free', 15), 24 * 60);
  assert.equal(normalizeScheduleMinutes('free', 24 * 60), 24 * 60);
});

test('pro and business keep their own shortest schedule', () => {
  assert.equal(normalizeScheduleMinutes('pro', 15), 60);
  assert.equal(normalizeScheduleMinutes('business', 15), 15);
  assert.equal(normalizeScheduleMinutes('business', 0), 15);
});

test('free plan gets no AI suggestions', () => {
  assert.equal(aiSuggestionsAllowed('free'), false);
  assert.equal(aiSuggestionsAllowed('pro'), true);
});

test('downgrade keeps the oldest website active and pauses the rest', () => {
  const sites = [
    { id: 'b', createdAt: '2026-02-01T00:00:00Z' },
    { id: 'a', createdAt: '2026-01-01T00:00:00Z' },
    { id: 'c', createdAt: '2026-03-01T00:00:00Z' },
  ];
  const { keep, pause } = downgradeWebsiteIds(sites);
  assert.deepEqual(keep.map((s) => s.id), ['a']);
  assert.deepEqual(pause.map((s) => s.id), ['b', 'c']);
});
