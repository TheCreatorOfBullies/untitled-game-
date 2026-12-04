// СКЕЛЕТ СИЛУЭТА: кости, forward-kinematics, отрисовка капсулами с мышечным
// профилем, шлем, роба и оружие. Локальный кадр: «взгляд вправо» (+x), y вниз.
// Мир: wx = root.x + facing * lx.

export const RIG = [
  { id: 'pelvis', parent: null, at: 0, side: 0, rest: 0, len: 0, w0: 30, w1: 30 },
  { id: 'spine', parent: 'pelvis', at: 0, side: 0, rest: -Math.PI / 2, len: 50, w0: 30, w1: 36 },
  { id: 'chest', parent: 'spine', at: 1, side: 0, rest: 0, len: 40, w0: 36, w1: 44 },
  { id: 'neck', parent: 'chest', at: 1, side: 0, rest: 0.08, len: 13, w0: 15, w1: 14 },
  { id: 'head', parent: 'neck', at: 1, side: 0, rest: 0.04, len: 30, w0: 25, w1: 19 },
  // дальняя рука / нога (рисуются первыми)
  { id: 'upperArmL', parent: 'chest', at: 0.88, side: 7, rest: Math.PI - 0.1, len: 46, w0: 13, w1: 11 },
  { id: 'foreArmL', parent: 'upperArmL', at: 1, side: 0, rest: -0.3, len: 42, w0: 11, w1: 9 },
  { id: 'handL', parent: 'foreArmL', at: 1, side: 0, rest: -0.12, len: 9, w0: 9, w1: 7 },
  { id: 'thighL', parent: 'pelvis', at: 0.15, side: -7, rest: Math.PI / 2 + 0.12, len: 64, w0: 16, w1: 12 },
  { id: 'shinL', parent: 'thighL', at: 1, side: 0, rest: 0.08, len: 60, w0: 12, w1: 9 },
  { id: 'footL', parent: 'shinL', at: 1, side: 0, rest: -Math.PI / 2 + 0.42, len: 20, w0: 9, w1: 7 },
  // ближние
  { id: 'thighR', parent: 'pelvis', at: 0.15, side: 7, rest: Math.PI / 2 - 0.05, len: 64, w0: 17, w1: 13 },
  { id: 'shinR', parent: 'thighR', at: 1, side: 0, rest: -0.04, len: 60, w0: 13, w1: 10 },
  { id: 'footR', parent: 'shinR', at: 1, side: 0, rest: -Math.PI / 2 + 0.42, len: 22, w0: 10, w1: 8 },
  { id: 'upperArmR', parent: 'chest', at: 0.88, side: -7, rest: Math.PI - 0.25, len: 46, w0: 14, w1: 12 },
  { id: 'foreArmR', parent: 'upperArmR', at: 1, side: 0, rest: -0.35, len: 42, w0: 12, w1: 10 },
  { id: 'handR', parent: 'foreArmR', at: 1, side: 0, rest: -0.12, len: 9, w0: 10, w1: 8 },
];

export const BONE_IDS = RIG.map((b) => b.id);

const BY_ID = Object.fromEntries(RIG.map((b) => [b.id, b]));

// Профиль мышц: [позиция пика 0..1, сила] — дельта/бицепс, квадрицепс, икры…
const MUSCLE = {
  upperArmR: [0.38, 0.55], upperArmL: [0.38, 0.48],
  foreArmR: [0.35, 0.42], foreArmL: [0.35, 0.38],
  thighR: [0.4, 0.55], thighL: [0.4, 0.5],
  shinR: [0.3, 0.5], shinL: [0.3, 0.45],
  chest: [0.45, 0.35],
};

