// ПОЗЫ И АНИМАЦИИ. Дельты от rest-углов рига (см. rig.js), локальный кадр.
// Наборы атак сгруппированы по классу оружия: blade | power | pole | fist.

const TAU = Math.PI * 2;

export const IDLE = {
  spine: -0.05, chest: 0.03, neck: 0.1, head: 0.02,
  upperArmR: -0.18, foreArmR: -0.28, handR: -0.1,
  upperArmL: -0.1, foreArmL: -0.22,
  thighR: -0.03, shinR: 0.05, thighL: 0.06, shinL: -0.03,
  footR: 0, footL: 0.04,
};

export const GUARD = {
  spine: 0.1, chest: -0.06, neck: -0.06, head: -0.05,
  upperArmR: -1.45, foreArmR: -1.35, handR: 0.3,
  upperArmL: -1.2, foreArmL: -1.5,
  thighR: 0.1, shinR: 0.2, thighL: -0.1, shinL: 0.15,
  footR: -0.05, footL: 0.1,
};

// Присед: центр тяжести вниз, колени глубоко, корпус сжат.
export const CROUCH = {
  spine: 0.34, chest: -0.1, neck: -0.28, head: -0.12,
  upperArmR: -0.7, foreArmR: -1.1, handR: 0.15,
  upperArmL: -0.55, foreArmL: -1.2,
  thighR: 1.05, shinR: -1.6, thighL: 0.95, shinL: -1.5,
  footR: 0.5, footL: 0.45,
};

export const HIT_HEAD = {
  spine: 0.4, chest: 0.2, neck: -0.5, head: -0.35,
  upperArmR: 0.7, foreArmR: -0.5, upperArmL: 0.55, foreArmL: -0.4,
  thighR: -0.15, shinR: 0.3, thighL: 0.2, shinL: -0.1,
};

export const HIT_BODY = {
  spine: 0.5, chest: 0.3, neck: -0.2, head: -0.15,
  upperArmR: 0.5, foreArmR: -0.8, upperArmL: 0.4, foreArmL: -0.7,
  thighR: 0.25, shinR: 0.4, thighL: -0.2, shinL: 0.3,
  footR: -0.1, footL: 0.15,
};

// ---- позы перекатов (тело собирается в комок) ----
export const ROLL_TUCK = {
  spine: 0.85, chest: 0.4, neck: -0.7, head: -0.4,
  upperArmR: -2.2, foreArmR: -1.9, handR: 0.3,
  upperArmL: -2.0, foreArmL: -1.9,
  thighR: 1.5, shinR: -2.1, thighL: 1.4, shinL: -2.0,
  footR: 0.7, footL: 0.65,
};

export const DASH_POSE = {
  spine: -0.45, chest: 0.15, neck: 0.3, head: 0.12,
  upperArmR: 0.9, foreArmR: -0.7, handR: -0.2,
  upperArmL: -1.1, foreArmL: -1.0,
  thighR: -0.75, shinR: 0.5, thighL: 0.7, shinL: -0.35,
  footR: -0.25, footL: 0.3,
};

// ---- ключевые кадры атак [t, pose] ----
const L1_W = {
  spine: 0.15, chest: -0.2, neck: -0.05,
  upperArmR: 0.75, foreArmR: -0.9, handR: 0.4,
  upperArmL: -0.3, foreArmL: -0.5,
  thighR: 0.1, shinR: 0.1, thighL: -0.05,
};
const L1_S = {
  spine: -0.18, chest: 0.28, neck: 0.1,
  upperArmR: -1.55, foreArmR: -0.15, handR: -0.3,
  upperArmL: 0.2, foreArmL: -0.6,
  thighR: -0.2, shinR: 0.15, thighL: 0.15, shinL: -0.1,
};
const L2_W = {
  spine: -0.1, chest: 0.25, neck: 0.05,
  upperArmR: -1.7, foreArmR: -0.4, handR: -0.5,
  upperArmL: 0.5, foreArmL: -0.9,
  thighR: -0.1, thighL: 0.1,
};
const L2_S = {
  spine: 0.1, chest: -0.25, neck: 0,
  upperArmR: 0.6, foreArmR: -1.2, handR: 0.5,
  upperArmL: -1.5, foreArmL: -0.3,
  thighR: 0.15, shinR: 0.1, thighL: -0.1,
};
const L3_W = {
  spine: 0.25, chest: -0.3, neck: -0.1,
  upperArmR: 1.1, foreArmR: -0.6, upperArmL: -1.8, foreArmL: -0.3,
  thighR: 0.2, shinR: 0.2, thighL: -0.15,
};
const L3_S = {
  spine: -0.25, chest: 0.3, neck: 0.15,
  upperArmR: -1.65, foreArmR: -0.1, handR: -0.4,
  upperArmL: -1.5, foreArmL: -0.2,
  thighR: -0.25, shinR: 0.25, thighL: 0.2, shinL: -0.15,
};
const HV_W = {
  spine: 0.3, chest: -0.2, neck: -0.3, head: -0.2,
  upperArmR: -2.7, foreArmR: -0.5, handR: 0.2,
  upperArmL: -2.4, foreArmL: -0.6,
  thighR: 0.2, shinR: 0.25, thighL: -0.1,
};
const HV_S = {
  spine: -0.4, chest: 0.35, neck: 0.3, head: 0.2,
  upperArmR: -0.4, foreArmR: -0.2, handR: -0.2,
  upperArmL: -0.5, foreArmL: -0.3,
  thighR: -0.3, shinR: 0.3, thighL: 0.25, shinL: -0.2,
};
const SP_W = {
  spine: 0.1, chest: -0.15,
  upperArmR: -1.6, foreArmR: -0.1, handR: -0.3,
  upperArmL: 1.55, foreArmL: -0.1,
  thighR: 0.1, thighL: -0.1,
};
const AIR_S = {
  spine: -0.3, chest: 0.2, neck: 0.2,
  upperArmR: -2.2, foreArmR: -0.4, handR: 0.3,
  upperArmL: -0.6, foreArmL: -1.2,
  thighR: 0.7, shinR: -0.9, thighL: -0.5, shinL: 1.1,
};

