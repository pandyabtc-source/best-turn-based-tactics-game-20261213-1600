// Aurora Banner — movement ranges and paths over the terrain grid.
// Dijkstra over terrain costs; enemies block a tile outright, allies may
// be passed through but not stopped on. The same range map feeds the
// blue overlay, the AI planner and the threat display.

import { BOARD_W, BOARD_H, terrainAt } from './data.js';
import { key, manhattan } from './rng.js';

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Every tile `unit` can reach this activation, as a Map of "x,y" ->
// {x, y, cost, from} where from is the previous tile key (for paths).
// The unit's own tile is included at cost 0. Tiles occupied by anyone
// are present in the map (paths may cross allies) — callers filter
// stopping tiles with canStopOn().
export function movementRange(units, unit, movPoints) {
  const best = new Map();
  const startKey = key(unit.x, unit.y);
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, from: null });
  // Small board: a simple array-backed priority scan is plenty.
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    let bi = 0;
    for (let i = 1; i < frontier.length; i++) {
      if (frontier[i].cost < frontier[bi].cost) bi = i;
    }
    const cur = frontier.splice(bi, 1)[0];
    const curRec = best.get(key(cur.x, cur.y));
    if (!curRec || cur.cost > curRec.cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= BOARD_W || ny >= BOARD_H) continue;
      const terrain = terrainAt(nx, ny);
      if (!terrain || !isFinite(terrain.cost)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // enemies block
      const cost = cur.cost + terrain.cost;
      if (cost > movPoints) continue;
      const k = key(nx, ny);
      const prev = best.get(k);
      if (!prev || cost < prev.cost) {
        best.set(k, { x: nx, y: ny, cost, from: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  return best;
}

// May the unit end its move on this tile? Empty tiles and its own tile.
export function canStopOn(units, unit, x, y) {
  const occupant = unitAt(units, x, y);
  return !occupant || occupant === unit;
}

// Reconstruct the tile-by-tile path from a movementRange map.
export function pathTo(range, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const rec = range.get(k);
    if (!rec) return null;
    path.push({ x: rec.x, y: rec.y });
    k = rec.from;
  }
  return path.reverse();
}

// Tiles a weapon with [min,max] range can strike from (x,y), honouring
// the watchtower's +1 for ranged weapons. Returns a Set of "x,y".
export function attackTilesFrom(x, y, range, rangeBonus = 0) {
  const [lo, hi] = range;
  const top = hi + (hi > 1 ? rangeBonus : 0);
  const tiles = new Set();
  for (let ty = Math.max(0, y - top); ty <= Math.min(BOARD_H - 1, y + top); ty++) {
    for (let tx = Math.max(0, x - top); tx <= Math.min(BOARD_W - 1, x + top); tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= lo && d <= top) tiles.add(key(tx, ty));
    }
  }
  return tiles;
}

// Union of every tile `unit` could attack after moving — the red half
// of the range overlay, and the AI's exposure estimate.
export function threatTiles(units, unit, movPoints) {
  const range = movementRange(units, unit, movPoints);
  const threat = new Set();
  for (const rec of range.values()) {
    if (!canStopOn(units, unit, rec.x, rec.y)) continue;
    const bonus = terrainAt(rec.x, rec.y).rangeBonus;
    for (const k of attackTilesFrom(rec.x, rec.y, unit.cls.range, bonus)) {
      threat.add(k);
    }
  }
  return threat;
}

// Enemies `unit` could strike from tile (x,y) without moving further.
export function targetsFrom(units, unit, x, y) {
  const bonus = terrainAt(x, y).rangeBonus;
  const tiles = attackTilesFrom(x, y, unit.cls.range, bonus);
  return units.filter(
    (u) => u.alive && u.side !== unit.side && tiles.has(key(u.x, u.y)),
  );
}

// Allies a healer could mend from tile (x,y) (wounded only, not self).
export function mendTargetsFrom(units, unit, x, y) {
  if (!unit.cls.healRange) return [];
  const tiles = attackTilesFrom(x, y, unit.cls.healRange, 0);
  return units.filter(
    (u) => u.alive && u.side === unit.side && u !== unit &&
           u.hp < u.maxHp && tiles.has(key(u.x, u.y)),
  );
}
