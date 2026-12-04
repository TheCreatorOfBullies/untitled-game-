// МИР: цикл, ввод (клавиатура + тач), столкновения клинков, комбо, таймер, рендер.
import { Fighter } from './fighter.js';
import { updateAI } from './ai.js';
import { FX, drawTrails } from './fx.js';
import { audioBus, initAudio, lowHpTick } from './audio.js';
import { STAGES } from './moves.js';
import { randomWeapon } from './weapons.js';

export const W = 1280;
export const H = 720;
export const GROUND_Y = 640;

function segDist(ax, ay, bx, by, cx, cy, dx, dy) {
  const u = [bx - ax, by - ay];
  const v = [dx - cx, dy - cy];
  const w = [ax - cx, ay - cy];
  const a = u[0] * u[0] + u[1] * u[1];
  const b = u[0] * v[0] + u[1] * v[1];
  const c = v[0] * v[0] + v[1] * v[1];
  const d = u[0] * w[0] + u[1] * w[1];
  const e = v[0] * w[0] + v[1] * w[1];
  const D = a * c - b * b;
  let sc; let sN; let sD = D; let tc; let tN; let tD = D;
  if (D < 1e-8) { sN = 0; sD = 1; tN = e; tD = c; } else {
    sN = b * e - c * d; tN = a * e - b * d;
    if (sN < 0) { sN = 0; tN = e; tD = c; } else if (sN > sD) { sN = sD; tN = e + b; tD = c; }
  }
  if (tN < 0) { tN = 0; if (-d < 0) sN = 0; else if (-d > a) sN = sD; else { sN = -d; sD = a; } }
  else if (tN > tD) { tN = tD; if (-d + b < 0) sN = 0; else if (-d + b > a) sN = sD; else { sN = -d + b; sD = a; } }
  sc = Math.abs(sN) < 1e-8 ? 0 : sN / sD;
  tc = Math.abs(tN) < 1e-8 ? 0 : tN / tD;
  const px = w[0] + sc * u[0] - tc * v[0];
  const py = w[1] + sc * u[1] - tc * v[1];
  return Math.hypot(px, py);
}

export class Game {
  constructor(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.char = opts.char;
    this.stage = opts.stage ?? 0;
    this.onHUD = opts.onHUD || (() => {});
    this.onEnd = opts.onEnd || (() => {});
    this.fx = new FX();
    this.audio = audioBus;
    this.timeScale = 1;
    this.slowT = 0;
    this.hitStop = 0;
    this.timer = 99;
    this.over = false;
    this.winner = null;
    this.endT = -1;
    this.hudT = 0;
    this.bg = new Image();
    this.bg.src = '/' + STAGES[this.stage % STAGES.length];
    this.debris = [];
    this.keys = {};
    this.touch = {
      left: false, right: false, up: false, down: false,
      dodgeBack: false, dodgeFwd: false, dash: false, crouch: false,
    };
    this.pressSeq = 0;
    this.edges = {
      light: false, heavy: false, special: false, jump: false,
      dodgeBack: false, dodgeFwd: false, dash: false,
    };
    this.tap = { left: 0, right: 0 };
    this.runEdge = { dir: 0, t: 0 };
    this._raf = 0;
    this._last = 0;
    this._alive = true;
    this._heartT = 0;

    const world = { groundY: GROUND_Y, fx: this.fx, audio: this.audio };
    this.world = world;

    if (typeof window !== 'undefined') window.__game = this;

    // оружие: игрока — его выбор (может быть рандом), тени — другой случайный клинок
    const p1Weapon = this.char.weapon || randomWeapon().id;
    const p2Weapon = randomWeapon(p1Weapon).id;
    this.p1 = new Fighter(this.char, 400, GROUND_Y, 1, false, p1Weapon);
    const enemyChar = { ...this.char, id: 'shadow', name: 'ТЕНЬ', weapon: p2Weapon };
    this.p2 = new Fighter(enemyChar, 880, GROUND_Y, -1, true, p2Weapon);
    this.fighters = [this.p1, this.p2];
  }

  start() {
    initAudio();
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    this._last = performance.now();
    const loop = (t) => {
      if (!this._alive) return;
      this._raf = requestAnimationFrame(loop);
      let dt = Math.min(0.05, (t - this._last) / 1000);
      this._last = t;
      if (this.paused) { this._render(dt); return; }
      this._frame(dt);
    };
    this._raf = requestAnimationFrame(loop);
  }

