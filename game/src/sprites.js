// Aurora Banner — every figure on the board is drawn here, in code:
// chibi warband members with silhouettes you can tell apart at a glance
// (plumed knight, hooded longbow, horse and warg riders, antlered hexer,
// the horned Warlord). Local space: origin at the feet, about 54px tall
// in a 60px tile, facing +x unless flipped.

const SKIN = ['#f2c49b', '#d99e6a', '#a96b42', '#8a5a38', '#e8b088'];
const HAIR = ['#3a2a20', '#6e4a26', '#b8b0a4', '#8a3324', '#22242e', '#d9c9a8'];

const FACTION = {
  player: {
    cloak: '#177e74', cloakDark: '#0e5a52', accent: '#f2a541',
    steel: '#ccd6e6', steelDark: '#8a97ad', leather: '#7a5238',
    trim: '#ffe3ae',
  },
  enemy: {
    cloak: '#93334a', cloakDark: '#611f31', accent: '#a9c8e8',
    steel: '#7d8296', steelDark: '#565b6e', leather: '#4c3a34',
    trim: '#e6ddc8',
  },
};

function skinFor(unit) {
  let h = 0;
  for (const ch of unit.name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return { skin: SKIN[Math.abs(h) % SKIN.length], hair: HAIR[Math.abs(h >> 3) % HAIR.length] };
}

const OUTLINE = 'rgba(18,14,30,0.55)';

function shape(ctx, fill, draw) {
  ctx.beginPath();
  draw(ctx);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function limb(ctx, x1, y1, x2, y2, width, color) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function blade(ctx, x, y, angle, length, width, color = '#e8eef8') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  shape(ctx, color, (c) => {
    c.moveTo(0, -width / 2);
    c.lineTo(length - 4, -width / 2);
    c.lineTo(length, 0);
    c.lineTo(length - 4, width / 2);
    c.lineTo(0, width / 2);
  });
  ctx.restore();
}

// Shared body: cloak, torso, belt, head. Returns anchor points.
function body(ctx, pal, tone, opts = {}) {
  const robe = opts.robe;
  // Cloak / robe mass.
  shape(ctx, pal.cloakDark, (c) => {
    c.moveTo(-11, -2);
    c.quadraticCurveTo(-14, -26, -8, -38);
    c.lineTo(8, -38);
    c.quadraticCurveTo(14, -26, 11, -2);
    c.quadraticCurveTo(0, 2, -11, -2);
  });
  shape(ctx, pal.cloak, (c) => {
    c.moveTo(-8, -3);
    c.quadraticCurveTo(-10, -24, -6, -37);
    c.lineTo(6, -37);
    c.quadraticCurveTo(10, -24, 8, -3);
    c.quadraticCurveTo(0, 0, -8, -3);
  });
  if (!robe) {
    // Breastplate.
    shape(ctx, pal.steel, (c) => {
      c.moveTo(-6.5, -37);
      c.lineTo(6.5, -37);
      c.lineTo(5.5, -24);
      c.quadraticCurveTo(0, -21, -5.5, -24);
    });
    ctx.beginPath();
    ctx.moveTo(0, -37);
    ctx.lineTo(0, -23);
    ctx.strokeStyle = pal.steelDark;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else {
    // Robe sash in the faction accent.
    shape(ctx, pal.accent, (c) => {
      c.moveTo(-6, -36);
      c.lineTo(6, -28);
      c.lineTo(6, -24);
      c.lineTo(-6, -32);
    });
  }
  // Belt and boots.
  ctx.fillStyle = pal.leather;
  ctx.fillRect(-7, -23, 14, 3.4);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-1.8, -23, 3.6, 3.4);
  ellipse(ctx, -5, -1.5, 4.4, 2.4, pal.leather);
  ellipse(ctx, 5, -1.5, 4.4, 2.4, pal.leather);
  // Head.
  ellipse(ctx, 0, -44, 7.4, 7.8, tone.skin);
  // Eyes (two determined dots, offset toward facing).
  ctx.fillStyle = '#241d2e';
  ctx.beginPath();
  ctx.arc(2.2, -44, 1.05, 0, Math.PI * 2);
  ctx.arc(5.6, -44, 1.05, 0, Math.PI * 2);
  ctx.fill();
  return { headY: -44, shoulderY: -35 };
}

function hood(ctx, pal, tone) {
  shape(ctx, pal.cloak, (c) => {
    c.moveTo(-9, -36);
    c.quadraticCurveTo(-10, -52, 0, -54);
    c.quadraticCurveTo(10, -52, 9, -36);
    c.quadraticCurveTo(4, -40, 0, -40);
    c.quadraticCurveTo(-4, -40, -9, -36);
  });
  ellipse(ctx, 1.5, -44, 6.2, 6.6, tone.skin);
  ctx.fillStyle = '#241d2e';
  ctx.beginPath();
  ctx.arc(3.4, -44, 1.05, 0, Math.PI * 2);
  ctx.arc(6.6, -44, 1.05, 0, Math.PI * 2);
  ctx.fill();
}

function drawKnight(ctx, pal, tone) {
  body(ctx, pal, tone);
  // Plumed helm.
  shape(ctx, pal.steel, (c) => {
    c.moveTo(-7.6, -42);
    c.quadraticCurveTo(-7.6, -53, 0, -53.5);
    c.quadraticCurveTo(7.6, -53, 7.6, -42);
    c.lineTo(4, -42);
    c.lineTo(4, -47);
    c.lineTo(-4, -47);
    c.lineTo(-4, -42);
  });
  shape(ctx, pal.accent, (c) => {
    c.moveTo(-1, -53);
    c.quadraticCurveTo(-12, -58, -15, -48);
    c.quadraticCurveTo(-8, -50, -2, -49);
  });
  // Kite shield with a rising-sun emblem.
  shape(ctx, pal.cloak, (c) => {
    c.moveTo(6, -38);
    c.lineTo(17, -38);
    c.lineTo(17, -24);
    c.quadraticCurveTo(17, -13, 11.5, -8);
    c.quadraticCurveTo(6, -13, 6, -24);
  });
  ctx.strokeStyle = pal.trim;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(8, -36, 7, 12);
  ellipse(ctx, 11.5, -29, 2.8, 2.8, pal.accent);
  // Sword arm raised behind the shield.
  limb(ctx, -6, -34, -13, -42, 5, pal.steelDark);
  blade(ctx, -13, -42, -2.25, 19, 3.6);
  ctx.fillStyle = pal.leather;
  ctx.fillRect(-14.5, -43.5, 3, 3);
}

function drawSpearwarden(ctx, pal, tone) {
  body(ctx, pal, tone);
  hood(ctx, pal, tone);
  // Braid over one shoulder.
  limb(ctx, -6, -42, -9, -28, 3.4, tone.hair);
  // Long ash spear, couched forward.
  limb(ctx, -14, -14, 17, -44, 2.6, '#9a7a52');
  blade(ctx, 17, -44, Math.atan2(-30, 31), 9, 3.2);
  limb(ctx, 4, -33, 9, -38, 4.6, pal.cloakDark);
  // Round shield on the back arm.
  ellipse(ctx, -11, -28, 7.5, 8.5, pal.leather);
  ellipse(ctx, -11, -28, 3, 3.4, pal.steel);
}

function drawLongbow(ctx, pal, tone, frost) {
  body(ctx, pal, tone, { robe: true });
  hood(ctx, pal, tone);
  // Quiver peeking over the shoulder.
  ctx.save();
  ctx.translate(-8, -40);
  ctx.rotate(0.5);
  ctx.fillStyle = pal.leather;
  ctx.fillRect(-2.4, -6, 4.8, 13);
  ctx.restore();
  limb(ctx, -9, -46, -11, -52, 1.6, '#d8c9a8');
  limb(ctx, -6, -46, -7, -53, 1.6, '#d8c9a8');
  // Bow at full draw, arrow nocked.
  const bowColor = frost ? '#bfe0f2' : '#8a6238';
  ctx.beginPath();
  ctx.arc(9, -33, 15, -1.25, 1.25);
  ctx.strokeStyle = bowColor;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();
  const topX = 9 + 15 * Math.cos(-1.25);
  const topY = -33 + 15 * Math.sin(-1.25);
  const botX = 9 + 15 * Math.cos(1.25);
  const botY = -33 + 15 * Math.sin(1.25);
  ctx.beginPath();
  ctx.moveTo(topX, topY);
  ctx.lineTo(2, -33);
  ctx.lineTo(botX, botY);
  ctx.strokeStyle = 'rgba(240,240,230,0.85)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  limb(ctx, 2, -33, 21, -33, 1.8, '#d8c9a8');
  blade(ctx, 21, -33, 0, 5, 2.6, frost ? '#dff2ff' : '#e8eef8');
  limb(ctx, 5, -34, 13, -33, 4.4, pal.cloakDark);
  if (frost) {
    ellipse(ctx, topX, topY, 2.2, 3.4, '#dff2ff');
    ellipse(ctx, botX, botY, 2.2, 3.4, '#dff2ff');
  }
}

function drawPyromancer(ctx, pal, tone) {
  body(ctx, pal, tone, { robe: true });
  // Tall pointed hat with a bent tip.
  shape(ctx, '#7a3b2e', (c) => {
    c.moveTo(-9, -48);
    c.quadraticCurveTo(-2, -66, 7, -70);
    c.quadraticCurveTo(4, -60, 8, -48);
    c.quadraticCurveTo(0, -44.5, -9, -48);
  });
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-8.4, -50.5, 16.8, 3);
  // Ember staff: gnarled wood, glowing coal in a claw.
  limb(ctx, 12, -4, 14, -52, 3, '#6e4a30');
  const glow = ctx.createRadialGradient(14, -55, 0, 14, -55, 11);
  glow.addColorStop(0, 'rgba(255,214,140,0.95)');
  glow.addColorStop(0.45, 'rgba(255,140,60,0.55)');
  glow.addColorStop(1, 'rgba(255,110,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(14, -55, 11, 0, Math.PI * 2);
  ctx.fill();
  ellipse(ctx, 14, -55, 3.6, 4.2, '#ffb35c');
  limb(ctx, 6, -34, 12.5, -38, 4.4, pal.cloakDark);
  // Spellbook under the other arm.
  ctx.save();
  ctx.translate(-10, -27);
  ctx.rotate(-0.18);
  ctx.fillStyle = '#5a2e3a';
  ctx.fillRect(-4.5, -6, 9, 12);
  ctx.fillStyle = '#f2e8d5';
  ctx.fillRect(-3.4, -4.8, 6.8, 9.6);
  ctx.restore();
}

function drawCleric(ctx, pal, tone) {
  body(ctx, pal, tone, { robe: true });
  // Hair falling past the shoulders, dawn circlet with a sun disc.
  shape(ctx, tone.hair, (c) => {
    c.moveTo(-8, -38);
    c.quadraticCurveTo(-9, -52, 0, -53);
    c.quadraticCurveTo(9, -52, 8, -38);
    c.lineTo(5.5, -38);
    c.quadraticCurveTo(6, -48, 0, -48.5);
    c.quadraticCurveTo(-6, -48, -5.5, -38);
  });
  const glow = ctx.createRadialGradient(0, -52, 0, 0, -52, 10);
  glow.addColorStop(0, 'rgba(255,230,170,0.8)');
  glow.addColorStop(1, 'rgba(255,210,120,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -52, 10, 0, Math.PI * 2);
  ctx.fill();
  ellipse(ctx, 0, -52, 3.2, 3.2, '#ffd98a');
  ctx.strokeStyle = '#f2a541';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 4.2, -52 + Math.sin(a) * 4.2);
    ctx.lineTo(Math.cos(a) * 6, -52 + Math.sin(a) * 6);
    ctx.stroke();
  }
  // Dawn mace.
  limb(ctx, 10, -24, 15, -42, 2.8, '#8a6238');
  ellipse(ctx, 15.5, -45, 4.6, 4.6, pal.accent);
  ellipse(ctx, 15.5, -45, 2, 2, '#ffe3ae');
  limb(ctx, 5, -34, 10.5, -27, 4.4, pal.cloakDark);
}

