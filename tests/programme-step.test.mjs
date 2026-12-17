import test from 'node:test';
import assert from 'node:assert/strict';
import { programmeAtStep, canStep, stepRows, getScheduleGaps } from '../src/web/programme-step.js';

const entries = [
  { title: 'Letzte am Donnerstag', start: Date.parse('2026-12-17T22:00:00Z'), end: Date.parse('2026-12-17T23:00:00Z') },
  { title: 'Erste am Freitag', start: Date.parse('2026-12-17T23:00:00Z'), end: Date.parse('2026-12-18T00:00:00Z') },
  { title: 'Zweite am Freitag', start: Date.parse('2026-12-18T00:00:00Z'), end: Date.parse('2026-12-18T01:00:00Z') },
];
const at = entries[0].start + 60_000;
const rows = [{ entries, program: entries[0] }];

test('a swipe moves by programme, including midnight in Berlin, without wrapping at the feed boundary', () => {
  assert.equal(programmeAtStep(entries, at, 1), entries[1]);
  assert.equal(programmeAtStep(entries, at, 2), entries[2]);
  assert.equal(programmeAtStep(entries, at, 3), undefined);
  assert.equal(canStep(rows, at, 2, 1), false);
  assert.equal(canStep(rows, at, 2, -1), true);
  assert.equal(stepRows(rows, at, 1)[0].program, entries[1]);
});

test('from a gap, step forward finds the first subsequent programme and backward the previous one', () => {
  const gap = [{ start: 0, end: 5 }, { start: 10, end: 15 }];
  assert.equal(programmeAtStep(gap, 6), undefined);
  assert.equal(programmeAtStep(gap, 6, 1), gap[1]);
  assert.equal(programmeAtStep(gap, 6, -1), gap[0]);
});

test('only real gaps between source entries are labelled, overlapping programmes are not gaps', () => {
  assert.deepEqual(getScheduleGaps([{ start: 0, end: 100 }, { start: 20, end: 30 }, { start: 150, end: 200 }], 10), [{ start: 100, end: 150 }]);
});
