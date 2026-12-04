// БОЕЦ: состояние, физика тела, анимация (ходьба/бег/присяд/прыжок/перекаты),
// ткань (роба/шарф), мышечное напряжение, регдолл при KO.
import { fk, drawFighter, drawRobe } from './rig.js';
import {
  IDLE, GUARD, CROUCH, HIT_HEAD, HIT_BODY, ROLL_TUCK, DASH_POSE,
  sampleKeys, runPose, walkPose, jumpPose, idlePose, lerpPose, WEAPON_POSES,
} from './anim.js';
import { MOVES } from './moves.js';
import { pickWeapon } from './weapons.js';

if (typeof window !== 'undefined') window.__rig = { fk };

const G = 2400;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Тайминги уклонений (сек): i-frames в скобках.
export const DODGE = {
  rollBack: { dur: 0.5, ifr: [0.06, 0.34], speed: -640 },
  rollFwd: { dur: 0.5, ifr: [0.06, 0.34], speed: 680 },
  dash: { dur: 0.3, ifr: [0.05, 0.19], speed: 780 },
};

function makeRope(n, seg) {
  const pts = [];
  for (let i = 0; i < n; i++) pts.push({ x: 0, y: 0, px: 0, py: 0 });
  return { pts, seg };
}

function stepRope(rope, pin, dt, gravity, windX = 0, ground = 1e9) {
  const { pts, seg } = rope;
  if (pin) {
    pts[0].x = pin.x; pts[0].y = pin.y;
    pts[0].px = pin.x; pts[0].py = pin.y;
  }
  const d = 0.985;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const vx = (p.x - p.px) * d + windX * dt;
    const vy = (p.y - p.py) * d;
    p.px = p.x; p.py = p.y;
    p.x += vx; p.y += vy + gravity * dt * dt;
  }
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]; const b = pts[i + 1];
      let dx = b.x - a.x; let dy = b.y - a.y;
      const L = Math.hypot(dx, dy) || 1;
      const diff = (L - seg) / L;
      if (i === 0 && pin) {
        b.x -= dx * diff; b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.5; a.y += dy * diff * 0.5;
        b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5;
      }
    }
  }
  for (const p of pts) if (p.y > ground) { p.y = ground; p.py = p.y + (p.py - p.y) * 0.3; }
}

function drawRope(ctx, rope, w0, w1, fill, rim) {
  const { pts } = rope;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < pts.length - 1; i++) {
    const t = i / (pts.length - 1);
    ctx.lineWidth = w0 + (w1 - w0) * t;
    ctx.strokeStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, ctx.lineWidth * 0.2);
    ctx.strokeStyle = rim;
    ctx.stroke();
  }
}

// ---- регдолл ----
const RD_BONES = [
  ['hips', 'chest', 30, 40],
  ['chest', 'neck', 40, 16],
  ['neck', 'head', 15, 20],
  ['hips', 'kneeR', 16, 12],
  ['kneeR', 'ankleR', 12, 9],
  ['ankleR', 'toeR', 9, 7],
  ['hips', 'kneeL', 15, 11],
  ['kneeL', 'ankleL', 11, 8],
  ['ankleL', 'toeL', 8, 7],
  ['chest', 'elbowR', 14, 12],
  ['elbowR', 'handR', 12, 9],
  ['chest', 'elbowL', 13, 11],
  ['elbowL', 'handL', 11, 8],
];
const RD_LINKS = [
  ['hips', 'chest', 52, 1],
  ['chest', 'neck', 42, 1],
  ['neck', 'head', 32, 1],
  ['hips', 'kneeR', 64, 1], ['kneeR', 'ankleR', 60, 1], ['ankleR', 'toeR', 22, 1],
  ['hips', 'kneeL', 64, 1], ['kneeL', 'ankleL', 60, 1], ['ankleL', 'toeL', 20, 1],
  ['chest', 'elbowR', 46, 1], ['elbowR', 'handR', 42, 1],
  ['chest', 'elbowL', 45, 1], ['elbowL', 'handL', 41, 1],
  ['hips', 'neck', 88, 0.8],
  ['hips', 'elbowR', 70, 0.35], ['hips', 'elbowL', 69, 0.35],
  ['chest', 'kneeR', 80, 0.2], ['chest', 'kneeL', 80, 0.2],
  ['kneeR', 'toeR', 100, 0.15], ['kneeL', 'toeL', 100, 0.15],
  ['elbowR', 'handR', 42, 0.4],
];