function drawBrute(ctx, pal, tone) {
  // Broader than everyone: fur mantle over a barrel chest.
  shape(ctx, pal.cloakDark, (c) => {
    c.moveTo(-14, -2);
    c.quadraticCurveTo(-17, -28, -11, -40);
    c.lineTo(11, -40);
    c.quadraticCurveTo(17, -28, 14, -2);
    c.quadraticCurveTo(0, 2, -14, -2);
  });
  shape(ctx, '#5a4a5e', (c) => {
    c.moveTo(-13, -34);
    c.quadraticCurveTo(-14, -44, -6, -46);
    c.lineTo(6, -46);
    c.quadraticCurveTo(14, -44, 13, -34);
    c.quadraticCurveTo(7, -38, 0, -36);
    c.quadraticCurveTo(-7, -38, -13, -34);
  });
  ctx.fillStyle = pal.leather;
  ctx.fillRect(-9, -22, 18, 4);
  ellipse(ctx, -6, -1.5, 5, 2.6, pal.leather);
  ellipse(ctx, 6, -1.5, 5, 2.6, pal.leather);
  ellipse(ctx, 0, -46, 7.6, 8, tone.skin);
  ctx.fillStyle = '#241d2e';
  ctx.beginPath();
  ctx.arc(2.4, -46, 1.1, 0, Math.PI * 2);
  ctx.arc(5.8, -46, 1.1, 0, Math.PI * 2);
  ctx.fill();
  // Beard and horned helm.
  shape(ctx, '#4a3428', (c) => {
    c.moveTo(-6, -43);
    c.quadraticCurveTo(0, -34, 6, -43);
    c.quadraticCurveTo(3, -40, 0, -40.5);
    c.quadraticCurveTo(-3, -40, -6, -43);
  });
  shape(ctx, pal.steelDark, (c) => {
    c.moveTo(-8, -48);
    c.quadraticCurveTo(-8, -56, 0, -56.5);
    c.quadraticCurveTo(8, -56, 8, -48);
    c.lineTo(-8, -48);
  });
  shape(ctx, '#e6ddc8', (c) => {
    c.moveTo(-7, -53);
    c.quadraticCurveTo(-15, -56, -16, -64);
    c.quadraticCurveTo(-10, -60, -6, -57);
  });
  shape(ctx, '#e6ddc8', (c) => {
    c.moveTo(7, -53);
    c.quadraticCurveTo(15, -56, 16, -64);
    c.quadraticCurveTo(10, -60, 6, -57);
  });
  // Frost maul resting on one shoulder.
  limb(ctx, 8, -36, 16, -50, 3.2, '#6e4a30');
  ctx.save();
  ctx.translate(17, -53);
  ctx.rotate(0.5);
  shape(ctx, '#a9c8e8', (c) => {
    c.moveTo(-6, -5); c.lineTo(6, -5); c.lineTo(7, 5); c.lineTo(-7, 5);
  });
  ctx.restore();
  limb(ctx, -9, -36, -14, -26, 5.4, pal.cloakDark);
}

