// Aurora Banner — the board renderer. Terrain is painted once into an
// offscreen canvas (snowdrifts, pine stands, cracked river ice, the
// stone bridge, lamplit huts); each frame then layers range overlays,
// path previews, figures, hit effects, brazier flames and falling snow.

import { BOARD_W, BOARD_H, terrainKindAt } from './data.js';
import { tileHash } from './rng.js';
import { drawUnit } from './sprites.js';

export const TILE = 60;
export const BOARD_PX_W = BOARD_W * TILE;
export const BOARD_PX_H = BOARD_H * TILE;
const SS = 2; // supersample factor for crisp lines on retina displays

export const tileCenter = (x, y) => ({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 });
export const tileFeet = (x, y) => ({ x: x * TILE + TILE / 2, y: y * TILE + TILE - 7 });

// ---------- static terrain painting ----------

function paintSnow(ctx, px, py, x, y) {
  const v = tileHash(x, y, 1);
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, v > 0.5 ? '#d7e1f2' : '#ccd9ee');
  grad.addColorStop(1, v > 0.5 ? '#bccbe6' : '#b3c3e0');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  // Wind drifts: soft blue-shadowed mounds.
  for (let i = 0; i < 3; i++) {
    const dx = px + tileHash(x, y, 10 + i) * TILE;
    const dy = py + tileHash(x, y, 20 + i) * TILE;
    const r = 12 + tileHash(x, y, 30 + i) * 18;
    const drift = ctx.createRadialGradient(dx, dy - 3, 0, dx, dy, r);
    drift.addColorStop(0, 'rgba(240,246,255,0.75)');
    drift.addColorStop(0.75, 'rgba(205,219,242,0.25)');
    drift.addColorStop(1, 'rgba(160,180,220,0)');
    ctx.fillStyle = drift;
    ctx.beginPath();
    ctx.ellipse(dx, dy, r, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sparkles where the dusk catches the crust.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 7; i++) {
    const sx = px + tileHash(x, y, 40 + i) * TILE;
    const sy = py + tileHash(x, y, 50 + i) * TILE;
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  // A tuft of last year's grass, here and there.
  if (tileHash(x, y, 60) > 0.62) {
    const gx = px + 10 + tileHash(x, y, 61) * 40;
    const gy = py + 14 + tileHash(x, y, 62) * 36;
    ctx.strokeStyle = 'rgba(122,110,72,0.8)';
    ctx.lineWidth = 1.3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + i * 2, gy - 5, gx + i * 3.4, gy - 8 - Math.abs(i));
      ctx.stroke();
    }
  }
}