export class Fighter {
  constructor(char, x, y, facing, isCPU = false, weaponId = null) {
    this.char = char;
    this.weapon = pickWeapon(weaponId || char.weapon);
    this.pos = { x, y };
    this.vel = { x: 0, y: 0 };
    this.facing = facing;
    this.isCPU = isCPU;
    this.hp = 100; this.maxhp = 100;
    this.grounded = true;
    this.state = 'idle';       // idle|move|crouch|jump|attack|guard|dodge|hit|ko
    this.attack = null;
    this.hitstun = 0; this.hitstunMax = 0.3;
    this.guard = false;
    this.crouching = false;
    this.dodge = null;         // {kind, t}
    this.iframe = false;
    this.runT = 0;             // окно бега после двойного тапа
    this.running = false;
    this.cds = { special: 0 };
    this.combo = 0; this.comboT = 0;
    this.phase = 0;
    this.pose = { ...IDLE };
    this.gripR = 0; this.gripL = 0;
    this.flourishT = -2;
    this.spinA = 0;
    this.rollA = 0;            // угол тела в перекате
    this.joints = null;
    this.wound = 0;
    this.dripT = 0;
    this.stepT = 0;
    this.chainQueued = false;
    this.trail = [];
    this.blockFlash = 0;
    this.ragdoll = null;
    this.scarf = makeRope(9, 9);
    this.sash = makeRope(6, 11);
    this.flex = 0;             // мышечное напряжение 0..1
    this._landed = false;
    this._tmpPose = null;
    this._computeJoints();
  }

  get speedBase() { return 330 * (this.char.speed || 1); }

  /** Дальность ударов с учётом оружия. */
  get reach() { return this.weapon.len + 46; }

  // ---------- атаки ----------
  startAttack(kind, seq) {
    const base = MOVES[kind];
    if (!base || this.attack || this.hitstun > 0 || this.state === 'ko' || this.dodge) return false;
    if (kind === 'special' && this.cds.special > 0) return false;
    // множители оружия: скорость окон, урон, отброс
    const ws = this.weapon.speed;
    const heavyClass = this.weapon.anim === 'power';
    const m = {
      ...base,
      windup: base.windup / ws,
      active: base.active / (0.85 + ws * 0.15),
      recovery: base.recovery / ws,
      dmg: base.dmg * this.weapon.dmg,
      kb: base.kb * this.weapon.kb,
      guardBreak: base.guardBreak || (heavyClass && kind === 'heavy'),
    };
    if (base.cd) m.cd = base.cd;
    this.attack = { kind, t: 0, active: false, lunge: false, hitCount: 0, m, seqSeen: seq ?? -1 };
    this.state = 'attack';
    this.chainQueued = false;
    this.guard = false;
    this.crouching = false;
    if (kind === 'special') this.cds.special = m.cd;
    // свист клинка на замахе
    this._world?.audio?.slash?.(m.kind, 'wind');
    return true;
  }

  // ---------- получение урона ----------
  takeHit(spec, dirx, diry, zone, attacker) {
    if (this.state === 'ko') return { killed: false, blocked: false };
    // i-frames уклонения — атака проходит сквозь
    if (this.iframe) return { killed: false, blocked: false, dodged: true };
    const fromFront = Math.sign(attacker.pos.x - this.pos.x) === this.facing;
    // присед: верхние удары проходят над головой
    const ducked = this.crouching && zone === 'head' && spec.kind !== 'crush' && spec.kind !== 'whirl';
    if (ducked) return { killed: false, blocked: false, dodged: true };
    if (this.guard && fromFront && this.state !== 'attack') {
      const blocked = !spec.guardBreak;
      if (blocked) {
        this.hp -= spec.dmg * 0.16;
        this.vel.x += dirx * spec.kb * 0.45;
        this.hitstun = 0.12;
        this.blockFlash = 0.15;
        return { killed: false, blocked: true, dmg: spec.dmg * 0.16 };
      }
      // пробивает блок — полный урон
    }
    let dmg = spec.dmg * (this.char.power || 1) / (this.char.mass || 1);
    if (zone === 'head') dmg *= 1.45;
    this.hp = Math.max(0, this.hp - dmg);
    this.wound = 1 - this.hp / this.maxhp;
    this.vel.x += dirx * spec.kb / Math.sqrt(this.char.mass || 1);
    this.vel.y -= Math.min(120, spec.kb * 0.25);
    this.hitstun = spec.stun * (zone === 'head' ? 1.3 : 1);
    this.hitstunMax = this.hitstun;
    this.attack = null;
    this.chainQueued = false;
    this.dodge = null;
    this.state = 'hit';
    this._hitPose = zone === 'head' ? HIT_HEAD : HIT_BODY;
    if (this.hp <= 0) return { killed: true, blocked: false, dmg };
    return { killed: false, blocked: false, dmg };
  }

