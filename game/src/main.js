// Aurora Banner — game flow and input. Owns the battle state, the
// activation loop (initiative queue, player choices, AI turns), the
// animation sequencer that turns combat events into lunges, arrows and
// floating numbers, and every overlay screen.

import { BOARD_W, BOARD_H, DIFFICULTIES, terrainAt } from './data.js';
import {
  createBattle, currentUnit, beginActivation, endActivation, applyMend,
  checkBattleEnd, battleHonours, movePoints, livingCount,
} from './state.js';
import {
  movementRange, canStopOn, pathTo, attackTilesFrom, threatTiles,
  targetsFrom, mendTargetsFrom, unitAt,
} from './pathfinding.js';
import { forecast, resolveAttack } from './combat.js';
import { planActivation } from './ai.js';
import { buildStaticBoard, drawBoard, tileCenter, tileFeet, TILE } from './render.js';
import {
  initHud, renderTurnStrip, renderObjective, renderUnitCard,
  renderTerrainCard, renderHintCard, renderForecast, renderMendForecast,
  pushLog, clearLog, setHint, showBanner, hideBanner, clearPortraits,
} from './hud.js';
import { wakeAudio, setMuted, isMuted, sfx } from './audio.js';
import { key, manhattan } from './rng.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const AUTO = params.get('auto') === '1';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const staticBoard = buildStaticBoard();
initHud();

export const game = {
  state: null,
  mode: 'title', // title | playing | animating | over
  phase: 'choose', // choose | forecast (within a player activation)
  activeUnit: null,
  actedIds: new Set(),
  seenRound: 1,
  moveRangeMap: null,
  moveTiles: new Set(),
  attackTiles: new Set(),
  healTiles: new Set(),
  threatOn: false,
  threatSet: new Set(),
  hover: null,
  cursor: { x: 3, y: 4 },
  path: null,
  targetUnit: null,
  pendingTarget: null,
  preMove: null, // {x, y} before the active unit moved, for undo
  movedTiles: 0,
  anim: new Map(),
  effects: [],
  floaters: [],
  time: 0,
  frozenTime: null,
  speed: AUTO ? 0.22 : 1,
  difficulty: 'frontier',
  busy: false,
};

function unitPos(unit) {
  const a = game.anim.get(unit.id);
  if (a && a.px !== undefined) return { x: a.px, y: a.py };
  return tileFeet(unit.x, unit.y);
}

// ---------- animation primitives ----------

const wait = (ms) => new Promise((r) => setTimeout(r, ms * game.speed));

function tween(dur, fn) {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / (dur * game.speed));
      fn(t);
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

const easeInOut = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

function addFloater(x, y, text, color, big = false, ageMs = 0) {
  game.floaters.push({
    x, y, text, color, big,
    born: game.time - ageMs, dur: 1250,
  });
}

function addEffect(fx) {
  game.effects.push({ born: game.time, ...fx });
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  const anim = { moving: true };
  game.anim.set(unit.id, anim);
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileFeet(path[i - 1].x, path[i - 1].y);
    const to = tileFeet(path[i].x, path[i].y);
    if (path[i].x !== path[i - 1].x) {
      unit.facing = path[i].x > path[i - 1].x ? 1 : -1;
    }
    if (i % 2 === 0) sfx.step();
    await tween(105, (t) => {
      const e = easeInOut(t);
      anim.px = from.x + (to.x - from.x) * e;
      anim.py = from.y + (to.y - from.y) * e - Math.sin(t * Math.PI) * 5;
    });
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  game.anim.delete(unit.id);
}

// ---------- combat presentation ----------

const VERBS = {
  knight: 'strikes', spearwarden: 'spears', longbow: 'shoots',
  outrider: 'charges', pyromancer: 'blasts', cleric: 'smites',
  brute: 'mauls', skirmisher: 'hooks', frostarcher: 'shoots',
  wargrider: 'charges', hexer: 'hexes', warlord: 'cleaves',
};

function strikeSound(unit, crit) {
  if (crit) return sfx.crit();
  if (unit.classId === 'longbow' || unit.classId === 'frostarcher') return sfx.bow();
  if (unit.classId === 'pyromancer') return sfx.fire();
  if (unit.classId === 'hexer') return sfx.ice();
  return sfx.sword();
}

