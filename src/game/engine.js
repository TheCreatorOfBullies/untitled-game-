import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createFighter } from './model.js';
import { Animator } from './animator.js';
import { Effects } from './effects.js';
import { RagdollSystem } from './ragdoll.js';
import { buildArena } from './arena.js';
import { MOVES, DIFFICULTIES } from './characters.js';

const GRAV = -19;
const BOUND = 9;
const SCALING = [1, 0.8, 0.65, 0.5, 0.4, 0.3];
const ACTIONS = ['left', 'right', 'up', 'down', 'punch', 'kick', 'block', 'special', 'fatality', 'dashF', 'dashB'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Fighter {
  constructor(def, side) {
    this.def = def; this.side = side;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.facing = side === 0 ? 1 : -1;
    this.hp = def.hp; this.maxHp = def.hp;
    this.meter = 0;
    this.state = 'idle'; this.sf = 0;
    this.moveName = null; this.move = null; this.hasHit = false;
    this.crouch = false; this.blocking = false; this.preblock = false;
    this.hitstun = 0; this.pendingKnock = false; this.invuln = 0;
    this.juggle = 0; this.usedAir = false;
    this.combo = 0; this.comboT = 0;
    this.wins = 0;
    this.model = null; this.anim = null;
    this.dizzyT = 0; this.lastHitBy = null;
    this.taps = { '1': -99, '-1': -99 };
  }
  get grounded() { return this.y <= 0.05; }
  animState() {
    if (this.state === 'attack' || this.state === 'special') return this.move?.anim || 'punch';
    if (this.state === 'block') return this.crouch ? 'blockCrouch' : 'block';
    if (this.state === 'air') return this.y > 0.1 ? 'jump' : 'idle';
    if (this.state === 'hitstun') return 'hitstun';
    if (this.state === 'knockdown') return 'ko';
    if (this.state === 'getup') return 'hitstun';
    if (this.state === 'dizzy') return 'dizzy';
    if (this.state === 'ko' || this.state === 'dead') return 'ko';
    if (this.state === 'win') return 'win';
    if (this.state === 'fatality') return 'fatality';
    if (this.state === 'dash') return 'dash';
    if (this.state === 'crouch') return 'crouch';
    if (this.state === 'walk') return 'walk';
    if (this.preblock && this.grounded) return this.crouch ? 'blockCrouch' : 'block';
    return 'idle';
  }
}

export class Engine {
  constructor(canvas, sfx, onHUD, onBanner, onMatchEnd) {
    this.canvas = canvas;
    this.sfx = sfx;
    this.onHUD = onHUD;
    this.onBanner = onBanner;
    this.onMatchEnd = onMatchEnd;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
    this.camera.position.set(0, 2.5, 7.5);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.7, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.arena = buildArena(this.scene);
    this.fx = new Effects(this.scene);
    this.ragdoll = new RagdollSystem(this.scene);

    this.clock = new THREE.Clock();
    this.running = false;
    this.paused = false;
    this.raf = 0;
    this.acc = 0;
    this.frame = 0;
    this.timeScale = 1;
    this.freeze = 0;
    this.shake = 0;
    this.phase = 'idle';
    this.phaseT = 0;
    this.round = 1;
    this.timer = 99;
    this.timerAcc = 0;
    this.mode = 'cpu';
    this.diff = DIFFICULTIES[1];
    this.finishSide = null;
    this.fatTimer = 0;
    this.fatStage = 0;
    this.fatBy = null;
    this.lastAttacker = 0;

    this.keyHeld = [{}, {}];
    this.padHeld = [{}, {}];
    this.buf = [{}, {}];
    this.prev = [{}, {}];
    for (const s of [0, 1]) for (const a of ACTIONS) { this.keyHeld[s][a] = false; this.padHeld[s][a] = false; this.buf[s][a] = -99; this.prev[s][a] = false; }

    this.aiTick = 0;
    this.aiPlan = 'neutral';
    this.aiPlanT = 0;

    this.p1 = null; this.p2 = null;
    this.lastHUD = '';

    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this._onBlur = () => { for (const s of [0, 1]) for (const a of ACTIONS) this.keyHeld[s][a] = false; };
    window.addEventListener('blur', this._onBlur);
    this.loop = this.loop.bind(this);
  }

  resize = () => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  async start(p1Def, p2Def, opts = {}) {
    // очистка предыдущего матча
    if (this.p1) { this.scene.remove(this.p1.model.group); this.scene.remove(this.p2.model.group); }
    this.ragdoll.clear();
    this.fx.clearAll();

    this.mode = opts.mode || 'cpu';
    this.diff = DIFFICULTIES[opts.difficulty ?? 1] || DIFFICULTIES[1];

    const [m1, m2] = await Promise.all([createFighter(this.scene, p1Def), createFighter(this.scene, p2Def)]);
    this.p1 = new Fighter(p1Def, 0); this.p1.model = m1; this.p1.anim = new Animator(m1);
    this.p2 = new Fighter(p2Def, 1); this.p2.model = m2; this.p2.anim = new Animator(m2);

    this.round = 1;
    this.finishSide = null;
    this.resetRound(true);
    this.running = true;
    this.paused = false;
    this.clock.start();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  }

  resetRound(first = false) {
    for (const [f, x, face] of [[this.p1, -3.5, 1], [this.p2, 3.5, -1]]) {
      f.hp = f.maxHp; f.x = x; f.y = 0; f.vx = 0; f.vy = 0; f.facing = face;
      f.state = 'idle'; f.sf = 0; f.move = null; f.hasHit = false;
      f.crouch = false; f.blocking = false; f.hitstun = 0; f.pendingKnock = false;
      f.invuln = 0; f.juggle = 0; f.usedAir = false; f.combo = 0; f.comboT = 0;
      f.dizzyT = 0; f.meter = 0;
      f.model.group.visible = true;
      f.model.group.rotation.z = 0;
      f.model.group.scale.set(1, 1, 1);
      f.anim.play('idle');
    }
    this.ragdoll.clear();
    this.fx.clearRoundBlood();
    this.timer = 99; this.timerAcc = 0;
    this.finishSide = null;
    this.phase = 'intro'; this.phaseT = 0;
    this.timeScale = 1;
    this.onBanner(`РАУНД ${this.round}`, 1100);
    this.sfx.round();
    this.pushHUD(true);
  }

  setInput(side, action, down) {
    if (side < 0 || side > 1) return;
    if (down && !this.keyHeld[side][action]) this.buf[side][action] = this.frame;
    this.keyHeld[side][action] = down;
  }

  held(side, a) { return this.keyHeld[side][a] || this.padHeld[side][a]; }
  pressed(side, a) { return this.frame - this.buf[side][a] <= 10 && this.buf[side][a] >= 0; }
  consume(side, a) { this.buf[side][a] = -99; }

  pollGamepads() {
    let pads;
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch { return; }
    if (!pads) return;
    const mapBtn = (b) => ({
      punch: !!(b[2]), kick: !!(b[1]), special: !!(b[3]), block: !!(b[4] || b[6]),
      fatality: !!(b[7] || b[5]), up: !!(b[12] || b[0]), down: !!(b[13]),
    });
    let padIdx = 0;
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const side = this.mode === '2p' ? padIdx : 0;
      padIdx++;
      if (side > 1) continue;
      const h = this.padHeld[side];
      const ax = pad.axes[0] || 0;
      const prev = { ...h };
      h.left = ax < -0.35 || !!pad.buttons[14]?.pressed;
      h.right = ax > 0.35 || !!pad.buttons[15]?.pressed;
      Object.assign(h, mapBtn(pad.buttons.map((x) => x.pressed)));
      h.up = h.up || (pad.axes[1] || 0) < -0.5;
      h.down = h.down || (pad.axes[1] || 0) > 0.5;
      for (const a of ['punch', 'kick', 'special', 'fatality', 'up']) {
        if (h[a] && !prev[a]) this.buf[side][a] = this.frame;
      }
    }
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('blur', this._onBlur);
    this.ragdoll.clear();
    this.fx.clearAll();
    this.composer.dispose?.();
    this.renderer.dispose();
  }

  // ================= ЛУП =================
  loop() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = Math.min(0.05, this.clock.getDelta());
    if (!this.paused) {
      this.acc += raw * this.timeScale;
      let n = 0;
      while (this.acc >= 1 / 60 && n < 5) { this.step(); this.acc -= 1 / 60; n++; }
      if (this.acc > 0.2) this.acc = 0;
    }
    // визуал обновляется всегда (blood/camera живут даже на паузе чуть-чуть)
    this.fx.update(this.paused ? 0 : raw * (this.freeze > 0 ? 0.2 : 1));
    this.ragdoll.update(this.paused ? 0 : raw);
    this.updateCamera(raw);
    if (this.arena.embers) this.arena.embers.rotation.y += raw * 0.02;
    if (this.arena.portal) this.arena.portal.rotation.z += raw * 0.3;
    this.composer.render();
  }

  step() {
    this.frame++;
    this.pollGamepads();
    if (this.freeze > 0) { this.freeze--; this.pushHUD(false); return; }

    // фазы матча
    this.phaseT++;
    if (this.phase === 'intro' && this.phaseT > 72) {
      this.phase = 'fight'; this.phaseT = 0;
      this.onBanner('БОЙ!', 700);
    }
    if (this.phase === 'fatality') { this.stepFatality(); }
    if (this.phase === 'roundEnd' && this.phaseT > 130) {
      if (this.p1.wins >= 2 || this.p2.wins >= 2) {
        this.phase = 'matchEnd';
        this.onMatchEnd(this.p1.wins >= 2 ? 0 : 1);
      } else {
        this.round++;
        this.resetRound();
        return;
      }
    }

    // таймер
    if (this.phase === 'fight' && this.finishSide === null) {
      this.timerAcc += 1 / 60;
      if (this.timerAcc >= 1) {
        this.timerAcc -= 1;
        this.timer--;
        if (this.timer <= 0) {
          this.timer = 0;
          const w = this.p1.hp === this.p2.hp ? this.lastAttacker : (this.p1.hp > this.p2.hp ? 0 : 1);
          this.knockOut(w === 0 ? this.p2 : this.p1, w);
        }
      }
    }

    const canAct = this.phase === 'fight';
    if (canAct && this.mode === 'cpu') this.aiStep();

    for (const [f, opp, side] of [[this.p1, this.p2, 0], [this.p2, this.p1, 1]]) {
      if (f.state === 'ko' || f.state === 'dead') { this.afterStep(f); continue; }
      if (this.phase === 'fatality') { this.afterStep(f); continue; }
      this.fighterStep(f, opp, side, canAct);
      this.afterStep(f);
    }

    // расталкивание
    const gap = this.p2.x - this.p1.x;
    if (Math.abs(gap) < 0.85 && this.p1.y < 0.4 && this.p2.y < 0.4 && this.p1.state !== 'ko' && this.p2.state !== 'ko') {
      const push = (0.85 - Math.abs(gap)) / 2 * (gap >= 0 ? 1 : -1);
      this.p1.x -= push; this.p2.x += push;
    }
    this.p1.x = clamp(this.p1.x, -BOUND, BOUND);
    this.p2.x = clamp(this.p2.x, -BOUND, BOUND);

    // снаряды/волны против бойцов
    this.stepProjectiles();

    // комбо-таймеры
    for (const f of [this.p1, this.p2]) {
      if (f.comboT > 0) { f.comboT--; if (f.comboT === 0) f.combo = 0; }
      if (f.invuln > 0) f.invuln--;
      f.preblock = canAct && this.finishSide === null && f.grounded &&
        ['idle', 'walk', 'crouch', 'block'].includes(f.state) &&
        oppStateThreat(this.other(f)) && this.inRange(f, this.other(f), 3.0);
    }

    // сброс буферов прошлого кадра
    for (const s of [0, 1]) for (const a of ACTIONS) this.prev[s][a] = this.held(s, a);

    this.pushHUD(false);
  }

  other(f) { return f === this.p1 ? this.p2 : this.p1; }

  inRange(a, b, r) { return Math.abs(a.x - b.x) <= r; }

  afterStep(f) {
    // позиция/поворот модели
    f.model.group.position.set(f.x, f.y, 0);
    const base = f.def.model.forward * Math.PI / 2;
    f.model.facing.rotation.y = base * f.facing;
    // падение при knockdown
    if (f.state === 'knockdown' || f.state === 'getup') {
      const prog = f.state === 'knockdown' ? clamp(f.sf / 9, 0, 1) : clamp(1 - f.sf / 12, 0, 1);
      f.model.group.rotation.z = f.facing * prog * Math.PI / 2 * 0.96;
    } else if (f.state !== 'ko' && f.state !== 'dead') {
      f.model.group.rotation.z = 0;
    }
    f.anim.update(1 / 60, f.animState(), f.sf / 60, f.vx);
  }

  // ================= БОЕЦ =================
  fighterStep(f, opp, side, canAct) {
    f.sf++;
    const held = (a) => this.held(side, a);
    const pressed = (a) => { if (this.pressed(side, a)) { this.consume(side, a); return true; } return false; };

    switch (f.state) {
      case 'idle': case 'walk': case 'crouch': case 'block': {
        if (!canAct) { f.vx = 0; break; }
        const finishing = this.finishSide !== null;
        // движение/блок/присед
        const dir = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
        const toward = opp.x > f.x ? 1 : -1;
        const holdingBack = dir === -toward;
        f.blocking = held('block') || (holdingBack && f.grounded && !dirForward(dir, toward));
        // дэш по двойному тапу (по edge нажатия, не по удержанию)
        const moveKey = dir > 0 ? 'right' : dir < 0 ? 'left' : null;
        if (moveKey && !this.prev[side][moveKey] && f.grounded) {
          if (f.taps[dir] > 0 && this.frame - f.taps[dir] < 15) {
            this.buf[side][dir === toward ? 'dashF' : 'dashB'] = this.frame;
          }
          f.taps[dir] = this.frame;
        }

        if (pressed('fatality') && finishing && opp.state === 'dizzy' && this.inRange(f, opp, 2.6)) {
          this.tryFatality(f, opp); break;
        }
        if (!finishing) {
          if (pressed('special') && f.meter >= specialCost(f) && f.grounded) { this.startSpecial(f); break; }
          if (pressed('punch')) { this.startAttack(f, f.grounded ? (held('down') ? 'crouchPunch' : 'punch1') : 'airPunch'); break; }
          if (pressed('kick')) { this.startAttack(f, f.grounded ? (held('down') ? 'sweep' : 'kick1') : 'airKick'); break; }
        }
        if (this.pressed(side, 'dashF') && f.grounded) { this.consume(side, 'dashF'); f.state = 'dash'; f.sf = 0; f.dashDir = toward; this.sfx.whoosh(); break; }
        if (this.pressed(side, 'dashB') && f.grounded) { this.consume(side, 'dashB'); f.state = 'dash'; f.sf = 0; f.dashDir = -toward; this.sfx.whoosh(); break; }
        if (pressed('up') && f.grounded && !held('down')) {
          f.vy = 7.4; f.state = 'air'; f.sf = 0; f.usedAir = false; f.vx = dir * f.def.speed * 0.9;
          this.sfx.jump(); break;
        }
        if (held('block') && f.grounded) {
          f.state = 'block'; f.sf = 0; f.crouch = held('down'); f.vx = 0; break;
        }
        if (held('down') && f.grounded) {
          f.state = 'crouch'; f.crouch = true; f.vx = 0; break;
        }
        f.crouch = false;
        if (dir !== 0 && f.grounded) {
          const spd = f.def.speed * (dir === toward ? 1 : 0.72);
          f.vx = dir * spd;
          f.state = 'walk';
        } else {
          f.vx = 0;
          f.state = 'idle';
        }
        break;
      }
      case 'dash': {
        f.vx = f.dashDir * (8.5 - f.sf * 0.35);
        if (f.sf >= 6 && canAct) {
          if (this.pressed(side, 'punch')) { this.consume(side, 'punch'); this.startAttack(f, 'punch1'); break; }
          if (this.pressed(side, 'kick')) { this.consume(side, 'kick'); this.startAttack(f, 'kick1'); break; }
          if (this.pressed(side, 'special') && f.meter >= specialCost(f)) { this.consume(side, 'special'); this.startSpecial(f); break; }
        }
        if (f.sf >= 15) { f.state = 'idle'; f.sf = 0; f.vx = 0; }
        break;
      }
      case 'air': {
        // воздушные удары
        if (canAct && !f.usedAir) {
          if (pressed('punch')) { this.startAttack(f, 'airPunch'); f.usedAir = true; break; }
          if (pressed('kick')) { this.startAttack(f, 'airKick'); f.usedAir = true; break; }
        }
        const dir = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
        f.vx += (dir * f.def.speed * 0.6 - f.vx) * 0.08;
        break;
      }
      case 'attack': {
        const m = f.move;
        const total = m.startup + m.active + m.recovery;
        // активные кадры — хитчек
        if (f.sf > m.startup && f.sf <= m.startup + m.active && !f.hasHit) {
          this.tryHit(f, opp, m);
        }
        // отмена в рекавери после попадания/блока
        if (f.hasHit && f.sf > m.startup + m.active && canAct) {
          if (this.pressed(side, 'special') && m.cancels?.includes('special') && f.meter >= specialCost(f)) {
            this.consume(side, 'special'); this.startSpecial(f); break;
          }
          if (this.pressed(side, 'kick') && m.cancels?.includes('kick1')) {
            this.consume(side, 'kick'); this.startAttack(f, 'kick1'); break;
          }
          if (this.pressed(side, 'punch') && m.cancels?.includes('punch2') && f.moveName === 'punch1') {
            this.consume(side, 'punch'); this.startAttack(f, 'punch2'); break;
          }
          if (this.pressed(side, 'punch') && m.cancels?.includes('crouchPunch') && f.moveName === 'punch1') {
            this.consume(side, 'punch'); this.startAttack(f, 'crouchPunch'); break;
          }
        }
        if (f.sf >= total) { f.state = f.grounded ? 'idle' : 'air'; f.sf = 0; f.move = null; }
        break;
      }
      case 'special': {
        const m = f.move;
        const total = m.startup + m.active + m.recovery;
        if (f.sf === m.startup) this.fireSpecial(f, opp, m);
        if (m.type === 'dash' && f.sf > m.startup && f.sf <= m.startup + m.active && !f.hasHit) this.tryHit(f, opp, m);
        if (m.type === 'slam' && f.sf > m.startup && f.sf <= m.startup + m.active && !f.hasHit) {
          if (Math.abs(opp.x - f.x) <= m.range && opp.y < 0.6) this.tryHit(f, opp, m, true);
        }
        if (f.sf >= total) { f.state = 'idle'; f.sf = 0; f.move = null; f.hasHit = false; }
        break;
      }
      case 'hitstun': {
        f.vx *= 0.86;
        if (f.y > 0.05 || f.vy > 0) { /* в воздухе — ниже физика */ }
        else if (f.sf >= f.hitstun) {
          if (f.pendingKnock) { f.state = 'knockdown'; f.sf = 0; f.pendingKnock = false; }
          else { f.state = 'idle'; f.sf = 0; }
        }
        break;
      }
      case 'blockstun': {
        f.vx *= 0.82;
        if (f.sf >= f.hitstun) { f.state = held('block') || f.grounded ? (this.held(side, 'down') ? 'crouch' : 'block') : 'idle'; f.sf = 0; }
        break;
      }
      case 'knockdown': {
        f.vx *= 0.8;
        if (f.sf >= 34) { f.state = 'getup'; f.sf = 0; f.invuln = 14; }
        break;
      }
      case 'getup': {
        if (f.sf >= 14) { f.state = 'idle'; f.sf = 0; }
        break;
      }
      case 'dizzy': {
        f.vx = 0;
        if (f.sf >= f.dizzyT) { this.knockOut(f, this.other(f) === f ? 0 : (f === this.p1 ? 1 : 0)); }
        break;
      }
      case 'win': case 'fatality': break;
      default: break;
    }

    // физика
    if (f.y > 0 || f.vy > 0) {
      f.vy += GRAV * (1 / 60);
      f.y += f.vy * (1 / 60);
      if (f.y <= 0) {
        f.y = 0;
        const wasAirHit = f.state === 'hitstun' && f.hitstun > 0 && f.juggle > 0;
        f.vy = 0;
        if (f.state === 'air' || (f.state === 'hitstun' && f.juggle > 0)) {
          if (f.pendingKnock || f.juggle >= 3) { f.state = 'knockdown'; f.sf = 0; f.pendingKnock = false; f.juggle = 0; }
          else { f.state = 'idle'; f.sf = 0; f.juggle = 0; }
          this.fx.bloodSpray(f.x, 0.3, 0, 0, 5, 0.4);
        } else if (f.state === 'hitstun' && f.sf >= f.hitstun) {
          f.state = f.pendingKnock ? 'knockdown' : 'idle'; f.sf = 0; f.pendingKnock = false;
        }
        void wasAirHit;
      }
      f.x += f.vx * (1 / 60);
    } else {
      f.x += f.vx * (1 / 60);
      f.vx *= 0.92;
      if (Math.abs(f.vx) < 0.05) f.vx = 0;
    }

    // разворот — только в нейтрале
    if (['idle', 'walk', 'crouch', 'block', 'air', 'dash'].includes(f.state)) {
      f.facing = opp.x >= f.x ? 1 : -1;
    }
  }

  startAttack(f, name) {
    const m = MOVES[name];
    if (!m) return;
    if (['idle', 'walk', 'crouch', 'block', 'dash', 'air'].includes(f.state) === false) return;
    if (name.startsWith('air') && f.grounded) return;
    if (!name.startsWith('air') && !f.grounded) return;
    f.state = 'attack'; f.sf = 0;
    f.moveName = name; f.move = m; f.hasHit = false;
    f.vx = 0;
    this.sfx.whoosh();
  }

  startSpecial(f) {
    const m = f.def.special;
    f.meter -= m.cost;
    f.state = 'special'; f.sf = 0;
    f.move = { ...m, cancels: [] }; f.hasHit = false;
    f.vx = 0;
    this.sfx.ui();
  }

  fireSpecial(f, opp, m) {
    if (m.type === 'projectile') {
      this.fx.fireball(f.x + f.facing * 0.7, 1.25, 0, f.facing, m.speed, f.def.colors.eye, f.side);
      this.sfx.fireball();
    } else if (m.type === 'dash') {
      // телепорт за спину
      const oldX = f.x;
      const newX = clamp(opp.x - opp.facing * 1.2, -BOUND, BOUND);
      this.fx.burst(oldX, 1.1, 0, f.def.colors.accent, 16);
      f.x = newX;
      f.facing = opp.x >= f.x ? 1 : -1;
      this.fx.burst(f.x, 1.1, 0, f.def.colors.accent, 16);
      this.sfx.dash();
    } else if (m.type === 'slam') {
      this.fx.shockwave(f.x, f.facing, f.side);
      this.sfx.explosion();
      this.shake = Math.max(this.shake, 0.35);
      this.freeze = Math.max(this.freeze, 4);
    }
  }

  tryHit(f, opp, m, aoe = false) {
    if (opp.state === 'ko' || opp.state === 'dead' || opp.state === 'dizzy') return;
    if (opp.invuln > 0 && !aoe) return;
    const dx = (opp.x - f.x) * f.facing;
    if (!aoe) {
      if (dx < -0.4 || dx > m.range + 0.35) return;
      const vCrouch = opp.state === 'crouch' || (opp.state === 'block' && opp.crouch) || (opp.state === 'hitstun' && opp.y > 0.05 === false && opp.crouch);
      const vAir = opp.y > 0.35;
      if (m.height === 'low' && vAir) return;
      if (vAir && !m.antiAir && !m.overhead && opp.y > 0.9 && f.grounded && m.height === 'mid') return;
      // блок
      const away = opp.x > f.x ? 'left' : 'right';
      const oppHeldBlock = this.held(opp.side, 'block') || this.held(opp.side, away);
      const canBlock = opp.grounded && oppHeldBlock && ['idle', 'walk', 'crouch', 'block'].includes(opp.state);
      const heightOk = m.height === 'low' ? (opp.state === 'crouch' || opp.crouch) : m.height === 'overhead' ? !(opp.state === 'crouch' || opp.crouch) : true;
      if (canBlock && heightOk) { this.resolveBlock(f, opp, m); return; }
    } else {
      if (opp.y > 0.6) return;
    }
    this.resolveHit(f, opp, m);
  }

  resolveBlock(f, opp, m) {
    const chip = Math.max(1, Math.round(m.dmg * 0.15));
    opp.hp = Math.max(0, opp.hp - chip);
    opp.state = 'blockstun'; opp.sf = 0; opp.hitstun = Math.round(m.hitstun * 0.6);
    opp.vx = f.facing * m.push * 0.8;
    f.vx = -f.facing * m.push * 0.25;
    f.meter = clamp(f.meter + 1, 0, 100);
    opp.meter = clamp(opp.meter + 3, 0, 100);
    f.hasHit = true;
    this.fx.spark((f.x + opp.x) / 2, opp.y + 1.1, 0.1, f.facing, 7);
    this.sfx.block();
    this.shake = Math.max(this.shake, 0.07);
    this.freeze = Math.max(this.freeze, 3);
    if (opp.hp <= 0) this.startDizzy(opp, f);
    this.pushHUD(true);
  }

  resolveHit(f, opp, m) {
    const counter = opp.state === 'attack' && opp.move && opp.sf <= opp.move.startup + opp.move.active;
    const comboIdx = Math.min(f.combo, SCALING.length - 1);
    let dmg = Math.round(m.dmg * f.def.power * SCALING[comboIdx] * (counter ? 1.25 : 1));
    dmg = Math.max(1, dmg);
    opp.hp = Math.max(0, opp.hp - dmg);
    f.combo = f.comboT > 0 ? f.combo + 1 : 1;
    f.comboT = 70;
    f.hasHit = true;
    this.lastAttacker = f.side;

    const vAir = opp.y > 0.35;
    const hitY = opp.y + (opp.state === 'crouch' || opp.crouch ? 0.75 : 1.25);
    const hx = (f.x + opp.x) / 2 + f.facing * 0.15;

    // кровь + деформация тела
    const power = dmg >= 10 ? 1.6 : 1;
    this.fx.bloodSpray(hx, hitY, 0.05, f.facing, Math.round(10 + dmg * 1.2), power);
    if (counter || dmg >= 12) this.fx.bloodSpray(hx, hitY, -0.05, f.facing, 8, 1.3);
    opp.anim.squash(Math.min(0.22, 0.08 + dmg * 0.008), 'x');
    if (dmg >= 10 || counter) opp.anim.crumple(counter ? 1.3 : 0.8);

    this.sfx[m.sfx === 'kick' ? 'kick' : 'punch']();
    this.sfx.blood();
    if (counter) this.sfx.counter?.();
    this.freeze = Math.max(this.freeze, 3 + Math.round(dmg / 4));
    this.shake = Math.max(this.shake, 0.12 + dmg * 0.012);

    f.meter = clamp(f.meter + dmg * 1.1, 0, 100);
    opp.meter = clamp(opp.meter + dmg * 0.7, 0, 100);

    // отбрасывание / джаггл / knockdown
    opp.state = 'hitstun'; opp.sf = 0;
    opp.hitstun = m.hitstun + (counter ? 6 : 0);
    opp.crouch = false;
    opp.juggle = vAir ? opp.juggle + 1 : 0;
    if (m.knockdown) opp.pendingKnock = true;
    if (vAir) {
      opp.vy = Math.max(opp.vy, 2.2);
      opp.vx = f.facing * m.push * 0.7;
      if (opp.juggle >= 3) opp.pendingKnock = true;
    } else {
      opp.vx = f.facing * m.push;
      if (opp.pendingKnock) { /* после хитстага упадёт */ }
    }

    if (counter) this.onBanner('КОНТРА!', 600);
    if (f.combo >= 3 && f.side === 0) this.sfx.ui();

    if (opp.hp <= 0) this.startDizzy(opp, f);
    this.pushHUD(true);
  }

  startDizzy(victim, attacker) {
    victim.hp = 0;
    victim.state = 'dizzy'; victim.sf = 0;
    victim.dizzyT = 110;
    victim.vx = 0;
    this.finishSide = victim.side;
    this.onBanner('ДОБЕЙ ЕГО!', 1400);
    this.sfx.bell();
  }

  tryFatality(attacker, victim) {
    if (this.phase !== 'fight' || victim.state !== 'dizzy') return;
    this.phase = 'fatality';
    this.phaseT = 0;
    this.fatTimer = 0;
    this.fatStage = 0;
    this.fatBy = attacker;
    attacker.state = 'fatality'; attacker.sf = 0;
    attacker.facing = victim.x >= attacker.x ? 1 : -1;
    this.timeScale = 0.3;
    this.onBanner(`FATALITY! ${attacker.def.fatality.name}`, 2400);
    this.sfx.fatality();
    this.shake = 0.4;
  }

  stepFatality() {
    this.fatTimer += 1 / 60; // игровое время; timeScale уже замедляет шаги
    const atk = this.fatBy;
    const vic = atk === this.p1 ? this.p2 : this.p1;
    atk.sf++;
    if (this.fatStage === 0 && this.fatTimer > 0.4) {
      this.fatStage = 1;
      // расчленение: прячем модель, спавним рэгдолл
      vic.model.group.visible = false;
      const detach = vic.def.fatality.detach;
      this.ragdoll.spawn({
        x: vic.x, facing: vic.facing, colors: vic.def.colors,
        detach, boost: { x: atk.facing * 2.5, y: 3.5, z: 0 },
      });
      const dp = this.ragdoll.getPos(detach === 'head' ? 'head' : 'chest')
        || new THREE.Vector3(vic.x, 1.2, 0);
      this.fx.arterial(dp.x, dp.y, dp.z, atk.facing, 40);
      this.fx.arterial(dp.x, dp.y + 0.3, dp.z, -atk.facing, 30);
      this.fx.spawnChunks(vic.x, 1.2, 0, 14, 1.6);
      for (let i = 0; i < 4; i++) this.fx.addDecal(vic.x + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.5, 0.7 + Math.random() * 0.6);
      this.sfx.blood(); this.sfx.explosion();
      this.shake = 0.7;
      this.freeze = 8;
      vic.state = 'dead';
    }
    if (this.fatStage === 1 && this.fatTimer > 1.4) {
      this.timeScale = 1;
      const w = atk;
      w.wins++;
      w.state = 'win'; w.sf = 0;
      this.phase = 'roundEnd'; this.phaseT = 0;
      this.finishSide = null;
      this.pushHUD(true);
    }
  }

  knockOut(victim, winnerSide) {
    if (victim.state === 'ko' || victim.state === 'dead') return;
    victim.hp = 0;
    victim.state = 'ko';
    this.finishSide = null;
    // рэгдолл-падение
    victim.model.group.visible = false;
    this.ragdoll.spawn({
      x: victim.x, facing: victim.facing, colors: victim.def.colors,
      detach: null, boost: { x: (victim.vx || 0) * 0.5 + (winnerSide === 0 ? 2 : -2), y: 3, z: 0 },
    });
    this.fx.bloodSpray(victim.x, 1.1, 0, winnerSide === 0 ? 1 : -1, 20, 1.2);
    this.fx.addDecal(victim.x, 0, 0.8);
    this.sfx.ko(); this.sfx.blood();
    this.shake = 0.4;
    const winner = winnerSide === 0 ? this.p1 : this.p2;
    winner.wins++;
    if (winner.state !== 'win') { winner.state = 'win'; winner.sf = 0; }
    this.onBanner('K.O.!', 1600);
    this.phase = 'roundEnd'; this.phaseT = 0;
    this.pushHUD(true);
  }

  stepProjectiles() {
    for (let i = this.fx.projectiles.length - 1; i >= 0; i--) {
      const p = this.fx.projectiles[i];
      const owner = p.side === 0 ? this.p1 : this.p2;
      const target = owner === this.p1 ? this.p2 : this.p1;
      if (target.state !== 'ko' && target.state !== 'dead' &&
        this.fx.checkProjectileHit(p.mesh.position.x, p.mesh.position.y, 0.4, target.x, target.y + 1.0)) {
        const m = owner.def.special;
        // блок снаряда
        const away = target.x > owner.x ? 'left' : 'right';
        const oppHeldBlock = this.held(target.side, 'block') || this.held(target.side, away);
        if (target.grounded && oppHeldBlock && ['idle', 'walk', 'crouch', 'block'].includes(target.state)) {
          this.resolveBlock(owner, target, m);
        } else {
          this.resolveHit(owner, target, m);
        }
        this.fx.burst(p.mesh.position.x, p.mesh.position.y, 0, 0xff6a00, 12);
        this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose();
        this.fx.projectiles.splice(i, 1);
        continue;
      }
      // волны
    }
    for (let i = 0; i < this.fx.waves.length; i++) {
      const w = this.fx.waves[i];
      if (w.hitDone) continue;
      for (const t of [this.p1, this.p2]) {
        if (t.state === 'ko' || t.state === 'dead' || t.y > 0.6) continue;
        if (Math.abs(w.mesh.position.x - t.x) < 1.0) {
          const owner = w.side === 0 ? this.p1 : this.p2;
          if (t === owner) continue;
          w.hitDone = true;
          this.resolveHit(owner, t, owner.def.special);
          break;
        }
      }
    }
  }

  // ================= ИИ =================
  aiStep() {
    const f = this.p2, opp = this.p1;
    if (f.state === 'ko' || f.state === 'dead' || f.state === 'dizzy') return;
    // сброс временных удержаний (AI пишет в padHeld)
    const H = this.padHeld[1];
    const was = { ...H };
    for (const a of ['left', 'right', 'up', 'down', 'punch', 'kick', 'block', 'special', 'fatality']) H[a] = false;

    this.aiTick--;
    const dist = Math.abs(f.x - opp.x);
    const toward = opp.x > f.x ? 1 : -1;
    const d = this.diff;

    if (this.aiTick <= 0) {
      this.aiTick = d.reaction + Math.floor(Math.random() * 6);
      // --- выбор плана ---
      if (this.finishSide === opp.side && opp.state === 'dizzy') {
        this.aiPlan = dist < 2.6 ? 'finish' : 'approach';
        this.aiPlanT = 20;
      } else if (opp.state === 'air' || opp.y > 0.4) {
        this.aiPlan = dist < 2.6 ? 'antiair' : 'space';
        this.aiPlanT = 18;
      } else if (opp.state === 'attack' && opp.move && opp.sf <= opp.move.startup + opp.move.active && dist < opp.move.range + 0.8) {
        this.aiPlan = Math.random() < d.block ? 'block' : (Math.random() < d.punish ? 'whiffpunish' : 'retreat');
        this.aiPlanT = 16;
      } else if (opp.state === 'special' && dist < 4.5) {
        this.aiPlan = Math.random() < d.block ? 'block' : 'retreat';
        this.aiPlanT = 16;
      } else if (opp.state === 'hitstun' || opp.state === 'blockstun' || opp.state === 'knockdown') {
        // продолжение давления / комбо
        if (f.state === 'attack' && f.hasHit && f.move?.cancels && Math.random() < d.combo) {
          this.aiPlan = 'chain';
        } else if (opp.state === 'knockdown') this.aiPlan = 'oki';
        else this.aiPlan = Math.random() < d.combo ? 'chain' : 'pressure';
        this.aiPlanT = 14;
      } else if (f.meter >= specialCost(f) && Math.random() < d.special && dist > 2.4 && f.def.special.type === 'projectile') {
        this.aiPlan = 'special'; this.aiPlanT = 10;
      } else if (f.meter >= specialCost(f) && Math.random() < d.special && dist < 3.4 && f.def.special.type !== 'projectile') {
        this.aiPlan = 'special'; this.aiPlanT = 10;
      } else {
        const pref = 1.4 + f.def.stats.range * 0.28;
        this.aiPlan = dist > pref + 1.2 ? 'approach' : dist < pref - 1.0 ? 'retreat' : 'neutral';
        this.aiPlanT = 12 + Math.floor(Math.random() * 10);
      }
    }
    this.aiPlanT--;

    // --- исполнение плана ---
    const press = (a) => { this.buf[1][a] = this.frame; };
    switch (this.aiPlan) {
      case 'finish':
        press('fatality');
        H[toward > 0 ? 'right' : 'left'] = true;
        break;
      case 'approach':
        H[toward > 0 ? 'right' : 'left'] = true;
        if (dist < 2.1 && Math.random() < 0.35) press(Math.random() < 0.55 ? 'punch' : 'kick');
        break;
      case 'retreat':
        H[toward > 0 ? 'left' : 'right'] = true;
        break;
      case 'space':
        H[toward > 0 ? 'left' : 'right'] = true;
        if (f.def.special.type === 'projectile' && f.meter >= specialCost(f) && Math.random() < 0.3) press('special');
        break;
      case 'block':
        H.block = true;
        // правильная стойка под высоту атаки
        if (opp.move && opp.move.height === 'low') H.down = true;
        if (opp.move && opp.move.height === 'overhead') { H.block = true; }
        break;
      case 'antiair':
        H.down = true;
        press('punch');
        break;
      case 'whiffpunish':
        H[toward > 0 ? 'right' : 'left'] = true;
        press(dist < 1.9 ? 'kick' : 'punch');
        break;
      case 'chain':
        if (f.moveName === 'punch1') press('punch');
        else if (f.moveName === 'punch2') press('kick');
        else press('special');
        break;
      case 'pressure':
        H[toward > 0 ? 'right' : 'left'] = true;
        if (Math.random() < 0.5) press(Math.random() < 0.6 ? 'punch' : 'kick');
        else if (Math.random() < 0.3) H.down = true, press('kick'); // свип-микс
        break;
      case 'oki':
        H[toward > 0 ? 'right' : 'left'] = true;
        if (dist < 2.2 && Math.random() < 0.5) press('punch');
        break;
      case 'special':
        press('special');
        break;
      default:
        H[toward > 0 ? 'right' : 'left'] = true;
        if (Math.random() < 0.12) press(Math.random() < 0.5 ? 'punch' : 'kick');
        break;
    }
    // защита от «залипания»: иногда отпускаем направление
    if (this.aiPlanT <= 0) this.aiTick = 0;
    void was;
  }

  // ================= КАМЕРА =================
  updateCamera(dt) {
    if (!this.p1 || !this.p2) return;
    const mid = (this.p1.x + this.p2.x) / 2;
    const dist = Math.abs(this.p1.x - this.p2.x);
    let targetX = mid * 0.72;
    let targetZ = clamp(6.2 + dist * 0.45, 6.2, 10.8);
    let targetY = 2.5;
    if (this.phase === 'fatality' && this.fatBy) {
      const vic = this.fatBy === this.p1 ? this.p2 : this.p1;
      targetX = vic.x * 0.8;
      targetZ = 4.8;
      targetY = 1.8;
    }
    const k = 1 - Math.pow(0.001, dt);
    this.camera.position.x += (targetX - this.camera.position.x) * k;
    this.camera.position.z += (targetZ - this.camera.position.z) * k;
    this.camera.position.y += (targetY - this.camera.position.y) * k;
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.7;
      this.shake = Math.max(0, this.shake - dt * 1.6);
    }
    this.camera.lookAt(this.camera.position.x * 0.9, 1.15, 0);
  }

  // ================= HUD =================
  pushHUD(force) {
    if (!this.p1) return;
    const h = {
      p1hp: Math.max(0, Math.round(this.p1.hp)), p1max: this.p1.maxHp,
      p2hp: Math.max(0, Math.round(this.p2.hp)), p2max: this.p2.maxHp,
      p1meter: Math.round(this.p1.meter), p2meter: Math.round(this.p2.meter),
      timer: this.timer, round: this.round, wins: [this.p1.wins, this.p2.wins],
      p1combo: this.p1.combo, p2combo: this.p2.combo,
      phase: this.phase,
      finish: this.finishSide,
      fatReady: this.finishSide !== null && this.p1.state !== 'dizzy' && this.inRange(this.p1, this.p2, 2.6) && this.p2.state === 'dizzy',
      p1name: this.p1.def.name, p2name: this.mode === '2p' ? this.p2.def.name : 'CPU',
      p1special: this.p1.def.special.name, p2special: this.p2.def.special.name,
    };
    const key = JSON.stringify(h);
    if (force || key !== this.lastHUD) { this.lastHUD = key; this.onHUD(h); }
  }
}

function specialCost(f) { return f.def.special.cost || 25; }
function dirForward(dir, toward) { return dir === toward; }
function oppStateThreat(opp) {
  return opp && ['attack', 'special', 'dash'].includes(opp.state);
}
