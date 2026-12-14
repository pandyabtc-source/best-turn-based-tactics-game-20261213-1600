// Aurora Banner — seeded random helpers.
// One mulberry32 stream drives every dice roll in a battle, so a seed
// fully reproduces a fight (the screenshot staging relies on that).

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    // Inclusive integer in [lo, hi].
    int(lo, hi) {
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    // True with probability p (0..1).
    chance(p) {
      return next() < p;
    },
    // A percentage roll: true when the roll lands under pct (0..100).
    rollPct(pct) {
      return next() * 100 < pct;
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
  };
}

// Deterministic per-tile hash, used only for decoration (snow sparkle,
// tree placement jitter) so the board looks identical on every load.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const key = (x, y) => x + ',' + y;