function paintPine(ctx, cx, cy, s, seed) {
  // Ground shadow, trunk, three snowy tiers.
  ctx.beginPath();
  ctx.ellipse(cx + 3 * s, cy + 2 * s, 13 * s, 4 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(90,115,170,0.35)';
  ctx.fill();
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(cx - 1.6 * s, cy - 6 * s, 3.2 * s, 7 * s);
  const tiers = [
    { w: 15, y: -4, h: 17, c: '#1d4a44' },
    { w: 12, y: -15, h: 16, c: '#226055' },
    { w: 8.5, y: -26, h: 15, c: '#276b5e' },
  ];
  for (const t of tiers) {
    ctx.beginPath();
    ctx.moveTo(cx - t.w * s, cy + t.y * s);
    ctx.quadraticCurveTo(cx - t.w * 0.4 * s, cy + (t.y - t.h * 0.55) * s, cx, cy + (t.y - t.h) * s);
    ctx.quadraticCurveTo(cx + t.w * 0.4 * s, cy + (t.y - t.h * 0.55) * s, cx + t.w * s, cy + t.y * s);
    ctx.quadraticCurveTo(cx, cy + (t.y + 3.5) * s, cx - t.w * s, cy + t.y * s);
    ctx.fillStyle = t.c;
    ctx.fill();
    ctx.strokeStyle = 'rgba(14,40,38,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Snow resting on the tier's shoulders.
    ctx.beginPath();
    ctx.moveTo(cx - t.w * 0.72 * s, cy + (t.y - t.h * 0.34) * s);
    ctx.quadraticCurveTo(cx, cy + (t.y - t.h * 0.62) * s, cx + t.w * 0.72 * s, cy + (t.y - t.h * 0.34) * s);
    ctx.quadraticCurveTo(cx, cy + (t.y - t.h * 0.2) * s, cx - t.w * 0.72 * s, cy + (t.y - t.h * 0.34) * s);
    ctx.fillStyle = 'rgba(235,242,252,0.85)';
    ctx.fill();
  }
  void seed;
}

function paintForest(ctx, px, py, x, y) {
  paintSnow(ctx, px, py, x, y);
  // Deep shade under the stand.
  ctx.beginPath();
  ctx.ellipse(px + 30, py + 36, 28, 20, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(70,100,150,0.28)';
  ctx.fill();
  const spots = [
    [18, 30, 0.92], [42, 26, 1.05], [30, 44, 1.18],
  ];
  spots.forEach(([dx, dy, s], i) => {
    const jx = (tileHash(x, y, 70 + i) - 0.5) * 7;
    paintPine(ctx, px + dx + jx, py + dy + 12, s, i);
  });
}

function paintMountain(ctx, px, py, x, y) {
  paintSnow(ctx, px, py, x, y);
  const cx = px + TILE / 2;
  // Scree apron.
  ctx.beginPath();
  ctx.ellipse(cx, py + 52, 29, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(110,115,150,0.5)';
  ctx.fill();
  // Faceted peak: lit face, shadow face, snow cap.
  ctx.beginPath();
  ctx.moveTo(px + 2, py + 54);
  ctx.lineTo(cx - 4, py + 6);
  ctx.lineTo(cx + 6, py + 54);
  ctx.closePath();
  ctx.fillStyle = '#6a6f94';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 4, py + 6);
  ctx.lineTo(px + 58, py + 54);
  ctx.lineTo(cx + 6, py + 54);
  ctx.closePath();
  ctx.fillStyle = '#454a6e';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 4, py + 6);
  ctx.lineTo(cx + 8, py + 24);
  ctx.lineTo(cx + 1, py + 20);
  ctx.lineTo(cx - 3, py + 27);
  ctx.lineTo(cx - 11, py + 21);
  ctx.closePath();
  ctx.fillStyle = '#eef3fc';
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,32,58,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px + 2, py + 54);
  ctx.lineTo(cx - 4, py + 6);
  ctx.lineTo(px + 58, py + 54);
  ctx.stroke();
  // A shoulder crag.
  ctx.beginPath();
  ctx.moveTo(px + 34, py + 54);
  ctx.lineTo(px + 48, py + 30);
  ctx.lineTo(px + 58, py + 54);
  ctx.closePath();
  ctx.fillStyle = '#565c80';
  ctx.fill();
  void x; void y;
}

function paintIce(ctx, px, py, x, y) {
  const grad = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
  grad.addColorStop(0, '#b9ddef');
  grad.addColorStop(0.55, '#93c4de');
  grad.addColorStop(1, '#7db0d2');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  // Dark water showing through thin places.
  for (let i = 0; i < 2; i++) {
    const dx = px + tileHash(x, y, 80 + i) * TILE;
    const dy = py + tileHash(x, y, 85 + i) * TILE;
    const r = 10 + tileHash(x, y, 90 + i) * 14;
    const pool = ctx.createRadialGradient(dx, dy, 0, dx, dy, r);
    pool.addColorStop(0, 'rgba(52,96,140,0.4)');
    pool.addColorStop(1, 'rgba(52,96,140,0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(dx, dy, r, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fracture lines wandering across the tile.
  ctx.strokeStyle = 'rgba(240,250,255,0.75)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    let cx = px + tileHash(x, y, 95 + i) * TILE;
    let cy = py + tileHash(x, y, 100 + i) * 20;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (tileHash(x, y, 110 + i * 7 + s) - 0.5) * 26;
      cy += 9 + tileHash(x, y, 130 + i * 7 + s) * 9;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  // Trapped bubbles and snow dust along the banks.
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.arc(px + tileHash(x, y, 150 + i) * TILE,
            py + tileHash(x, y, 160 + i) * TILE,
            0.9 + tileHash(x, y, 170 + i) * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  const bank = ctx.createLinearGradient(px, py, px + TILE, py);
  bank.addColorStop(0, 'rgba(230,238,250,0.65)');
  bank.addColorStop(0.18, 'rgba(230,238,250,0)');
  bank.addColorStop(0.82, 'rgba(230,238,250,0)');
  bank.addColorStop(1, 'rgba(230,238,250,0.65)');
  ctx.fillStyle = bank;
  ctx.fillRect(px, py, TILE, TILE);
}

function paintBridge(ctx, px, py, x, y) {
  paintIce(ctx, px, py, x, y);
  // Stone deck with slab joints.
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, '#9a8b78');
  grad.addColorStop(1, '#7d6f5e');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py + 5, TILE, TILE - 10);
  ctx.strokeStyle = 'rgba(60,50,40,0.55)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(px + i * 20, py + 5);
    ctx.lineTo(px + i * 20, py + TILE - 5);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(px, py + 30);
  ctx.lineTo(px + TILE, py + 30);
  ctx.stroke();
  // Snow dusting on the stones.
  ctx.fillStyle = 'rgba(238,244,252,0.5)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(px + tileHash(x, y, 180 + i) * TILE,
                py + 10 + tileHash(x, y, 190 + i) * 40,
                7 + tileHash(x, y, 195 + i) * 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rails: posts and a top beam, north and south.
  for (const ry of [py + 3, py + TILE - 9]) {
    ctx.fillStyle = '#5e4a36';
    ctx.fillRect(px, ry, TILE, 4.5);
    ctx.fillStyle = '#6e5840';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 17, ry - 2.5, 4, 9);
    ctx.fillStyle = 'rgba(238,244,252,0.85)';
    ctx.fillRect(px, ry - 1.6, TILE, 2);
  }
}

