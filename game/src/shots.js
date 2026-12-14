// Aurora Banner — screenshot staging. ?shot=cover|range|combat|victory
// deals a fixed mid-battle position through the game's own state and
// renderer (same code paths as play, frozen clock), so the hand-in
// screenshots are real renders of real positions, reproducible by seed.

import { buildQueue, battleHonours } from './state.js';
import { pathTo } from './pathfinding.js';
import { tileFeet } from './render.js';

function place(state, name, x, y, hp, opts = {}) {
  const unit = state.units.find((u) => u.name.startsWith(name));
  unit.x = x;
  unit.y = y;
  if (hp !== undefined) unit.hp = hp;
  if (opts.dead) { unit.hp = 0; unit.alive = false; }
  if (opts.burn) unit.status.burn = opts.burn;
  if (opts.chill) unit.status.chill = true;
  if (opts.stats) Object.assign(unit.stats, opts.stats);
  unit.facing = unit.side === 'player' ? 1 : -1;
  return unit;
}

function setQueue(game, round, activeName, actedNames) {
  const state = game.state;
  state.round = round;
  game.seenRound = round;
  buildQueue(state);
  // Fallen units keep their chip in the strip, greyed with a cross,
  // in initiative order among the living.
  const fallen = state.units.filter((u) => !u.alive);
  if (fallen.length) {
    state.queue = [...state.units].sort((a, b) =>
      b.cls.spd - a.cls.spd ||
      (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1));
  }
  game.actedIds = new Set(
    actedNames.map((n) => state.units.find((u) => u.name.startsWith(n)).id));
  game.activeUnit = state.units.find((u) => u.name.startsWith(activeName));
  state.queueIndex = state.queue.indexOf(game.activeUnit);
}