function drawSkirmisher(ctx, pal, tone) {
  body(ctx, pal, tone, { robe: true });
  hood(ctx, pal, tone);
  // Face wrap and a trailing scarf.
  ctx.fillStyle = pal.cloakDark;
  ctx.fillRect(-4, -41.5, 11, 4);
  shape(ctx, pal.accent, (c) => {
    c.moveTo(-7, -38);
    c.quadraticCurveTo(-18, -34, -20, -24);
    c.quadraticCurveTo(-12, -28, -7, -31);
  });
  // Twin hooks, one high one low.
  limb(ctx, 6, -34, 13, -40, 4.4, pal.cloakDark);
  ctx.beginPath();
  ctx.arc(16, -43, 5.5, 2.6, 5.6);
  ctx.strokeStyle = '#dfe8f4';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  limb(ctx, -6, -32, -12, -24, 4.4, pal.cloakDark);
  ctx.beginPath();
  ctx.arc(-15, -21, 5, -0.6, 2.2);
  ctx.stroke();
}

function drawHexer(ctx, pal, tone) {
  body(ctx, pal, tone, { robe: true });
  // Antler headdress over grey hair.
  shape(ctx, '#b8b0a4', (c) => {
    c.moveTo(-8.5, -36);
    c.quadraticCurveTo(-9.5, -52, 0, -53);
    c.quadraticCurveTo(9.5, -52, 8.5, -36);
    c.lineTo(5.5, -36);
    c.quadraticCurveTo(6, -47, 0, -47.5);
    c.quadraticCurveTo(-6, -47, -5.5, -36);
  });
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 5, -51);
    ctx.quadraticCurveTo(side * 13, -58, side * 14, -68);
    ctx.moveTo(side * 9.5, -56);
    ctx.quadraticCurveTo(side * 15, -58, side * 17, -63);
    ctx.moveTo(side * 12, -62);
    ctx.quadraticCurveTo(side * 17, -64, side * 18, -68);
    ctx.strokeStyle = '#e6ddc8';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  // Gnarled staff with a rime crystal.
  limb(ctx, 12, -4, 13, -50, 3, '#4c3a34');
  const glow = ctx.createRadialGradient(13, -54, 0, 13, -54, 10);
  glow.addColorStop(0, 'rgba(190,230,255,0.9)');
  glow.addColorStop(1, 'rgba(120,190,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(13, -54, 10, 0, Math.PI * 2);
  ctx.fill();
  shape(ctx, '#bfe6ff', (c) => {
    c.moveTo(13, -60); c.lineTo(16.5, -54); c.lineTo(13, -48); c.lineTo(9.5, -54);
  });
  limb(ctx, 6, -34, 12, -38, 4.4, pal.cloakDark);
}

