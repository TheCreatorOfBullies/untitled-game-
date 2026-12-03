// СКЕЛЕТ СИЛУЭТА: кости, forward-kinematics, отрисовка капсулами.
// Локальные координаты: авторский «взгляд вправо» (+x), y вниз.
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
    // точка крепления в кадре родителя: вдоль кости * at, вбок * side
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
  ctx.fill();
}

/** Нож в локальных координатах: рукоять + клинок. grip — угол относительно кисти. */
export function knifePath(ctx, joints, side, angle) {
  const hand = joints[side === 'R' ? 'handR' : 'handL'];
  const a = angle !== undefined ? angle : hand.a;
  const dx = Math.cos(a); const dy = Math.sin(a);
  const px = -dy; const py = dx;
  const bx = hand.ex; const by = hand.ey;
  const hx = bx + dx * 13; const hy = by + dy * 13; // рукоять
  // клинок
  const tipX = hx + dx * 44; const tipY = hy + dy * 44;
  ctx.beginPath();
  ctx.moveTo(bx + px * 3.5, by + py * 3.5);
  ctx.lineTo(hx + px * 3, hy + py * 3);
  ctx.quadraticCurveTo(hx + dx * 24 + px * 5, hy + dy * 24 + py * 5, tipX, tipY);
  ctx.quadraticCurveTo(hx + dx * 22 - px * 2.5, hy + dy * 22 - py * 2.5, hx - px * 3, hy - py * 3);
  ctx.lineTo(bx - px * 3.5, by - py * 3.5);
  ctx.closePath();
  ctx.fill();
  return { tipX, tipY, hx, hy };
}

const ORDER = [
  'upperArmL', 'foreArmL', 'handL', 'thighL', 'shinL', 'footL',
  'thighR', 'shinR', 'footR',
  'spine', 'chest', 'pelvis', 'neck', 'head',
  'upperArmR', 'foreArmR', 'handR',
];

/** Нарисовать силуэт. joints — мировые. opts: {fill, rim, spinGripR, spinGripL, knives} */
export function drawFighter(ctx, joints, opts = {}) {
  const fill = opts.fill || '#060606';
  const rim = opts.rim || 'rgba(230,219,196,0.14)';
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.2;

  const cap = (id) => {
    const b = BY_ID[id];
    const j = joints[id];
    if (!b || !j) return;
    capsule(ctx, j.sx, j.sy, j.ex, j.ey, b.w0 / 2, b.w1 / 2);
    ctx.stroke();
  };

  for (const id of ORDER) cap(id);

  // голова: капсула + надбровье/челюсть
  const h = joints.head;
  if (h) {
    const hx = h.ex - Math.cos(h.a) * 8;
    const hy = h.ey - Math.sin(h.a) * 8;
    capsule(ctx, h.sx, h.sy, hx, hy, 13, 12);
    ctx.stroke();
    const dx = Math.cos(h.a); const dy = Math.sin(h.a);
    ctx.beginPath();
    ctx.ellipse(hx + dx * 6, hy + dy * 6 + 3, 8.5, 6.5, h.a + 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (opts.knives !== false) {
    knifePath(ctx, joints, 'R', opts.angleR);
    ctx.stroke();
    knifePath(ctx, joints, 'L', opts.angleL);
    ctx.stroke();
  }
  ctx.restore();
}

/** Отрезок кости для коллизий. */
export function boneSeg(joints, id) {
  const j = joints[id];
  return j ? [j.sx, j.sy, j.ex, j.ey] : null;
}