async function animateStrike(event) {
  const att = event.attacker;
  const def = event.defender;
  const aPos = tileFeet(att.x, att.y);
  const dPos = tileFeet(def.x, def.y);
  const ranged = att.cls.range[1] > 1;
  att.facing = def.x >= att.x ? 1 : -1;
  def.facing = att.x >= def.x ? 1 : -1;

  if (ranged) {
    strikeSound(att, false);
    const style = att.classId === 'pyromancer' ? 'fire'
      : att.classId === 'hexer' ? 'ice' : 'arrow';
    addEffect({
      kind: 'projectile', style,
      x0: aPos.x + att.facing * 14, y0: aPos.y - 40,
      x1: dPos.x, y1: dPos.y - 34,
      arc: style === 'arrow' ? 46 : 26,
      dur: 340 * game.speed,
      trail: style === 'fire' ? 'rgba(255,150,60,A)'
        : style === 'ice' ? 'rgba(160,220,255,A)' : 'rgba(240,230,200,A)',
      core: style === 'fire' ? 'rgba(255,170,80,0.9)' : 'rgba(180,230,255,0.9)',
    });
    await wait(340);
  } else {
    const anim = { lunge: 0 };
    game.anim.set(att.id, anim);
    await tween(150, (t) => { anim.lunge = easeInOut(t) * 17; });
    strikeSound(att, event.crit);
    addEffect({
      kind: 'slash', x: dPos.x, y: dPos.y - 32,
      angle: att.facing > 0 ? -0.4 : Math.PI + 0.4,
      color: event.crit ? '#ffd98a' : '#eaf2ff',
      dur: 260 * game.speed,
    });
    await wait(90);
    tween(190, (t) => { anim.lunge = (1 - easeInOut(t)) * 17; })
      .then(() => game.anim.delete(att.id));
  }

  // Impact.
  const kind = att.side;
  if (!event.hit) {
    addFloater(dPos.x, dPos.y - 62, 'MISS', '#c9d4ec');
    sfx.miss();
    pushLog(`${att.name} ${VERBS[att.classId]} ${def.name} — ${event.missReason}.`, kind);
    await wait(430);
    return;
  }
  const defAnim = { flash: 1 };
  game.anim.set(def.id, defAnim);
  tween(340, (t) => { defAnim.flash = 1 - t; })
    .then(() => { if (game.anim.get(def.id) === defAnim) game.anim.delete(def.id); });
  addEffect({
    kind: 'burst', x: dPos.x, y: dPos.y - 34, seed: def.id * 1.7,
    color: att.classId === 'pyromancer' ? '#ff9a4a'
      : att.classId === 'hexer' ? '#a9dcff' : '#ffe3ae',
    dur: 420 * game.speed,
  });
  addFloater(dPos.x, dPos.y - 64,
    event.crit ? `CRIT −${event.dmg}` : `−${event.dmg}`,
    event.crit ? '#ffd98a' : '#ffffff', event.crit);
  sfx.hurt();
  pushLog(
    `${att.name} ${event.isCounter ? 'counters ' : VERBS[att.classId] + ' '}${def.name} for ${event.dmg}${event.crit ? ' — a critical hit!' : '.'}`,
    kind);
  for (const splash of event.splash) {
    const sPos = tileFeet(splash.unit.x, splash.unit.y);
    addFloater(sPos.x, sPos.y - 60, `−${splash.dmg}`, '#ffb37a');
    pushLog(`Emberburst catches ${splash.unit.name} for ${splash.dmg}.`, kind);
    if (splash.killed) await animateDeath(splash.unit);
  }
  if (event.status === 'burn') {
    addFloater(dPos.x, dPos.y - 86, 'BURNING', '#ff9a4a');
  } else if (event.status === 'chill') {
    addFloater(dPos.x, dPos.y - 86, 'CHILLED', '#bfe6ff');
  }
  await wait(520);
  if (event.killed) await animateDeath(def);
}

async function animateDeath(unit) {
  sfx.death();
  pushLog(`${unit.name} falls.`, 'big');
  const pos = tileFeet(unit.x, unit.y);
  addEffect({ kind: 'ring', x: pos.x, y: pos.y - 2, color: '#cfdaf2', dur: 650 * game.speed });
  const anim = { alpha: 1 };
  game.anim.set(unit.id, anim);
  await tween(620, (t) => {
    anim.alpha = 1 - t;
    anim.py = pos.y + t * 7;
    anim.px = pos.x;
  });
  game.anim.delete(unit.id);
  refreshHud();
}

async function animateMend(healer, target, amount) {
  const tPos = tileFeet(target.x, target.y);
  healer.facing = target.x >= healer.x ? 1 : -1;
  sfx.heal();
  addEffect({
    kind: 'sparkle', x: tPos.x, y: tPos.y - 30,
    color: '#a8f0c0', seed: target.id * 2.3, dur: 780 * game.speed,
  });
  addFloater(tPos.x, tPos.y - 64, `+${amount}`, '#7fe8a8', true);
  await wait(760);
}

// ---------- turn flow ----------

function refreshHud() {
  renderTurnStrip(game.state, game.activeUnit, game.actedIds);
  renderObjective(game.state);
}