function paintVillage(ctx, px, py, x, y) {
  paintSnow(ctx, px, py, x, y);
  const cx = px + TILE / 2;
  // Packed-snow yard and a fence.
  ctx.beginPath();
  ctx.ellipse(cx, py + 46, 27, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(190,205,232,0.55)';
  ctx.fill();
  ctx.strokeStyle = '#6e5840';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(px + 3, py + 50);
  ctx.lineTo(px + 20, py + 50);
  ctx.moveTo(px + 40, py + 50);
  ctx.lineTo(px + 57, py + 50);
  ctx.stroke();
  // Timber walls with log courses.
  ctx.fillStyle = '#7a5a40';
  ctx.fillRect(cx - 19, py + 26, 38, 24);
  ctx.strokeStyle = 'rgba(70,48,30,0.7)';
  ctx.lineWidth = 1.3;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(cx - 19, py + 26 + i * 4.8);
    ctx.lineTo(cx + 19, py + 26 + i * 4.8);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(40,26,16,0.6)';
  ctx.strokeRect(cx - 19, py + 26, 38, 24);
  // Snowy pitched roof.
  ctx.beginPath();
  ctx.moveTo(cx - 24, py + 28);
  ctx.lineTo(cx, py + 8);
  ctx.lineTo(cx + 24, py + 28);
  ctx.quadraticCurveTo(cx, py + 22, cx - 24, py + 28);
  ctx.closePath();
  ctx.fillStyle = '#e9eff9';
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,140,180,0.6)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 24, py + 28);
  ctx.lineTo(cx, py + 8);
  ctx.lineTo(cx + 24, py + 28);
  ctx.strokeStyle = '#8a6238';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Chimney with a lazy smoke curl (static; the flame tiles flicker).
  ctx.fillStyle = '#6a6f82';
  ctx.fillRect(cx + 10, py + 8, 6, 10);
  ctx.fillStyle = 'rgba(230,235,245,0.55)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(cx + 13 + i * 3.5, py + 4 - i * 4.5, 3 + i * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Door and a lamplit window.
  ctx.fillStyle = '#4c3423';
  ctx.fillRect(cx - 4.5, py + 36, 9, 14);
  ellipseDot(ctx, cx + 2.6, py + 43.5, 1.1, '#f2a541');
  const winGlow = ctx.createRadialGradient(cx - 12, py + 36, 0, cx - 12, py + 36, 13);
  winGlow.addColorStop(0, 'rgba(255,202,122,0.85)');
  winGlow.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = winGlow;
  ctx.beginPath();
  ctx.arc(cx - 12, py + 36, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffca7a';
  ctx.fillRect(cx - 15.5, py + 32.5, 7, 7);
  ctx.strokeStyle = '#4c3423';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(cx - 15.5, py + 32.5, 7, 7);
  ctx.beginPath();
  ctx.moveTo(cx - 12, py + 32.5);
  ctx.lineTo(cx - 12, py + 39.5);
  ctx.moveTo(cx - 15.5, py + 36);
  ctx.lineTo(cx - 8.5, py + 36);
  ctx.stroke();
  void x; void y;
}

