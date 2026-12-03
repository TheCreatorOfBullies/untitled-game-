import * as THREE from 'three';
import { createWorld, addFighterBody } from '../physics/world.js';
import { buildArena } from './arena.js';
import { buildPlaceholder } from './placeholder.js';
import { loadDinosaur } from '../dinosaurs/loader.js';
import { prepareModel } from '../animation/rigger.js';
import { Animator } from '../animation/animator.js';
import { pretty, randomOpponent } from '../dinosaurs/registry.js';

const SPEED = 7.5;
const JUMP_V = 12.5;
const ARENA_R = 13.2;
const ATTACKS = {
  bite: { range: 2.7, dmg: 7, cd: 0.55, dur: 0.32, kb: 2.5 },
  swipe: { range: 3.1, dmg: 11, cd: 0.95, dur: 0.4, kb: 5 },
  roar: { range: 4.2, dmg: 4, cd: 3.5, dur: 0.5, kb: 7 },
};

export class Game {
  constructor(canvas, { onHUD, onEnd } = {}) {
    this.onHUD = onHUD || (() => {});
    this.onEnd = onEnd || (() => {});
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x14100c);
    this.scene.fog = new THREE.Fog(0x14100c, 45, 130);
    this.camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 300);

    this.world = createWorld();
    this.arena = buildArena(this.scene, this.world);

    this.clock = new THREE.Clock();
    this.input = { x: 0, y: 0, jump: false, bite: false, swipe: false, roar: false };
    this.prev = {};
    this.fighters = [];
    this.paused = false;
    this.over = false;
    this.winner = null;
    this._hudTick = 0;
    this._camPos = new THREE.Vector3(-12, 4, 0);

    this._resize = () => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (!w || !h) return;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', this._resize);
    this._resize();

    this._loop = this._loop.bind(this);
    this._raf = requestAnimationFrame(this._loop);
  }

  async start(p1Entry) {
    const p2Entry = randomOpponent(p1Entry);
    const f1 = await this._spawn(p1Entry, -5.5, 0, 0xa0703f, 0, false);
    const f2 = await this._spawn(p2Entry, 5.5, 0, 0x5f6b52, 1, true);
    this.fighters = [f1, f2];
    this.onHUD(this._hud());
  }

  async _spawn(entry, x, z, color, side, isCPU) {
    let prepared = null;
    if (entry) {
      try {
        const loaded = await loadDinosaur(entry);
        prepared = prepareModel(loaded);
      } catch (e) {
        console.error(`Не удалось загрузить ${entry.id}:`, e);
      }
    }
    if (!prepared) prepared = buildPlaceholder(color);

    const { model, inner, bones, clips } = prepared;
    model.position.set(x, 0, z);
    this.scene.add(model);

    const { body, half } = addFighterBody(this.world, x, z);
    const anim = new Animator({ inner, bones, clips });

    return {
      side,
      isCPU,
      name: entry ? entry.name : side ? 'ДУБЛЬ' : 'ЗАГЛУШКА',
      model,
      body,
      half,
      anim,
      hp: 100,
      maxhp: 100,
      facing: side === 0 ? 1 : -1,
      cds: { bite: 0, swipe: 0, roar: 0 },
      atk: null, // { kind, t, hitDone }
      hitT: 0,
      aiT: 0,
      aiAxis: 0,
      grounded: true,
    };
  }

  // ---------- ввод (вызывается GUI/клавиатурой) ----------
  setAxis(x, y) { this.input.x = x; this.input.y = y; }
  setAction(a, down) { this.input[a] = down; }
  setPaused(p) { this.paused = p; }

  _loop() {
    this._raf = requestAnimationFrame(this._loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const [p1, p2] = this.fighters;
    if (!p1 || !p2) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (!this.over) {
      this._stepFighter(p1, p2, dt, this._playerAxis());
      this._stepAI(p2, p1, dt);
      this._stepFighter(p2, p1, dt, { x: p2.aiX || 0, y: p2.aiY || 0, jump: !!p2.aiJump, bite: false, swipe: false, roar: false });
      p2.aiJump = false;
      this._resolveAttacks(p1, p2);
      this._resolveAttacks(p2, p1);
    } else {
      for (const f of this.fighters) this._syncModel(f, dt);
    }

    this.world.step(1 / 60, dt, 3);
    this._updateCamera(dt, p1, p2);

    this._hudTick -= dt;
    if (this._hudTick <= 0) {
      this._hudTick = 0.1;
      this.onHUD(this._hud());
    }

    this.renderer.render(this.scene, this.camera);
  }

  _playerAxis() {
    const i = this.input;
    return { x: i.x, y: i.y, jump: i.jump, bite: i.bite, swipe: i.swipe, roar: i.roar };
  }

  _stepFighter(f, opp, dt, axis) {
    // кулдауны
    for (const k of Object.keys(f.cds)) f.cds[k] = Math.max(0, f.cds[k] - dt);
    if (f.hitT > 0) f.hitT -= dt;

    // направление на противника (модель всегда лицом к врагу)
    const dx = opp.model.position.x - f.model.position.x;
    const dz = opp.model.position.z - f.model.position.z;
    const targetAngle = Math.atan2(dx, dz);
    let da = targetAngle - f.model.rotation.y;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    f.model.rotation.y += da * Math.min(1, dt * 10);

    // движение относительно камеры (за спиной игрока)
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    camDir.y = 0;
    if (camDir.lengthSq() < 0.001) camDir.set(1, 0, 0);
    camDir.normalize();
    const camRight = new THREE.Vector3(-camDir.z, 0, camDir.x); // = camDir × up

    let mvX = camDir.x * axis.y + camRight.x * axis.x;
    let mvZ = camDir.z * axis.y + camRight.z * axis.x;
    const mvLen = Math.hypot(mvX, mvZ);
    if (mvLen > 1) { mvX /= mvLen; mvZ /= mvLen; }

    const b = f.body;
    const moving = mvLen > 0.15 && f.hitT <= 0;
    b.velocity.x = mvX * SPEED;
    b.velocity.z = mvZ * SPEED;

    // прыжок
    f.grounded = b.position.y <= f.half.y + 0.08 && Math.abs(b.velocity.y) < 0.8;
    if (axis.jump && f.grounded && f.hitT <= 0) {
      b.velocity.y = JUMP_V;
      f.grounded = false;
    }

    // границы арены
    const r = Math.hypot(b.position.x, b.position.z);
    if (r > ARENA_R) {
      const s = ARENA_R / r;
      b.position.x *= s;
      b.position.z *= s;
      b.velocity.x *= -0.3;
      b.velocity.z *= -0.3;
    }

    // атаки (края кнопок)
    if (!f.isCPU) {
      for (const kind of ['bite', 'swipe', 'roar']) {
        const down = !!axis[kind];
        if (down && !this.prev[kind + f.side] && f.cds[kind] <= 0 && !f.atk && f.hitT <= 0) {
          this._startAttack(f, kind);
        }
        this.prev[kind + f.side] = down;
      }
    }

    // таймер атаки
    if (f.atk) {
      f.atk.t += dt;
      const spec = ATTACKS[f.atk.kind];
      if (!f.atk.hitDone && f.atk.t >= spec.dur * 0.4) {
        f.atk.hitDone = true; // момент активности — удар применяется в _resolveAttacks
        f.atk.active = true;
      }
      if (f.atk.t >= spec.dur) f.atk = null;
    }

    this._syncModel(f, dt, moving);
  }

  _syncModel(f, dt, moving = false) {
    const b = f.body;
    f.model.position.set(b.position.x, b.position.y - f.half.y, b.position.z);

    const speed = Math.hypot(b.velocity.x, b.velocity.z);
    let state = 'idle';
    if (f.hitT > 0) state = 'hit';
    else if (f.atk) state = 'attack';
    else if (speed > 0.4) state = 'move';
    f.anim.setState(state);
    f.anim.update(dt, speed);
  }

  _startAttack(f, kind) {
    const spec = ATTACKS[kind];
    f.cds[kind] = spec.cd;
    f.atk = { kind, t: 0, hitDone: false, active: false };
    f.anim.playOverlay(kind === 'bite' ? 'bite' : kind === 'swipe' ? 'swipe' : 'roar', spec.dur);
  }

  _resolveAttacks(att, vic) {
    if (!att.atk?.active) return;
    att.atk.active = false;
    const spec = ATTACKS[att.atk.kind];
    const dx = vic.model.position.x - att.model.position.x;
    const dz = vic.model.position.z - att.model.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > spec.range) return;

    // подтверждение, что противник спереди
    const fx = Math.sin(att.model.rotation.y);
    const fz = Math.cos(att.model.rotation.y);
    const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
    if (dot < 0.25) return;

    vic.hp = Math.max(0, vic.hp - spec.dmg);
    vic.hitT = 0.25;
    const nx = dist > 0.01 ? dx / dist : fx;
    const nz = dist > 0.01 ? dz / dist : fz;
    vic.body.velocity.x += nx * spec.kb;
    vic.body.velocity.z += nz * spec.kb;
    if (att.atk.kind === 'roar') vic.body.velocity.y += 3;

    if (vic.hp <= 0 && !this.over) {
      this.over = true;
      this.winner = att.side;
      att.anim.setState('idle');
      this.onEnd({ winner: att.side, name: att.name });
    }
  }

  _stepAI(f, opp, dt) {
    if (this.over) return;
    f.aiT -= dt;
    if (f.aiT <= 0) {
      f.aiT = 0.25 + Math.random() * 0.35;
      const dx = opp.model.position.x - f.model.position.x;
      const dz = opp.model.position.z - f.model.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 3.4) f.aiAxis = 1; // идти навстречу
      else if (dist < 1.7) f.aiAxis = -0.7; // отскок
      else f.aiAxis = 0.25;
      f.aiDirX = dx; f.aiDirZ = dz;

      // атаки
      if (dist < 2.6 && f.cds.bite <= 0 && Math.random() < 0.75) this._startAttack(f, 'bite');
      else if (dist < 3.0 && f.cds.swipe <= 0 && Math.random() < 0.4) this._startAttack(f, 'swipe');
      else if (dist < 4.0 && f.cds.roar <= 0 && Math.random() < 0.15) this._startAttack(f, 'roar');
      if (Math.random() < 0.08) f.aiJump = true;
    }

    // ось AI: движение к цели проецируется на базис камеры
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    camDir.y = 0; camDir.normalize();
    const camRight = new THREE.Vector3(-camDir.z, 0, camDir.x);
    const len = Math.hypot(f.aiDirX || 1, f.aiDirZ || 0) || 1;
    const tx = (f.aiDirX || 1) / len, tz = (f.aiDirZ || 0) / len;
    const y = tx * camDir.x + tz * camDir.z;
    const x = tx * camRight.x + tz * camRight.z;
    f.aiY = y * f.aiAxis;
    f.aiX = x * f.aiAxis;
  }

  _updateCamera(dt, p1, p2) {
    const p = p1.model.position;
    const o = p2.model.position;
    const fwd = new THREE.Vector3(o.x - p.x, 0, o.z - p.z);
    if (fwd.lengthSq() < 0.001) fwd.set(1, 0, 0);
    fwd.normalize();
    const camTarget = new THREE.Vector3(
      p.x - fwd.x * 6.5,
      p.y + 3.4,
      p.z - fwd.z * 6.5,
    );
    const k = 1 - Math.pow(0.0008, dt);
    this._camPos.lerp(camTarget, k);
    this.camera.position.copy(this._camPos);
    const look = new THREE.Vector3(p.x + fwd.x * 3, p.y + 1.4, p.z + fwd.z * 3);
    this.camera.lookAt(look);
  }

  _hud() {
    const [a, b] = this.fighters;
    if (!a || !b) return null;
    return {
      hp1: a.hp, max1: a.maxhp, name1: a.name,
      hp2: b.hp, max2: b.maxhp, name2: b.name,
      cds: { ...a.cds },
      over: this.over, winner: this.winner,
    };
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._resize);
    this.scene.traverse((o) => {
      o.geometry?.dispose?.();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m.dispose?.());
      }
    });
    this.renderer.dispose();
  }
}