function computeOverlays(unit) {
  const mov = movePoints(unit);
  game.moveRangeMap = movementRange(game.state.units, unit, mov);
  game.moveTiles = new Set();
  game.attackTiles = new Set();
  game.healTiles = new Set();
  const stops = [...game.moveRangeMap.values()]
    .filter((rec) => canStopOn(game.state.units, unit, rec.x, rec.y));
  for (const rec of stops) game.moveTiles.add(key(rec.x, rec.y));
  for (const rec of stops) {
    const bonus = terrainAt(rec.x, rec.y).rangeBonus;
    for (const k of attackTilesFrom(rec.x, rec.y, unit.cls.range, bonus)) {
      if (!game.moveTiles.has(k)) game.attackTiles.add(k);
    }
    if (unit.cls.healRange) {
      for (const k of attackTilesFrom(rec.x, rec.y, unit.cls.healRange, 0)) {
        if (!game.moveTiles.has(k)) game.healTiles.add(k);
      }
    }
  }
  // The unit's own tile is movement, never an attack tile.
  game.attackTiles.delete(key(unit.x, unit.y));
  game.healTiles.delete(key(unit.x, unit.y));
  updateThreat();
}

function updateThreat() {
  game.threatSet = new Set();
  if (!game.threatOn) return;
  for (const foe of game.state.units) {
    if (!foe.alive || foe.side !== 'enemy') continue;
    for (const k of threatTiles(game.state.units, foe, movePoints(foe))) {
      game.threatSet.add(k);
    }
  }
}

async function nextActivation() {
  const state = game.state;
  if (checkBattleEnd(state)) return finishBattle();
  const unit = currentUnit(state);
  if (!unit) return finishBattle();
  if (state.round !== game.seenRound) {
    game.seenRound = state.round;
    game.actedIds.clear();
    if (state.round > 1 && !AUTO) {
      sfx.banner();
      await showBanner(`Round ${state.round}`,
        state.round >= 10 ? 'The light is nearly gone…' : '', '', 950);
    }
    if (checkBattleEnd(state)) return finishBattle();
  }
  game.activeUnit = unit;
  game.preMove = null;
  game.movedTiles = 0;
  game.targetUnit = null;
  game.pendingTarget = null;
  game.path = null;
  refreshHud();

  // Start-of-activation ticks (burning, shrine warmth).
  const ticks = beginActivation(state, unit);
  for (const ev of ticks) {
    const pos = tileFeet(unit.x, unit.y);
    if (ev.type === 'burnTick') {
      addFloater(pos.x, pos.y - 64, '−2 burn', '#ff9a4a');
      pushLog(`${unit.name} burns for 2.`, unit.side);
    } else if (ev.type === 'terrainHeal') {
      addFloater(pos.x, pos.y - 64, `+${ev.amount}`, '#7fe8a8');
      pushLog(`${unit.name} recovers ${ev.amount} HP.`, unit.side);
    } else if (ev.type === 'death') {
      await animateDeath(unit);
    }
  }
  if (ticks.length) { refreshHud(); await wait(560); }
  if (!unit.alive) {
    game.actedIds.add(unit.id);
    endActivation(state, unit);
    return nextActivation();
  }

  if (unit.side === 'player' && !AUTO) {
    game.mode = 'playing';
    game.phase = 'choose';
    game.cursor = { x: unit.x, y: unit.y };
    computeOverlays(unit);
    renderUnitCard(unit, state, 'Your move');
    renderHintCard('Your move — ' + unit.name, [
      '<b>Blue</b> tiles: where ' + unit.name.split(' ')[0] + ' can move.',
      '<b>Red</b> tiles: weapon reach after moving. Click a foe to engage.',
      unit.cls.healRange
        ? '<b>Green</b> tiles: Mend reach. Click a wounded ally to heal.'
        : 'Click a tile to move, a foe in reach to strike, or <b>Wait</b>.',
    ]);
    setHint(`<b>${unit.name}</b> to act — click a blue tile to move, a foe to attack, <kbd>E</kbd> to wait.`);
    updateButtons();
  } else {
    game.mode = 'animating';
    game.moveTiles.clear();
    game.attackTiles.clear();
    game.healTiles.clear();
    renderUnitCard(unit, state, unit.side === 'enemy' ? 'Rimeborn acting' : 'Covenant acting');
    setHint(unit.side === 'enemy'
      ? `The Rimeborn move — <b>${unit.name}</b> acts…`
      : `<b>${unit.name}</b> acts…`);
    updateButtons();
    await wait(420);
    await runAiActivation(unit);
  }
}

async function runAiActivation(unit) {
  const state = game.state;
  const plan = planActivation(state, unit);
  if (plan.path.length > 1) await animateMove(unit, plan.path);
  if (plan.action.kind === 'attack') {
    const events = resolveAttack(state.units, unit, plan.action.target,
      unit.x, unit.y, { tilesMoved: plan.tilesMoved, moved: plan.moved }, state.rng);
    for (const ev of events) await animateStrike(ev);
  } else if (plan.action.kind === 'mend') {
    const amount = applyMend(state, unit, plan.action.target);
    pushLog(`${unit.name} mends ${plan.action.target.name} for ${amount} HP.`, unit.side);
    await animateMend(unit, plan.action.target, amount);
  } else {
    pushLog(`${unit.name} holds position.`, 'dim');
    await wait(240);
  }
  await completeActivation(unit);
}

