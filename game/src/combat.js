// Aurora Banner — combat maths: forecasts the player can trust, then
// resolution that follows them. Every modifier that moves a number is
// named in `notes`, so the forecast card can explain itself and a miss
// can say why it missed.

import { terrainAt } from './data.js';
import { clamp, manhattan } from './rng.js';

function adjacentAllies(units, unit) {
  return units.filter(
    (u) => u.alive && u.side === unit.side && u !== unit &&
           manhattan(u.x, u.y, unit.x, unit.y) === 1,
  );
}

// One direction of a fight: `att` striking `def`, with att standing on
// (ax, ay) — which may be the tile it is about to move to, so forecasts
// work before the move is committed. ctx: {tilesMoved, moved}.
export function strikeProfile(units, att, def, ax, ay, ctx = {}) {
  const notes = [];
  let atk = att.cls.atk;
  if (att.cls.ability === 'charge' && ctx.tilesMoved) {
    const bonus = Math.min(3, Math.floor(ctx.tilesMoved / 2));
    if (bonus > 0) { atk += bonus; notes.push(`Charge +${bonus} ATK`); }
  }
  if (att.cls.ability === 'flank' &&
      units.some((u) => u.alive && u.side === att.side && u !== att &&
                        manhattan(u.x, u.y, def.x, def.y) === 1)) {
    atk += 2; notes.push('Flank +2 ATK');
  }
  if (units.some((u) => u.alive && u.side === att.side && u !== att &&
                        u.cls.ability === 'aura' &&
                        manhattan(u.x, u.y, ax, ay) === 1)) {
    atk += 2; notes.push('Dread Aura +2 ATK');
  }

  const defTerrain = terrainAt(def.x, def.y);
  let dmg;
  if (att.cls.magic) {
    dmg = atk - def.cls.res;
    if (def.cls.ability === 'thickhide') { dmg -= 2; notes.push('Thick Hide −2'); }
  } else {
    let guard = def.cls.def + defTerrain.def;
    if (att.cls.ability === 'pierce') { guard -= 2; notes.push('Pierce ignores 2 DEF'); }
    if (defTerrain.def !== 0) {
      notes.push(`${defTerrain.name} ${defTerrain.def > 0 ? '+' : ''}${defTerrain.def} DEF`);
    }
    const bulwark = adjacentAllies(units, def).some((u) => u.cls.ability === 'bulwark');
    if (bulwark) { guard += 2; notes.push('Bulwark +2 DEF'); }
    dmg = atk - guard;
  }
  dmg = Math.max(1, dmg);

  let evade = defTerrain.evade;
  if (att.cls.magic) evade = Math.floor(evade / 2);
  let hit = 90 + (att.cls.spd - def.cls.spd) * 2 - evade;
  if (evade !== 0) notes.push(`${defTerrain.name} ${evade > 0 ? '−' : '+'}${Math.abs(evade)} Hit`);
  if (att.cls.ability === 'deadeye' && !ctx.moved) {
    hit += 15; notes.push('Deadeye +15 Hit');
  }
  const dreaded = units.some(
    (u) => u.alive && u.side !== att.side && u.cls.ability === 'aura' &&
           manhattan(u.x, u.y, ax, ay) === 1,
  );
  if (dreaded) { hit -= 10; notes.push('Dread Aura −10 Hit'); }
  hit = clamp(hit, 35, 100);

  const crit = clamp(5 + (att.cls.spd - def.cls.spd), 0, 25);
  const strikes = att.cls.spd - def.cls.spd >= 4 ? 2 : 1;
  if (strikes === 2) notes.push('Follow-up strike ×2');
  return { hit, dmg, crit, strikes, notes, evade };
}

// Can `def` answer an attack coming from (ax, ay)?
export function canCounter(units, att, def, ax, ay) {
  const bonus = terrainAt(def.x, def.y).rangeBonus;
  const [lo, hi] = def.cls.range;
  const top = hi + (hi > 1 ? bonus : 0);
  const d = manhattan(def.x, def.y, ax, ay);
  return d >= lo && d <= top;
}

