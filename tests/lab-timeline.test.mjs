import assert from 'node:assert/strict';
import test from 'node:test';
import { getTimelineBounds, getVisibleEntries, halfHour, indexEntries } from '../src/lab/react/timeline.js';

test('timeline retains a programme that started outside the window and overlaps other entries', () => {
  const entries = [{ start: 0, end: 100 }, { start: 20, end: 30 }, { start: 40, end: 50 }, { start: 60, end: 70 }];
  assert.deepEqual(getVisibleEntries(entries, indexEntries(entries), 50, 60), [entries[0]]);
  assert.deepEqual(getVisibleEntries(entries, indexEntries(entries), 50, 61), [entries[0], entries[3]]);
});

test('timeline boundary includes its longest programme and the current time', () => {
  const rows = [{ entries: [{ start: 1, end: 9 * halfHour }, { start: halfHour, end: 2 * halfHour }] }];
  assert.deepEqual(getTimelineBounds(rows, 4 * halfHour), { start: 0, end: 9 * halfHour });
  assert.deepEqual(getTimelineBounds([], 4 * halfHour), { start: 4 * halfHour, end: 6 * halfHour });
});
