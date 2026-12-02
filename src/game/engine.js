import * as THREE from 'three';
import { Fighter3D } from './fighter.js';
import { Effects } from './effects.js';
import { buildArena } from './arena.js';

const BOUND = 9;
const GRAV = -20;

function makeFighterState(obj, def) {
  return {
    obj, def, hp: def.hp, maxHp: def.hp,
    vy: 0, state: 'idle', stateTime: 0,
    attackCd: 0, specialCd: 0, pendingHit: null,
    combo: 0, comboTimer: 0, blocking: false, hitDone: false,
  };
}

export class Engine {
  constructor(canvas, sfx, onHUD, onBanner, onMatchEnd) {
    this.canvas = canvas;
    this.sfx = sfx;
    this.onHUD = onHUD;
    this.onBanner = onBanner;
    this.onMatchEnd = onMatchEnd;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
    this.camera.position.set(0, 2.6, 8);
    this.arena = buildArena(this.scene);
    this.fx = new Effects(this.scene);
    this.clock = new THREE.Clock();
    this.running = false;
    this.raf = 0;
    this.timeScale = 1;
    this.freeze = 0;
    this.shake = 0;
    this.phase = 'idle';
    this.phaseTime = 0;
    this.round = 1;
    this.wins = [0, 0];
    this.timer = 99;
    this.input = {
      p1: { left: false, right: false, jump: false, punch: false, kick: false, block: false, special: false, fatality: false },
      p2: { left: false, right: false, jump: false, punch: false, kick: false, block: false, special: false, fatality: false },
    };
    this.prev = { p1: {}, p2: {} };
    this.aiTimer = 0;
    this.aiHold = 0;
    this.lastHUD = '';
    this.resize();
    window.addEventListener('resize', this.resize);
    this.loop = this.loop.bind(this);
  }

  resize = () => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  start(p1Def, p2Def) {
    if (this.p1) { this.scene.remove(this.p1.obj.root); this.scene.remove(this.p2.obj.root); }
    this.p1 = makeFighterState(new Fighter3D(this.scene, p1Def, 1), p1Def);
    this.p2 = makeFighterState(new Fighter3D(this.scene, p2Def, -1), p2Def);
    this.round = 1; this.wins = [0, 0];
    this.resetRound();
    this.running = true;
    this.clock.start();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  }

  resetRound() {
    for (const [f, x, face] of [[this.p1, -3.5, 1], [this.p2, 3.5, -1]]) {
      f.hp = f.maxHp; f.vy = 0; f.state = 'idle'; f.stateTime = 0;
      f.attackCd = 0; f.specialCd = 0; f.pendingHit = null; f.combo = 0; f.blocking = false;
      f.obj.reset(x, face);
    }
    this.timer = 99;
    this.phase = 'intro';
    this.phaseTime = 0;
    this.onBanner(`РАУНД ${this.round}`, 1200);
    this.sfx.round();
    this.pushHUD(true);
  }