function ellipseDot(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function paintBrazierBase(ctx, px, py, x, y) {
  paintSnow(ctx, px, py, x, y);
  const cx = px + TILE / 2;
  const cy = py + 38;
  // Melted ring in the snow, then the stone bowl on its tripod.
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, 24, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(150,175,215,0.5)';
  ctx.fill();
  ctx.strokeStyle = '#4c4038';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  for (const dx of [-11, 0, 11]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 0.4, cy + 2);
    ctx.lineTo(cx + dx, cy + 13);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy - 6);
  ctx.quadraticCurveTo(cx, cy + 8, cx + 16, cy - 6);
  ctx.quadraticCurveTo(cx, cy - 1, cx - 16, cy - 6);
  ctx.closePath();
  ctx.fillStyle = '#5c5348';
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,26,20,0.6)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy - 6, 16, 4.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#3a2e26';
  ctx.fill();
  // Banked coals.
  for (let i = 0; i < 7; i++) {
    ellipseDot(ctx, cx - 11 + tileHash(x, y, 200 + i) * 22,
      cy - 6 + (tileHash(x, y, 210 + i) - 0.5) * 4,
      1.8 + tileHash(x, y, 220 + i) * 1.6, i % 2 ? '#ff9a4a' : '#e86a2e');
  }
}

function paintTower(ctx, px, py, x, y) {
  paintSnow(ctx, px, py, x, y);
  const cx = px + TILE / 2;
  // Rubble at the foot.
  for (let i = 0; i < 6; i++) {
    const rx = px + 6 + tileHash(x, y, 230 + i) * 48;
    const ry = py + 48 + tileHash(x, y, 240 + i) * 8;
    ctx.fillStyle = i % 2 ? '#7d8296' : '#6a6f82';
    ctx.fillRect(rx, ry, 5 + tileHash(x, y, 250 + i) * 5, 4);
  }
  // Round stone keep with a broken crown.
  const grad = ctx.createLinearGradient(px + 12, py, px + 48, py);
  grad.addColorStop(0, '#8b90a6');
  grad.addColorStop(0.5, '#767c94');
  grad.addColorStop(1, '#585e78');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - 17, py + 54);
  ctx.lineTo(cx - 15, py + 16);
  ctx.lineTo(cx - 9, py + 20);
  ctx.lineTo(cx - 3, py + 13);
  ctx.lineTo(cx + 4, py + 19);
  ctx.lineTo(cx + 10, py + 14);
  ctx.lineTo(cx + 15, py + 18);
  ctx.lineTo(cx + 17, py + 54);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(34,36,58,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Stone courses and a crack.
  ctx.strokeStyle = 'rgba(52,56,80,0.5)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(cx - 16 + i * 0.4, py + 24 + i * 7);
    ctx.lineTo(cx + 16 - i * 0.4, py + 24 + i * 7);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx + 6, py + 20);
  ctx.lineTo(cx + 3, py + 30);
  ctx.lineTo(cx + 7, py + 40);
  ctx.stroke();
  // Snow on the crown, arrow slit, arched door.
  ctx.fillStyle = 'rgba(238,244,252,0.9)';
  ctx.beginPath();
  ctx.ellipse(cx - 6, py + 15.5, 8, 2.6, -0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + 9, py + 16.5, 6, 2.2, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#23263e';
  ctx.fillRect(cx - 1.6, py + 26, 3.2, 9);
  ctx.beginPath();
  ctx.moveTo(cx - 5.5, py + 54);
  ctx.lineTo(cx - 5.5, py + 44);
  ctx.quadraticCurveTo(cx, py + 38, cx + 5.5, py + 44);
  ctx.lineTo(cx + 5.5, py + 54);
  ctx.closePath();
  ctx.fillStyle = '#3a2e26';
  ctx.fill();
  // A faded gold banner, whoever holds the tower.
  ctx.fillStyle = '#c9a35c';
  ctx.beginPath();
  ctx.moveTo(cx + 12, py + 20);
  ctx.lineTo(cx + 21, py + 22.5);
  ctx.lineTo(cx + 12, py + 27);
  ctx.closePath();
  ctx.fill();
}

