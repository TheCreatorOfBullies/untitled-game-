// ПОЗЫ И АНИМАЦИИ. Дельты от rest-углов рига (см. rig.js), локальный кадр.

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

export const ATTACK_POSES = {
  light1: [{ t: 0, p: IDLE }, { t: 0.4, p: L1_W }, { t: 0.62, p: L1_S }, { t: 1, p: IDLE }],
  light2: [{ t: 0, p: IDLE }, { t: 0.38, p: L2_W }, { t: 0.6, p: L2_S }, { t: 1, p: IDLE }],
  light3: [{ t: 0, p: IDLE }, { t: 0.35, p: L3_W }, { t: 0.58, p: L3_S }, { t: 1, p: IDLE }],
  heavy: [{ t: 0, p: IDLE }, { t: 0.45, p: HV_W }, { t: 0.65, p: HV_S }, { t: 1, p: IDLE }],
  special: [{ t: 0, p: IDLE }, { t: 0.25, p: SP_W }, { t: 0.5, p: L3_S }, { t: 0.75, p: SP_W }, { t: 1, p: IDLE }],
  air: [{ t: 0, p: IDLE }, { t: 0.3, p: AIR_S }, { t: 1, p: AIR_S }],
};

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
    // «крутим ножи»: замах и вращение клинка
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