async function completeActivation(unit) {
  game.actedIds.add(unit.id);
  endActivation(game.state, unit);
  game.activeUnit = null;
  refreshHud();
  if (checkBattleEnd(game.state)) return finishBattle();
  await wait(180);
  return nextActivation();
}

function finishBattle() {
  const state = game.state;
  game.mode = 'over';
  game.moveTiles.clear();
  game.attackTiles.clear();
  game.healTiles.clear();
  game.targetUnit = null;
  refreshHud();
  updateButtons();
  const honours = battleHonours(state);
  if (AUTO) {
    const el = document.createElement('div');
    el.id = 'auto-result';
    el.textContent = `AUTO-RESULT ${state.result} rounds=${honours.rounds} standing=${honours.standing}`;
    document.body.appendChild(el);
    document.title = el.textContent;
  }
  if (state.result === 'victory') sfx.victory();
  else sfx.defeat();
  showEndOverlay(state, honours);
}

// ---------- player actions ----------

function updateButtons() {
  const playing = game.mode === 'playing';
  document.getElementById('btn-wait').disabled = !playing;
  document.getElementById('btn-undo').disabled = !(playing && game.preMove && game.phase === 'choose');
  document.getElementById('btn-threat').classList.toggle('on', game.threatOn);
}

async function playerMoveTo(x, y) {
  const unit = game.activeUnit;
  const path = pathTo(game.moveRangeMap, x, y);
  if (!path) return;
  game.busy = true;
  game.preMove = { x: unit.x, y: unit.y };
  game.movedTiles = path.length - 1;
  game.path = null;
  await animateMove(unit, path);
  game.busy = false;
  // After moving, overlays shrink to what this tile threatens.
  computeOverlaysFromHere(unit);
  refreshHud();
  renderUnitCard(unit, game.state, 'Your move');
  const targets = targetsFrom(game.state.units, unit, unit.x, unit.y);
  const mends = mendTargetsFrom(game.state.units, unit, unit.x, unit.y);
  if (targets.length || mends.length) {
    setHint(`<b>${unit.name}</b> — click a highlighted ${mends.length && !targets.length ? 'ally to mend' : 'foe to strike'}, or <kbd>E</kbd> to wait.`);
    renderHintCard('Choose a target', [
      targets.length ? `In reach: <b>${targets.map((t) => t.name).join(', ')}</b>.` : '',
      mends.length ? `Mend reach: <b>${mends.map((t) => t.name).join(', ')}</b>.` : '',
      'Clicking shows the exact forecast before you commit.',
    ].filter(Boolean));
  } else {
    setHint(`<b>${unit.name}</b> — no target in reach. <kbd>E</kbd> to wait, or undo the move.`);
    renderTerrainCard(unit.x, unit.y);
  }
  updateButtons();
}

// Overlays once the move is spent: only this tile's weapon/mend reach.
function computeOverlaysFromHere(unit) {
  game.moveTiles = new Set([key(unit.x, unit.y)]);
  const bonus = terrainAt(unit.x, unit.y).rangeBonus;
  game.attackTiles = attackTilesFrom(unit.x, unit.y, unit.cls.range, bonus);
  game.attackTiles.delete(key(unit.x, unit.y));
  game.healTiles = unit.cls.healRange
    ? attackTilesFrom(unit.x, unit.y, unit.cls.healRange, 0)
    : new Set();
  game.healTiles.delete(key(unit.x, unit.y));
  updateThreat();
}

// Best tile to engage `target` from: reachable, in weapon range,
// preferring good ground and a short ride.
function bestEngageTile(unit, target, forMend = false) {
  let best = null;
  for (const rec of game.moveRangeMap.values()) {
    if (!canStopOn(game.state.units, unit, rec.x, rec.y)) continue;
    const inReach = forMend
      ? mendTargetsFrom(game.state.units, unit, rec.x, rec.y).includes(target)
      : targetsFrom(game.state.units, unit, rec.x, rec.y).includes(target);
    if (!inReach) continue;
    const terrain = terrainAt(rec.x, rec.y);
    const path = pathTo(game.moveRangeMap, rec.x, rec.y);
    let score = terrain.def * 2 + terrain.evade * 0.08 - rec.cost * 0.7;
    if (unit.cls.ability === 'charge') score += Math.min(3, Math.floor((path.length - 1) / 2)) * 2.2;
    if (unit.cls.ability === 'deadeye' && rec.cost === 0) score += 3;
    if (!best || score > best.score) best = { x: rec.x, y: rec.y, score };
  }
  return best;
}