// The full exchange as the forecast card shows it.
export function forecast(units, att, def, ax, ay, ctx = {}) {
  const strike = strikeProfile(units, att, def, ax, ay, ctx);
  let counter = null;
  if (canCounter(units, att, def, ax, ay)) {
    // The defender has not moved; charge/deadeye read from its own tile.
    counter = strikeProfile(units, def, { ...att, x: ax, y: ay }, def.x, def.y,
      { tilesMoved: 0, moved: false });
  }
  return { strike, counter };
}

export function expectedDamage(profile) {
  if (!profile) return 0;
  const perStrike = profile.dmg * (1 + 0.5 * profile.crit / 100);
  return profile.hit / 100 * perStrike * profile.strikes;
}

function missReason(profile, def) {
  const terrain = terrainAt(def.x, def.y);
  if (profile.evade >= 15) return `lost in the ${terrain.name.toLowerCase()}`;
  if (profile.evade > 0) return `turned by the ${terrain.name.toLowerCase()}`;
  if (profile.hit < 70) return 'too quick to pin down';
  return 'went wide in the dusk';
}

// Resolve one strike (possibly one of a pair). Mutates hp/alive/status,
// returns an event the renderer and log can replay.
function resolveStrike(units, att, def, ax, ay, ctx, rng, isCounter) {
  const profile = strikeProfile(units, att, def, ax, ay, ctx);
  const event = {
    type: 'strike', attacker: att, defender: def, isCounter,
    fromX: ax, fromY: ay, hit: false, crit: false, dmg: 0,
    killed: false, missReason: null, splash: [], status: null,
  };
  if (!rng.rollPct(profile.hit)) {
    event.missReason = missReason(profile, def);
    return event;
  }
  event.hit = true;
  event.crit = rng.rollPct(profile.crit);
  event.dmg = event.crit ? Math.floor(profile.dmg * 1.5) : profile.dmg;
  def.hp -= event.dmg;
  att.stats.damage += event.dmg;
  if (def.hp <= 0) {
    def.hp = 0;
    def.alive = false;
    event.killed = true;
    att.stats.kills += 1;
  }
  // Emberburst: neighbours of the blast catch the edge of it, and the
  // target itself keeps burning.
  if (att.cls.ability === 'splash' && !isCounter) {
    for (const u of units) {
      if (!u.alive || u.side === att.side || u === def) continue;
      if (manhattan(u.x, u.y, def.x, def.y) !== 1) continue;
      const splashDmg = Math.max(1, Math.floor(event.dmg * 0.4));
      u.hp -= splashDmg;
      const died = u.hp <= 0;
      if (died) { u.hp = 0; u.alive = false; att.stats.kills += 1; }
      event.splash.push({ unit: u, dmg: splashDmg, killed: died });
    }
    if (def.alive) { def.status.burn = 2; event.status = 'burn'; }
  }
  if (att.cls.ability === 'chill' && def.alive) {
    def.status.chill = true;
    event.status = 'chill';
  }
  return event;
}

// A whole exchange in classic order: strike, counter, follow-ups.
// Returns the ordered event list; the caller animates and logs them.
export function resolveAttack(units, att, def, ax, ay, ctx, rng) {
  const events = [];
  const attProfile = strikeProfile(units, att, def, ax, ay, ctx);
  events.push(resolveStrike(units, att, def, ax, ay, ctx, rng, false));

  let counterProfile = null;
  if (def.alive && canCounter(units, att, def, ax, ay)) {
    counterProfile = strikeProfile(units, def, { ...att, x: ax, y: ay },
      def.x, def.y, { tilesMoved: 0, moved: false });
    events.push(resolveStrike(units, def, att, def.x, def.y,
      { tilesMoved: 0, moved: false }, rng, true));
  }
  if (attProfile.strikes === 2 && att.alive && def.alive) {
    events.push(resolveStrike(units, att, def, ax, ay, ctx, rng, false));
  }
  if (counterProfile && counterProfile.strikes === 2 && att.alive && def.alive) {
    events.push(resolveStrike(units, def, att, def.x, def.y,
      { tilesMoved: 0, moved: false }, rng, true));
  }
  return events;
}