function drawWarlord(ctx, pal, tone) {
  // Cape first, billowing behind.
  shape(ctx, '#3c2340', (c) => {
    c.moveTo(-6, -44);
    c.quadraticCurveTo(-22, -36, -20, -6);
    c.quadraticCurveTo(-12, -12, -8, -4);
    c.lineTo(-4, -40);
  });
  body(ctx, pal, tone);
  // Crowned horn helm.
  shape(ctx, pal.steelDark, (c) => {
    c.moveTo(-8, -43);
    c.quadraticCurveTo(-8, -54, 0, -54.5);
    c.quadraticCurveTo(8, -54, 8, -43);
    c.lineTo(4.5, -43);
    c.lineTo(4.5, -48);
    c.lineTo(-4.5, -48);
    c.lineTo(-4.5, -43);
  });
  for (const side of [-1, 1]) {
    shape(ctx, '#e6ddc8', (c) => {
      c.moveTo(side * 7, -51);
      c.quadraticCurveTo(side * 16, -54, side * 18, -64);
      c.quadraticCurveTo(side * 11, -59, side * 6.5, -56);
    });
  }
  ellipse(ctx, 0, -52, 2.4, 2.4, '#bfe6ff');
  // Winterfang, the greatsword, point down in both hands.
  limb(ctx, 5, -34, 11, -30, 5, pal.steelDark);
  limb(ctx, -5, -34, 9, -27, 5, pal.steelDark);
  blade(ctx, 11, -30, Math.PI / 2 - 0.12, 27, 4.6, '#dcebf8');
  ctx.fillStyle = '#3c2340';
  ctx.fillRect(6.5, -33.5, 9, 2.6);
  ellipse(ctx, 10.5, -34.5, 2.2, 2.2, '#bfe6ff');
}