  ko(dirx, diry, power) {
    this.state = 'ko';
    this.attack = null;
    this.guard = false;
    this.dodge = null;
    this.hp = 0;
    const j = this.joints;
    const nodes = {};
    const N = (x, y) => ({ x, y, px: x, py: y });
    nodes.hips = N(j.pelvis.sx, j.pelvis.sy);
    nodes.chest = N(j.chest.ex, j.chest.ey);
    nodes.neck = N(j.neck.ex, j.neck.ey);
    nodes.head = N(j.head.ex, j.head.ey);
    nodes.kneeR = N(j.thighR.ex, j.thighR.ey);
    nodes.ankleR = N(j.shinR.ex, j.shinR.ey);
    nodes.toeR = N(j.footR.ex, j.footR.ey);
    nodes.kneeL = N(j.thighL.ex, j.thighL.ey);
    nodes.ankleL = N(j.shinL.ex, j.shinL.ey);
    nodes.toeL = N(j.footL.ex, j.footL.ey);
    nodes.elbowR = N(j.foreArmR.ex, j.foreArmR.ey);
    nodes.handR = N(j.handR.ex, j.handR.ey);
    nodes.elbowL = N(j.foreArmL.ex, j.foreArmL.ey);
    nodes.handL = N(j.handL.ex, j.handL.ey);
    const iv = power / Math.sqrt(this.char.mass || 1);
    for (const k in nodes) {
      const n = nodes[k];
      const jitter = 0.8 + Math.random() * 0.4;
      n.px = n.x - dirx * iv * jitter * 0.016;
      n.py = n.y - (diry * iv * 0.4 + 60) * 0.016;
    }
    this.ragdoll = { nodes, links: RD_LINKS, hitGround: false };
  }

  ragdollStep(dt, ground, world) {
    const { nodes, links } = this.ragdoll;
    const d = 0.99;
    let maxVy = 0;
    for (const k in nodes) {
      const n = nodes[k];
      const vx = (n.x - n.px) * d;
      const vy = (n.y - n.py) * d;
      maxVy = Math.max(maxVy, Math.abs(vy));
      n.px = n.x; n.py = n.y;
      n.x += vx; n.y += vy + G * dt * dt;
    }
    // первый удар тела о землю — глухой SFX
    if (!this.ragdoll.hitGround && maxVy > 300) {
      let touched = false;
      for (const k in nodes) if (nodes[k].y >= ground - 1) { touched = true; break; }
      if (touched) {
        this.ragdoll.hitGround = true;
        world?.audio?.bodyFall?.();
        world?.fx?.dust?.(this.pos.x, ground, 8);
        world?.fx?.shakeAdd?.(4);
      }
    }
    for (let it = 0; it < 5; it++) {
      for (const [a, b, len, stiff] of links) {
        const A = nodes[a]; const B = nodes[b];
        if (!A || !B) continue;
        let dx = B.x - A.x; let dy = B.y - A.y;
        const L = Math.hypot(dx, dy) || 1;
        const diff = ((L - len) / L) * stiff;
        A.x += dx * diff * 0.5; A.y += dy * diff * 0.5;
        B.x -= dx * diff * 0.5; B.y -= dy * diff * 0.5;
      }
      for (const k in nodes) {
        const n = nodes[k];
        if (n.y > ground) {
          const vx = n.x - n.px;
          n.y = ground;
          n.py = n.y + (n.py - n.y) * 0.2;
          n.px = n.x - vx * 0.72;
        }
      }
    }
  }