// КЛАСС BLADE — меч/катана: режущие горизонтали.
const BLADE = {
  light1: [{ t: 0, p: IDLE }, { t: 0.4, p: L1_W }, { t: 0.62, p: L1_S }, { t: 1, p: IDLE }],
  light2: [{ t: 0, p: IDLE }, { t: 0.38, p: L2_W }, { t: 0.6, p: L2_S }, { t: 1, p: IDLE }],
  light3: [{ t: 0, p: IDLE }, { t: 0.35, p: L3_W }, { t: 0.58, p: L3_S }, { t: 1, p: IDLE }],
  heavy: [{ t: 0, p: IDLE }, { t: 0.45, p: HV_W }, { t: 0.65, p: HV_S }, { t: 1, p: IDLE }],
  special: [{ t: 0, p: IDLE }, { t: 0.25, p: SP_W }, { t: 0.5, p: L3_S }, { t: 0.75, p: SP_W }, { t: 1, p: IDLE }],
  air: [{ t: 0, p: IDLE }, { t: 0.3, p: AIR_S }, { t: 1, p: AIR_S }],
  rush: [{ t: 0, p: IDLE }, { t: 0.35, p: L1_W }, { t: 0.6, p: L1_S }, { t: 1, p: IDLE }],
};

// КЛАСС POWER — секира/булава/двуручник: рубящие сверху вниз.
const PW_W = {
  spine: 0.45, chest: -0.3, neck: -0.35, head: -0.25,
  upperArmR: -3.0, foreArmR: -0.35, handR: 0.2,
  upperArmL: -2.7, foreArmL: -0.5,
  thighR: 0.25, shinR: 0.3, thighL: -0.15, shinL: 0.1,
};
const PW_S = {
  spine: -0.5, chest: 0.4, neck: 0.35, head: 0.25,
  upperArmR: 0.55, foreArmR: -0.25, handR: -0.25,
  upperArmL: 0.3, foreArmL: -0.4,
  thighR: -0.35, shinR: 0.35, thighL: 0.3, shinL: -0.25,
  footR: -0.15, footL: 0.2,
};
const PW_SIDE = {
  spine: -0.15, chest: 0.3, neck: 0.1,
  upperArmR: -1.9, foreArmR: -0.3, handR: -0.4,
  upperArmL: 0.9, foreArmL: -1.1,
  thighR: -0.15, shinR: 0.15, thighL: 0.2, shinL: -0.1,
};
const POWER = {
  light1: [{ t: 0, p: IDLE }, { t: 0.42, p: PW_W }, { t: 0.66, p: PW_S }, { t: 1, p: IDLE }],
  light2: [{ t: 0, p: IDLE }, { t: 0.4, p: PW_SIDE }, { t: 0.64, p: L3_S }, { t: 1, p: IDLE }],
  light3: [{ t: 0, p: IDLE }, { t: 0.36, p: PW_W }, { t: 0.6, p: PW_S }, { t: 1, p: IDLE }],
  heavy: [{ t: 0, p: IDLE }, { t: 0.5, p: PW_W }, { t: 0.7, p: PW_S }, { t: 1, p: IDLE }],
  special: [{ t: 0, p: IDLE }, { t: 0.3, p: PW_SIDE }, { t: 0.55, p: PW_S }, { t: 0.8, p: PW_SIDE }, { t: 1, p: IDLE }],
  air: [{ t: 0, p: IDLE }, { t: 0.35, p: PW_S }, { t: 1, p: PW_S }],
  rush: [{ t: 0, p: IDLE }, { t: 0.4, p: PW_W }, { t: 0.68, p: PW_S }, { t: 1, p: IDLE }],
};

