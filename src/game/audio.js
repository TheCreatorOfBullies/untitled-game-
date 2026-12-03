// SFX: процедурный WebAudio — без внешних файлов.

let ctx = null;
let master = null;
let windGain = null;
let enabled = true;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  startWind();
}

export function setSound(on) {
  enabled = on;
  if (master) master.gain.value = on ? 0.9 : 0;
}

function noiseBuf(dur = 0.5) {
  const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function burst({ dur = 0.2, type = 'noise', f0 = 800, f1 = 200, q = 1, gain = 0.5, curve = 'exp' }) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf(Math.max(0.1, dur));
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.Q.value = q;
  flt.frequency.setValueAtTime(f0, t);
  flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(flt).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
}

function tone({ dur = 0.2, f0 = 220, f1 = 60, type = 'sine', gain = 0.4 }) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  slash(kind = 'slash') {
    if (kind === 'whirl') {
      burst({ dur: 0.4, f0: 1200, f1: 300, q: 2, gain: 0.35 });
      burst({ dur: 0.3, f0: 3000, f1: 900, q: 4, gain: 0.2 });
    } else if (kind === 'crush') {
      burst({ dur: 0.28, f0: 700, f1: 140, q: 1.4, gain: 0.5 });
    } else {
      burst({ dur: 0.16, f0: 2600, f1: 700, q: 3, gain: 0.4 });
    }
  },
  flesh() {
    tone({ dur: 0.14, f0: 160, f1: 55, type: 'triangle', gain: 0.65 });
    burst({ dur: 0.12, f0: 500, f1: 120, q: 0.8, gain: 0.45 });
  },
  splat() {
    burst({ dur: 0.2, f0: 900, f1: 180, q: 0.6, gain: 0.4 });
    tone({ dur: 0.1, f0: 90, f1: 45, type: 'sine', gain: 0.3 });
  },
  clang() {
    tone({ dur: 0.35, f0: 1400, f1: 900, type: 'square', gain: 0.12 });
    tone({ dur: 0.3, f0: 2100, f1: 1300, type: 'sine', gain: 0.18 });
    burst({ dur: 0.1, f0: 4000, f1: 2000, q: 5, gain: 0.25 });
  },
  step() { burst({ dur: 0.06, f0: 300, f1: 120, q: 1, gain: 0.12 }); },
  jump() { burst({ dur: 0.18, f0: 500, f1: 1400, q: 1.2, gain: 0.18 }); },
  land() { tone({ dur: 0.1, f0: 110, f1: 50, type: 'triangle', gain: 0.4 }); burst({ dur: 0.1, f0: 400, f1: 100, gain: 0.2 }); },
  ko() {
    tone({ dur: 0.9, f0: 130, f1: 32, type: 'sine', gain: 0.75 });
    burst({ dur: 0.5, f0: 600, f1: 60, q: 0.7, gain: 0.5 });
  },
  ui() { tone({ dur: 0.07, f0: 700, f1: 500, type: 'triangle', gain: 0.2 }); },
  special() {
    burst({ dur: 0.5, f0: 400, f1: 2400, q: 2, gain: 0.3 });
    tone({ dur: 0.4, f0: 300, f1: 900, type: 'sawtooth', gain: 0.1 });
  },
};

function startWind() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf(4);
  src.loop = true;
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.value = 320;
  windGain = ctx.createGain();
  windGain.gain.value = 0.045;
  const lfo = ctx.createOscillator();
  const lfoG = ctx.createGain();
  lfo.frequency.value = 0.12;
  lfoG.gain.value = 0.02;
  lfo.connect(lfoG).connect(windGain.gain);
  src.connect(flt).connect(windGain).connect(master);
  src.start();
  lfo.start();
}

// совместимость: объект world.audio
export const audioBus = {
  slash: (k) => sfx.slash(k),
  flesh: () => sfx.flesh(),
  splat: () => sfx.splat(),
  clang: () => sfx.clang(),
  step: () => sfx.step(),
  jump: () => sfx.jump(),
  land: () => sfx.land(),
  ko: () => sfx.ko(),
  ui: () => sfx.ui(),
  special: () => sfx.special(),
};