  setInput(side, action, val) { this.input[side][action] = val; }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.renderer.dispose();
  }

  // ---------- бой ----------
  tryAttack(f, opp, type) {
    if (f.state !== 'idle' && f.state !== 'walk' && f.state !== 'block') return;
    if (f.attackCd > 0 || f.obj.y > 0.1) return;
    const isPunch = type === 'punch';
    f.state = type; f.stateTime = 0;
    f.obj.setState(type);
    f.attackCd = isPunch ? 0.42 : 0.75;
    f.pendingHit = {
      at: isPunch ? 0.14 : 0.24,
      range: isPunch ? 1.9 : 2.3,
      dmg: isPunch ? f.def.punchDmg : f.def.kickDmg,
      type,
    };
    this.sfx.whoosh();
  }

  trySpecial(f, opp) {
    if (f.state !== 'idle' && f.state !== 'walk') return;
    if (f.specialCd > 0 || f.obj.y > 0.1) return;
    f.specialCd = 6;
    f.state = 'special'; f.stateTime = 0;
    f.obj.setState('special');
    f.pendingHit = { at: 0.28, special: f.def.special, range: 99, dmg: 0, type: 'special' };
    this.sfx.fireball();
  }

  tryFatality(f, opp) {
    if (opp.hp > 25 || opp.state === 'ko') return;
    const dist = Math.abs(f.obj.x - opp.obj.x);
    if (dist > 2.6) return;
    this.phase = 'fatality';
    this.phaseTime = 0;
    this.timeScale = 0.35;
    f.state = 'fatality'; f.obj.setState('fatality');
    opp.state = 'hit'; opp.obj.setState('hit');
    this.onBanner('FATALITY!', 2200);
    this.sfx.fatality();
    this.shake = 0.5;
    setTimeout(() => {
      this.fx.blood(opp.obj.x, 1.2);
      this.fx.blood(opp.obj.x, 0.6);
      this.sfx.blood();
      opp.hp = 0;
      opp.state = 'ko'; opp.obj.setState('ko');
      this.timeScale = 1;
      this.endRound(f === this.p1 ? 0 : 1);
    }, 900);
  }

  resolveHit(f, opp, hit) {
    if (opp.state === 'ko') return;
    const dist = Math.abs(f.obj.x - opp.obj.x);
    if (hit.special) { this.doSpecial(f, opp, hit.special); return; }
    if (dist > hit.range) return;
    const facingOk = (opp.obj.x - f.obj.x) * f.obj.facing > 0;
    if (!facingOk) return;
    const blocked = opp.blocking && opp.state === 'block';
    const dmg = blocked ? Math.max(1, Math.round(hit.dmg * 0.15)) : hit.dmg;
    opp.hp = Math.max(0, opp.hp - dmg);
    const hx = opp.obj.x - f.obj.facing * 0.3;
    if (blocked) {
      this.fx.sparks(hx, 1.2);
      this.sfx.block();
      this.shake = Math.max(this.shake, 0.08);
    } else {
      this.fx.blood(hx, 1.2);
      this.sfx.blood();
      if (hit.type === 'kick') this.sfx.kick(); else this.sfx.punch();
      this.freeze = 0.045;
      this.shake = Math.max(this.shake, hit.type === 'kick' ? 0.22 : 0.14);
      f.combo += 1; f.comboTimer = 1.2;
      if (opp.state !== 'ko') { opp.state = 'hit'; opp.stateTime = 0; opp.obj.setState('hit'); opp.pendingHit = null; }
    }
    if (opp.hp <= 0) {
      opp.state = 'ko'; opp.obj.setState('ko');
      this.sfx.ko();
      this.timeScale = 0.3;
      setTimeout(() => { this.timeScale = 1; }, 700);
      this.endRound(f === this.p1 ? 0 : 1);
    }
    this.pushHUD(true);
  }

  doSpecial(f, opp, kind) {
    const dir = f.obj.facing;
    const fx = f.obj.x + dir * 0.8;
    if (kind === 'fireball') {
      this.fx.fireball(fx, 1.25, dir, (x, expired) => {
        if (!expired) return;
        this.fx.fire(x, 1.0);
      });
      this.sfx.fireball();
      // проверка попадания каждый кадр — через projectiles в update
      f.pendingHit = { projectile: 'fireball', dmg: 15, type: 'special' };
    } else if (kind === 'dash') {
      this.fx.magic(f.obj.x, 1.0);
      // телепорт за спину
      const behind = opp.obj.x - opp.obj.facing * 1.3;
      f.obj.x = THREE.MathUtils.clamp(behind, -BOUND, BOUND);
      f.obj.setFacing(opp.obj.facing * -1);
      this.fx.magic(f.obj.x, 1.0);
      this.sfx.dash();
      this.resolveHit(f, opp, { range: 2.0, dmg: 14, type: 'special' });
    } else if (kind === 'slam') {
      this.fx.shockwave(fx, dir);
      this.sfx.explosion();
      this.shake = Math.max(this.shake, 0.3);
      f.pendingHit = { projectile: 'slam', dmg: 16, type: 'special' };
    }
  }

  endRound(winnerIdx) {
    if (this.phase === 'roundEnd' || this.phase === 'matchEnd') return;
    this.wins[winnerIdx] += 1;
    const winner = winnerIdx === 0 ? this.p1 : this.p2;
    const loser = winnerIdx === 0 ? this.p2 : this.p1;
    if (loser.state !== 'ko') { loser.state = 'ko'; loser.obj.setState('ko'); }
    winner.state = 'win'; winner.obj.setState('win');
    this.phase = 'roundEnd';
    this.phaseTime = 0;
    this.onBanner('K.O.!', 1600);
    this.sfx.bell();
    this.pushHUD(true);
  }

  // ---------- ИИ ----------
  aiThink() {
    const ai = this.p2, pl = this.p1;
    const inp = this.input.p2;
    for (const k of Object.keys(inp)) inp[k] = false;
    if (this.phase !== 'fight' || ai.state === 'ko' || pl.state === 'ko') return;
    const dist = Math.abs(ai.obj.x - pl.obj.x);
    const dirToPlayer = pl.obj.x > ai.obj.x ? 'right' : 'left';
    const round = this.round;
    const blockChance = 0.15 + round * 0.12;
    const oppAttacking = ['punch', 'kick', 'special'].includes(pl.state);
    const specialReady = ai.specialCd <= 0;

    if (oppAttacking && dist < 2.6 && Math.random() < blockChance) {
      inp.block = true; this.aiHold = 0.35; return;
    }
    if (pl.hp <= 25 && dist < 2.6 && Math.random() < 0.55) { inp.fatality = true; return; }
    if (dist > 4.2) {
      if (specialReady && ai.def.special === 'fireball' && Math.random() < 0.5) { inp.special = true; return; }
      if (specialReady && ai.def.special === 'dash' && Math.random() < 0.6) { inp.special = true; return; }
      inp[dirToPlayer] = true; this.aiHold = 0.3; return;
    }
    if (dist > 2.0) {
      if (specialReady && ai.def.special === 'fireball' && Math.random() < 0.35) { inp.special = true; return; }
      if (Math.random() < 0.12) { inp.jump = true; return; }
      inp[dirToPlayer] = true; this.aiHold = 0.25; return;
    }
    // ближний бой
    const r = Math.random();
    if (specialReady && r < 0.22) { inp.special = true; return; }
    if (r < 0.5) inp.punch = true;
    else if (r < 0.8) inp.kick = true;
    else if (r < 0.9) { inp.block = true; this.aiHold = 0.3; }
    else { inp[dirToPlayer === 'right' ? 'left' : 'right'] = true; this.aiHold = 0.25; }
  }

  // ---------- кадр ----------
  loop() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.033, this.clock.getDelta());
    if (this.freeze > 0) { this.freeze -= rawDt; this.render(); return; }
    const dt = rawDt * this.timeScale;
    this.update(dt, rawDt);
    this.render();
  }

  update(dt, rawDt) {
    this.phaseTime += dt;
    if (this.phase === 'intro' && this.phaseTime > 1.3) { this.phase = 'fight'; this.phaseTime = 0; this.onBanner('БОЙ!', 800); }
    if (this.phase === 'roundEnd' && this.phaseTime > 2.2) {
      if (this.wins[0] >= 2 || this.wins[1] >= 2) {
        this.phase = 'matchEnd';
        this.onMatchEnd(this.wins[0] >= 2 ? 0 : 1);
      } else {
        this.round += 1;
        this.resetRound();
      }
    }
    if (this.phase === 'fight') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 0;
        const w = this.p1.hp === this.p2.hp ? (Math.random() < 0.5 ? 0 : 1) : (this.p1.hp > this.p2.hp ? 0 : 1);
        this.endRound(w);
      }
    }

    // ИИ
    this.aiTimer -= dt;
    if (this.aiTimer <= 0) {
      this.aiTimer = 0.16 + Math.random() * 0.14 - this.round * 0.02;
      this.aiThink();
    }

    for (const [f, opp, side] of [[this.p1, this.p2, 'p1'], [this.p2, this.p1, 'p2']]) {
      const inp = this.input[side];
      const prev = this.prev[side];
      f.attackCd -= dt; f.specialCd -= dt; f.stateTime += dt;
      if (f.comboTimer > 0) { f.comboTimer -= dt; if (f.comboTimer <= 0) f.combo = 0; }

      const edge = (name) => inp[name] && !prev[name];
      const alive = this.phase === 'fight' && f.state !== 'ko';

      if (alive) {
        if (edge('fatality')) this.tryFatality(f, opp);
        if (edge('special')) this.trySpecial(f, opp);
        if (edge('punch')) this.tryAttack(f, opp, 'punch');
        if (edge('kick')) this.tryAttack(f, opp, 'kick');
        if (edge('jump') && f.obj.y <= 0.01) { f.vy = 7.5; this.sfx.jump(); }
      }

      // движение
      let move = 0;
      if (alive && f.state !== 'special' && f.state !== 'fatality') {
        if (inp.left) move -= 1;
        if (inp.right) move += 1;
      }
      f.blocking = !!(alive && inp.block && f.state !== 'ko' && f.obj.y <= 0.01);
      if (f.blocking && f.state !== 'block') { f.state = 'block'; f.obj.setState('block'); }
      if (!f.blocking && f.state === 'block') { f.state = 'idle'; f.obj.setState('idle'); }

      const busy = ['punch', 'kick', 'hit', 'special', 'fatality', 'ko', 'win'].includes(f.state);
      if (!busy && !f.blocking && move !== 0 && f.obj.y <= 0.01) {
        f.obj.x += move * f.def.speed * dt;
        f.obj.moving = move;
        if (f.state !== 'walk') { f.state = 'walk'; f.obj.setState('walk'); }
      } else {
        f.obj.moving = 0;
        if (f.state === 'walk') { f.state = 'idle'; f.obj.setState('idle'); }
      }
      f.obj.x = THREE.MathUtils.clamp(f.obj.x, -BOUND, BOUND);

      // прыжок
      if (f.obj.y > 0 || f.vy > 0) {
        f.vy += GRAV * dt;
        f.obj.y += f.vy * dt;
        if (f.obj.y <= 0) { f.obj.y = 0; f.vy = 0; this.fx.burst(f.obj.x, 0.1, 0, 0x888888, 6, 1.5, 0.4, 0); }
      }

      // длительность состояний
      const dur = { punch: 0.32, kick: 0.5, hit: 0.3, special: 0.6, fatality: 1.2 }[f.state];
      if (dur && f.stateTime >= dur && f.state !== 'ko' && f.state !== 'win') {
        f.state = 'idle'; f.obj.setState('idle');
      }
      // отложенный удар
      if (f.pendingHit && !f.pendingHit.projectile && f.stateTime >= f.pendingHit.at) {
        const h = f.pendingHit; f.pendingHit = null;
        this.resolveHit(f, opp, h);
      }
      // снаряды спецприёмов
      if (f.pendingHit && f.pendingHit.projectile) {
        const kind = f.pendingHit.projectile;
        if (kind === 'fireball') {
          for (const pr of this.fx.projectiles) {
            if (this.fx.checkProjectileHit(pr.mesh.position.x, pr.mesh.position.y, 0.75, opp.obj.x, opp.obj.y + 1.0)) {
              this.resolveHit(f, opp, { range: 99, dmg: f.pendingHit.dmg, type: 'special' });
              this.fx.fire(pr.mesh.position.x, 1.0);
              this.fx.projectiles = this.fx.projectiles.filter((x) => x !== pr);
              this.scene.remove(pr.mesh);
              f.pendingHit = null;
              break;
            }
          }
        } else if (kind === 'slam') {
          for (const w of this.fx.waves) {
            if (!w.hitDone && this.fx.checkWaveHit(w.mesh.position.x, opp.obj.x, w.hitDone) && opp.obj.y < 0.6) {
              w.hitDone = true;
              this.resolveHit(f, opp, { range: 99, dmg: f.pendingHit.dmg, type: 'special' });
              f.pendingHit = null;
              break;
            }
          }
        }
      }
      f.obj.update(dt);
      Object.assign(prev, inp);
    }

    // бойцы не проходят друг сквозь друга
    const gap = this.p2.obj.x - this.p1.obj.x;
    if (Math.abs(gap) < 0.9 && this.p1.obj.y < 0.5 && this.p2.obj.y < 0.5) {
      const push = (0.9 - Math.abs(gap)) / 2 * Math.sign(gap || 1);
      this.p1.obj.x -= push; this.p2.obj.x += push;
    }
    // разворот лицом друг к другу
    if (this.phase === 'fight') {
      this.p1.obj.setFacing(this.p2.obj.x >= this.p1.obj.x ? 1 : -1);
      this.p2.obj.setFacing(this.p1.obj.x >= this.p2.obj.x ? 1 : -1);
    }

    this.fx.update(dt);
    this.arena.embers.rotation.y += dt * 0.02;
    this.arena.portal.rotation.z += dt * 0.3;

    // камера
    const mid = (this.p1.obj.x + this.p2.obj.x) / 2;
    const dist = Math.abs(this.p1.obj.x - this.p2.obj.x);
    const targetZ = THREE.MathUtils.clamp(6.2 + dist * 0.4, 6.2, 10.5);
    this.camera.position.x += (mid * 0.75 - this.camera.position.x) * 0.06;
    this.camera.position.z += (targetZ - this.camera.position.z) * 0.05;
    this.camera.position.y = 2.6;
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - rawDt * 1.8);
    }
    this.camera.lookAt(mid * 0.75, 1.15, 0);
    this.pushHUD(false);
  }

  render() { this.renderer.render(this.scene, this.camera); }

  pushHUD(force) {
    const h = {
      p1hp: Math.max(0, Math.round(this.p1.hp)), p1max: this.p1.maxHp,
      p2hp: Math.max(0, Math.round(this.p2.hp)), p2max: this.p2.maxHp,
      timer: Math.ceil(this.timer), round: this.round, wins: [...this.wins],
      p1combo: this.p1.combo, p2combo: this.p2.combo,
      p1cd: Math.max(0, this.p1.specialCd), p2cd: Math.max(0, this.p2.specialCd),
      phase: this.phase,
    };
    const key = JSON.stringify(h);
    if (force || key !== this.lastHUD) { this.lastHUD = key; this.onHUD(h); }
  }
}