const PAINTERS = {
  snow: paintSnow, forest: paintForest, mountain: paintMountain,
  ice: paintIce, bridge: paintBridge, village: paintVillage,
  brazier: paintBrazierBase, tower: paintTower,
};

export function buildStaticBoard() {
  const canvas = document.createElement('canvas');
  canvas.width = BOARD_PX_W * SS;
  canvas.height = BOARD_PX_H * SS;
  const ctx = canvas.getContext('2d');
  ctx.scale(SS, SS);
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      PAINTERS[terrainKindAt(x, y)](ctx, x * TILE, y * TILE, x, y);
    }
  }
  // Grid lines, quiet enough to read the ground through.
  ctx.strokeStyle = 'rgba(38,50,96,0.20)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < BOARD_W; x++) {
    ctx.moveTo(x * TILE + 0.5, 0);
    ctx.lineTo(x * TILE + 0.5, BOARD_PX_H);
  }
  for (let y = 1; y < BOARD_H; y++) {
    ctx.moveTo(0, y * TILE + 0.5);
    ctx.lineTo(BOARD_PX_W, y * TILE + 0.5);
  }
  ctx.stroke();
  // Dusk vignette so the edges of the field fall into shadow.
  const vig = ctx.createRadialGradient(
    BOARD_PX_W / 2, BOARD_PX_H / 2, BOARD_PX_H * 0.42,
    BOARD_PX_W / 2, BOARD_PX_H / 2, BOARD_PX_W * 0.72);
  vig.addColorStop(0, 'rgba(20,24,58,0)');
  vig.addColorStop(1, 'rgba(20,24,58,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, BOARD_PX_W, BOARD_PX_H);
  return canvas;
}

// ---------- dynamic frame ----------

function drawOverlayTiles(ctx, tiles, fill, edge, time, pulse = true) {
  if (!tiles || tiles.size === 0) return;
  const alpha = pulse ? 0.82 + Math.sin(time / 340) * 0.18 : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  for (const k of tiles) {
    const [x, y] = k.split(',').map(Number);
    ctx.fillRect(x * TILE + 1.5, y * TILE + 1.5, TILE - 3, TILE - 3);
  }
  // Bright rim only where the region ends, so the shape reads clearly.
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (const k of tiles) {
    const [x, y] = k.split(',').map(Number);
    const px = x * TILE;
    const py = y * TILE;
    if (!tiles.has(x + ',' + (y - 1))) { ctx.moveTo(px + 1.5, py + 1.5); ctx.lineTo(px + TILE - 1.5, py + 1.5); }
    if (!tiles.has(x + ',' + (y + 1))) { ctx.moveTo(px + 1.5, py + TILE - 1.5); ctx.lineTo(px + TILE - 1.5, py + TILE - 1.5); }
    if (!tiles.has((x - 1) + ',' + y)) { ctx.moveTo(px + 1.5, py + 1.5); ctx.lineTo(px + 1.5, py + TILE - 1.5); }
    if (!tiles.has((x + 1) + ',' + y)) { ctx.moveTo(px + TILE - 1.5, py + 1.5); ctx.lineTo(px + TILE - 1.5, py + TILE - 1.5); }
  }
  ctx.stroke();
  ctx.restore();
}

