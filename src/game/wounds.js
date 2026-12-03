import * as THREE from 'three';

/**
 * Раны и шрамы: рисуем ПРЯМО в текстуру динозавра (CanvasTexture).
 * Рана не заживает — через некоторое время темнеет до цвета шрама и остаётся
 * навсегда. Несколько ран копятся.
 */

function ensureCanvas(mesh) {
  if (mesh.userData.woundCtx) return mesh.userData.woundCtx;
  // материал может быть массивом (OBJ с несколькими) — берём первый с картой
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const mat = mats.find((m) => m?.map) || mats[0];
  if (!mat) return null;
  const img = mat.map?.image;
  // канвас всегда ≥1024² (требование: детализированные текстуры 1024×1024)
  const size = Math.max(1024, img?.width || 0, img?.height || 0);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (img) {
    try { ctx.drawImage(img, 0, 0, size, size); } catch { /* не декодирована — рисуем поверх пустого */ }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = mat.map?.flipY ?? true;
  mat.map = tex;
  for (const m of mats) { if (m) m.needsUpdate = true; }
  mesh.userData.woundCtx = ctx;
  mesh.userData.woundTex = tex;
  mesh.userData.wounds = [];
  return ctx;
}

/** uv в пиксели канваса. */
function toPx(uv, w, h) {
  const x = uv.x * w;
  const y = (1 - uv.y) * h;
  return [x, y];
}

function blob(ctx, x, y, r, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * r * 0.6;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d,
      r * (0.5 + Math.random() * 0.6), r * (0.4 + Math.random() * 0.5),
      Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function scratches(ctx, x, y, r) {
  ctx.save();
  ctx.strokeStyle = '#7a140c';
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.9;
  const n = 3 + (Math.random() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const a = -0.5 + Math.random() * 1.0;
    const len = r * (1.4 + Math.random());
    ctx.beginPath();
    ctx.moveTo(x + (Math.random() - 0.5) * r, y + (Math.random() - 0.5) * r);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Нанести рану в точке uv.
 * kind: 'bite' | 'scratch' | 'stomp'
 */
export function paintWound(mesh, uv, kind = 'bite') {
  const ctx = ensureCanvas(mesh);
  if (!ctx || !uv) return;
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const [x, y] = toPx(uv, w, h);
  const r = (kind === 'bite' ? 26 : kind === 'stomp' ? 34 : 16) * (1024 / w);

  blob(ctx, x, y, r, '#5a0d08', 0.95);
  blob(ctx, x, y, r * 0.5, '#2a0503', 0.9);
  if (kind !== 'bite') scratches(ctx, x, y, r);
  if (kind === 'stomp') blob(ctx, x, y, r * 1.4, '#3a0a06', 0.5);

  mesh.userData.woundTex.needsUpdate = true;
  mesh.userData.wounds.push({ x, y, r, kind, age: 0, scarred: false });
}

/** Старение: через 6 сек рана становится шрамом (светлый рубец) и остаётся. */
export function ageWounds(mesh, dt) {
  const wounds = mesh.userData.wounds;
  if (!wounds || !wounds.length) return;
  let dirty = false;
  for (const wd of wounds) {
    if (wd.scarred) continue;
    wd.age += dt;
    if (wd.age > 6) {
      wd.scarred = true;
      const ctx = mesh.userData.woundCtx;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#c9a887';
      // рубец — вытянутое пятно
      ctx.beginPath();
      ctx.ellipse(wd.x, wd.y, wd.r * 1.15, wd.r * 0.55, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#d8bfa0';
      ctx.lineWidth = Math.max(2, wd.r * 0.12);
      ctx.beginPath();
      ctx.moveTo(wd.x - wd.r, wd.y + wd.r * 0.3);
      ctx.quadraticCurveTo(wd.x, wd.y - wd.r * 0.4, wd.x + wd.r, wd.y + wd.r * 0.2);
      ctx.stroke();
      ctx.restore();
      mesh.userData.woundTex.needsUpdate = true;
      dirty = true;
    }
  }
  return dirty;
}