function openForecast(target, forMend = false) {
  const unit = game.activeUnit;
  game.phase = 'forecast';
  game.targetUnit = target;
  game.pendingTarget = { target, forMend };
  sfx.select();
  if (forMend) {
    const amount = Math.min(unit.cls.healPower, target.maxHp - target.hp);
    renderMendForecast(unit, target, amount, confirmAction, cancelForecast);
    setHint(`Mend <b>${target.name}</b> for +${amount} HP?`);
  } else {
    const fc = forecast(game.state.units, unit, target, unit.x, unit.y,
      { tilesMoved: game.movedTiles, moved: game.movedTiles > 0 });
    renderForecast(unit, target, fc, confirmAction, cancelForecast);
    setHint(`<b>${unit.name}</b> strikes <b>${target.name}</b> — confirm, or go back.`);
  }
  updateButtons();
}

function cancelForecast() {
  game.phase = 'choose';
  game.targetUnit = null;
  game.pendingTarget = null;
  sfx.cancel();
  const unit = game.activeUnit;
  if (unit) {
    if (game.preMove) computeOverlaysFromHere(unit);
    else computeOverlays(unit);
    renderHintCard('Your move — ' + unit.name, [
      'Click a tile to move, a foe in reach to strike, or <b>Wait</b>.',
    ]);
    setHint(`<b>${unit.name}</b> to act.`);
  }
  updateButtons();
}

async function confirmAction() {
  if (game.phase !== 'forecast' || !game.pendingTarget) return;
  const unit = game.activeUnit;
  const { target, forMend } = game.pendingTarget;
  game.phase = 'choose';
  game.targetUnit = null;
  game.pendingTarget = null;
  game.mode = 'animating';
  game.moveTiles.clear();
  game.attackTiles.clear();
  game.healTiles.clear();
  updateButtons();
  if (forMend) {
    const amount = applyMend(game.state, unit, target);
    pushLog(`${unit.name} mends ${target.name} for ${amount} HP.`, 'player');
    await animateMend(unit, target, amount);
  } else {
    const events = resolveAttack(game.state.units, unit, target,
      unit.x, unit.y,
      { tilesMoved: game.movedTiles, moved: game.movedTiles > 0 },
      game.state.rng);
    for (const ev of events) await animateStrike(ev);
  }
  refreshHud();
  await completeActivation(unit);
}

async function playerWait() {
  if (game.mode !== 'playing' || game.busy) return;
  const unit = game.activeUnit;
  game.mode = 'animating';
  game.moveTiles.clear();
  game.attackTiles.clear();
  game.healTiles.clear();
  pushLog(`${unit.name} waits.`, 'dim');
  sfx.confirm();
  await completeActivation(unit);
}

async function playerUndo() {
  if (game.mode !== 'playing' || !game.preMove || game.busy) return;
  const unit = game.activeUnit;
  unit.x = game.preMove.x;
  unit.y = game.preMove.y;
  game.preMove = null;
  game.movedTiles = 0;
  game.phase = 'choose';
  game.targetUnit = null;
  computeOverlays(unit);
  renderUnitCard(unit, game.state, 'Your move');
  setHint(`<b>${unit.name}</b> to act — click a blue tile to move, a foe to attack.`);
  sfx.cancel();
  updateButtons();
}

async function handleTileClick(x, y) {
  if (game.mode !== 'playing' || game.busy) return;
  wakeAudio();
  const unit = game.activeUnit;
  const clicked = unitAt(game.state.units, x, y);

  if (game.phase === 'forecast') {
    if (clicked && clicked === game.targetUnit) return confirmAction();
    return cancelForecast();
  }

  // Clicking a foe: strike from here if possible, else ride to engage.
  if (clicked && clicked.side === 'enemy') {
    if (targetsFrom(game.state.units, unit, unit.x, unit.y).includes(clicked)) {
      return openForecast(clicked);
    }
    if (!game.preMove) {
      const dest = bestEngageTile(unit, clicked);
      if (dest) {
        await playerMoveTo(dest.x, dest.y);
        return openForecast(clicked);
      }
    }
    renderUnitCard(clicked, game.state, 'Rimeborn');
    setHint(`<b>${clicked.name}</b> is out of ${unit.name}'s reach this turn.`);
    return;
  }
  // Clicking a wounded ally with a healer active: mend.
  if (clicked && clicked.side === 'player' && clicked !== unit && unit.cls.healRange) {
    if (mendTargetsFrom(game.state.units, unit, unit.x, unit.y).includes(clicked)) {
      return openForecast(clicked, true);
    }
    if (!game.preMove) {
      const dest = bestEngageTile(unit, clicked, true);
      if (dest) {
        await playerMoveTo(dest.x, dest.y);
        return openForecast(clicked, true);
      }
    }
  }
  if (clicked && clicked !== unit) {
    renderUnitCard(clicked, game.state,
      clicked.side === 'player' ? 'Ember Covenant' : 'Rimeborn');
    sfx.select();
    return;
  }
  // Clicking ground: move there if the tile is blue and move unspent.
  if (!game.preMove && game.moveTiles.has(key(x, y)) && (x !== unit.x || y !== unit.y)) {
    return playerMoveTo(x, y);
  }
  if (x === unit.x && y === unit.y) {
    renderUnitCard(unit, game.state, 'Your move');
  }
}

