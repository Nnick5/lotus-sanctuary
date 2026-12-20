import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIN_STICK_RATIO,
  advanceChantCount,
  calculateIncenseProgress,
  calculateOfferingRemaining,
  evaluateMoonBlocks,
  formatOfferingDuration,
  formatRemainingMs,
  getLampPositions,
  getStickLayouts,
  pickRandomLot
} from '../src/js/ritual-core.js';

test('calculateIncenseProgress computes start, mid, and finished states accurately', () => {
  const start = 1_000_000;
  const dur = 10 * 60 * 1000;
  const entry = { startedAt: start, durationMs: dur };

  const atStart = calculateIncenseProgress(entry, start);
  assert.equal(atStart.active, true);
  assert.equal(atStart.ratio, 1);
  assert.equal(atStart.heightRatio, 1);

  const atHalf = calculateIncenseProgress(entry, start + dur / 2);
  assert.equal(atHalf.active, true);
  assert.equal(atHalf.ratio, 0.5);
  assert.equal(atHalf.heightRatio, MIN_STICK_RATIO + (1 - MIN_STICK_RATIO) * 0.5);

  const atEnd = calculateIncenseProgress(entry, start + dur + 1);
  assert.equal(atEnd.active, false);
  assert.equal(atEnd.remainingMs, 0);
  assert.equal(atEnd.heightRatio, 0);

  const empty = calculateIncenseProgress(null, start);
  assert.equal(empty.active, false);
});

test('formatRemainingMs renders readable Chinese durations', () => {
  assert.equal(formatRemainingMs(0), '已燃尽');
  assert.equal(formatRemainingMs(45_000), '45秒');
  assert.equal(formatRemainingMs(125_000), '2分05秒');
  assert.equal(formatRemainingMs(3_660_000), '1时1分');
});

test('evaluateMoonBlocks maps all 4 outcomes correctly', () => {
  assert.equal(evaluateMoonBlocks(true, false).code, 'sheng');
  assert.equal(evaluateMoonBlocks(false, true).accepted, true);
  assert.equal(evaluateMoonBlocks(true, true).code, 'xiao');
  assert.equal(evaluateMoonBlocks(true, true).accepted, false);
  assert.equal(evaluateMoonBlocks(false, false).code, 'yin');
  assert.equal(evaluateMoonBlocks(false, false).accepted, false);
});

test('advanceChantCount tracks 108-bead mala rounds', () => {
  const first = advanceChantCount(0);
  assert.deepEqual({ total: first.total, currentBead: first.currentBead, rounds: first.rounds, completedRound: first.completedRound },
    { total: 1, currentBead: 1, rounds: 0, completedRound: false });

  const done = advanceChantCount(107);
  assert.deepEqual({ total: done.total, currentBead: done.currentBead, rounds: done.rounds, completedRound: done.completedRound },
    { total: 108, currentBead: 108, rounds: 1, completedRound: true });

  const next = advanceChantCount(108);
  assert.deepEqual({ total: next.total, currentBead: next.currentBead, rounds: next.rounds, completedRound: next.completedRound },
    { total: 109, currentBead: 1, rounds: 1, completedRound: false });
});

test('getStickLayouts & getLampPositions return symmetrical valid layouts', () => {
  const one = getStickLayouts(1);
  assert.equal(one.length, 1);
  assert.equal(one[0].xPct, 50);

  const three = getStickLayouts(3);
  assert.equal(three.length, 3);
  assert.equal(three[1].xPct, 50);
  assert.equal(three[0].rotDeg, -three[2].rotDeg);

  assert.equal(getLampPositions(false).length, 7);
  assert.equal(getLampPositions(true).length, 7);
});

test('pickRandomLot returns valid lot and avoids immediate repeat when excluded', () => {
  const lots = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.equal(pickRandomLot(lots, () => 0.0).id, 1);
  assert.equal(pickRandomLot(lots, () => 0.0, 1).id, 2);
  assert.equal(pickRandomLot([], () => 0.5), null);
});

test('calculateOfferingRemaining and formatOfferingDuration handle flowers and sutras', () => {
  const now = 10_000_000;
  const dayMs = 24 * 60 * 60 * 1000;
  const active = calculateOfferingRemaining({ offeredAt: now, durationMs: dayMs }, now + dayMs / 4);
  assert.equal(active.active, true);
  assert.equal(active.ratio, 0.75);

  const expired = calculateOfferingRemaining({ offeredAt: now, durationMs: dayMs }, now + dayMs + 5);
  assert.equal(expired.active, false);
  assert.equal(expired.remainingMs, 0);

  assert.equal(formatOfferingDuration(0), '已圆满');
  assert.equal(formatOfferingDuration(45 * 60 * 1000), '45分钟');
  assert.equal(formatOfferingDuration(3 * 60 * 60 * 1000 + 20 * 60 * 1000), '3时20分');
  assert.equal(formatOfferingDuration(2 * dayMs + 5 * 60 * 60 * 1000), '2天5时');
});
