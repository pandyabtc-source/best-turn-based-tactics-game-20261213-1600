// Aurora Banner — the warband AI. For each activation it weighs every
// reachable tile against every action from that tile: expected damage,
// kill chances, counterattack risk, terrain, exposure to the other
// side's threat range, and how far the advance carries. The same brain
// drives the Rimeborn and the auto-play balance test.

import { terrainAt } from './data.js';
import { movementRange, canStopOn, pathTo, targetsFrom, mendTargetsFrom, threatTiles } from './pathfinding.js';
import { forecast, expectedDamage } from './combat.js';
import { movePoints } from './state.js';
import { key, manhattan } from './rng.js';

function positionValue(state, unit, x, y, enemyThreat) {
  const terrain = terrainAt(x, y);
  let value = terrain.def * 1.7 + terrain.evade * 0.07 + terrain.heal * 0.9;
  if (terrain.rangeBonus && unit.cls.range[1] > 1) value += 3;
  // Exposure: standing where the other side can hit back next round.
  const k = key(x, y);
  let threatened = false;
  for (const foe of enemyThreat) {
    if (foe.tiles.has(k)) {
      value -= foe.expected * 0.3;
      threatened = true;
    }
  }
  // Diving alone into their half is how outriders die: if no ally is
  // near enough to matter and the tile is threatened, think twice.
  if (threatened) {
    const supported = state.units.some(
      (u) => u.alive && u.side === unit.side && u !== unit &&
             manhattan(u.x, u.y, x, y) <= 3,
    );
    if (!supported) value -= 7;
  }
  return value;
}

function attackScore(state, unit, target, x, y, tilesMoved, moved) {
  const fc = forecast(state.units, unit, target, x, y, { tilesMoved, moved });
  let score = expectedDamage(fc.strike);
  // Finishing a wounded foe is worth more than the raw damage.
  const lethal = fc.strike.dmg * fc.strike.strikes >= target.hp;
  if (lethal) score += 16 * (fc.strike.hit / 100);
  score += (1 - target.hp / target.maxHp) * 6;
  score += target.cls.atk * 0.35; // silence their hardest hitters first
  if (target.cls.healPower) score += 5; // and their healer above all
  if (fc.counter) {
    score -= expectedDamage(fc.counter) * 0.55;
    if (fc.counter.dmg * fc.counter.strikes >= unit.hp) {
      score -= 22 * (fc.counter.hit / 100);
    }
  }
  if (unit.cls.ability === 'splash') {
    const neighbours = state.units.filter(
      (u) => u.alive && u.side !== unit.side && u !== target &&
             manhattan(u.x, u.y, target.x, target.y) === 1,
    ).length;
    score += neighbours * fc.strike.dmg * 0.32 + 2.5; // blast + burning
  }
  if (unit.cls.ability === 'chill') score += 2.5;
  return score;
}

export function planActivation(state, unit) {
  const mov = movePoints(unit);
  const range = movementRange(state.units, unit, mov);
  const foes = state.units.filter((u) => u.alive && u.side !== unit.side);
  const enemyThreat = foes.map((foe) => ({
    tiles: threatTiles(state.units, foe, movePoints(foe)),
    expected: Math.max(2, foe.cls.atk - unit.cls.def),
  }));

  let best = null;
  const consider = (plan) => {
    plan.score += state.rng.next() * 0.6; // a little unpredictability
    if (!best || plan.score > best.score) best = plan;
  };

  for (const rec of range.values()) {
    if (!canStopOn(state.units, unit, rec.x, rec.y)) continue;
    const path = pathTo(range, rec.x, rec.y);
    const tilesMoved = path.length - 1;
    const moved = tilesMoved > 0;
    const posValue = positionValue(state, unit, rec.x, rec.y, enemyThreat);
    const base = { destX: rec.x, destY: rec.y, path, tilesMoved, moved };

    for (const target of targetsFrom(state.units, unit, rec.x, rec.y)) {
      consider({
        ...base,
        action: { kind: 'attack', target },
        score: attackScore(state, unit, target, rec.x, rec.y, tilesMoved, moved) * 1.15 + posValue,
      });
    }
    for (const target of mendTargetsFrom(state.units, unit, rec.x, rec.y)) {
      const amount = Math.min(unit.cls.healPower, target.maxHp - target.hp);
      consider({
        ...base,
        action: { kind: 'mend', target },
        score: amount * 1.15 + target.cls.atk * 0.3 + posValue,
      });
    }
    // No action from here: advance on the nearest foe (healers shadow
    // their wounded instead), keeping good ground.
    let advance;
    if (unit.cls.healPower) {
      const wounded = state.units.filter(
        (u) => u.alive && u.side === unit.side && u !== unit && u.hp < u.maxHp,
      );
      const anchor = wounded.length ? wounded : state.units.filter(
        (u) => u.alive && u.side === unit.side && u !== unit);
      const dist = Math.min(...anchor.map((u) => manhattan(rec.x, rec.y, u.x, u.y)));
      advance = -dist * 2.0;
    } else {
      const dist = Math.min(...foes.map((u) => manhattan(rec.x, rec.y, u.x, u.y)));
      // Ranged units are content at their weapon's reach; melee close in.
      const ideal = unit.cls.range[1] > 1 ? unit.cls.range[1] : 1;
      advance = -Math.abs(dist - ideal) * 2.4 - Math.max(0, dist - ideal) * 1.4;
    }
    if (unit.cls.ability === 'aura') {
      const alliesNear = state.units.filter(
        (u) => u.alive && u.side === unit.side && u !== unit &&
               manhattan(u.x, u.y, rec.x, rec.y) === 1,
      ).length;
      advance += alliesNear * 2;
    }
    consider({ ...base, action: { kind: 'wait' }, score: advance + posValue });
  }
  return best;
}