  // ---------- шаг ----------
  update(dt, inp, world) {
    this._world = world;
    this.animT = (this.animT || 0) + dt;
    if (this.cds.special > 0) this.cds.special -= dt;
    if (this.blockFlash > 0) this.blockFlash -= dt;
    if (this.runT > 0) this.runT -= dt;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    // финты оружием на месте
    if (this.flourishT < 0) {
      this.flourishT += dt;
      if (this.flourishT >= 0 && this.state !== 'ko' && !this.attack && this.grounded && Math.random() < 0.6) {
        this.flourishT = 0.0001;
      }
    }

    if (this.state === 'ko') {
      this.ragdollStep(dt, world.groundY, world);
      this._cloth(dt, world, true);
      return;
    }

    if (this.hitstun > 0) this.hitstun -= dt;
    const stunned = this.hitstun > 0;

    // ---- уклонения (высший приоритет после стана) ----
    if (this.dodge) {
      this._stepDodge(dt, world);
      this._cloth(dt, world, false);
      this._lastDt = dt;
      this._computeJoints();
      return;
    }

    const inAttack = !!this.attack;

    // ---- ввод ----
    this.guard = !!inp.guard && this.grounded && !inAttack && !stunned && !inp.crouch;
    // присяд
    const wantCrouch = !!inp.crouch && this.grounded && !inAttack && !stunned;
    if (wantCrouch && !this.crouching) world.audio?.step?.();
    this.crouching = wantCrouch;

    // старт уклонения
    if (inp.dodge && this.grounded && !inAttack && !stunned && !wantCrouch) {
      this.startDodge(inp.dodge, inp, world);
    }

    if (!inAttack && !stunned && !this.dodge) {
      // движение: ходьба / бег / присяд
      let target = 0;
      const speedMul = this.crouching ? 0.42 : (this.running ? 1.55 : 1);
      if (!this.guard) target = (inp.x || 0) * this.speedBase * speedMul;
      else target = (inp.x || 0) * this.speedBase * 0.4;
      if (this.state === 'hit' && this.hitstun > 0) target = 0;
      const rate = this.grounded ? (inp.x ? 11 : 16) : 4;
      const k = 1 - Math.exp(-dt * rate);
      this.vel.x += (target - this.vel.x) * k;

      // бег: включается из inp.run (движение удерживается)
      this.running = !!inp.run && !!inp.x && this.grounded && !this.guard && !this.crouching;

      // разворот — быстрый
      if (inp.x && Math.abs(inp.x) > 0.15 && this.grounded) this.facing = Math.sign(inp.x);

      // прыжок
      if (inp.jump && this.grounded && !this.crouching) {
        this.vel.y = -920 / Math.sqrt(this.char.mass || 1);
        this.grounded = false;
        world.fx?.dust(this.pos.x, world.groundY, 6);
        world.audio?.jump();
      }

      // атаки
      if (inp.light) {
        if (!this.grounded) this.startAttack('air', inp.pressSeq);
        else if (inp.run && this.running) this.startAttack('rush', inp.pressSeq);
        else this.startAttack('light1', inp.pressSeq);
      } else if (inp.heavy) this.startAttack('heavy', inp.pressSeq);
      else if (inp.special) this.startAttack('special', inp.pressSeq);
    } else if (inAttack) {
      this._stepAttack(dt, inp, world);
      this.vel.x *= Math.exp(-dt * 3.5);
    } else if (stunned) {
      this.vel.x *= Math.exp(-dt * 5);
    }

    // физика
    this.vel.y += G * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    const gy = world.groundY;
    if (this.pos.y >= gy) {
      if (!this.grounded && this.vel.y > 300) {
        world.fx?.dust(this.pos.x, gy, 5);
        world.audio?.land();
      }
      this.pos.y = gy;
      this.vel.y = 0;
      this.grounded = true;
    } else this.grounded = false;

    // шаги
    if (this.grounded && Math.abs(this.vel.x) > 60 && !inAttack && !this.crouching) {
      this.stepT -= dt;
      if (this.stepT <= 0) { this.stepT = this.running ? 0.19 : 0.28; world.audio?.step(); world.fx?.dust(this.pos.x, gy, 2); }
    }

    // фаза шага/бега
    if (Math.abs(this.vel.x) > 40 && this.grounded) {
      const rate = this.running ? 11 : (this.crouching ? 4 : 6.5);
      this.phase += dt * (rate + Math.abs(this.vel.x) * (this.running ? 0.024 : 0.014));
    }

    // вихрь спец-атаки
    if (this.attack?.kind === 'special') {
      const m = this.attack.m;
      this.spinA = (this.attack.t / (m.windup + m.active + m.recovery)) * Math.PI * 4;
    } else if (this.spinA) {
      this.spinA *= Math.exp(-dt * 10);
      if (this.spinA < 0.02) this.spinA = 0;
    }

    // финт-вращение оружием
    if (this.flourishT > 0 && !inAttack) {
      this.flourishT += dt;
      this.gripR = this.flourishT * 20;
      this.gripL = -this.flourishT * 16;
      if (this.flourishT > 0.9) {
        this.flourishT = -(1.5 + Math.random() * 3);
        this.gripR = 0; this.gripL = 0;
      }
    }

    // кропотание крови при ранах
    if (this.wound > 0.45 && this.grounded) {
      this.dripT -= dt;
      if (this.dripT <= 0) {
        this.dripT = 0.9 - this.wound * 0.5;
        world.fx?.blood(this.pos.x + (Math.random() - 0.5) * 30, world.groundY - 4, 2, 0, 1, 0.3, true);
      }
    }

    // мышечное напряжение: атака/удар/бег/присяд
    let flexTarget = 0.25;
    if (this.attack && this.attack.active) flexTarget = 1;
    else if (this.attack) flexTarget = 0.6;
    else if (this.running) flexTarget = 0.7;
    else if (this.crouching) flexTarget = 0.55;
    else if (this.guard) flexTarget = 0.7;
    else if (this.state === 'hit') flexTarget = 0.8;
    this.flex += (flexTarget - this.flex) * (1 - Math.exp(-dt * 12));

    if (this.attack) this.state = 'attack';
    else if (this.dodge) this.state = 'dodge';
    else if (this.hitstun <= 0) {
      this.state = Math.abs(this.vel.x) > 40
        ? 'move'
        : (this.crouching ? 'crouch' : (this.guard ? 'guard' : 'idle'));
    }

    this._cloth(dt, world, false);
    this._lastDt = dt;
    this._computeJoints();
  }