function drawPathPreview(ctx, path, time) {
  if (!path || path.length < 2) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,224,150,0.95)';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.setLineDash([0.1, 9]);
  ctx.lineDashOffset = -(time / 28) % 18;
  ctx.beginPath();
  path.forEach((p, i) => {
    const c = tileCenter(p.x, p.y);
    if (i === 0) ctx.moveTo(c.x, c.y);
    else ctx.lineTo(c.x, c.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  // Arrowhead on the destination.
  const last = tileCenter(path[path.length - 1].x, path[path.length - 1].y);
  const prev = tileCenter(path[path.length - 2].x, path[path.length - 2].y);
  const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
  ctx.translate(last.x, last.y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(2, -7);
  ctx.lineTo(2, 7);
  ctx.closePath();
  ctx.fillStyle = '#ffe096';
  ctx.fill();
  ctx.restore();
}

function drawTileRing(ctx, x, y, color, time, width = 3) {
  const px = x * TILE;
  const py = y * TILE;
  const inset = 3 + Math.sin(time / 260) * 1.2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.shadowColor = color;
  ctx.shadowBlur = 9;
  const c = 13; // corner bracket length
  ctx.beginPath();
  for (const [cx, cy, sx, sy] of [
    [px + inset, py + inset, 1, 1],
    [px + TILE - inset, py + inset, -1, 1],
    [px + inset, py + TILE - inset, 1, -1],
    [px + TILE - inset, py + TILE - inset, -1, -1],
  ]) {
    ctx.moveTo(cx + sx * c, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * c);
  }
  ctx.stroke();
  ctx.restore();
}

function drawHpBar(ctx, unit, cx, topY) {
  const w = 38;
  const h = 7;
  const x = cx - w / 2;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.save();
  ctx.fillStyle = 'rgba(14,16,34,0.82)';
  ctx.beginPath();
  ctx.roundRect(x - 1.5, topY - 1.5, w + 3, h + 3, 3.5);
  ctx.fill();
  ctx.fillStyle = '#3a2e3e';
  ctx.fillRect(x, topY, w, h);
  const color = frac > 0.55 ? '#57d977' : frac > 0.28 ? '#f2b541' : '#ef5b4d';
  ctx.fillStyle = color;
  ctx.fillRect(x, topY, w * frac, h);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x, topY, w * frac, 2.2);
  // Current HP, readable at a glance.
  ctx.font = '700 9.5px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(10,10,24,0.9)';
  ctx.strokeText(String(unit.hp), cx, topY + h / 2 + 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(unit.hp), cx, topY + h / 2 + 0.5);
  // Status pips: flame for burning, flake for chilled.
  let pipX = x + w + 7;
  if (unit.status.burn > 0) {
    ctx.beginPath();
    ctx.moveTo(pipX, topY - 2);
    ctx.quadraticCurveTo(pipX + 4.5, topY + 3, pipX, topY + 8);
    ctx.quadraticCurveTo(pipX - 4.5, topY + 3, pipX, topY - 2);
    ctx.fillStyle = '#ff8a3c';
    ctx.fill();
    pipX += 11;
  }
  if (unit.status.chill) {
    ctx.strokeStyle = '#bfe6ff';
    ctx.lineWidth = 1.7;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(pipX - Math.cos(a) * 4.4, topY + 3.5 - Math.sin(a) * 4.4);
      ctx.lineTo(pipX + Math.cos(a) * 4.4, topY + 3.5 + Math.sin(a) * 4.4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBrazierFlame(ctx, px, py, time, seed) {
  const cx = px + TILE / 2;
  const cy = py + 32;
  const flicker = Math.sin(time / 90 + seed * 7) * 0.14 +
                  Math.sin(time / 47 + seed * 13) * 0.08;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 46);
  glow.addColorStop(0, 'rgba(255,176,92,0.5)');
  glow.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.fill();
  const flame = (w, h, color, sway) => {
    ctx.beginPath();
    ctx.moveTo(cx - w, cy + 2);
    ctx.quadraticCurveTo(cx - w * 0.7, cy - h * 0.55, cx + sway, cy - h);
    ctx.quadraticCurveTo(cx + w * 0.7, cy - h * 0.55, cx + w, cy + 2);
    ctx.quadraticCurveTo(cx, cy + 5, cx - w, cy + 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  flame(9.5, 21 * (1 + flicker), 'rgba(232,106,46,0.92)', flicker * 14);
  flame(6.2, 15 * (1 + flicker), 'rgba(255,166,66,0.95)', flicker * 10);
  flame(3.2, 9.5 * (1 + flicker), 'rgba(255,224,150,0.98)', flicker * 6);
}

function drawEffect(ctx, fx, time) {
  const t = Math.min(1, (time - fx.born) / fx.dur);
  if (fx.kind === 'projectile') {
    const x = fx.x0 + (fx.x1 - fx.x0) * t;
    const lift = Math.sin(t * Math.PI) * fx.arc;
    const y = fx.y0 + (fx.y1 - fx.y0) * t - lift;
    // Trail.
    for (let i = 1; i <= 5; i++) {
      const tt = Math.max(0, t - i * 0.045);
      const tx = fx.x0 + (fx.x1 - fx.x0) * tt;
      const ty = fx.y0 + (fx.y1 - fx.y0) * tt - Math.sin(tt * Math.PI) * fx.arc;
      ctx.beginPath();
      ctx.arc(tx, ty, 3.4 - i * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = fx.trail.replace('A', String(0.4 - i * 0.07));
      ctx.fill();
    }
    if (fx.style === 'arrow') {
      const angle = Math.atan2(
        (fx.y1 - fx.y0) - Math.cos(t * Math.PI) * fx.arc * Math.PI * 0.4,
        fx.x1 - fx.x0);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = '#e8dcc0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
      ctx.fillStyle = '#f2f6fc';
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(6, -3);
      ctx.lineTo(6, 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c65b4a';
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(-15, -3.6);
      ctx.lineTo(-13.5, 0);
      ctx.lineTo(-15, 3.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      const r = fx.style === 'fire' ? 7.5 : 6;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
      glow.addColorStop(0, fx.core);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
  } else if (fx.kind === 'slash') {
    ctx.save();
    ctx.translate(fx.x, fx.y);
    ctx.rotate(fx.angle);
    ctx.globalAlpha = 1 - t;
    ctx.beginPath();
    ctx.arc(0, 0, 30, -0.9 + t * 1.5, -0.1 + t * 1.5);
    ctx.strokeStyle = fx.color;
    ctx.lineWidth = 6.5 * (1 - t) + 1.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  } else if (fx.kind === 'burst') {
    ctx.save();
    ctx.globalAlpha = 1 - t;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + fx.seed;
      const d = 8 + t * 30;
      ctx.beginPath();
      ctx.arc(fx.x + Math.cos(a) * d, fx.y + Math.sin(a) * d * 0.8 - t * 8,
        3.2 * (1 - t) + 0.8, 0, Math.PI * 2);
      ctx.fillStyle = fx.color;
      ctx.fill();
    }
    ctx.restore();
  } else if (fx.kind === 'sparkle') {
    ctx.save();
    for (let i = 0; i < 9; i++) {
      const a = fx.seed + i * 2.4;
      const px = fx.x + Math.cos(a) * 15;
      const py = fx.y + 8 - t * 44 - (i % 3) * 7;
      const s = 3.4 * Math.sin(Math.min(1, t * 1.2) * Math.PI);
      ctx.globalAlpha = 1 - t * 0.7;
      ctx.fillStyle = fx.color;
      ctx.beginPath();
      ctx.moveTo(px, py - s);
      ctx.lineTo(px + s * 0.4, py);
      ctx.lineTo(px, py + s);
      ctx.lineTo(px - s * 0.4, py);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (fx.kind === 'ring') {
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.9;
    ctx.beginPath();
    ctx.ellipse(fx.x, fx.y, 10 + t * 30, 4 + t * 11, 0, 0, Math.PI * 2);
    ctx.strokeStyle = fx.color;
    ctx.lineWidth = 3 * (1 - t) + 1;
    ctx.stroke();
    ctx.restore();
  }
}

function drawFloater(ctx, fl, time) {
  const t = Math.min(1, (time - fl.born) / fl.dur);
  const rise = 46 * (1 - Math.pow(1 - t, 2));
  const scale = fl.big ? 1.5 : 1;
  const pop = t < 0.16 ? 0.7 + (t / 0.16) * 0.45 : 1.15 - Math.min(1, (t - 0.16) / 0.2) * 0.15;
  ctx.save();
  ctx.translate(fl.x, fl.y - rise);
  ctx.scale(scale * pop, scale * pop);
  ctx.globalAlpha = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
  ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = 'rgba(12,12,28,0.92)';
  ctx.strokeText(fl.text, 0, 0);
  ctx.fillStyle = fl.color;
  ctx.fillText(fl.text, 0, 0);
  ctx.restore();
}

// Snowfall: positions derive from the clock, so a frozen clock (the
// screenshot staging) yields a frozen, reproducible flurry.
function drawSnow(ctx, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(245,249,255,0.85)';
  for (let i = 0; i < 110; i++) {
    const speed = 14 + tileHash(i, 3, 7) * 22;
    const sway = Math.sin(time / 900 + i * 1.7) * 12;
    const x = (tileHash(i, 1, 7) * (BOARD_PX_W + 60) + sway +
               time / 1000 * 7) % (BOARD_PX_W + 60) - 30;
    const y = (tileHash(i, 2, 7) * BOARD_PX_H + time / 1000 * speed) %
              (BOARD_PX_H + 16) - 8;
    const r = 0.9 + tileHash(i, 4, 7) * 1.9;
    ctx.globalAlpha = 0.35 + tileHash(i, 5, 7) * 0.55;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// One frame. `view` carries everything main.js wants shown this instant.
export function drawBoard(ctx, staticBoard, view) {
  const { state, time } = view;
  ctx.save();
  ctx.scale(SS, SS);
  ctx.drawImage(staticBoard, 0, 0, BOARD_PX_W, BOARD_PX_H);

  // Aurora light breathing across the river ice.
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  const shimmer = ctx.createLinearGradient(
    BOARD_PX_W * 0.32 + Math.sin(time / 2600) * 60, 0,
    BOARD_PX_W * 0.62 + Math.sin(time / 2600) * 60, BOARD_PX_H);
  shimmer.addColorStop(0, 'rgba(63,227,197,0)');
  shimmer.addColorStop(0.5, 'rgba(63,227,197,0.20)');
  shimmer.addColorStop(1, 'rgba(150,110,255,0)');
  ctx.fillStyle = shimmer;
  ctx.fillRect(0, 0, BOARD_PX_W, BOARD_PX_H);
  ctx.restore();

  drawOverlayTiles(ctx, view.moveTiles, 'rgba(56,146,255,0.50)', 'rgba(170,220,255,0.98)', time);
  drawOverlayTiles(ctx, view.attackTiles, 'rgba(255,84,66,0.20)', 'rgba(255,116,96,0.95)', time);
  drawOverlayTiles(ctx, view.healTiles, 'rgba(86,220,150,0.24)', 'rgba(150,255,190,0.95)', time);
  drawOverlayTiles(ctx, view.threatTiles, 'rgba(255,84,66,0.16)', 'rgba(255,120,100,0.4)', time, false);

  if (view.hover && view.phase === 'player') {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(view.hover.x * TILE + 2, view.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
  drawPathPreview(ctx, view.path, time);
  if (view.activeUnit && view.activeUnit.alive) {
    const c = view.unitPos(view.activeUnit);
    drawTileRing(ctx, Math.round((c.x - TILE / 2) / TILE),
      Math.round((c.y - TILE + 7) / TILE),
      view.activeUnit.side === 'player' ? '#ffd98a' : '#ff9a8a', time);
  }
  if (view.targetUnit && view.targetUnit.alive) {
    drawTileRing(ctx, view.targetUnit.x, view.targetUnit.y, '#ff6a55', time, 3.6);
  }

  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      if (terrainKindAt(x, y) === 'brazier') {
        drawBrazierFlame(ctx, x * TILE, y * TILE, time, x * 3 + y);
      }
    }
  }

  // Figures, back row first so southern units overlap northern ones.
  const drawList = state.units
    .filter((u) => u.alive || view.anim.has(u.id))
    .map((u) => ({ unit: u, pos: view.unitPos(u) }))
    .sort((a, b) => a.pos.y - b.pos.y);
  for (const { unit, pos } of drawList) {
    const anim = view.anim.get(unit.id) || {};
    const bob = unit.alive && !anim.moving
      ? Math.sin(time / 480 + unit.id * 1.93) * 1.5 + 1.5
      : 0;
    drawUnit(ctx, unit, pos.x, pos.y, {
      scale: 1.06,
      facing: anim.facing ?? unit.facing,
      bob,
      lunge: anim.lunge ?? 0,
      alpha: anim.alpha,
      dim: view.actedIds.has(unit.id) && unit !== view.activeUnit,
      flash: anim.flash ?? 0,
      aura: unit.cls.ability === 'aura' && unit.alive,
    });
    if (unit.alive && anim.alpha === undefined) {
      const mounted = unit.classId === 'outrider' || unit.classId === 'wargrider';
      drawHpBar(ctx, unit, pos.x, pos.y - (mounted ? 76 : 68));
      // Faction pennant pip: teal for the Covenant, crimson for Rimeborn.
      ctx.beginPath();
      ctx.moveTo(pos.x - 21, pos.y - (mounted ? 76 : 68) + 3.5);
      ctx.lineTo(pos.x - 15, pos.y - (mounted ? 76 : 68) + 3.5);
      ctx.lineTo(pos.x - 21, pos.y - (mounted ? 76 : 68) + 9);
      ctx.closePath();
      ctx.fillStyle = unit.side === 'player' ? '#2fd8c4' : '#ff5b6e';
      ctx.fill();
    }
  }

  for (const fx of view.effects) drawEffect(ctx, fx, time);
  for (const fl of view.floaters) drawFloater(ctx, fl, time);
  drawSnow(ctx, time);
  ctx.restore();
}