// КЛАСС POLE — посох/копьё: выпады и тычки двумя руками.
const PL_W = {
  spine: 0.3, chest: -0.15, neck: -0.1, head: -0.05,
  upperArmR: -0.6, foreArmR: -1.7, handR: 0.4,
  upperArmL: -1.5, foreArmL: -1.6, handL: 0.2,
  thighR: 0.35, shinR: 0.4, thighL: -0.2, shinL: 0.25,
};
const PL_S = {
  spine: -0.35, chest: 0.3, neck: 0.2, head: 0.1,
  upperArmR: -1.9, foreArmR: -0.15, handR: -0.3,
  upperArmL: -2.1, foreArmL: -0.1, handL: -0.2,
  thighR: -0.4, shinR: 0.25, thighL: 0.45, shinL: -0.3,
  footR: -0.2, footL: 0.3,
};
const PL_UP = {
  spine: 0.4, chest: -0.25, neck: -0.2,
  upperArmR: -2.6, foreArmR: -0.7, upperArmL: -2.4, foreArmL: -0.8,
  thighR: 0.2, shinR: 0.3, thighL: -0.15,
};
const POLE = {
  light1: [{ t: 0, p: IDLE }, { t: 0.4, p: PL_W }, { t: 0.6, p: PL_S }, { t: 1, p: IDLE }],
  light2: [{ t: 0, p: IDLE }, { t: 0.36, p: PL_S }, { t: 0.58, p: PL_W }, { t: 1, p: IDLE }],
  light3: [{ t: 0, p: IDLE }, { t: 0.4, p: PL_UP }, { t: 0.64, p: PW_S }, { t: 1, p: IDLE }],
  heavy: [{ t: 0, p: IDLE }, { t: 0.46, p: PL_UP }, { t: 0.68, p: PL_S }, { t: 1, p: IDLE }],
  special: [{ t: 0, p: IDLE }, { t: 0.25, p: SP_W }, { t: 0.5, p: PL_S }, { t: 0.75, p: SP_W }, { t: 1, p: IDLE }],
  air: [{ t: 0, p: IDLE }, { t: 0.3, p: AIR_S }, { t: 1, p: AIR_S }],
  rush: [{ t: 0, p: IDLE }, { t: 0.4, p: PL_S }, { t: 0.66, p: PL_W }, { t: 1, p: IDLE }],
};

// КЛАСС FIST — кулаки/кинжалы: быстрые прямые и рваные серии.
const FST_J = {
  spine: 0.2, chest: -0.22, neck: 0,
  upperArmR: -0.9, foreArmR: -1.6, handR: 0.2,
  upperArmL: 0.4, foreArmL: -0.7,
  thighR: 0.15, shinR: 0.15, thighL: -0.1, shinL: 0.1,
};
const FST_P = {
  spine: -0.25, chest: 0.3, neck: 0.1,
  upperArmR: -1.85, foreArmR: -0.1, handR: -0.15,
  upperArmL: 0.5, foreArmL: -1.3,
  thighR: -0.2, shinR: 0.2, thighL: 0.2, shinL: -0.15,
};
const FST_UP = {
  spine: 0.3, chest: -0.3, neck: -0.2, head: -0.15,
  upperArmR: -2.5, foreArmR: -1.2, upperArmL: 0.6, foreArmL: -1.4,
  thighR: 0.2, shinR: 0.3, thighL: -0.15,
};
const FIST = {
  light1: [{ t: 0, p: IDLE }, { t: 0.35, p: FST_J }, { t: 0.55, p: FST_P }, { t: 1, p: IDLE }],
  light2: [{ t: 0, p: IDLE }, { t: 0.33, p: FST_P }, { t: 0.54, p: FST_J }, { t: 1, p: IDLE }],
  light3: [{ t: 0, p: IDLE }, { t: 0.36, p: FST_UP }, { t: 0.58, p: FST_P }, { t: 1, p: IDLE }],
  heavy: [{ t: 0, p: IDLE }, { t: 0.45, p: FST_UP }, { t: 0.66, p: FST_P }, { t: 1, p: IDLE }],
  special: [{ t: 0, p: IDLE }, { t: 0.22, p: SP_W }, { t: 0.48, p: FST_J }, { t: 0.74, p: FST_P }, { t: 1, p: IDLE }],
  air: [{ t: 0, p: IDLE }, { t: 0.3, p: AIR_S }, { t: 1, p: AIR_S }],
  rush: [{ t: 0, p: IDLE }, { t: 0.35, p: FST_J }, { t: 0.6, p: FST_P }, { t: 1, p: IDLE }],
};

