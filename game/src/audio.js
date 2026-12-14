// Aurora Banner — synthesized sound: no audio files, just oscillators
// and filtered noise shaped into steel, bowstrings, fire and chimes.
// The context wakes on the first input, as browsers require.

let ctx = null;
let master = null;
let muted = false;

export function wakeAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}
export function isMuted() {
  return muted;
}

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.2, from = 1200, to = 300, delay = 0, q = 0.8 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.09, { type: 'triangle', gain: 0.12 }); },
  move() { noise(0.16, { gain: 0.07, from: 700, to: 240 }); },
  step() { noise(0.07, { gain: 0.045, from: 500, to: 180 }); },
  confirm() {
    tone(523, 0.1, { type: 'triangle', gain: 0.14 });
    tone(784, 0.14, { type: 'triangle', gain: 0.14, delay: 0.07 });
  },
  cancel() { tone(330, 0.12, { type: 'triangle', gain: 0.1, slideTo: 220 }); },
  sword() {
    noise(0.18, { gain: 0.2, from: 3400, to: 900, q: 2.2 });
    tone(190, 0.16, { type: 'square', gain: 0.06, slideTo: 90 });
  },
  crit() {
    noise(0.26, { gain: 0.26, from: 4200, to: 700, q: 2.6 });
    tone(880, 0.22, { type: 'triangle', gain: 0.16, slideTo: 1320 });
    tone(140, 0.24, { type: 'square', gain: 0.09, slideTo: 70 });
  },
  bow() {
    noise(0.14, { gain: 0.13, from: 1800, to: 500, q: 3 });
    tone(240, 0.1, { type: 'triangle', gain: 0.08, slideTo: 480 });
  },
  fire() {
    noise(0.5, { gain: 0.22, from: 500, to: 1600, q: 0.6 });
    tone(110, 0.45, { type: 'sawtooth', gain: 0.05, slideTo: 220 });
  },
  ice() {
    noise(0.4, { gain: 0.16, from: 3200, to: 5200, q: 4 });
    tone(1560, 0.34, { type: 'sine', gain: 0.1, slideTo: 2340 });
  },
  heal() {
    tone(659, 0.3, { type: 'sine', gain: 0.13 });
    tone(880, 0.36, { type: 'sine', gain: 0.13, delay: 0.1 });
    tone(1318, 0.42, { type: 'sine', gain: 0.1, delay: 0.2 });
  },
  hurt() { tone(160, 0.16, { type: 'square', gain: 0.09, slideTo: 95 }); },
  miss() { noise(0.16, { gain: 0.09, from: 2400, to: 700, q: 2 }); },
  death() {
    tone(220, 0.55, { type: 'triangle', gain: 0.16, slideTo: 55 });
    noise(0.4, { gain: 0.1, from: 600, to: 120 });
  },
  banner() {
    tone(392, 0.34, { type: 'triangle', gain: 0.14 });
    tone(523, 0.4, { type: 'triangle', gain: 0.14, delay: 0.12 });
  },
  victory() {
    [523, 659, 784, 1046].forEach((f, i) =>
      tone(f, 0.5, { type: 'triangle', gain: 0.16, delay: i * 0.16 }));
    tone(1318, 0.9, { type: 'triangle', gain: 0.14, delay: 0.68 });
  },
  defeat() {
    [392, 330, 262, 196].forEach((f, i) =>
      tone(f, 0.55, { type: 'triangle', gain: 0.15, delay: i * 0.22 }));
  },
};
