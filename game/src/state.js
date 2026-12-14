// Aurora Banner — battle state: rosters on the board, the initiative
// queue that decides who acts next, status ticks, and how the map ends.
// Pure logic only; rendering and input live elsewhere.

import {
  CLASSES, PLAYER_ROSTER, ENEMY_ROSTER, DIFFICULTIES, ROUND_LIMIT, terrainAt,
} from './data.js';
import { makeRng } from './rng.js';

let nextId = 1;

function makeUnit(classId, name, side, x, y, difficulty) {
  const cls = CLASSES[classId];
  let maxHp = cls.hp;
  let atkBonus = 0;
  if (side === 'enemy') {
    maxHp = Math.round(cls.hp * difficulty.enemyHp);
    atkBonus = difficulty.enemyAtk;
  }
  return {
    id: nextId++,
    classId,
    cls: atkBonus ? { ...cls, atk: cls.atk + atkBonus } : cls,
    name, side, x, y,
    hp: maxHp, maxHp,
    alive: true,
    status: { burn: 0, chill: false },
    stats: { damage: 0, kills: 0, healed: 0 },
    facing: side === 'player' ? 1 : -1,
  };
}

export function createBattle({ seed = 1, difficulty = 'frontier' } = {}) {
  nextId = 1;
  const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.frontier;
  const units = [
    ...PLAYER_ROSTER.map(([c, n, x, y]) => makeUnit(c, n, 'player', x, y, diff)),
    ...ENEMY_ROSTER.map(([c, n, x, y]) => makeUnit(c, n, 'enemy', x, y, diff)),
  ];
  const state = {
    units,
    rng: makeRng(seed),
    seed,
    difficulty,
    round: 1,
    queue: [],
    queueIndex: 0,
    phase: 'title', // title | activating | over
    result: null,   // 'victory' | 'defeat' | 'darkness'
    log: [],
  };
  buildQueue(state);
  return state;
}

// Initiative: fastest first; ties go to the Covenant, then roster order.
// The queue is rebuilt each round from whoever is still standing.
export function buildQueue(state) {
  state.queue = state.units
    .filter((u) => u.alive)
    .sort((a, b) =>
      b.cls.spd - a.cls.spd ||
      (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1));
  state.queueIndex = 0;
}

export function currentUnit(state) {
  // Skip the fallen; when the queue runs dry (by acting or by dying),
  // the round turns over and a fresh queue is dealt.
  for (;;) {
    while (state.queueIndex < state.queue.length &&
           !state.queue[state.queueIndex].alive) {
      state.queueIndex += 1;
    }
    if (state.queueIndex < state.queue.length) {
      return state.queue[state.queueIndex];
    }
    if (!state.units.some((u) => u.alive)) return null;
    state.round += 1;
    buildQueue(state);
  }
}

// Movement points for this activation, after Grave Chill.
export function movePoints(unit) {
  return Math.max(1, unit.cls.mov - (unit.status.chill ? 1 : 0));
}

// Start-of-activation ticks: burning wounds, shrine/village warmth.
// Returns log lines and floating-text events for the renderer.
export function beginActivation(state, unit) {
  const events = [];
  if (unit.status.burn > 0) {
    unit.status.burn -= 1;
    unit.hp -= 2;
    events.push({ type: 'burnTick', unit, dmg: 2 });
    state.log.push(`${unit.name} burns for 2.`);
    if (unit.hp <= 0) {
      unit.hp = 0;
      unit.alive = false;
      events.push({ type: 'death', unit, cause: 'burn' });
      state.log.push(`${unit.name} falls to the flames.`);
      return events;
    }
  }
  const terrain = terrainAt(unit.x, unit.y);
  if (terrain.heal > 0 && unit.hp < unit.maxHp) {
    const healed = Math.min(terrain.heal, unit.maxHp - unit.hp);
    unit.hp += healed;
    events.push({ type: 'terrainHeal', unit, amount: healed });
    state.log.push(`${unit.name} recovers ${healed} HP at the ${terrain.name.toLowerCase()}.`);
  }
  return events;
}

export function endActivation(state, unit) {
  unit.status.chill = false;
  state.queueIndex += 1;
  // Round rollover is currentUnit()'s job, so a queue emptied by deaths
  // mid-round turns over exactly like one emptied by acting.
}

// Mend: the cleric's action. Returns the amount actually restored.
export function applyMend(state, healer, target) {
  const amount = Math.min(healer.cls.healPower, target.maxHp - target.hp);
  target.hp += amount;
  healer.stats.healed += amount;
  state.log.push(`${healer.name} mends ${target.name} for ${amount} HP.`);
  return amount;
}

export function livingCount(state, side) {
  return state.units.filter((u) => u.alive && u.side === side).length;
}

// How the map ends: rout the Rimeborn to win; lose your band, or let
// full dark fall at the end of round 12, and the crossing is theirs.
export function checkBattleEnd(state) {
  if (state.result) return state.result;
  if (livingCount(state, 'enemy') === 0) state.result = 'victory';
  else if (livingCount(state, 'player') === 0) state.result = 'defeat';
  else if (state.round > ROUND_LIMIT) state.result = 'darkness';
  if (state.result) state.phase = 'over';
  return state.result;
}

// End-screen honours: who carried the fight.
export function battleHonours(state) {
  const players = state.units.filter((u) => u.side === 'player');
  const mvp = [...players].sort(
    (a, b) => (b.stats.damage + b.stats.healed) - (a.stats.damage + a.stats.healed),
  )[0];
  return {
    rounds: Math.min(state.round, ROUND_LIMIT),
    standing: players.filter((u) => u.alive).length,
    fallen: players.filter((u) => !u.alive).map((u) => u.name),
    mvp,
    totalDamage: players.reduce((s, u) => s + u.stats.damage, 0),
  };
}