// Mounted figures: horse for the Outrider, warg for the Rimeborn.
function drawMounted(ctx, pal, tone, warg) {
  const hide = warg ? '#6a6478' : '#8a5f3f';
  const hideDark = warg ? '#4c4658' : '#6b4630';
  const mane = warg ? '#3c3848' : '#4c3423';
  // Tail.
  ctx.beginPath();
  ctx.moveTo(-20, -26);
  ctx.quadraticCurveTo(-28, -20, -27, -8);
  ctx.strokeStyle = mane;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.stroke();
  // Legs (far pair darker).
  limb(ctx, -14, -16, -16, -2, 4.6, hideDark);
  limb(ctx, 12, -16, 15, -2, 4.6, hideDark);
  limb(ctx, -10, -16, -8, -2, 4.8, hide);
  limb(ctx, 16, -16, 13, -2, 4.8, hide);
  // Barrel body.
  ellipse(ctx, 0, -22, 21, 10.5, hide);
  // Neck and head.
  shape(ctx, hide, (c) => {
    c.moveTo(12, -30);
    c.quadraticCurveTo(22, -38, 27, -36);
    c.lineTo(31, -29);
    c.quadraticCurveTo(26, -25, 20, -26);
    c.quadraticCurveTo(15, -24, 12, -22);
  });
  if (warg) {
    // Ears, snout, fangs, a baleful eye.
    shape(ctx, hideDark, (c) => { c.moveTo(20, -37); c.lineTo(21, -44); c.lineTo(25, -38); });
    shape(ctx, hideDark, (c) => { c.moveTo(25, -37); c.lineTo(27, -43); c.lineTo(29, -37); });
    shape(ctx, '#e8eef8', (c) => { c.moveTo(28, -28); c.lineTo(29.5, -24.5); c.lineTo(31, -28); });
    ellipse(ctx, 25, -33, 1.5, 1.5, '#ffcf5c');
    // Spiked collar.
    ctx.strokeStyle = pal.steelDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(15, -31);
    ctx.lineTo(19, -23);
    ctx.stroke();
  } else {
    shape(ctx, mane, (c) => {
      c.moveTo(12, -31);
      c.quadraticCurveTo(19, -41, 25, -38);
      c.quadraticCurveTo(18, -36, 15, -27);
    });
    shape(ctx, hideDark, (c) => { c.moveTo(21, -37); c.lineTo(22, -43); c.lineTo(25, -37.5); });
    ellipse(ctx, 25, -33.5, 1.4, 1.4, '#241d2e');
    // Bridle.
    ctx.strokeStyle = pal.leather;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(24, -36);
    ctx.lineTo(29, -28);
    ctx.stroke();
  }
  // Saddle blanket in faction colours.
  shape(ctx, pal.cloak, (c) => {
    c.moveTo(-9, -31);
    c.lineTo(7, -31);
    c.lineTo(6, -20);
    c.quadraticCurveTo(-1, -17.5, -8, -20);
  });
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8.4, -21.5);
  ctx.quadraticCurveTo(-1, -19, 6.4, -21.5);
  ctx.stroke();
  // Rider: legs gripping, torso, head, couched lance with pennant.
  limb(ctx, -2, -30, 3, -20, 5, pal.leather);
  shape(ctx, pal.cloak, (c) => {
    c.moveTo(-7, -30);
    c.quadraticCurveTo(-9, -42, -5, -47);
    c.lineTo(5, -47);
    c.quadraticCurveTo(8, -40, 6, -30);
    c.quadraticCurveTo(0, -27.5, -7, -30);
  });
  shape(ctx, pal.steel, (c) => {
    c.moveTo(-5.5, -47);
    c.lineTo(5.5, -47);
    c.lineTo(4.5, -37);
    c.quadraticCurveTo(0, -34.5, -4.5, -37);
  });
  ellipse(ctx, 0, -53, 6.8, 7.2, tone.skin);
  ctx.fillStyle = '#241d2e';
  ctx.beginPath();
  ctx.arc(2.2, -53, 1, 0, Math.PI * 2);
  ctx.arc(5.2, -53, 1, 0, Math.PI * 2);
  ctx.fill();
  if (warg) {
    shape(ctx, pal.cloakDark, (c) => {
      c.moveTo(-7, -54);
      c.quadraticCurveTo(-7, -62, 0, -62.5);
      c.quadraticCurveTo(7, -62, 7, -54);
      c.lineTo(-7, -54);
    });
  } else {
    shape(ctx, pal.steel, (c) => {
      c.moveTo(-7, -53);
      c.quadraticCurveTo(-7, -61.5, 0, -62);
      c.quadraticCurveTo(7, -61.5, 7, -53);
      c.lineTo(3.6, -53);
      c.lineTo(3.6, -57);
      c.lineTo(-3.6, -57);
      c.lineTo(-3.6, -53);
    });
    shape(ctx, pal.accent, (c) => {
      c.moveTo(0, -62);
      c.quadraticCurveTo(-10, -66, -13, -58);
      c.quadraticCurveTo(-6, -59.5, -1, -58);
    });
  }
  // Lance couched, pennant snapping.
  limb(ctx, -4, -40, 30, -46, 2.6, warg ? '#e6ddc8' : '#9a7a52');
  blade(ctx, 30, -46, Math.atan2(-6, 34), 8, 3);
  shape(ctx, pal.accent, (c) => {
    c.moveTo(24, -45.2);
    c.quadraticCurveTo(16, -48, 12, -44);
    c.quadraticCurveTo(18, -42.5, 24, -42.8);
  });
  limb(ctx, 4, -43, 10, -42.4, 4.6, pal.steelDark);
}