// ---------- overlays (title / help / end) ----------

const overlay = document.getElementById('overlay');

function showTitle() {
  game.mode = 'title';
  overlay.className = 'show';
  overlay.innerHTML = `
    <div class="sheet">
      <div class="game-title">AURORA BANNER</div>
      <div class="game-sub">a frontier tactics skirmish</div>
      <p class="story">Dusk, deep winter, the far north. The <b>Rimeborn</b> are
      crossing the frozen river to take your village before dark. Six of the
      <b>Ember Covenant</b> hold the west bank — knight, spearwarden, longbow,
      outrider, pyromancer and dawn cleric. <b>Rout all seven Rimeborn</b>
      within <b>12 rounds</b>, or the crossing falls with the light.</p>
      <div class="diff-row">
        ${Object.entries(DIFFICULTIES).map(([id, d]) => `
          <button class="diff-btn${game.difficulty === id ? ' chosen' : ''}" data-diff="${id}">
            <b>${d.label}</b><span>${d.note}</span>
          </button>`).join('')}
      </div>
      <button class="btn primary begin-btn" id="btn-begin">Begin the Skirmish</button>
      <div class="controls-line">
        Mouse: click to move &amp; strike · Keyboard: arrows + <kbd>Enter</kbd>,
        <kbd>E</kbd> wait, <kbd>T</kbd> enemy threat, <kbd>H</kbd> help
      </div>
    </div>`;
  overlay.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      game.difficulty = btn.dataset.diff;
      wakeAudio();
      sfx.select();
      showTitle();
    });
  });
  overlay.querySelector('#btn-begin').addEventListener('click', () => {
    wakeAudio();
    sfx.confirm();
    startBattle();
  });
}

function showHelp() {
  const wasMode = game.mode;
  overlay.className = 'show';
  overlay.innerHTML = `
    <div class="sheet">
      <h2>How to Play</h2>
      <div class="help-grid">
        <h3>The battle</h3>
        Units act one at a time in <b>initiative order</b> (fastest first) — the
        strip above the field shows who is next. On your unit's turn: move,
        then strike, mend, or wait. Rout the <b>7 Rimeborn</b> within
        <b>12 rounds</b>; lose your whole band, or run out of light, and the
        crossing falls.
        <h3>Reading the field</h3>
        <span class="swatch" style="background:rgba(74,164,255,0.75)"></span><b>Blue</b> — where the active unit can move.<br>
        <span class="swatch" style="background:rgba(255,84,66,0.75)"></span><b>Red</b> — weapon reach after moving. Click a foe to ride in and strike.<br>
        <span class="swatch" style="background:rgba(86,220,150,0.75)"></span><b>Green</b> — the cleric's Mend reach.<br>
        Every strike shows a <b>forecast</b> first: hit chance, damage, crit,
        and the counterattack coming back. Faster units (SPD +4) strike twice.
        <h3>Terrain</h3>
        <b>Pine forest</b> hides you (−20 enemy Hit) but slows you. The
        <b>frozen river</b> crosses anywhere yet leaves you exposed; the
        <b>stone bridge</b> is the safe road. <b>Huts</b> and <b>ember shrines</b>
        heal whoever stands there. The <b>watchtower</b> extends a bow's reach.
        <h3>Abilities that combine</h3>
        The <b>Outrider</b> hits harder the farther he rides. The
        <b>Pyromancer's</b> blast splashes and burns. The <b>Knight's</b> Bulwark
        shields neighbours; the <b>Spearwarden</b> pierces armour; the
        <b>Longbow</b> is deadliest standing still. Beware the Warlord's
        <b>Dread Aura</b> and the Hexer's <b>Grave Chill</b>.
        <h3>Keys</h3>
        Arrows/WASD move the cursor, <kbd>Enter</kbd> confirms, <kbd>Esc</kbd>
        cancels or undoes a move, <kbd>E</kbd> waits, <kbd>T</kbd> shows enemy
        threat, <kbd>M</kbd> mutes.
      </div>
      <button class="btn primary begin-btn" id="btn-close-help">Back to the Field</button>
    </div>`;
  overlay.querySelector('#btn-close-help').addEventListener('click', () => {
    overlay.className = '';
    if (wasMode === 'title') showTitle();
    sfx.select();
  });
}

