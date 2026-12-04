// SFX: процедурный WebAudio — без внешних файлов.
// Реалистичные плоть/кровь/кости: многослойные шумовые всплески + тона.

let ctx = null;
let master = null;
let windGain = null;
let enabled = true;
let heartT = 0;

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

/** Красивый «мокрый» шум: шум → полосовой с влажным резонансом. */
function wetNoise({ dur = 0.2, f0 = 900, f1 = 200, q = 1.2, gain = 0.5, wob = 0 }) {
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
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  if (wob > 0) {
    // «хлюпанье»: LFO по частоте
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 14 + Math.random() * 10;
    lg.gain.value = wob;
    lfo.connect(lg).connect(flt.frequency);
    lfo.start(t); lfo.stop(t + dur);
  }
  src.connect(flt).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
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
  /** slash — удар; phase 'wind' = свист на замахе. */
  slash(kind = 'slash', phase) {
    if (phase === 'wind') {
      // воздух рассекается: быстрый шум вверх-вниз, тонкий
      burst({ dur: kind === 'crush' ? 0.22 : 0.14, f0: 500, f1: 2400, q: 0.9, gain: 0.16 });
      return;
    }
    if (kind === 'whirl') {
      burst({ dur: 0.4, f0: 1200, f1: 300, q: 2, gain: 0.35 });
      burst({ dur: 0.3, f0: 3000, f1: 900, q: 4, gain: 0.2 });
    } else if (kind === 'crush') {
      burst({ dur: 0.28, f0: 700, f1: 140, q: 1.4, gain: 0.5 });
    } else {
      burst({ dur: 0.16, f0: 2600, f1: 700, q: 3, gain: 0.4 });
    }
  },
  /** Влажный разрез плоти. */
  flesh() {
    // низкий глухой «вход» в тело
    tone({ dur: 0.14, f0: 160, f1: 55, type: 'triangle', gain: 0.65 });
    // мокрая рвущаяся ткань
    wetNoise({ dur: 0.2, f0: 700, f1: 160, q: 1.1, gain: 0.5, wob: 320 });
    burst({ dur: 0.1, f0: 480, f1: 110, q: 0.8, gain: 0.35 });
  },
  /** Хлюпанье разлетающейся крови. */
  splat() {
    wetNoise({ dur: 0.26, f0: 1100, f1: 200, q: 0.7, gain: 0.4, wob: 500 });
    tone({ dur: 0.1, f0: 90, f1: 45, type: 'sine', gain: 0.3 });
  },
  /** Хруст кости. */
  bone() {
    // серия коротких тресков
    for (let i = 0; i < 3; i++) {
      setTimeout(() => burst({
        dur: 0.05, f0: 2200 + Math.random() * 1800, f1: 500, q: 6, gain: 0.34,
      }), i * 28 + Math.random() * 20);
    }
    tone({ dur: 0.12, f0: 240, f1: 70, type: 'square', gain: 0.14 });
  },
  /** Удар в блок: сталь о сталь/кость. */
  clang() {
    tone({ dur: 0.35, f0: 1400, f1: 900, type: 'square', gain: 0.12 });
    tone({ dur: 0.3, f0: 2100, f1: 1300, type: 'sine', gain: 0.18 });
    burst({ dur: 0.1, f0: 4000, f1: 2000, q: 5, gain: 0.25 });
    // глухой толчок через щит/предплечье
    tone({ dur: 0.08, f0: 150, f1: 70, type: 'triangle', gain: 0.3 });
  },
  step() { burst({ dur: 0.06, f0: 300, f1: 120, q: 1, gain: 0.12 }); },
  jump() { burst({ dur: 0.18, f0: 500, f1: 1400, q: 1.2, gain: 0.18 }); },
  land() { tone({ dur: 0.1, f0: 110, f1: 50, type: 'triangle', gain: 0.4 }); burst({ dur: 0.1, f0: 400, f1: 100, gain: 0.2 }); },
  /** Перекат: ткань и тело по земле. */
  roll() {
    burst({ dur: 0.24, f0: 340, f1: 120, q: 0.8, gain: 0.3 });
    wetNoise({ dur: 0.18, f0: 500, f1: 180, q: 0.6, gain: 0.16 });
  },
  /** Падение мёртвого тела. */
  bodyFall() {
    tone({ dur: 0.35, f0: 90, f1: 30, type: 'sine', gain: 0.8 });
    burst({ dur: 0.3, f0: 500, f1: 60, q: 0.6, gain: 0.55 });
    wetNoise({ dur: 0.25, f0: 400, f1: 90, q: 0.7, gain: 0.3, wob: 200 });
    // хруст при ударе корпусом
    setTimeout(() => sfx.bone(), 40);
  },
  ko() {
    tone({ dur: 0.9, f0: 130, f1: 32, type: 'sine', gain: 0.75 });
    burst({ dur: 0.5, f0: 600, f1: 60, q: 0.7, gain: 0.5 });
  },
  ui() { tone({ dur: 0.07, f0: 700, f1: 500, type: 'triangle', gain: 0.2 }); },
  special() {
    burst({ dur: 0.5, f0: 400, f1: 2400, q: 2, gain: 0.3 });
    tone({ dur: 0.4, f0: 300, f1: 900, type: 'sawtooth', gain: 0.1 });
  },
  /** Сердцебиение при критическом HP. */
  heartbeat() {
    const thump = (off, g) => setTimeout(() => tone({
      dur: 0.14, f0: 68, f1: 36, type: 'sine', gain: g,
    }), off);
    thump(0, 0.5);
    thump(180, 0.34);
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

/** Детектор критического HP — вызывается из engine. */
export function lowHpTick(hpFrac) {
  if (!ctx || !enabled) return;
  if (hpFrac > 0.25) { heartT = 0; return; }
  heartT -= 1;
  if (heartT <= 0) {
    heartT = hpFrac < 0.12 ? 55 : 95;
    sfx.heartbeat();
  }
}

// совместимость: объект world.audio
export const audioBus = {
  slash: (k, phase) => sfx.slash(k, phase),
  flesh: () => sfx.flesh(),
  splat: () => sfx.splat(),
  bone: () => sfx.bone(),
  clang: () => sfx.clang(),
  step: () => sfx.step(),
  jump: () => sfx.jump(),
  land: () => sfx.land(),
  roll: () => sfx.roll(),
  bodyFall: () => sfx.bodyFall(),
  ko: () => sfx.ko(),
  ui: () => sfx.ui(),
  special: () => sfx.special(),
  heartbeat: () => sfx.heartbeat(),
};