  // ---------- уклонения ----------
  /** kind: rollBack | rollFwd | dash. inp.foeDir — куда противник, inp.dashDir — куда рывок. */
  startDodge(kind, inp, world) {
    const def = DODGE[kind];
    if (!def) return false;
    const foeDir = inp.foeDir || this.facing;
    let dir;
    if (kind === 'rollBack') dir = -foeDir;
    else if (kind === 'rollFwd') dir = foeDir;
    else dir = inp.dashDir || -foeDir;
    if (!dir) dir = -foeDir;
    this.dodge = { kind, t: 0, dir };
    this.state = 'dodge';
    this.attack = null;
    this.guard = false;
    this.crouching = false;
    this.hitstun = 0;
    this.vel.y = 0;
    this.pos.y = Math.min(this.pos.y, world.groundY);
    this.grounded = true;
    world.audio?.roll?.();
    world.fx?.dust?.(this.pos.x, world.groundY, 5);
    return true;
  }

  _stepDodge(dt, world) {
    const d = this.dodge;
    const def = DODGE[d.kind];
    d.t += dt;
    const u = d.t / def.dur;
    // i-frames
    this.iframe = d.t >= def.ifr[0] && d.t <= def.ifr[1];
    // движение: старт резкий, затухание
    const speedCurve = Math.max(0, 1 - u * u);
    this.vel.x = d.dir * def.speed * speedCurve;
    this.pos.x += this.vel.x * dt;
    // перекат крутит тело: вперёд — по направлению движения, назад — против
    if (d.kind !== 'dash') {
      const base = d.kind === 'rollFwd' ? 1 : -1;
      const spin = base * (d.dir >= 0 ? 1 : -1);
      this.rollA = spin * Math.min(1, u * 1.15) * Math.PI * 2;
      if (u >= 1) this.rollA = 0;
    } else {
      this.rollA = Math.sin(u * Math.PI) * 0.35 * (d.dir >= 0 ? 1 : -1);
    }
    if (d.t >= def.dur) {
      this.dodge = null;
      this.iframe = false;
      this.rollA = 0;
      this.state = 'idle';
      this.vel.x *= 0.4;
    }
  }