export const WEAPON_POSES = { blade: BLADE, power: POWER, pole: POLE, fist: FIST };

// Совместимость со старым кодом.
export const ATTACK_POSES = BLADE;

const ease = (t) => t * t * (3 - 2 * t);

export function lerpPose(a, b, t) {
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) out[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * t;
  return out;
}

export function sampleKeys(keys, t01) {
  const t = Math.min(1, Math.max(0, t01));
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]; const b = keys[i + 1];
    if (t >= a.t && t <= b.t) {
      const u = ease((t - a.t) / Math.max(1e-5, b.t - a.t));
      return lerpPose(a.p, b.p, u);
    }
  }
  return keys[keys.length - 1].p;
}

/** Процедурная ходьба: спокойный шаг, меньше наклон корпуса. */
export function walkPose(phase) {
  const s = Math.sin(phase);
  const s2 = Math.sin(phase + Math.PI);
  const knee = (ph) => Math.max(0, Math.sin(ph + 1.0)) * 0.75;
  return {
    spine: -0.08, chest: 0.04, neck: 0.08, head: 0.03,
    thighR: s * 0.5, shinR: knee(phase) - 0.02, footR: -s * 0.15,
    thighL: s2 * 0.5, shinL: knee(phase + Math.PI) - 0.02, footL: -s2 * 0.15,
    upperArmR: -0.15 + s2 * 0.28, foreArmR: -0.5, handR: -0.1,
    upperArmL: -0.1 + s * 0.28, foreArmL: -0.45,
  };
}

/** Процедурный бег. phase — накопленные радианы. */
export function runPose(phase, lean = 1) {
  const s = Math.sin(phase);
  const s2 = Math.sin(phase + Math.PI);
  const knee = (ph) => Math.max(0, Math.sin(ph + 1.1)) * 1.15;
  return {
    spine: -0.32 * lean, chest: 0.1 * lean, neck: 0.3 * lean, head: 0.08,
    thighR: s * 0.8, shinR: knee(phase) - 0.05, footR: -s * 0.25,
    thighL: s2 * 0.8, shinL: knee(phase + Math.PI) - 0.05, footL: -s2 * 0.25,
    upperArmR: -0.45 + s2 * 0.5, foreArmR: -0.85, handR: -0.2,
    upperArmL: -0.4 + s * 0.5, foreArmL: -0.8,
  };
}

/** Прыжок: tuck (вверх) / extend (перед приземлением). */
export function jumpPose(rise) {
  if (rise) {
    return {
      spine: -0.15, chest: 0.1, neck: 0.15,
      thighR: -0.85, shinR: 1.3, thighL: -0.5, shinL: 1.0, footR: 0.3, footL: 0.2,
      upperArmR: -1.2, foreArmR: -0.7, upperArmL: -0.9, foreArmL: -0.6,
    };
  }
  return {
    spine: 0.1, chest: -0.05, neck: -0.1,
    thighR: 0.35, shinR: 0.3, thighL: -0.55, shinL: 0.7, footR: -0.3, footL: 0.1,
    upperArmR: -0.7, foreArmR: -0.9, upperArmL: -0.5, foreArmL: -0.8,
  };
}

/** Дыхание для idle. */
export function idlePose(t, flourish = 0) {
  const b = Math.sin(t * 1.6);
  const p = {
    ...IDLE,
    spine: IDLE.spine + b * 0.03,
    chest: IDLE.chest + Math.sin(t * 1.6 + 0.6) * 0.03,
    neck: IDLE.neck + Math.sin(t * 1.1) * 0.05,
    head: IDLE.head + Math.sin(t * 0.9 + 1) * 0.06,
    upperArmR: IDLE.upperArmR + Math.sin(t * 1.3) * 0.05,
    upperArmL: IDLE.upperArmL + Math.sin(t * 1.3 + 0.8) * 0.05,
    thighR: IDLE.thighR + b * 0.02,
  };
  if (flourish > 0) {
    // «крутим оружие»: замах и вращение клинка
    const u = ease(Math.min(1, flourish));
    p.upperArmR = lerpNum(IDLE.upperArmR, -1.1, u) + Math.sin(flourish * 12) * 0.15;
    p.foreArmR = lerpNum(IDLE.foreArmR, -1.4, u);
    p.upperArmL = lerpNum(IDLE.upperArmL, 0.5, u);
    p.foreArmL = lerpNum(IDLE.foreArmL, -1.1, u);
    p.chest = IDLE.chest - 0.12 * u;
    p.neck = IDLE.neck + 0.1 * u;
  }
  return p;
}

function lerpNum(a, b, t) { return a + (b - a) * t; }

export { TAU };