function showEndOverlay(state, honours) {
  const won = state.result === 'victory';
  const title = won ? 'VICTORY'
    : state.result === 'darkness' ? 'FULL DARK' : 'THE CROSSING FALLS';
  const sub = won
    ? 'The last Rimeborn breaks and runs for the far bank. Under the aurora, the village lamps come on one by one — the crossing holds.'
    : state.result === 'darkness'
      ? 'Night swallows the river, and with it the road home. The Rimeborn hold the bridge by morning.'
      : 'The banner goes down in the snow. By morning, the village flies Rimeborn colours.';
  overlay.className = 'show';
  overlay.innerHTML = `
    <div class="sheet">
      <h2>${title}</h2>
      <p class="verdict-sub">${sub}</p>
      <div class="honours">
        <div><span>Rounds</span><b>${honours.rounds}</b></div>
        <div><span>Standing</span><b>${honours.standing} / 6</b></div>
        <div><span>Damage dealt</span><b>${honours.totalDamage}</b></div>
        <div><span>Banner-bearer</span><b style="font-size:15px">${honours.mvp.name}</b></div>
      </div>
      ${honours.fallen.length
        ? `<p class="verdict-sub">Fallen: ${honours.fallen.join(', ')}. The aurora keeps their names.</p>`
        : '<p class="verdict-sub">Not one of the Covenant fell. A clean, bright victory.</p>'}
      <button class="btn primary begin-btn" id="btn-again">Fight Again</button>
      <div class="controls-line">
        <a href="#" id="link-difficulty" style="color:#a9c8e8">Change difficulty</a>
      </div>
    </div>`;
  overlay.querySelector('#btn-again').addEventListener('click', () => {
    wakeAudio();
    sfx.confirm();
    startBattle();
  });
  overlay.querySelector('#link-difficulty').addEventListener('click', (e) => {
    e.preventDefault();
    showTitle();
  });
}

// ---------- battle setup ----------

function startBattle(seed = (Date.now() % 2147483647)) {
  overlay.className = '';
  hideBanner();
  clearPortraits();
  clearLog();
  game.state = createBattle({ seed, difficulty: game.difficulty });
  game.state.phase = 'activating';
  game.actedIds = new Set();
  game.seenRound = 1;
  game.anim.clear();
  game.effects = [];
  game.floaters = [];
  game.threatOn = false;
  game.activeUnit = null;
  pushLog('Dusk on the frozen river. The Rimeborn are crossing.', 'big');
  pushLog('Rout all seven before round 12 ends.', 'dim');
  refreshHud();
  renderUnitCard(game.state.units[0], game.state, 'Ember Covenant');
  renderHintCard('The crossing', [
    'Fastest units act first — watch the <b>turn order</b> above the field.',
    'Hold the <b>bridge</b>, or risk the exposed <b>ice</b> to flank.',
  ]);
  setHint('The battle begins…');
  updateButtons();
  // A breath before the first activation, banner over the field.
  game.mode = 'animating';
  showBanner('Hold the Crossing', 'Rout the Rimeborn before full dark', '', 1250)
    .then(() => nextActivation());
}

// ---------- input ----------

function tileFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - rect.left) / rect.width * BOARD_W);
  const y = Math.floor((e.clientY - rect.top) / rect.height * BOARD_H);
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return { x, y };
}

canvas.addEventListener('mousemove', (e) => {
  const tile = tileFromEvent(e);
  game.hover = tile;
  if (!tile || game.mode !== 'playing' || game.phase === 'forecast') {
    game.path = null;
    return;
  }
  const unit = game.activeUnit;
  if (!unit) return;
  // Path preview to a blue tile.
  if (!game.preMove && game.moveTiles.has(key(tile.x, tile.y)) &&
      (tile.x !== unit.x || tile.y !== unit.y)) {
    game.path = pathTo(game.moveRangeMap, tile.x, tile.y);
  } else {
    game.path = null;
  }
  // Context card follows the cursor: unit first, then terrain.
  const hovered = unitAt(game.state.units, tile.x, tile.y);
  if (hovered && hovered !== unit) {
    renderHintCard(
      `${hovered.name} — ${hovered.cls.title}`,
      [
        `HP <b>${hovered.hp}/${hovered.maxHp}</b> · ATK ${hovered.cls.atk} · DEF ${hovered.cls.def} · SPD ${hovered.cls.spd} · range ${hovered.cls.range.join('–')}`,
        `<b>${hovered.cls.abilityName}</b> — ${hovered.cls.abilityText}`,
        `On <b>${terrainAt(tile.x, tile.y).name}</b>.`,
      ]);
  } else if (!hovered) {
    renderTerrainCard(tile.x, tile.y);
  }
});

canvas.addEventListener('mouseleave', () => {
  game.hover = null;
  game.path = null;
});

canvas.addEventListener('click', (e) => {
  const tile = tileFromEvent(e);
  if (tile) handleTileClick(tile.x, tile.y);
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (game.phase === 'forecast') cancelForecast();
  else playerUndo();
});