/** FK в локальные координаты. pose: {boneId: дельта от rest}. */
export function fk(pose) {
  const out = {};
  for (const b of RIG) {
    if (!b.parent) {
      out[b.id] = { x: 0, y: 0, a: 0, sx: 0, sy: 0, ex: 0, ey: 0, len: 0 };
      continue;
    }
    const p = out[b.parent];
    const ca = Math.cos(p.a); const sa = Math.sin(p.a);
    const ax = p.sx + ca * p.len * b.at - sa * b.side;
    const ay = p.sy + sa * p.len * b.at + ca * b.side;
    const a = p.a + b.rest + (pose[b.id] || 0);
    out[b.id] = {
      x: ax, y: ay, a, len: b.len,
      sx: ax, sy: ay,
      ex: ax + Math.cos(a) * b.len, ey: ay + Math.sin(a) * b.len,
    };
  }
  return out;
}

/** Локальные суставы → мировые (зеркало по facing). */
export function toWorld(local, rootX, rootY, facing) {
  const w = {};
  for (const k in local) {
    const l = local[k];
    w[k] = {
      x: rootX + facing * l.x, y: rootY + l.y, a: l.a,
      sx: rootX + facing * l.sx, sy: rootY + l.sy,
      ex: rootX + facing * l.ex, ey: rootY + l.ey,
    };
  }
  return w;
}

/**
 * Капсула с мышечным профилем: радиус вдоль кости растёт «горбом» в точке
 * пика. flex — общее напряжение (0..1+), усиливает горб.
 */
function musclePath(ctx, x1, y1, x2, y2, r1, r2, peak = 0.4, bulge = 0) {
  const dx = x2 - x1; const dy = y2 - y1;
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L; const uy = dy / L;
  const nx = -uy; const ny = ux;
  const N = 14;
  const left = []; const right = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const base = r1 + (r2 - r1) * t;
    // горб: сглаженный колокол вокруг peak
    const d = (t - peak) / 0.3;
    const bell = Math.exp(-d * d);
    const r = base * (1 + bulge * bell);
    const px = x1 + ux * L * t;
    const py = y1 + uy * L * t;
    left.push([px + nx * r, py + ny * r]);
    right.push([px - nx * r, py - ny * r]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i <= N; i++) ctx.lineTo(left[i][0], left[i][1]);
  for (let i = N; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath();
}

/** Простой капсула (для мелких деталей). */
function capsule(ctx, x1, y1, x2, y2, r1, r2) {
  const dx = x2 - x1; const dy = y2 - y1;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L; const ny = dx / L;
  const phi = Math.atan2(ny, nx);
  ctx.beginPath();
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, r2, phi, phi + Math.PI, false);
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, r1, phi + Math.PI, phi + Math.PI * 2, false);
  ctx.closePath();
}

// ---------- ОРУЖИЕ ----------
/**
 * Рисует оружие в руке. angle — мировой угол. Возвращает вершину клинка.
 * w: объект из weapons.js (len, id, hands, dual).
 */
