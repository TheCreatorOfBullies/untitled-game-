// ЭФФЕКТЫ: чёрная кровь, пыль, искры, пятна, дрожание камеры.

export class FX {
  constructor() {
    this.parts = [];
    this.stains = [];
    this.texts = [];
    this.shake = 0;
  }

  shakeAdd(a) { this.shake = Math.max(this.shake, a); }

  /** Всплывающая надпись (уклонение, комбо). */
  label(x, y, text, color = 'rgba(230,219,196,0.9)') {
    this.texts.push({ x, y, text, color, t: 1.1 });
    if (this.texts.length > 8) this.texts.shift();
  }

  blood(x, y, n, dirx = 0, diry = 0, power = 1, drip = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(diry, dirx) + (Math.random() - 0.5) * 1.6;
      const sp = (drip ? 30 + Math.random() * 50 : 140 + Math.random() * 380) * power;
      this.parts.push({
        x, y,
        vx: Math.cos(a) * sp + dirx * 90 * power,
        vy: Math.sin(a) * sp - 60 - Math.random() * 120,
        life: 0.5 + Math.random() * 0.7,
        max: 1.2,
        r: 2 + Math.random() * (drip ? 2.5 : 4.5) * power,
        type: 'blood',
        stuck: false,
      });
    }
    if (this.parts.length > 400) this.parts.splice(0, this.parts.length - 400);
  }

  dust(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x: x + (Math.random() - 0.5) * 26, y: y - Math.random() * 6,
        vx: (Math.random() - 0.5) * 90,
        vy: -20 - Math.random() * 70,
        life: 0.3 + Math.random() * 0.3, max: 0.6,
        r: 3 + Math.random() * 5, type: 'dust',
      });
    }
  }

  spark(x, y, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 160 + Math.random() * 320;
      this.parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.15 + Math.random() * 0.2, max: 0.35,
        r: 1.5 + Math.random() * 2, type: 'spark',
      });
    }
  }

  stain(x, y, r) {
    this.stains.push({ x, y, r, a: 0.5 + Math.random() * 0.25 });
    if (this.stains.length > 70) this.stains.shift();
  }

  step(dt, groundY) {
    this.shake *= Math.exp(-dt * 7);
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.t -= dt;
      t.y -= dt * 46;
      if (t.t <= 0) this.texts.splice(i, 1);
    }
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        if (p.type === 'blood') this.stain(p.x, groundY, p.r * (1.4 + Math.random()));
        this.parts.splice(i, 1);
        continue;
      }
      if (p.stuck) continue;
      p.vy += (p.type === 'blood' ? 2200 : p.type === 'dust' ? 300 : 900) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.type === 'blood' && p.y >= groundY) {
        p.y = groundY; p.stuck = true; p.life = Math.min(p.life, 0.25);
      }
      if (p.type === 'dust') p.vx *= Math.exp(-dt * 3);
    }
  }

  drawStains(ctx, groundY) {
    for (const s of this.stains) {
      ctx.fillStyle = `rgba(4,4,4,${s.a})`;
      ctx.beginPath();
      ctx.ellipse(s.x, groundY + 1, s.r * 1.5, s.r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawParts(ctx) {
    // надписи
    for (const t of this.texts) {
      const a = Math.min(1, t.t * 2);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(5,5,5,0.8)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
    for (const p of this.parts) {
      const a = Math.max(0, Math.min(1, p.life / p.max));
      if (p.type === 'blood') {
        ctx.fillStyle = `rgba(5,5,5,${0.85 * a + 0.15})`;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r, p.r * (p.stuck ? 0.5 : 1.1), 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'dust') {
        ctx.fillStyle = `rgba(120,110,95,${0.3 * a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (1 + (1 - a)), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(230,219,196,${a})`;
        ctx.fillRect(p.x - p.r, p.y - 0.75, p.r * 2, 1.5);
      }
    }
  }
}

/** Следы клинков: лента из последних вершин. */
export function drawTrails(ctx, fighters) {
  for (const f of fighters) {
    if (f.trail.length < 2) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < f.trail.length; i++) {
      const a = f.trail[i - 1];
      const b = f.trail[i];
      const alpha = Math.min(a.t, b.t) / 0.22;
      ctx.strokeStyle = `rgba(230,219,196,${0.55 * alpha})`;
      ctx.lineWidth = 10 * alpha + 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}