document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) {
    e.preventDefault();
  }
  wakeAudio();
  if (k === 'h') { showHelp(); return; }
  if (k === 'm') { toggleSound(); return; }
  if (game.mode !== 'playing') {
    if ((k === 'enter' || k === ' ') && game.mode === 'title') {
      startBattle();
    }
    return;
  }
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[k]) {
    game.cursor.x = Math.max(0, Math.min(BOARD_W - 1, game.cursor.x + moves[k][0]));
    game.cursor.y = Math.max(0, Math.min(BOARD_H - 1, game.cursor.y + moves[k][1]));
    game.hover = { ...game.cursor };
    const unit = game.activeUnit;
    if (unit && !game.preMove && game.moveTiles.has(key(game.cursor.x, game.cursor.y))) {
      game.path = pathTo(game.moveRangeMap, game.cursor.x, game.cursor.y);
    } else game.path = null;
    const hovered = unitAt(game.state.units, game.cursor.x, game.cursor.y);
    if (!hovered) renderTerrainCard(game.cursor.x, game.cursor.y);
    return;
  }
  if (k === 'enter' || k === ' ') {
    handleTileClick(game.cursor.x, game.cursor.y);
  } else if (k === 'escape') {
    if (game.phase === 'forecast') cancelForecast();
    else playerUndo();
  } else if (k === 'e') {
    playerWait();
  } else if (k === 't') {
    toggleThreat();
  }
});

function toggleThreat() {
  game.threatOn = !game.threatOn;
  updateThreat();
  updateButtons();
  sfx.select();
  setHint(game.threatOn
    ? 'Red wash: every tile the <b>Rimeborn</b> can strike next round.'
    : 'Enemy threat hidden.');
}

function toggleSound() {
  wakeAudio();
  setMuted(!isMuted());
  document.getElementById('btn-sound').textContent = isMuted() ? '♪ Muted' : '♪ Sound';
}

document.getElementById('btn-wait').addEventListener('click', () => { wakeAudio(); playerWait(); });
document.getElementById('btn-undo').addEventListener('click', () => { wakeAudio(); playerUndo(); });
document.getElementById('btn-threat').addEventListener('click', () => { wakeAudio(); toggleThreat(); });
document.getElementById('btn-help').addEventListener('click', () => { wakeAudio(); showHelp(); });
document.getElementById('btn-sound').addEventListener('click', toggleSound);
document.getElementById('btn-restart').addEventListener('click', () => {
  wakeAudio();
  sfx.select();
  if (game.state) {
    // Keep the field as a backdrop behind the title sheet.
    game.mode = 'title';
    showTitle();
  }
});

// ---------- main loop ----------

function frame(now) {
  game.time = game.frozenTime ?? now;
  game.effects = game.effects.filter((fx) => game.time - fx.born < fx.dur);
  game.floaters = game.floaters.filter((fl) => game.time - fl.born < fl.dur);
  if (game.state) {
    drawBoard(ctx, staticBoard, {
      state: game.state,
      time: game.time,
      phase: game.mode === 'playing' ? 'player' : 'other',
      moveTiles: game.moveTiles,
      attackTiles: game.attackTiles,
      healTiles: game.healTiles,
      threatTiles: game.threatSet,
      hover: game.hover,
      path: game.path,
      activeUnit: game.activeUnit,
      targetUnit: game.targetUnit,
      actedIds: game.actedIds,
      anim: game.anim,
      effects: game.effects,
      floaters: game.floaters,
      unitPos,
    });
  }
  requestAnimationFrame(frame);
}

// ---------- boot ----------

const seedParam = Number(params.get('seed'));
if (SHOT) {
  stageShot(game, SHOT, Number.isFinite(seedParam) && seedParam ? seedParam : 7, {
    startBattleSilent: (seed) => {
      clearPortraits();
      clearLog();
      game.state = createBattle({ seed, difficulty: 'frontier' });
      game.state.phase = 'activating';
      game.actedIds = new Set();
      game.seenRound = game.state.round;
    },
    refreshHud, computeOverlays, computeOverlaysFromHere,
    openForecast, addFloater, addEffect, unitPos,
    renderUnitCard, renderHintCard, renderTerrainCard, setHint,
    pushLog, showEndOverlay, updateButtons,
  });
} else if (AUTO) {
  startBattle(Number.isFinite(seedParam) && seedParam ? seedParam : 42);
} else {
  // A living battlefield behind the title sheet.
  clearPortraits();
  game.state = createBattle({ seed: 7, difficulty: 'frontier' });
  game.state.phase = 'activating';
  game.activeUnit = game.state.queue[0];
  refreshHud();
  renderUnitCard(game.state.units[0], game.state, 'Ember Covenant');
  renderHintCard('The crossing', [
    'Six hold the west bank. Seven are coming over the ice.',
    'Press <b>Begin the Skirmish</b> when you are ready.',
  ]);
  pushLog('Dusk on the frozen river. The Rimeborn are crossing.', 'big');
  pushLog('Six hold the west bank against seven.', 'dim');
  setHint('Dusk falls on the frozen river…');
  updateButtons();
  showTitle();
}
requestAnimationFrame(frame);
void TILE;
void manhattan;
void livingCount;