export function weaponPath(ctx, joints, side, angle, w) {
  const hand = joints[side === 'R' ? 'handR' : 'handL'];
  if (!hand) return null;
  const a = angle;
  const dx = Math.cos(a); const dy = Math.sin(a);
  const px = -dy; const py = dx;
  const bx = hand.ex; const by = hand.ey;
  const id = w.id;
  const L = w.len;

  const blade = (len, width, curve = 0) => {
    // клинок с изгибом и сужением к острию
    const tipX = bx + dx * len + px * curve;
    const tipY = by + dy * len + py * curve;
    ctx.beginPath();
    ctx.moveTo(bx + px * width * 0.55, by + py * width * 0.55);
    ctx.quadraticCurveTo(
      bx + dx * len * 0.55 + px * (width * 0.8 + curve * 0.6),
      by + dy * len * 0.55 + py * (width * 0.8 + curve * 0.6),
      tipX, tipY,
    );
    ctx.quadraticCurveTo(
      bx + dx * len * 0.5 - px * width * 0.45,
      by + dy * len * 0.5 - py * width * 0.45,
      bx - px * width * 0.5, by - py * width * 0.5,
    );
    ctx.closePath();
    ctx.fill();
    return { tipX, tipY };
  };

  const haft = (len, r) => {
    // рукоять/ древко
    ctx.lineCap = 'round';
    ctx.lineWidth = r;
    ctx.beginPath();
    ctx.moveTo(bx - dx * 8, by - dy * 8);
    ctx.lineTo(bx + dx * len, by + dy * len);
    ctx.stroke();
    ctx.lineWidth = 1.2;
  };

  let tip = { tipX: bx + dx * L, tipY: by + dy * L };

  switch (id) {
    case 'sword': {
      // гарда + клинок
      haft(14, 6);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx + px * 10, by + py * 10);
      ctx.lineTo(bx + dx * 13 - px * 10, by + dy * 13 - py * 10);
      ctx.stroke();
      ctx.lineWidth = 1.2;
      tip = blade(L, 9);
      break;
    }
    case 'katana': {
      haft(16, 5.5);
      // тsuba
      ctx.beginPath();
      ctx.ellipse(bx + dx * 16, by + dy * 16, 4.5, 4.5, a, 0, Math.PI * 2);
      ctx.fill();
      tip = blade(L, 6.5, 7);
      break;
    }
    case 'greatsword': {
      haft(22, 7);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(bx + px * 15, by + py * 15);
      ctx.lineTo(bx + dx * 20 - px * 15, by + dy * 20 - py * 15);
      ctx.stroke();
      ctx.lineWidth = 1.2;
      tip = blade(L, 13);
      break;
    }
    case 'axe': {
      haft(L, 7);
      const hx = bx + dx * (L - 8); const hy = by + dy * (L - 8);
      ctx.beginPath();
      ctx.moveTo(hx - px * 4, hy - py * 4);
      ctx.quadraticCurveTo(
        hx + dx * 16 + px * 20, hy + dy * 16 + py * 20,
        hx + dx * 4 + px * 24, hy + dy * 4 + py * 24,
      );
      ctx.quadraticCurveTo(
        hx + dx * 2 - px * 2, hy + dy * 2 - py * 2,
        hx - px * 16, hy - py * 16,
      );
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'mace': {
      haft(L - 14, 7);
      const hx = bx + dx * (L - 10); const hy = by + dy * (L - 10);
      ctx.beginPath();
      ctx.arc(hx, hy, 13, 0, Math.PI * 2);
      ctx.fill();
      // шипы
      for (let i = 0; i < 6; i++) {
        const sa = a + (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(hx + Math.cos(sa) * 10, hy + Math.sin(sa) * 10);
        ctx.lineTo(hx + Math.cos(sa) * 19, hy + Math.sin(sa) * 19);
        ctx.lineTo(hx + Math.cos(sa + 0.35) * 10, hy + Math.sin(sa + 0.35) * 10);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'staff':
    case 'spear': {
      // обе руки на древке: проводим линию через кисти
      const hL = joints.handL;
      if (hL) {
        ctx.lineCap = 'round';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(hL.ex - dx * L * 0.35, hL.ey - dy * L * 0.35);
        ctx.lineTo(bx + dx * L * 0.75, by + dy * L * 0.75);
        ctx.stroke();
        ctx.lineWidth = 1.2;
      } else haft(L, 7);
      if (id === 'spear') {
        const tipX = bx + dx * L; const tipY = by + dy * L;
        ctx.beginPath();
        ctx.moveTo(bx + dx * (L - 26) + px * 8, by + dy * (L - 26) + py * 8);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(bx + dx * (L - 26) - px * 8, by + dy * (L - 26) - py * 8);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'daggers': {
      haft(10, 5);
      tip = blade(Math.min(L, 40), 7, 3);
      break;
    }
    case 'fists':
    default: {
      // обмотанный кулак
      ctx.beginPath();
      ctx.ellipse(bx + dx * 5, by + dy * 5, 8, 6.5, a, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  return { tipX: tip.tipX, tipY: tip.tipY, hx: bx, hy: by };
}

/** Нож (совместимость). */
export function knifePath(ctx, joints, side, angle) {
  return weaponPath(ctx, joints, side, angle, { id: 'daggers', len: 38 });
}

// ---------- ШЛЕМ ----------
function drawHelmet(ctx, j) {
  const h = j.head;
  if (!h) return;
  const dx = Math.cos(h.a); const dy = Math.sin(h.a);
  const nx = -dy; const ny = dx;
  const cx = h.sx + dx * 18; const cy = h.sy + dy * 18; // центр черепа
  // купол шлема с затылком
  ctx.beginPath();
  ctx.moveTo(cx - dx * 12 + nx * 13, cy - dy * 12 + ny * 13);
  ctx.quadraticCurveTo(
    cx + nx * 20 - dx * 4, cy + ny * 20 - dy * 4,
    cx + dx * 20 + nx * 12, cy + dy * 20 + ny * 12,
  );
  // навершие + спуск к лицу
  ctx.quadraticCurveTo(
    cx + dx * 30 + nx * 4, cy + dy * 30 + ny * 4,
    cx + dx * 26 - nx * 10, cy + dy * 26 - ny * 10,
  );
  // козырько-выступ над лицом
  ctx.lineTo(cx + dx * 34 - nx * 7, cy + dy * 34 - ny * 7);
  ctx.lineTo(cx + dx * 30 - nx * 13, cy + dy * 30 - ny * 13);
  // закрытое лицо (маска) вниз к подбородку
  ctx.quadraticCurveTo(
    cx + dx * 16 - nx * 16, cy + dy * 16 - ny * 16,
    cx + dx * 2 - nx * 14, cy + dy * 2 - ny * 14,
  );
  // назатыльник
  ctx.quadraticCurveTo(
    cx - dx * 16 - nx * 15, cy - dy * 16 - ny * 15,
    cx - dx * 22 - nx * 6, cy - dy * 22 - ny * 6,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // гребень/шишак
  ctx.beginPath();
  ctx.moveTo(cx + dx * 6, cy + dy * 6 - 0);
  ctx.quadraticCurveTo(
    cx - dx * 2 + nx * 2, cy - dy * 2 + ny * 2,
    cx - dx * 18, cy - dy * 18,
  );
  ctx.quadraticCurveTo(
    cx - dx * 6 - nx * 16, cy - dy * 6 - ny * 16,
    cx + dx * 10 - nx * 14, cy + dy * 10 - ny * 14,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

// ---------- РОБА ----------
/**
 * Полы робы от бёдер вниз. sway — сдув ветром/инерцией (px), phase — фаза шага.
 * Рисуется ДО ног (задний план) и ПОСле них (передняя пола) — см. drawFighter.
 */
function robePanel(ctx, hipA, hipB, len, sway, flip, phase, rim) {
  const dx = hipB.x - hipA.x; const dy = hipB.y - hipA.y;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L; const ny = dx / L;
  const wave = Math.sin(phase) * 6 + sway * 0.14;
  const x1 = hipA.x + nx * 3; const y1 = hipA.y + ny * 3;
  const x2 = hipB.x + nx * 3; const y2 = hipB.y + ny * 3;
  const bx1 = x1 + (flip ? -1 : 1) * nx * 0 + sway * 0.6 + wave;
  const by1 = y1 + len;
  const bx2 = x2 + (flip ? -1 : 1) * nx * 0 + sway * 1.15 - wave;
  const by2 = y2 + len * 0.96;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(
    x1 + sway * 0.35, y1 + len * 0.55,
    bx1, by1,
  );
  ctx.lineTo(bx2, by2);
  ctx.quadraticCurveTo(
    x2 + sway * 0.6, y2 + len * 0.5,
    x2, y2,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** Роба целиком: задняя пола + передняя (вызывается до/после ног). */
export function drawRobe(ctx, joints, opts = {}, half = 'back') {
  const j = joints;
  if (!j.thighR || !j.thighL) return;
  const sway = opts.sway || 0;
  const phase = opts.phase || 0;
  const rim = opts.rim || 'rgba(230,219,196,0.14)';
  const hipR = { x: j.thighR.sx, y: j.thighR.sy - 4 };
  const hipL = { x: j.thighL.sx, y: j.thighL.sy - 4 };
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.2;
  if (half === 'back') {
    // задняя пола — широкая, уходит за ноги
    robePanel(ctx, hipL, hipR, (opts.robeLen || 150) + 14, sway * 1.2 + 6, false, phase + 1.6, rim);
  } else {
    // передние полы — две, между ними видно ноги в движении
    const mid = { x: (hipR.x + hipL.x) / 2, y: (hipR.y + hipL.y) / 2 };
    robePanel(ctx, hipR, mid, opts.robeLen || 150, sway + 4, true, phase, rim);
    robePanel(ctx, mid, hipL, (opts.robeLen || 150) - 6, sway - 4, true, phase + 2.4, rim);
  }
}

const ORDER = [
  'upperArmL', 'foreArmL', 'handL', 'thighL', 'shinL', 'footL',
  'thighR', 'shinR', 'footR',
  'spine', 'chest', 'pelvis', 'neck', 'head',
  'upperArmR', 'foreArmR', 'handR',
];

/**
 * Нарисовать силуэт. joints — мировые.
 * opts: {fill, rim, angleR, angleL, weapon, flex, twoHanded, helmet, robe:{...}}
 */
export function drawFighter(ctx, joints, opts = {}) {
  const fill = opts.fill || '#060606';
  const rim = opts.rim || 'rgba(230,219,196,0.14)';
  const flex = opts.flex || 0;
  const weapon = opts.weapon;
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';

  const cap = (id) => {
    const b = BY_ID[id];
    const j = joints[id];
    if (!b || !j) return;
    const mus = MUSCLE[id];
    if (mus) {
      const [peak, str] = mus;
      musclePath(ctx, j.sx, j.sy, j.ex, j.ey, b.w0 / 2, b.w1 / 2, peak, str * (0.5 + flex));
      ctx.fill();
      ctx.stroke();
    } else {
      capsule(ctx, j.sx, j.sy, j.ex, j.ey, b.w0 / 2, b.w1 / 2);
      ctx.fill();
      ctx.stroke();
    }
  };

  for (const id of ORDER) cap(id);

  // голова: капсула + челюсть (под шлемом — только нижняя часть лица)
  const h = joints.head;
  if (h) {
    const hx = h.ex - Math.cos(h.a) * 8;
    const hy = h.ey - Math.sin(h.a) * 8;
    if (!opts.helmet) {
      capsule(ctx, h.sx, h.sy, hx, hy, 13, 12);
      ctx.fill(); ctx.stroke();
      const dx = Math.cos(h.a); const dy = Math.sin(h.a);
      ctx.beginPath();
      ctx.ellipse(hx + dx * 6, hy + dy * 6 + 3, 8.5, 6.5, h.a + 0.2, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else {
      // под шлемом — только скула/подбородок
      capsule(ctx, h.sx + Math.cos(h.a) * 6, h.sy + Math.sin(h.a) * 6, hx + Math.cos(h.a) * 10, hy + Math.sin(h.a) * 10, 11, 10);
      ctx.fill(); ctx.stroke();
      drawHelmet(ctx, joints);
    }
  }

  // оружие в ближней руке (+ дальней, если двойное)
  if (weapon && weapon.id !== 'fists') {
    weaponPath(ctx, joints, 'R', opts.angleR, weapon);
    ctx.stroke();
    if (weapon.dual || (opts.twoFree && !opts.twoHanded)) {
      weaponPath(ctx, joints, 'L', opts.angleL, weapon);
      ctx.stroke();
    }
  } else if (weapon && weapon.id === 'fists') {
    // обмотки на кулаках
    for (const side of ['R', 'L']) {
      const hand = joints[side === 'R' ? 'handR' : 'handL'];
      if (!hand) continue;
      ctx.beginPath();
      ctx.ellipse(hand.ex, hand.ey, 8, 6.5, hand.a, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
  } else if (opts.knives !== false && !weapon) {
    // совместимость: ножи по умолчанию
    weaponPath(ctx, joints, 'R', opts.angleR, { id: 'daggers', len: 38 });
    ctx.stroke();
    weaponPath(ctx, joints, 'L', opts.angleL, { id: 'daggers', len: 38 });
    ctx.stroke();
  }
  ctx.restore();
}

/** Отрезок кости для коллизий. */
export function boneSeg(joints, id) {
  const j = joints[id];
  return j ? [j.sx, j.sy, j.ex, j.ey] : null;
}