const DRAWERS = {
  knight: drawKnight,
  spearwarden: drawSpearwarden,
  longbow: (ctx, pal, tone) => drawLongbow(ctx, pal, tone, false),
  frostarcher: (ctx, pal, tone) => drawLongbow(ctx, pal, tone, true),
  pyromancer: drawPyromancer,
  cleric: drawCleric,
  brute: drawBrute,
  skirmisher: drawSkirmisher,
  hexer: drawHexer,
  warlord: drawWarlord,
  outrider: (ctx, pal, tone) => drawMounted(ctx, pal, tone, false),
  wargrider: (ctx, pal, tone) => drawMounted(ctx, pal, tone, true),
};

// Draw one unit with its feet at (x, y). opts: scale (tile/60), facing,
// bob (idle breathing offset px), lunge (px toward facing), alpha,
// dim (already acted), flash (0..1 white hit-flash), aura (boss ring).
export function drawUnit(ctx, unit, x, y, opts = {}) {
  const scale = opts.scale ?? 1;
  const facing = opts.facing ?? unit.facing ?? 1;
  ctx.save();
  ctx.translate(x, y);
  // Ground shadow stays put while the figure bobs and lunges.
  ctx.beginPath();
  ctx.ellipse(0, 1, 17 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16,20,44,0.35)';
  ctx.fill();
  if (opts.aura) {
    ctx.beginPath();
    ctx.ellipse(0, 1, 26 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(150,210,255,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.translate((opts.lunge ?? 0) * facing, -(opts.bob ?? 0));
  ctx.scale(scale * facing, scale);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  const pal = FACTION[unit.side];
  const tone = skinFor(unit);
  DRAWERS[unit.classId](ctx, pal, tone);
  ctx.restore();

  if (opts.dim) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.ellipse(0, -26 * scale, 20 * scale, 28 * scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24,28,52,0.38)';
    ctx.fill();
    ctx.restore();
  }
  if (opts.flash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, opts.flash) * 0.75;
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.ellipse(0, -28 * scale, 19 * scale, 29 * scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }
}

// A bust portrait for turn-order chips and unit cards, rendered once
// per unit into its own small canvas.
export function makePortrait(unit, size = 96) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const pal = FACTION[unit.side];
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, unit.side === 'player' ? '#274b63' : '#4a2740');
  grad.addColorStop(1, '#141b33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  // Aurora wash behind the sitter.
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = unit.side === 'player' ? '#3fe3c5' : '#c65b8a';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.16, size * 0.55, size * 0.14, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const mounted = unit.classId === 'outrider' || unit.classId === 'wargrider';
  const scale = (size / 60) * (mounted ? 1.05 : 1.35);
  drawUnit(ctx, unit, size * 0.5, size * (mounted ? 1.02 : 1.32),
    { scale, facing: 1 });
  void pal;
  return canvas;
}
