/**
 * Pure, deterministic domain logic for Lotus Sanctuary rituals.
 * Kept DOM-free so Node.js unit tests can verify every calculation directly.
 */

export const MIN_STICK_RATIO = 0.24;

/**
 * Compute active incense burning progress from timestamps.
 * @param {{ startedAt: number, durationMs: number } | null | undefined} entry
 * @param {number} nowMs
 */
export function calculateIncenseProgress(entry, nowMs) {
  if (!entry || typeof entry.startedAt !== 'number' || typeof entry.durationMs !== 'number' || entry.durationMs <= 0) {
    return { active: false, remainingMs: 0, ratio: 0, heightRatio: 0 };
  }
  const elapsed = Math.max(0, nowMs - entry.startedAt);
  const remainingMs = Math.max(0, entry.durationMs - elapsed);
  if (remainingMs === 0) {
    return { active: false, remainingMs: 0, ratio: 0, heightRatio: 0 };
  }
  const ratio = remainingMs / entry.durationMs;
  const heightRatio = MIN_STICK_RATIO + (1 - MIN_STICK_RATIO) * ratio;
  return { active: true, remainingMs, ratio, heightRatio };
}

/**
 * Format remaining burn duration cleanly in Chinese.
 */
export function formatRemainingMs(ms) {
  if (ms <= 0) return '已燃尽';
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}时${remMins}分`;
  }
  if (mins > 0) {
    return `${mins}分${String(secs).padStart(2, '0')}秒`;
  }
  return `${secs}秒`;
}

/**
 * Compute horizontal position and subtle fan angle for 1, 3, or N incense sticks inside censer.
 */
export function getStickLayouts(count) {
  if (count <= 1) {
    return [{ xPct: 50, rotDeg: 0, heightMul: 1.06 }];
  }
  if (count === 3) {
    return [
      { xPct: 33, rotDeg: -5.5, heightMul: 0.96 },
      { xPct: 50, rotDeg: 0, heightMul: 1.04 },
      { xPct: 67, rotDeg: 5.5, heightMul: 0.96 }
    ];
  }
  const layouts = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    layouts.push({
      xPct: 24 + t * 52,
      rotDeg: -7 + t * 14,
      heightMul: 0.95 + (1 - Math.abs(t - 0.5) * 2) * 0.1
    });
  }
  return layouts;
}

/**
 * Evaluate a moon-block (掷筊) toss.
 * @param {boolean} leftFlat - true if left block landed flat (阳)
 * @param {boolean} rightFlat - true if right block landed flat (阳)
 */
export function evaluateMoonBlocks(leftFlat, rightFlat) {
  if (leftFlat !== rightFlat) {
    return {
      code: 'sheng',
      label: '圣杯',
      accepted: true,
      message: '一阳一阴，度母慈悲应允，此签正是所问之示。'
    };
  }
  if (leftFlat && rightFlat) {
    return {
      code: 'xiao',
      label: '笑杯',
      accepted: false,
      message: '两面皆阳，心念稍显游移或答案自在心中；可平心再掷一次，或重新摇签。'
    };
  }
  return {
    code: 'yin',
    label: '阴杯',
    accepted: false,
    message: '两面皆阴，此签暂未契合所问；请轻吸一口气，重新默念后再摇一签。'
  };
}

/**
 * Advance a mala-bead chant counter (108 beads per full round).
 */
export function advanceChantCount(totalCount, beadsPerRound = 108) {
  const safeTotal = Math.max(0, Math.floor(Number(totalCount) || 0));
  const nextTotal = safeTotal + 1;
  const completedRound = nextTotal % beadsPerRound === 0;
  const currentBead = completedRound ? beadsPerRound : nextTotal % beadsPerRound;
  const rounds = Math.floor(nextTotal / beadsPerRound);
  return {
    total: nextTotal,
    rounds,
    currentBead,
    progress: currentBead / beadsPerRound,
    completedRound
  };
}

/**
 * Select a fortune lot uniformly using provided RNG (defaults to Math.random).
 */
export function pickRandomLot(lots, rng = Math.random, excludeId = null) {
  if (!Array.isArray(lots) || lots.length === 0) return null;
  const pool = lots.length > 1 && excludeId !== null
    ? lots.filter((l) => l.id !== excludeId)
    : lots;
  const idx = Math.floor(Math.min(0.999999, Math.max(0, rng())) * pool.length);
  return pool[idx];
}

/**
 * Compute symmetrical 7-lamp altar coordinates around the central bronze censer.
 * 3 on the left, 1 petite central wish lamp in front, 3 on the right.
 */
export function getLampPositions(isMobile = false) {
  if (isMobile) {
    return [
      { index: 0, label: '平安灯', x: '11%', y: '10px', scale: 0.78, z: 3 },
      { index: 1, label: '健康灯', x: '22%', y: '8px', scale: 0.84, z: 3 },
      { index: 2, label: '智慧灯', x: '33%', y: '6px', scale: 0.9, z: 3 },
      { index: 3, label: '主愿灯', x: '50%', y: '-12px', scale: 0.92, z: 5 },
      { index: 4, label: '顺遂灯', x: '67%', y: '6px', scale: 0.9, z: 3 },
      { index: 5, label: '善缘灯', x: '78%', y: '8px', scale: 0.84, z: 3 },
      { index: 6, label: '回向灯', x: '89%', y: '10px', scale: 0.78, z: 3 }
    ];
  }
  return [
    { index: 0, label: '平安灯', x: '16%', y: '14px', scale: 0.92, z: 3 },
    { index: 1, label: '健康灯', x: '26%', y: '11px', scale: 0.98, z: 3 },
    { index: 2, label: '智慧灯', x: '36%', y: '8px', scale: 1.04, z: 3 },
    { index: 3, label: '主愿灯', x: '50%', y: '-12px', scale: 1.02, z: 5 },
    { index: 4, label: '顺遂灯', x: '64%', y: '8px', scale: 1.04, z: 3 },
    { index: 5, label: '善缘灯', x: '74%', y: '11px', scale: 0.98, z: 3 },
    { index: 6, label: '回向灯', x: '84%', y: '14px', scale: 0.92, z: 3 }
  ];
}

/**
 * Compute remaining validity of a flower or scripture offering.
 * @param {{ offeredAt: number, durationMs: number } | null | undefined} entry
 * @param {number} nowMs
 */
export function calculateOfferingRemaining(entry, nowMs) {
  if (!entry || typeof entry.offeredAt !== 'number' || typeof entry.durationMs !== 'number' || entry.durationMs <= 0) {
    return { active: false, remainingMs: 0, ratio: 0 };
  }
  const elapsed = Math.max(0, nowMs - entry.offeredAt);
  const remainingMs = Math.max(0, entry.durationMs - elapsed);
  return {
    active: remainingMs > 0,
    remainingMs,
    ratio: remainingMs / entry.durationMs
  };
}

/**
 * Format long offering durations (hours / days) cleanly in Chinese.
 */
export function formatOfferingDuration(ms) {
  if (ms <= 0) return '已圆满';
  const totalMins = Math.ceil(ms / 60_000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}天${hours}时`;
  if (hours > 0) return `${hours}时${mins}分`;
  return `${mins}分钟`;
}
