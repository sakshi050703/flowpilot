import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreBand, relativeTime, formatSchedule } from '../lib/format.js';

test('score bands', () => {
  assert.equal(scoreBand(95), 'excellent');
  assert.equal(scoreBand(75), 'good');
  assert.equal(scoreBand(55), 'needs-work');
  assert.equal(scoreBand(20), 'poor');
  assert.equal(scoreBand(undefined), 'unknown');
});

test('relative time reads naturally', () => {
  const now = new Date('2026-12-23T10:00:00Z');
  assert.equal(relativeTime('2026-12-23T09:59:40Z', now), 'just now');
  assert.equal(relativeTime('2026-12-23T09:30:00Z', now), '30 min ago');
  assert.equal(relativeTime('2026-12-23T06:00:00Z', now), '4 hr ago');
  assert.equal(relativeTime('2026-12-22T10:00:00Z', now), 'yesterday');
});

test('schedule labels', () => {
  assert.equal(formatSchedule(1440), 'Daily');
  assert.equal(formatSchedule(60), 'Hourly');
  assert.equal(formatSchedule(15), 'Every 15 min');
  assert.equal(formatSchedule(120), 'Every 2 hours');
});