  _stepAttack(dt, inp, world) {
    const a = this.attack;
    const m = a.m;
    a.t += dt;
    const total = m.windup + m.active + m.recovery;
    if (!a.lunge && a.t >= m.windup) {
      a.lunge = true;
      a.active = true;
      const lungePow = (m.kind === 'whirl' ? 240 : 190) / Math.sqrt(this.char.mass || 1);
      this.vel.x = this.facing * lungePow;
      world.audio?.slash(m.kind);
      // мышцы вспыхивают в момент удара
      this.flex = 1;
    }
    if (a.active && a.t >= m.windup + m.active) a.active = false;

    // цепочка: каждое новое нажатие (seq) открывает следующий удар
    if (inp.pressSeq !== undefined && inp.pressSeq > (a.seqSeen ?? -1) &&
        !this.chainQueued && m.next && a.t > m.windup * 0.6) {
      this.chainQueued = true;
      a.seqSeen = inp.pressSeq;
    }

    if (a.t >= total) {
      const next = this.chainQueued && m.next ? m.next : null;
      this.attack = null;
      if (next) this.startAttack(next);
      else this.state = 'idle';
    }

    // след клинка во время активного окна
    if (a.active) {
      const tips = this.bladeTips();
      for (const t of tips) this.trail.push({ x: t.x, y: t.y, t: 0.22 });
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].t -= dt;
      if (this.trail[i].t <= 0) this.trail.splice(i, 1);
    }
  }

  _cloth(dt, world, dead) {
    const gy = world.groundY;
    const wind = dead ? 0 : -this.vel.x * 0.55 - this.facing * 30;
    const neck = dead && this.ragdoll ? this.ragdoll.nodes.neck : this.joints?.neck;
    const pelvis = dead && this.ragdoll ? this.ragdoll.nodes.hips : this.joints?.pelvis;
    if (neck) stepRope(this.scarf, { x: neck.ex ?? neck.x, y: neck.ey ?? neck.y }, dt, 700, wind, gy);
    if (pelvis) stepRope(this.sash, { x: pelvis.sx ?? pelvis.x + this.facing * 6, y: (pelvis.sy ?? pelvis.y) + 8 }, dt, 800, wind * 0.7, gy);
  }

  _computeJoints() {
    const scale = this.spinA ? Math.max(0.12, Math.abs(Math.cos(this.spinA))) : 1;
    const sgn = this.spinA ? Math.sign(Math.cos(this.spinA)) || 1 : this.facing;
    const local = fk(this.pose);
    const rootX = this.pos.x;
    const rootY = this.pos.y;
    const kx = sgn * scale;
    const w = {};
    for (const key in local) {
      const l = local[key];
      const mx = (v) => rootX + sgn * v * scale;
      w[key] = {
        x: mx(l.x), y: rootY + l.y,
        a: Math.atan2(Math.sin(l.a), kx * Math.cos(l.a)),
        la: l.a,
        sx: mx(l.sx), sy: rootY + l.sy,
        ex: mx(l.ex), ey: rootY + l.ey,
      };
    }
    // поворот тела при перекате — вокруг таза
    if (this.rollA) {
      const cx = w.pelvis.sx; const cy = w.pelvis.sy;
      const ca = Math.cos(this.rollA); const sa = Math.sin(this.rollA);
      for (const key in w) {
        const j = w[key];
        for (const p of [['sx', 'sy'], ['ex', 'ey'], ['x', 'y']]) {
          const dx = j[p[0]] - cx; const dy = j[p[1]] - cy;
          j[p[0]] = cx + dx * ca - dy * sa;
          j[p[1]] = cy + dx * sa + dy * ca;
        }
        j.a += this.rollA;
      }
    }
    this.joints = w;
    this._kx = kx;
    const target = this._targetPose();
    this.pose = lerpPose(this.pose, target, 1 - Math.exp(-18 * (this._lastDt || 0.016)));
  }

  _targetPose() {
    if (this.dodge) {
      const d = this.dodge;
      const def = DODGE[d.kind];
      const u = clamp(d.t / def.dur, 0, 1);
      if (d.kind === 'dash') return lerpPose(IDLE, DASH_POSE, Math.sin(u * Math.PI));
      return lerpPose(IDLE, ROLL_TUCK, Math.min(1, u * 2.4));
    }
    if (this.state === 'hit' && this.hitstun > 0) {
      const u = clamp(this.hitstun / Math.max(0.01, this.hitstunMax), 0, 1);
      return lerpPose(IDLE, this._hitPose || HIT_BODY, Math.min(1, u * 1.6));
    }
    if (this.attack) {
      const a = this.attack;
      const total = a.m.windup + a.m.active + a.m.recovery;
      const set = WEAPON_POSES[this.weapon.anim] || WEAPON_POSES.blade;
      return sampleKeys(set[a.kind] || set.light1, a.t / total);
    }
    if (this.crouching) {
      // лёгкое покачивание в присяде
      const b = Math.sin(this.animT * 2.2) * 0.04;
      return { ...CROUCH, spine: CROUCH.spine + b, neck: CROUCH.neck - b };
    }
    if (this.guard) return GUARD;
    if (!this.grounded) return jumpPose(this.vel.y < 0);
    if (this.running && Math.abs(this.vel.x) > 80) return runPose(this.phase, 1);
    if (Math.abs(this.vel.x) > 40) {
      const speed01 = clamp((Math.abs(this.vel.x) - 60) / 260, 0, 1);
      const w = walkPose(this.phase);
      return speed01 < 0.45 ? w : lerpPose(w, runPose(this.phase, 1), (speed01 - 0.45) / 0.55);
    }
    const fl = this.flourishT > 0 ? clamp(this.flourishT / 0.5, 0, 1) : 0;
    return idlePose(this.animT, fl);
  }

  /** Мировой угол по локальному (зеркало/вихрь). */
  _worldAng(la) {
    const kx = this._kx || 1;
    return Math.atan2(Math.sin(la), kx * Math.cos(la));
  }

  /** Вершины клинков (мировые) с учётом оружия. */
  bladeTips() {
    if (!this.joints) return [];
    const out = [];
    const spin = this.spinA * 2;
    const w = this.weapon;
    const handR = this.joints.handR;
    const aR = this._worldAng(handR.la + this.gripR + spin);
    out.push({
      x: handR.ex + Math.cos(aR) * w.len,
      y: handR.ey + Math.sin(aR) * w.len,
      hx: handR.ex, hy: handR.ey,
    });
    const handL = this.joints.handL;
    if (handL) {
      const aL = this._worldAng(handL.la + this.gripL - spin);
      let lenL;
      if (w.dual) lenL = w.len;
      else if (w.hands === 2) lenL = -w.len * 0.38; // обух/торец древка
      else lenL = 10; // дальней кулак
      out.push({
        x: handL.ex + Math.cos(aL) * lenL,
        y: handL.ey + Math.sin(aL) * lenL,
        hx: handL.ex, hy: handL.ey,
      });
    }
    return out;
  }

  /** Сегменты тела для попаданий. */
  hurtSegs() {
    const j = this.joints;
    if (!j) return [];
    const seg = (id) => [j[id].sx, j[id].sy, j[id].ex, j[id].ey];
    return [
      { id: 'head', s: seg('head'), r: 16 },
      { id: 'torso', s: seg('spine'), r: 18 },
      { id: 'torso2', s: seg('chest'), r: 18 },
      { id: 'thighR', s: seg('thighR'), r: 13 },
      { id: 'shinR', s: seg('shinR'), r: 11 },
      { id: 'thighL', s: seg('thighL'), r: 13 },
      { id: 'shinL', s: seg('shinL'), r: 11 },
      { id: 'armR', s: seg('upperArmR'), r: 11 },
      { id: 'armL', s: seg('upperArmL'), r: 11 },
    ];
  }

  draw(ctx) {
    if (this.state === 'ko' && this.ragdoll) {
      this._drawRagdoll(ctx);
      this._drawCloth(ctx);
      return;
    }
    // силуэт БЕЗ теней: плоский чёрный, только контурная подсветка
    const spin = this.spinA * 2;
    const rim = this.blockFlash > 0
      ? 'rgba(230,219,196,0.85)'
      : (this.isCPU ? 'rgba(201,162,39,0.30)' : 'rgba(230,219,196,0.16)');
    const opts = {
      fill: '#070707',
      rim,
      angleR: this._worldAng(this.joints.handR.la + this.gripR + spin),
      angleL: this._worldAng(this.joints.handL.la + this.gripL - spin),
      weapon: this.weapon,
      twoHanded: this.weapon.hands === 2,
      flex: this.flex,
      helmet: true,
    };

    // роба: задняя пола → тело → передние полы
    const robeOpts = {
      sway: -this.vel.x * 0.16 - this.facing * 14 + (this.dodge ? 34 : 0),
      phase: this.phase * 1.4 + this.animT * 3,
      robeLen: this.crouching ? 110 : 150,
      rim,
    };
    drawRobe(ctx, this.joints, robeOpts, 'back');
    drawFighter(ctx, this.joints, opts);
    drawRobe(ctx, this.joints, robeOpts, 'front');
    this._drawCloth(ctx);
  }

  _drawCloth(ctx) {
    drawRope(ctx, this.scarf, 13, 4, '#070707', this.isCPU ? 'rgba(201,162,39,0.25)' : 'rgba(230,219,196,0.15)');
    drawRope(ctx, this.sash, 10, 4, '#070707', this.isCPU ? 'rgba(201,162,39,0.2)' : 'rgba(230,219,196,0.12)');
  }

  _drawRagdoll(ctx) {
    const n = this.ragdoll.nodes;
    const rim = this.isCPU ? 'rgba(201,162,39,0.3)' : 'rgba(230,219,196,0.16)';
    const cap = (a, b, w0, w1, bulge = 0) => {
      const A = n[a]; const B = n[b];
      if (!A || !B) return;
      ctx.beginPath();
      if (bulge > 0) {
        // мышечный профиль и в регдолле
        const dx = B.x - A.x; const dy = B.y - A.y;
        const L = Math.hypot(dx, dy) || 1;
        const ux = dx / L; const uy = dy / L;
        const nx = -uy; const ny = ux;
        const N = 10;
        const left = []; const right = [];
        for (let i = 0; i <= N; i++) {
          const t = i / N;
          const r = (w0 + (w1 - w0) * t) / 2 * (1 + bulge * Math.exp(-(((t - 0.4) / 0.3) ** 2)));
          const px = A.x + ux * L * t; const py = A.y + uy * L * t;
          left.push([px + nx * r, py + ny * r]);
          right.push([px - nx * r, py - ny * r]);
        }
        ctx.moveTo(left[0][0], left[0][1]);
        for (let i = 1; i <= N; i++) ctx.lineTo(left[i][0], left[i][1]);
        for (let i = N; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
        ctx.closePath();
      } else {
        const dx = B.x - A.x; const dy = B.y - A.y;
        const L = Math.hypot(dx, dy) || 1;
        const nx = -dy / L; const ny = dx / L;
        const phi = Math.atan2(ny, nx);
        ctx.moveTo(A.x + nx * w0 / 2, A.y + ny * w0 / 2);
        ctx.lineTo(B.x + nx * w1 / 2, B.y + ny * w1 / 2);
        ctx.arc(B.x, B.y, w1 / 2, phi, phi + Math.PI, false);
        ctx.lineTo(A.x - nx * w0 / 2, A.y - ny * w0 / 2);
        ctx.arc(A.x, A.y, w0 / 2, phi + Math.PI, phi + Math.PI * 2, false);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    };
    ctx.save();
    ctx.fillStyle = '#070707';
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.2;
    const M = { thighR: 0.35, thighL: 0.3, shinR: 0.3, shinL: 0.26, upperArmR: 0.3, upperArmL: 0.26 };
    for (const [a, b, w0, w1] of RD_BONES) cap(a, b, w0, w1, M[a] || 0);
    // шлем на голове регдолла
    const h = n.head;
    if (h) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, 13, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.arc(h.x - 2, h.y - 4, 14, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
}