export function stageShot(game, name, seed, h) {
  h.startBattleSilent(seed);
  const state = game.state;
  game.frozenTime = 5200;
  game.time = 5200;
  game.mode = 'playing';
  game.phase = 'choose';
  document.getElementById('overlay').className = '';

  if (name === 'cover') {
    // Round 3: the armies are locked together at the bridge and on the
    // ice; Kael has just crit Yrsa, Wren is up with her full reach shown.
    place(state, 'Ser', 6, 4, 26);
    place(state, 'Tova', 6, 5, 28);
    place(state, 'Wren', 4, 4, 21);
    place(state, 'Kael', 8, 6, 19);
    place(state, 'Sef', 5, 5, 15);
    place(state, 'Mira', 4, 6, 20);
    place(state, 'Skarn', 8, 4, 12, { burn: 1 });
    place(state, 'Yrsa', 9, 6, 6);
    place(state, 'Hrokk', 8, 5, 21);
    place(state, 'Liss', 10, 2, 17);
    place(state, 'Morg', 10, 7, 22);
    place(state, 'Old', 11, 5, 16);
    place(state, 'Varg', 10, 4, 34);
    setQueue(game, 3, 'Wren', ['Kael', 'Morg', 'Skarn', 'Yrsa']);
    h.computeOverlays(game.activeUnit);
    const yrsa = state.units.find((u) => u.name === 'Yrsa');
    const yPos = tileFeet(yrsa.x, yrsa.y);
    h.addFloater(yPos.x, yPos.y - 64, 'CRIT −13', '#ffd98a', true, 380);
    h.addEffect({
      kind: 'slash', x: yPos.x, y: yPos.y - 32, angle: -0.4,
      color: '#ffd98a', born: game.time - 300, dur: 900,
    });
    h.renderUnitCard(game.activeUnit, state, 'Your move');
    h.renderHintCard('Your move — Wren', [
      '<b>Blue</b> tiles: where Wren can move.',
      '<b>Red</b> tiles: longbow reach after moving.',
      'Skarn is <b>burning</b>; Yrsa is one shot from falling.',
    ]);
    h.setHint('<b>Wren</b> to act — click a blue tile to move, a foe in reach to shoot.');
    h.pushLog('Round 3 — the bridge is contested.', 'big');
    h.pushLog('Sef blasts Skarn for 11. Skarn is burning!', 'player');
    h.pushLog('Morg charges Kael for 8.', 'enemy');
    h.pushLog('Kael rides Yrsa down — CRIT −13!', 'player');
    h.pushLog('Tova holds the bridge south lane.', 'dim');
  } else if (name === 'range') {
    // Round 2: Kael lines up a charge across the frozen river, path
    // previewed, lance reach painted over the far bank.
    place(state, 'Ser', 5, 4, 28);
    place(state, 'Tova', 5, 5, 28);
    place(state, 'Wren', 3, 3, 21);
    place(state, 'Kael', 3, 6, 26);
    place(state, 'Sef', 2, 5, 19);
    place(state, 'Mira', 3, 4, 20);
    place(state, 'Skarn', 9, 3, 14);
    place(state, 'Yrsa', 8, 6, 19);
    place(state, 'Hrokk', 9, 4, 28);
    place(state, 'Liss', 11, 2, 17);
    place(state, 'Morg', 10, 6, 22);
    place(state, 'Old', 11, 5, 16);
    place(state, 'Varg', 11, 4, 34);
    setQueue(game, 2, 'Kael', []);
    h.computeOverlays(game.activeUnit);
    game.path = pathTo(game.moveRangeMap, 7, 6);
    game.hover = { x: 7, y: 6 };
    h.renderUnitCard(game.activeUnit, state, 'Your move');
    h.renderTerrainCard(7, 6);
    h.setHint('<b>Kael</b> to act — blue: ride · red: lance reach · the ice is fast but exposed.');
    h.pushLog('Round 2 — first blood at the bridge.', 'big');
    h.pushLog('Wren shoots Skarn for 9.', 'player');
    h.pushLog('Hrokk mauls Ser Brannoc for 4.', 'enemy');
    h.pushLog('Liss watches from the far bank.', 'dim');
  } else if (name === 'combat') {
    // Round 4: Ser Brannoc steps up to the Warlord himself; the exact
    // forecast — dread aura, shrine stone, counterattack — is on show.
    place(state, 'Ser', 9, 4, 22);
    place(state, 'Tova', 7, 5, 24);
    place(state, 'Wren', 5, 3, 21);
    place(state, 'Kael', 8, 7, 14);
    place(state, 'Sef', 6, 5, 12);
    place(state, 'Mira', 5, 6, 18);
    place(state, 'Skarn', 8, 3, 8);
    place(state, 'Yrsa', 10, 6, 13);
    place(state, 'Hrokk', 9, 5, 16);
    place(state, 'Liss', 11, 3, 17);
    place(state, 'Morg', 11, 7, 18);
    place(state, 'Old', 12, 5, 16);
    place(state, 'Varg', 10, 4, 27);
    setQueue(game, 4, 'Ser',
      ['Kael', 'Morg', 'Skarn', 'Yrsa', 'Wren', 'Mira', 'Liss', 'Tova', 'Sef', 'Old']);
    game.movedTiles = 3;
    game.preMove = { x: 6, y: 4 };
    h.computeOverlaysFromHere(game.activeUnit);
    const skarn = state.units.find((u) => u.name === 'Skarn');
    const sPos = tileFeet(skarn.x, skarn.y);
    h.addFloater(sPos.x, sPos.y - 64, '−9', '#ffffff', false, 420);
    h.renderUnitCard(game.activeUnit, state, 'Your move');
    const varg = state.units.find((u) => u.name.startsWith('Varg'));
    h.openForecast(varg);
    h.pushLog('Round 4 — the Warlord holds the shrine.', 'big');
    h.pushLog('Old Fenna hexes Sef for 7. Sef is chilled!', 'enemy');
    h.pushLog('Wren shoots Skarn for 9.', 'player');
    h.pushLog('Ser Brannoc advances on Varg the Rimebound.', 'player');
  } else if (name === 'victory') {
    // The map ends: the Covenant stands on the east bank, five of six
    // alive, honours tallied over the field they held.
    place(state, 'Ser', 10, 4, 18, { stats: { damage: 41, kills: 2 } });
    place(state, 'Tova', 9, 5, 20, { stats: { damage: 24, kills: 1 } });
    place(state, 'Wren', 8, 4, 21, { stats: { damage: 29, kills: 1 } });
    place(state, 'Kael', 11, 6, 12, { stats: { damage: 38, kills: 2 } });
    place(state, 'Sef', 7, 5, 0, { dead: true, stats: { damage: 31, kills: 1 } });
    place(state, 'Mira', 9, 6, 16, { stats: { damage: 6, healed: 36 } });
    place(state, 'Skarn', 8, 3, 0, { dead: true });
    place(state, 'Yrsa', 10, 6, 0, { dead: true });
    place(state, 'Hrokk', 9, 4, 0, { dead: true });
    place(state, 'Liss', 11, 3, 0, { dead: true });
    place(state, 'Morg', 11, 7, 0, { dead: true });
    place(state, 'Old', 12, 5, 0, { dead: true });
    place(state, 'Varg', 10, 5, 0, { dead: true });
    state.round = 7;
    state.result = 'victory';
    state.phase = 'over';
    game.mode = 'over';
    setQueue(game, 7, 'Ser', ['Kael', 'Wren', 'Mira', 'Tova']);
    game.moveTiles.clear();
    game.attackTiles.clear();
    game.healTiles.clear();
    h.renderUnitCard(game.activeUnit, state, 'Ember Covenant');
    h.renderHintCard('The crossing holds', [
      'The Rimeborn are routed. The village lamps come on.',
    ]);
    h.setHint('Victory in round 7 — the banner still flies.');
    h.pushLog('Mira mends Kael for 12 HP.', 'player');
    h.pushLog('Wren shoots Old Fenna for 9 — she falls!', 'player');
    h.pushLog('Kael charges Varg the Rimebound for 12 — he falls!', 'player');
    h.pushLog('The Rimeborn break and run for the far bank.', 'big');
    game.activeUnit = null;
    h.showEndOverlay(state, battleHonours(state));
  }

  h.refreshHud();
  h.updateButtons();
  document.title = 'SHOT-READY ' + name;
}
