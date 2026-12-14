// Aurora Banner — the DOM half of the interface: turn-order strip,
// unit and forecast cards, terrain readout, battle log and banners.
// Canvas draws the field; this file keeps every number legible.

import { FACTION_NAMES, ROUND_LIMIT, terrainAt } from './data.js';
import { livingCount } from './state.js';
import { makePortrait } from './sprites.js';

let els = null;
const portraits = new Map();

export function initHud() {
  els = {
    strip: document.getElementById('turn-strip'),
    unitCard: document.getElementById('unit-card'),
    contextCard: document.getElementById('context-card'),
    log: document.getElementById('battle-log'),
    objective: document.getElementById('objective'),
    roundBadge: document.getElementById('round-badge'),
    banner: document.getElementById('banner'),
    bannerTitle: document.getElementById('banner-title'),
    bannerSub: document.getElementById('banner-sub'),
    hint: document.getElementById('hint'),
  };
  return els;
}

export function portraitFor(unit) {
  if (!portraits.has(unit.id)) portraits.set(unit.id, makePortrait(unit, 96));
  return portraits.get(unit.id);
}
export function clearPortraits() {
  portraits.clear();
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function hpBarHtml(unit, big = false) {
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const color = frac > 0.55 ? '#57d977' : frac > 0.28 ? '#f2b541' : '#ef5b4d';
  return `<div class="hpbar${big ? ' big' : ''}">
    <div class="hpfill" style="width:${(frac * 100).toFixed(1)}%;background:${color}"></div>
    <span>${unit.hp} / ${unit.maxHp}</span>
  </div>`;
}

// The initiative queue as a row of portraits: who acts, in what order,
// who has already moved, who has fallen. Rebuilt each activation.
export function renderTurnStrip(state, activeUnit, actedIds) {
  if (!els) return;
  const frag = document.createElement('div');
  frag.className = 'strip-inner';
  const label = document.createElement('div');
  label.className = 'strip-label';
  label.innerHTML = `TURN<br>ORDER`;
  frag.appendChild(label);
  state.queue.forEach((unit, i) => {
    const chip = document.createElement('div');
    chip.className = 'chip ' + unit.side +
      (unit === activeUnit ? ' current' : '') +
      (actedIds.has(unit.id) ? ' acted' : '') +
      (!unit.alive ? ' fallen' : '');
    chip.title = `${unit.name} — ${unit.cls.title} (SPD ${unit.cls.spd})`;
    const img = document.createElement('canvas');
    img.width = 44;
    img.height = 44;
    img.getContext('2d').drawImage(portraitFor(unit), 0, 0, 44, 44);
    chip.appendChild(img);
    const name = document.createElement('div');
    name.className = 'chip-name';
    name.textContent = unit.name.split(' ')[0].replace('Ser', 'Brannoc');
    chip.appendChild(name);
    const hp = document.createElement('div');
    hp.className = 'chip-hp';
    const frac = Math.max(0, unit.hp / unit.maxHp);
    hp.innerHTML = `<i style="width:${(frac * 100).toFixed(0)}%;background:${
      frac > 0.55 ? '#57d977' : frac > 0.28 ? '#f2b541' : '#ef5b4d'}"></i>`;
    chip.appendChild(hp);
    if (unit === activeUnit) {
      const tag = document.createElement('div');
      tag.className = 'chip-tag';
      tag.textContent = unit.side === 'player' ? 'YOUR MOVE' : 'ACTING';
      chip.appendChild(tag);
    } else if (!unit.alive) {
      const tag = document.createElement('div');
      tag.className = 'chip-mark fallen-mark';
      tag.textContent = '✕';
      chip.appendChild(tag);
    } else if (actedIds.has(unit.id)) {
      const tag = document.createElement('div');
      tag.className = 'chip-mark';
      tag.textContent = '✓';
      chip.appendChild(tag);
    }
    frag.appendChild(chip);
    if (i < state.queue.length - 1) {
      const arrow = document.createElement('div');
      arrow.className = 'strip-arrow';
      arrow.textContent = '›';
      frag.appendChild(arrow);
    }
  });
  els.strip.replaceChildren(frag);
}

export function renderObjective(state) {
  if (!els) return;
  const foes = livingCount(state, 'enemy');
  const ours = livingCount(state, 'player');
  els.objective.innerHTML =
    `<b>Objective:</b> Rout the Rimeborn before full dark ` +
    `<span class="obj-counts">Foes left <b>${foes}</b> · Covenant standing <b>${ours}</b></span>`;
  els.roundBadge.innerHTML =
    `Round <b>${Math.min(state.round, ROUND_LIMIT)}</b> / ${ROUND_LIMIT}` +
    `<span class="dusk-meter"><i style="width:${(Math.min(state.round, ROUND_LIMIT) / ROUND_LIMIT * 100).toFixed(0)}%"></i></span>`;
}

export function renderUnitCard(unit, state, heading) {
  if (!els) return;
  if (!unit) {
    els.unitCard.innerHTML = `<div class="card-empty">No unit selected.</div>`;
    return;
  }
  const cls = unit.cls;
  const terrain = terrainAt(unit.x, unit.y);
  const status = [
    unit.status.burn > 0 ? '<span class="status burn">Burning</span>' : '',
    unit.status.chill ? '<span class="status chill">Chilled −1 MOV</span>' : '',
  ].join('');
  els.unitCard.innerHTML = `
    <div class="card-head ${unit.side}">
      <canvas class="card-portrait" width="72" height="72"></canvas>
      <div class="card-title">
        <div class="card-kicker">${esc(heading || FACTION_NAMES[unit.side])}</div>
        <div class="card-name">${esc(unit.name)}</div>
        <div class="card-class">${esc(cls.title)} · ${esc(cls.weapon)}</div>
      </div>
    </div>
    ${hpBarHtml(unit, true)}
    <div class="stat-grid">
      <div><span>ATK</span><b>${cls.atk}</b></div>
      <div><span>DEF</span><b>${cls.def}</b></div>
      <div><span>RES</span><b>${cls.res}</b></div>
      <div><span>MOV</span><b>${cls.mov}</b></div>
      <div><span>SPD</span><b>${cls.spd}</b></div>
      <div><span>RNG</span><b>${cls.range[0] === cls.range[1] ? cls.range[0] : cls.range[0] + '–' + cls.range[1]}</b></div>
    </div>
    <div class="ability"><b>${esc(cls.abilityName)}</b> — ${esc(cls.abilityText)}</div>
    <div class="card-foot">Standing on <b>${esc(terrain.name)}</b> ${status}</div>`;
  const canvas = els.unitCard.querySelector('.card-portrait');
  canvas.getContext('2d').drawImage(portraitFor(unit), 0, 0, 72, 72);
  void state;
}

export function renderTerrainCard(x, y) {
  if (!els) return;
  const terrain = terrainAt(x, y);
  if (!terrain) return;
  const facts = [];
  if (isFinite(terrain.cost)) facts.push(`Move cost ${terrain.cost}`);
  else facts.push('Impassable');
  if (terrain.def) facts.push(`${terrain.def > 0 ? '+' : ''}${terrain.def} DEF`);
  if (terrain.evade) facts.push(`attackers ${terrain.evade > 0 ? '−' : '+'}${Math.abs(terrain.evade)} Hit`);
  if (terrain.heal) facts.push(`heals ${terrain.heal}/round`);
  if (terrain.rangeBonus) facts.push('+1 ranged reach');
  els.contextCard.innerHTML = `
    <div class="context-title">Terrain</div>
    <div class="terrain-name">${esc(terrain.name)}</div>
    <div class="terrain-facts">${facts.map((f) => `<span>${esc(f)}</span>`).join('')}</div>
    <div class="terrain-blurb">${esc(terrain.blurb)}</div>`;
}

export function renderHintCard(title, lines) {
  if (!els) return;
  els.contextCard.innerHTML = `
    <div class="context-title">${esc(title)}</div>
    ${lines.map((l) => `<div class="hint-line">${l}</div>`).join('')}`;
}

// The damage forecast: the exact numbers the strike will roll against,
// why they are what they are, and what comes back.
export function renderForecast(att, def, fc, onConfirm, onCancel) {
  if (!els) return;
  const s = fc.strike;
  const lethal = s.dmg * s.strikes >= def.hp;
  const counterHtml = fc.counter
    ? `<div class="fc-counter">
         <span>Counter</span>
         <b>Hit ${fc.counter.hit}%</b>
         <b>DMG ${fc.counter.dmg}${fc.counter.strikes > 1 ? ' ×' + fc.counter.strikes : ''}</b>
         <b>Crit ${fc.counter.crit}%</b>
       </div>`
    : `<div class="fc-counter none"><span>Counter</span><b>none — out of reach</b></div>`;
  const notes = [...s.notes, ...(fc.counter ? fc.counter.notes.map((n) => '↩ ' + n) : [])];
  els.contextCard.innerHTML = `
    <div class="context-title">Forecast</div>
    <div class="fc-versus">
      <div class="fc-side ${att.side}">
        <canvas class="fc-portrait" width="52" height="52"></canvas>
        <div class="fc-name">${esc(att.name)}</div>
        <div class="fc-weapon">${esc(att.cls.weapon)}</div>
        ${hpBarHtml(att)}
      </div>
      <div class="fc-arrow">➤</div>
      <div class="fc-side ${def.side}">
        <canvas class="fc-portrait" width="52" height="52"></canvas>
        <div class="fc-name">${esc(def.name)}</div>
        <div class="fc-weapon">${esc(def.cls.title)}</div>
        ${hpBarHtml(def)}
      </div>
    </div>
    <div class="fc-numbers">
      <div><span>Hit</span><b class="${s.hit >= 85 ? 'good' : s.hit >= 65 ? 'mid' : 'bad'}">${s.hit}%</b></div>
      <div><span>Damage</span><b>${s.dmg}${s.strikes > 1 ? ' ×' + s.strikes : ''}</b></div>
      <div><span>Crit</span><b>${s.crit}%</b></div>
      ${lethal ? '<div class="fc-lethal">LETHAL</div>' : ''}
    </div>
    ${counterHtml}
    ${notes.length ? `<div class="fc-notes">${notes.map((n) => `<span>${esc(n)}</span>`).join('')}</div>` : ''}
    <div class="fc-actions">
      <button id="fc-confirm" class="btn primary">Strike!</button>
      <button id="fc-cancel" class="btn">Back</button>
    </div>`;
  const [aCanvas, dCanvas] = els.contextCard.querySelectorAll('.fc-portrait');
  aCanvas.getContext('2d').drawImage(portraitFor(att), 0, 0, 52, 52);
  dCanvas.getContext('2d').drawImage(portraitFor(def), 0, 0, 52, 52);
  els.contextCard.querySelector('#fc-confirm').addEventListener('click', onConfirm);
  els.contextCard.querySelector('#fc-cancel').addEventListener('click', onCancel);
}

export function renderMendForecast(healer, target, amount, onConfirm, onCancel) {
  if (!els) return;
  els.contextCard.innerHTML = `
    <div class="context-title">Mend</div>
    <div class="fc-versus">
      <div class="fc-side ${healer.side}">
        <canvas class="fc-portrait" width="52" height="52"></canvas>
        <div class="fc-name">${esc(healer.name)}</div>
        <div class="fc-weapon">Dawn Mend</div>
        ${hpBarHtml(healer)}
      </div>
      <div class="fc-arrow heal">✚</div>
      <div class="fc-side ${target.side}">
        <canvas class="fc-portrait" width="52" height="52"></canvas>
        <div class="fc-name">${esc(target.name)}</div>
        <div class="fc-weapon">${esc(target.cls.title)}</div>
        ${hpBarHtml(target)}
      </div>
    </div>
    <div class="fc-numbers">
      <div><span>Restores</span><b class="good">+${amount} HP</b></div>
      <div><span>After</span><b>${target.hp + amount} / ${target.maxHp}</b></div>
    </div>
    <div class="fc-actions">
      <button id="fc-confirm" class="btn primary">Mend</button>
      <button id="fc-cancel" class="btn">Back</button>
    </div>`;
  const [aCanvas, dCanvas] = els.contextCard.querySelectorAll('.fc-portrait');
  aCanvas.getContext('2d').drawImage(portraitFor(healer), 0, 0, 52, 52);
  dCanvas.getContext('2d').drawImage(portraitFor(target), 0, 0, 52, 52);
  els.contextCard.querySelector('#fc-confirm').addEventListener('click', onConfirm);
  els.contextCard.querySelector('#fc-cancel').addEventListener('click', onCancel);
}

const logLines = [];
export function pushLog(text, kind = '') {
  logLines.push({ text, kind });
  if (logLines.length > 60) logLines.splice(0, logLines.length - 60);
  if (!els) return;
  els.log.innerHTML = logLines
    .map((l) => `<div class="log-line ${l.kind}">${esc(l.text)}</div>`)
    .join('');
  els.log.scrollTop = els.log.scrollHeight;
}
export function clearLog() {
  logLines.length = 0;
  if (els) els.log.innerHTML = '';
}

export function setHint(text) {
  // Wrapped in a span: the hint bar is a flex row, which would eat the
  // spaces between text and <b> flex items.
  if (els) els.hint.innerHTML = `<span>${text}</span>`;
}

let bannerTimer = null;
export function showBanner(title, sub = '', kind = '', holdMs = 1150) {
  if (!els) return Promise.resolve();
  els.bannerTitle.textContent = title;
  els.bannerSub.textContent = sub;
  els.banner.className = 'show ' + kind;
  return new Promise((resolve) => {
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      els.banner.className = '';
      resolve();
    }, holdMs);
  });
}
export function hideBanner() {
  if (els) els.banner.className = '';
  clearTimeout(bannerTimer);
}