  stop() {
    this._alive = false;
    cancelAnimationFrame(this._raf);
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
  }

  _kd = (e) => {
    if (e.repeat) return;
    this.keys[e.code] = true;
    const now = performance.now();
    if (e.code === 'KeyJ') { this.edges.light = true; this.pressSeq++; }
    if (e.code === 'KeyK') { this.edges.heavy = true; }
    if (e.code === 'KeyL') { this.edges.special = true; }
    if (e.code === 'KeyQ') this.edges.dodgeBack = true;
    if (e.code === 'KeyE') this.edges.dodgeFwd = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.edges.dash = true;
    if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') this.edges.jump = true;
    // двойной тап в сторону — бег
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      if (now - this.tap.left < 300) this.runEdge = { dir: -1, t: 1.0 };
      this.tap.left = now;
    }
    if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      if (now - this.tap.right < 300) this.runEdge = { dir: 1, t: 1.0 };
      this.tap.right = now;
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  };

  _ku = (e) => { this.keys[e.code] = false; };

  setTouch(name, down) {
    if (name in this.touch) this.touch[name] = down;
    const now = performance.now();
    if (down && name === 'light') { this.edges.light = true; this.pressSeq++; }
    if (down && name === 'heavy') this.edges.heavy = true;
    if (down && name === 'special') this.edges.special = true;
    if (down && name === 'jump') this.edges.jump = true;
    if (down && name === 'dodgeBack') this.edges.dodgeBack = true;
    if (down && name === 'dodgeFwd') this.edges.dodgeFwd = true;
    if (down && name === 'dash') this.edges.dash = true;
    if (down && name === 'left') {
      if (now - this.tap.left < 300) this.runEdge = { dir: -1, t: 1.0 };
      this.tap.left = now;
    }
    if (down && name === 'right') {
      if (now - this.tap.right < 300) this.runEdge = { dir: 1, t: 1.0 };
      this.tap.right = now;
    }
  }

  _playerIntent() {
    const k = this.keys;
    const t = this.touch;
    const x = ((k.KeyD || k.ArrowRight || t.right) ? 1 : 0) - ((k.KeyA || k.ArrowLeft || t.left) ? 1 : 0);
    // бег: двойной тап + удержание стороны
    if (this.runEdge.t > 0) this.runEdge.t -= 1 / 60;
    const running = this.runEdge.t > 0 && x !== 0 && Math.sign(x) === this.runEdge.dir;

    const dodge = this.edges.dodgeBack ? 'rollBack'
      : this.edges.dodgeFwd ? 'rollFwd'
        : this.edges.dash ? 'dash' : null;
    const foeDir = Math.sign(this.p2.pos.x - this.p1.pos.x) || this.p1.facing;
    const dashDir = x !== 0 ? Math.sign(x) : -foeDir;

    const intent = {
      x,
      run: running,
      jump: this.edges.jump || (t.up && !this._touchUpPrev),
      guard: !!(k.KeyS || k.ArrowDown || t.down),
      crouch: !!(k.KeyC || k.ControlLeft || k.ControlRight || t.crouch),
      light: this.edges.light,
      heavy: this.edges.heavy,
      special: this.edges.special,
      dodge,
      dashDir,
      foeDir,
      pressSeq: this.pressSeq,
    };
    this._touchUpPrev = t.up;
    return intent;
  }

  _frame(realDt) {
    // hitstop — заморозка мира
    if (this.hitStop > 0) {
      this.hitStop -= realDt;
      this._render(realDt);
      return;
    }
    let dt = realDt * this.timeScale;
    if (this.slowT > 0) {
      this.slowT -= realDt;
      if (this.slowT <= 0) this.timeScale = 1;
    }

    if (!this.over) {
      this.timer -= dt;
      if (this.timer <= 0) { this.timer = 0; this._timeUp(); }
    }

    const p1In = this._playerIntent();
    const p2In = this.p2.state === 'ko'
      ? { x: 0 }
      : updateAI(this.p2, this.p1, dt, this.world, this.difficulty || 1);

    this.p1.update(dt, p1In, this.world);
    this.p2.update(dt, p2In, this.world);
    // границы арены — не уходим за кадр
    for (const f of this.fighters) {
      if (f.pos.x < 70) { f.pos.x = 70; if (f.vel.x < 0) f.vel.x = 0; }
      if (f.pos.x > W - 70) { f.pos.x = W - 70; if (f.vel.x > 0) f.vel.x = 0; }
    }

    if (!this.over) {
      this._resolve(this.p1, this.p2);
      this._resolve(this.p2, this.p1);
    }

    this.fx.step(dt, GROUND_Y);
    this._stepDebris(dt);

    // сердцебиение при низком HP
    this._heartT -= realDt;
    if (this._heartT <= 0) {
      this._heartT = 0.5;
      lowHpTick(this.p1.hp / this.p1.maxhp);
    }

    // сброс однокадровых нажатий
    this.edges = {
      light: false, heavy: false, special: false, jump: false,
      dodgeBack: false, dodgeFwd: false, dash: false,
    };

    // финал
    if (this.endT >= 0) {
      this.endT -= realDt;
      if (this.endT <= 0) {
        this.endT = -1;
        this.onEnd({ winner: this.winner });
      }
    }

    this.hudT -= realDt;
    if (this.hudT <= 0) { this.hudT = 0.08; this.onHUD(this._hud()); }
    this._render(realDt);
  }

  _resolve(att, foe) {
    const a = att.attack;
    if (!a || !a.active || foe.state === 'ko') return;
    const multi = !!a.m.hits;
    if (!multi && a.hitDone) return;
    if (multi && a.hitCdT > 0) { a.hitCdT -= 1 / 60; return; }
    const tips = att.bladeTips();
    const segs = foe.hurtSegs();
    let minD = 1e9;
    for (const tip of tips) {
      for (const h of segs) {
        const d = segDist(tip.hx, tip.hy, tip.x, tip.y, h.s[0], h.s[1], h.s[2], h.s[3]);
        if (d < minD) minD = d;
        if (d < h.r + 6) {
          if (multi) { a.hitCount++; if (a.hitCount > a.m.hits) return; a.hitCdT = 0.16; }
          else a.hitDone = true;
          this._hit(att, foe, a.m, h.id, tip);
          return;
        }
      }
    }
    if (this._minD === undefined || minD < this._minD) this._minD = minD;
  }

  _hit(att, foe, spec0, zone, tip) {
    // масштабирование урона в комбо: длинная серия бьёт слабее
    const scale = Math.max(0.5, Math.pow(0.93, att.combo));
    const spec = { ...spec0, dmg: spec0.dmg * scale };
    const dx = foe.pos.x - att.pos.x;
    const dy = 0;
    const l = Math.hypot(dx, dy) || 1;
    const res = foe.takeHit(spec, dx / l, dy, zone === 'head' ? 'head' : 'body', att);
    if (res.dodged) {
      // мимо: свист мимо уха
      this.audio.slash('slash', 'wind');
      this.fx.label(foe.pos.x, foe.pos.y - 190, 'УКЛОН!', 'rgba(230,219,196,0.9)');
      this.fx.shakeAdd(1.5);
      return;
    }
    if (res.blocked) {
      this.fx.spark((tip.x + foe.pos.x) / 2, foe.pos.y - 90, 9);
      this.audio.clang();
      this.hitStop = Math.max(this.hitStop, 0.03);
      this.fx.shakeAdd(3);
      return;
    }
    // чёрная кровь
    const bx = tip.x; const by = tip.y;
    const power = 0.6 + spec.dmg / 22;
    this.fx.blood(bx, by, Math.round(6 + spec.dmg * 0.8), dx / l, -0.35, power);
    this.audio.flesh();
    this.audio.splat();
    // хруст — при попадании по голове или добивании
    if (zone === 'head' || res.killed || spec.dmg > 16) this.audio.bone();
    this.hitStop = Math.max(this.hitStop, 0.045 + spec.dmg * 0.0035);
    this.fx.shakeAdd(3 + spec.dmg * 0.28);

    att.combo = att.comboT > 0 ? att.combo + 1 : 1;
    att.comboT = 1.4;
    if (att.combo >= 3) {
      this.fx.label(att.pos.x, att.pos.y - 220, `${att.combo} × УДАР`, 'rgba(201,162,39,0.95)');
    }

    if (res.killed) {
      const kx = dx / l;
      foe.ko(kx, -0.3, spec.kb * 1.6);
      this.audio.ko();
      this.fx.blood(foe.pos.x, foe.pos.y - 80, 26, kx, -0.3, 1.5);
      this.fx.shakeAdd(14);
      this.timeScale = 0.3;
      this.slowT = 1.5;
      this.over = true;
      this.winner = att === this.p1 ? 0 : 1;
      this._dropKnives(foe, kx);
      this.endT = 2.0;
    }
  }

  _timeUp() {
    const w = this.p1.hp === this.p2.hp ? null : (this.p1.hp > this.p2.hp ? 0 : 1);
    this.over = true;
    this.winner = w;
    if (w !== null) {
      const loser = w === 0 ? this.p2 : this.p1;
      const winner = w === 0 ? this.p1 : this.p2;
      const dx = Math.sign(loser.pos.x - winner.pos.x) || 1;
      loser.ko(dx, -0.3, 260);
      this.audio.ko();
      this.timeScale = 0.3;
      this.slowT = 1.2;
      this._dropKnives(loser, dx);
    }
    this.endT = 1.8;
  }

  _dropKnives(f, dir) {
    const tips = f.joints ? f.bladeTips() : [];
    for (const t of tips) {
      this.debris.push({
        x: t.x, y: t.y, vx: dir * (140 + Math.random() * 160), vy: -260 - Math.random() * 160,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 20, rest: false,
        weapon: f.weapon,
      });
    }
  }

  _stepDebris(dt) {
    for (const d of this.debris) {
      if (d.rest) continue;
      d.vy += 2200 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt;
      d.rot += d.vr * dt;
      if (d.y >= GROUND_Y - 3) {
        d.y = GROUND_Y - 3;
        if (Math.abs(d.vy) > 140) { d.vy *= -0.35; d.vx *= 0.6; d.vr *= 0.5; }
        else { d.rest = true; d.vy = 0; d.vx = 0; d.vr = 0; d.rot = d.rot % Math.PI; }
      }
    }
  }

  _hud() {
    return {
      hp1: this.p1.hp, max1: this.p1.maxhp,
      hp2: this.p2.hp, max2: this.p2.maxhp,
      name1: this.char.name, name2: 'ТЕНЬ',
      weapon1: this.p1.weapon.name, weapon2: this.p2.weapon.name,
      timer: Math.ceil(this.timer),
      combo: this.p1.comboT > 0 ? this.p1.combo : 0,
      specialReady: this.p1.cds.special <= 0,
      specialPct: 1 - Math.min(1, this.p1.cds.special / 6),
      over: this.over, winner: this.winner,
    };
  }

  _render(dt) {
    const ctx = this.ctx;
    const sh = this.fx.shake;
    const ox = sh > 0.02 ? (Math.random() - 0.5) * sh : 0;
    const oy = sh > 0.02 ? (Math.random() - 0.5) * sh : 0;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    // фон
    if (this.bg.complete && this.bg.naturalWidth) {
      ctx.drawImage(this.bg, 0, 0, W, H);
    } else {
      ctx.fillStyle = '#1a1712';
      ctx.fillRect(0, 0, W, H);
    }
    // лёгкая темнота для читаемости силуэтов
    const grd = ctx.createLinearGradient(0, GROUND_Y - 220, 0, H);
    grd.addColorStop(0, 'rgba(10,8,6,0)');
    grd.addColorStop(1, 'rgba(10,8,6,0.55)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, GROUND_Y - 220, W, H - GROUND_Y + 220);
    ctx.translate(ox, oy);

    this.fx.drawStains(ctx, GROUND_Y);

    // следы и бойцы
    drawTrails(ctx, this.fighters);
    const order = this.p1.pos.x < this.p2.pos.x ? [this.p2, this.p1] : [this.p1, this.p2];
    for (const f of order) f.draw(ctx);
    drawTrails(ctx, this.fighters);
    this.fx.drawParts(ctx);

    // упавшее оружие
    ctx.save();
    ctx.strokeStyle = '#070707';
    ctx.fillStyle = '#070707';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const d of this.debris) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      const w = d.weapon;
      const len = w ? w.len : 34;
      if (w && (w.id === 'axe' || w.id === 'mace')) {
        ctx.fillRect(-len * 0.3, -2, len * 0.8, 5);
        ctx.beginPath(); ctx.arc(len * 0.5, 0, 8, 0, Math.PI * 2); ctx.fill();
      } else if (w && (w.id === 'staff' || w.id === 'spear')) {
        ctx.fillRect(-len * 0.5, -2.5, len, 5);
      } else {
        ctx.fillRect(-len * 0.3, -2, len * 0.55, 4.5);
        ctx.beginPath();
        ctx.moveTo(len * 0.2, -3.5);
        ctx.lineTo(len * 0.75, 0);
        ctx.lineTo(len * 0.2, 3.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    ctx.restore();

    // виньетка
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }
}
