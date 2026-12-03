import * as THREE from 'three';
import { PibsPhy6 } from '../physics/pibsphy6.js';
import { buildArena, ARENA_RADIUS } from './arena.js';
import { buildPlaceholder } from './placeholder.js';
import { loadDinosaur } from '../dinosaurs/loader.js';
import { detectSpecies, SPECIES } from './species.js';
import { prepareModel } from '../animation/rigger.js';
import { autoRig, PibsAnimus } from '../animation/pibsanimus.js';
import { paintWound, ageWounds } from './wounds.js';
import { pretty, randomOpponent } from '../dinosaurs/registry.js';

const R = ARENA_RADIUS;
const DOWN = new THREE.Vector3(0, -1, 0);
const UPV = new THREE.Vector3(0, 1, 0);

// заглушка-аниматор, если модель без меша (не бывает в наших зипах)
function stubAnim(inner) {
  let state = 'idle';
  let t = 0;
  return {
    setState(s) { state = s; },
    playOverlay() {},
    update(dt) {
      t += dt;
      if (inner) inner.position.y = Math.sin(t * 2) * 0.03;
    },
    tailStep() {},
    bones: {}, boneList: [],
  };
}

export class Game {
  constructor(canvas, { onHUD, onEnd } = {}) {
    this.onHUD = onHUD || (() => {});
    this.onEnd = onEnd || (() => {});
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 900);

    this.phy = new PibsPhy6();
    this.arena = buildArena(this.scene, this.phy);

    this.clock = new THREE.Clock();
    this.input = { x: 0, y: 0, jump: false, bite: false, swipe: false, roar: false };
    this.inputEdge = {};
    this.prevBtn = {};
    this.fighters = [];
    this.paused = false;
    this.over = false;
    this.winner = null;
    this.phase = 'intro';
    this.phaseT = 0;
    this.round = 1;
    this.timer = 99;
    this.timerAcc = 0;
    this.shiftLock = false;
    this._hudTick = 0;
    this._camDir = new THREE.Vector3(1, 0, 0);
    this._camPos = new THREE.Vector3(-30, 8, 0);
    this._ray = new THREE.Raycaster();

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
    const f1 = await this._spawn(p1Entry, -16, 0, 0, false);
    const f2 = await this._spawn(p2Entry, 16, 0, 1, true);
    this.fighters = [f1, f2];
    this.onHUD(this._hud());
  }

  async _spawn(entry, x, z, side, isCPU) {
    const sp = entry ? detectSpecies(entry.id) : { ...SPECIES.velociraptor, id: 'stub', name: 'ЗАГЛУШКА', length: 3 };
    let inner, model, mesh = null, clips = [];
    if (entry) {
      try {
        const loaded = await loadDinosaur(entry);
        const prep = prepareModel(loaded, sp);
        model = prep.model; inner = prep.inner; mesh = prep.mesh; clips = prep.clips;
      } catch (e) {
        console.error(`Не удалось загрузить ${entry.id}:`, e);
      }
    }
    if (!model) {
      const ph = buildPlaceholder(side === 0 ? 0xa0703f : 0x5f6b52);
      model = ph.model; inner = ph.inner;
      model.children[0].scale.setScalar(sp.length / 2.6);
      model.children[0].position.y = 0;
    }

    model.position.set(x, 0, z);
    this.scene.add(model);

    let rig = null;
    let anim;
    if (mesh) {
      rig = autoRig(mesh, sp);
      anim = new PibsAnimus(rig, sp);
    } else {
      anim = stubAnim(inner);
    }

    // габариты тела
    const height = sp.plan === 'quad' ? sp.length * 0.42 : sp.length * 0.36;
    const { body, half } = this.phy.addFighter({ x, z, len: sp.length, height, mass: sp.mass });

    return {
      side, isCPU, sp, entry,
      state: 'idle',
      name: entry ? sp.name : 'ЗАГЛУШКА',
      model, inner, rig, anim, clips,
      woundMesh: rig ? rig.skinned : null,
      body, half,
      hp: sp.hp, maxhp: sp.hp,
      facing: side === 0 ? 1 : -1,
      cds: { bite: 0, swipe: 0, roar: 0 },
      atk: null, hitT: 0, downT: 0, pinT: 0,
      airborne: false, latch: null,
      landPrep: false, landCrouch: 0, tripT: 0,
      ai: { mode: 'stalk', t: 0, axis: { x: 0, y: 0 }, attack: false },
      grounded: true,
      roll: 0, rollTarget: 0,
      lastYaw: 0, yawVel: 0,
      lastAttacker: null,
    };
  }

  setAxis(x, y) { this.input.x = x; this.input.y = y; }
  setAction(a, down) {
    // edge с меткой времени: короткий tap может прийти и уйти между кадрами
    // (на слабых устройствах кадры редкие) — держим его «свежим» 1с
    if (down && !this.input[a]) this.inputEdge[a] = performance.now();
    this.input[a] = down;
  }

  _edge(a, ttl = 1000) {
    const t = this.inputEdge[a];
    return !!t && performance.now() - t < ttl;
  }
  setPaused(p) { this.paused = p; }
  setShiftLock(b) { this.shiftLock = b; }

  // ================= ЛУП =================
  _loop() {
    this._raf = requestAnimationFrame(this._loop);
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    if (this.paused) { this.renderer.render(this.scene, this.camera); return; }

    const [p1, p2] = this.fighters;
    if (!p1 || !p2) { this.renderer.render(this.scene, this.camera); return; }

    // hitstop: кадр-заморозка на попадании — «вес» удара
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this._updateCamera(dt * 0.1, p1, p2);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // фазы по НАСТОЯЩЕМУ времени (dt физики ограничен для стабильности,
    // но на слабых устройствах кадры редкие — интро не должно растягиваться)
    this.phaseT += rawDt;
    if (this.phase === 'intro' && this.phaseT > 1.4) {
      this.phase = 'fight'; this.phaseT = 0;
    }
    const canAct = this.phase === 'fight' && !this.over;

    if (this.phase === 'fight' && !this.over) {
      this.timerAcc += dt;
      if (this.timerAcc >= 1) {
        this.timerAcc -= 1;
        this.timer--;
        if (this.timer <= 0) this._timeUp();
      }
    }

    if (canAct) {
      this._stepFighter(p1, p2, dt, this._playerAxis());
      this._stepAI(p2, p1, dt);
      this._stepFighter(p2, p1, dt, p2._aiAxis || { x: 0, y: 0, jump: false, bite: false, swipe: false, roar: false });
      this._resolve(p1, p2);
      this._resolve(p2, p1);
    } else {
      for (const f of this.fighters) this._postStep(f, dt);
    }

    this.phy.step(dt);
    this._updateCamera(dt, p1, p2);

    // анимация хвоста (PibsPhy6) — после всех поз
    for (const f of this.fighters) {
      const yaw = f.model.rotation.y;
      let d = yaw - f.lastYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      f.yawVel = d / Math.max(dt, 1e-4);
      f.lastYaw = yaw;
      f.anim.tailStep?.(dt, f.yawVel);
      if (f.woundMesh) ageWounds(f.woundMesh, dt);
    }

    if (this.arena.clouds) this.arena.clouds.rotation.y += dt * 0.004;

    this._hudTick -= dt;
    if (this._hudTick <= 0) { this._hudTick = 0.1; this.onHUD(this._hud()); }

    this.renderer.render(this.scene, this.camera);
  }

  _playerAxis() {
    const i = this.input;
    return {
      x: i.x, y: i.y, player: true,
      jump: i.jump || this._edge('jump', 2500),
      bite: i.bite || this._edge('bite'),
      swipe: i.swipe || this._edge('swipe'),
      roar: i.roar || this._edge('roar'),
    };
  }

  // ================= БОЕЦ =================
  _stepFighter(f, opp, dt, axis) {
    if (f.state === 'ko') { this._postStep(f, dt); return; }

    for (const k of Object.keys(f.cds)) f.cds[k] = Math.max(0, f.cds[k] - dt);
    if (f.hitT > 0) f.hitT -= dt;

    // ---- повал ----
    if (f.state === 'downed') {
      f.downT -= dt;
      f.roll += (f.rollTarget - f.roll) * Math.min(1, dt * 7);
      f.model.rotation.z = f.roll;
      if (f.downT <= 0 && f.pinT <= 0) {
        f.state = 'idle';
        f.rollTarget = 0;
      }
      this._postStep(f, dt);
      return;
    }
    // ---- спотыкание: ragdoll катится → лежим → встаём ----
    if (f.state === 'tripped') {
      const spd = Math.hypot(f.body.velocity.x, f.body.velocity.z);
      if (spd < 1.0) f.tripT += dt; else f.tripT = 0;
      f.model.quaternion.copy(f.body.quaternion);
      if (f.tripT > 0.9) {
        this.phy.disableRagdoll(f.body);
        f.body.quaternion.set(0, 0, 0, 1);
        f.model.quaternion.identity();
        f.state = 'idle';
        f.airborne = false;
        f.anim.overlay = null;
        f.landCrouch = 0.6; // слегка пригнувшись встаём
        f.tripT = 0;
      }
      this._postStep(f, dt);
      return;
    }

    // плавный возврат из повала
    if (Math.abs(f.roll) > 0.01 && f.state !== 'downed') {
      f.roll += (0 - f.roll) * Math.min(1, dt * 7);
      f.model.rotation.z = f.roll;
    }

    // ---- захват раптором ----
    if (f.latch) {
      f.latch.t -= dt;
      f.latch.tick -= dt;
      // держимся сбоку от жертвы
      const side = f.latch.side;
      const ox = Math.cos(opp.model.rotation.y) * side * (opp.sp.length * 0.35 + 0.8);
      const oz = -Math.sin(opp.model.rotation.y) * side * (opp.sp.length * 0.35 + 0.8);
      f.body.position.set(opp.body.position.x + ox, f.half.y + 0.05, opp.body.position.z + oz);
      f.body.velocity.set(0, 0, 0);
      if (f.latch.tick <= 0) {
        f.latch.tick = 0.45;
        const dmg = f.sp.dmg * 0.55;
        opp.hp = Math.max(0, opp.hp - dmg);
        this._wound(f, opp, 'scratch');
        this._knock(opp, f, 1.5, 0);
        if (opp.hp <= 0) this._ko(f, opp);
      }
      if (f.latch.t <= 0) {
        f.latch = null;
        f.state = 'idle';
        // отпрыгиваем
        const dx = f.body.position.x - opp.body.position.x;
        const dz = f.body.position.z - opp.body.position.z;
        const l = Math.hypot(dx, dz) || 1;
        this.phy.muscleLunge(f.body, dx / l, dz / l, f.sp.speed * 0.6);
        f.body.velocity.y = 6;
      }
      this._postStep(f, dt);
      return;
    }

    const dx = opp.model.position.x - f.model.position.x;
    const dz = opp.model.position.z - f.model.position.z;

    // движение относительно камеры
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    camDir.y = 0;
    if (camDir.lengthSq() < 0.001) camDir.set(1, 0, 0);
    camDir.normalize();
    const camRight = new THREE.Vector3(-camDir.z, 0, camDir.x);

    let mvX = camDir.x * axis.y + camRight.x * axis.x;
    let mvZ = camDir.z * axis.y + camRight.z * axis.x;
    const mvLen = Math.hypot(mvX, mvZ);
    if (mvLen > 1) { mvX /= mvLen; mvZ /= mvLen; }
    const moving = mvLen > 0.15;

    // КУДА СМОТРИТ МОДЕЛЬ: движемся — по направлению движения (свободно,
    // без лока); стоим/атакуем/ShiftLock — на противника (автонаводка)
    const toOpp = Math.atan2(dx, dz);
    const shiftFace = this.shiftLock && f.side === 0;
    const targetAngle = (f.atk || shiftFace || !moving) ? toOpp : Math.atan2(mvX, mvZ);
    let da = targetAngle - f.model.rotation.y;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const turnRate = f.sp.turn * (moving ? 1.5 : 0.8);
    f.model.rotation.y += da * Math.min(1, dt * turnRate);

    const b = f.body;
    const locked = f.state === 'latch' || f.state === 'airborne' || f.state === 'tripped';
    if (!locked) {
      // плавный разгон и инерция при остановке (никаких рывков)
      // в атаке «вгрызаемся» в шаг (не скользим на кусок), при отбросе — спад контроля
      const ctrl = (f.atk ? 0.45 : 1) * (f.hitT > 0 ? 0.55 : 1);
      const wantX = mvX * f.sp.speed * ctrl;
      const wantZ = mvZ * f.sp.speed * ctrl;
      const moving = Math.hypot(mvX, mvZ) > 0.05;
      const rate = moving ? 3.4 : 2.1;    // отзывчиво, но с инерцией
      const k = 1 - Math.exp(-dt * rate);
      b.velocity.x += (wantX - b.velocity.x) * k;
      b.velocity.z += (wantZ - b.velocity.z) * k;
    }

    // мягкая сепарация — не слипаемся и не зацикливаемся друг на друге
    {
      const dxS = b.position.x - opp.body.position.x;
      const dzS = b.position.z - opp.body.position.z;
      const dS = Math.hypot(dxS, dzS) || 0.001;
      const rF = (f.half.x + f.half.z) * 0.5;
      const rO = (opp.half.x + opp.half.z) * 0.5;
      const minD = (rF + rO) * 0.9;
      if (dS < minD) {
        const push = (minD - dS) * 3.5;
        b.velocity.x += (dxS / dS) * push * dt * 8;
        b.velocity.z += (dzS / dS) * push * dt * 8;
      }
    }

    // гистерезис: контакт «прыгает» (отскок решателя) — ловим землю устойчиво
    const nearGround = b.position.y <= f.half.y + 0.25;
    const slow = Math.abs(b.velocity.y) < 3.5;
    f.grounded = (nearGround && slow) || (f.grounded && nearGround && b.velocity.y < 6);

    // ---- прыжок (только раптор) ----
    // rawJump = удержание или свежий edge (tap переживает несколько кадров);
    // lock сбрасывается только при отпускании — один прыжок на одно нажатие
    const rawJump = !!axis.jump;
    if (rawJump && f.sp.jump && f.grounded && f.state !== 'airborne' && f.hitT <= 0 &&
        !this.jumpLock?.[f.side]) {
      this.jumpLock = this.jumpLock || {};
      this.jumpLock[f.side] = true;
      f.state = 'airborne';
      f.landPrep = false;
      f.anim.playOverlay('jump', 1.1);
      const l = Math.hypot(dx, dz) || 1;
      this.phy.muscleLunge(f.body, dx / l, dz / l, f.sp.speed * 1.35);
      // вытолкнуть из земли, иначе контакт решателя гасит вертикальный рывок
      b.position.y = Math.max(b.position.y, f.half.y + 0.25);
      b.velocity.y = Math.min(22, Math.max(9.5, Math.sqrt(2 * 30 * f.sp.length * 0.38)));
      f.airborne = true;
    }
    if (!rawJump) {
      this.jumpLock = this.jumpLock || {};
      this.jumpLock[f.side] = false;
    }

    // прыжок: спотыкание / приземление / захват сбоку
    if (f.state === 'airborne') {
      const dist = Math.hypot(dx, dz);
      const latchReach = f.sp.length * 0.7 + 1.8 + opp.sp.length * 0.3;

      // подготовка к приземлению: ноги выставляем вперёд-вниз
      const gy = this._groundAt(b.position.x, b.position.z).y;
      f.landPrep = (b.position.y - gy) < f.sp.length * 0.6;

      // спотыкание о камень на пути — летим в ragdoll по инерции
      let tripped = false;
      if (this.arena.obstacles) {
        for (const ob of this.arena.obstacles) {
          const ox = b.position.x - ob.x;
          const oz = b.position.z - ob.z;
          if (Math.hypot(ox, oz) < ob.r + f.half.z * 0.75 &&
              b.position.y < ob.top + f.half.y * 0.8) {
            tripped = true;
            break;
          }
        }
      }
      if (tripped) {
        f.state = 'tripped';
        f.tripT = 0;
        const vx = b.velocity.x, vz = b.velocity.z;
        const vl = Math.hypot(vx, vz) || 1;
        this.phy.enableRagdoll(b, vx / vl, vz / vl, 1.5);
        f.anim.setState('dead');
        this._postStep(f, dt);
        return;
      }

      if (f.sp.latch && opp.state !== 'downed' && opp.state !== 'ko' && dist < latchReach && !f.grounded) {
        // захват сбоку
        f.state = 'latch';
        f.anim.setState('latch');
        f.latch = { t: 1.5, tick: 0.3, side: Math.random() < 0.5 ? 1 : -1 };
        f.body.velocity.set(0, 0, 0);
      } else if (f.grounded && b.velocity.y <= 0.5) {
        f.state = 'idle';
        f.airborne = false;
        f.anim.overlay = null;
        f.landPrep = false;
        f.landCrouch = 1;             // амортизация: слегка присели
      }
    }

    // ---- границы арены ----
    const r = Math.hypot(b.position.x, b.position.z);
    if (r > R) {
      const s = R / r;
      b.position.x *= s;
      b.position.z *= s;
      b.velocity.x *= -0.3;
      b.velocity.z *= -0.3;
    }

    // ---- атаки (края кнопок) ----
    if (axis.player) {
      for (const kind of ['bite', 'swipe', 'roar']) {
        const down = !!axis[kind];
        if (down && !this.prevBtn[kind + f.side] && f.cds[kind] <= 0 && !f.atk && f.hitT <= 0 && f.state !== 'airborne') {
          this._startAttack(f, kind);
        }
        this.prevBtn[kind + f.side] = down;
      }
    } else if (axis.autoAttack || axis.autoSwipe) {
      if (axis.autoSwipe && f.cds.swipe <= 0 && !f.atk && f.hitT <= 0) {
        this._startAttack(f, 'swipe');
      } else if (f.cds.bite <= 0 && !f.atk && f.hitT <= 0) {
        this._startAttack(f, 'bite');
      }
    }

    if (f.atk) {
      f.atk.t += dt;
      const spec = this._spec(f, f.atk.kind);
      if (!f.atk.hitDone && f.atk.t >= spec.activeAt) {
        f.atk.hitDone = true;
        f.atk.active = true;
      }
      if (f.atk.active && f.atk.t > spec.activeAt + 0.14) f.atk.active = false;
      if (f.atk.t >= spec.dur) f.atk = null;
    }

    this._postStep(f, dt);
  }

  _postStep(f, dt) {
    // физика → модель
    f.model.position.set(f.body.position.x, f.body.position.y - f.half.y, f.body.position.z);
    // ragdoll: корпус кувыркается — модель следует за физическим телом
    if (f.state === 'ko' || f.state === 'tripped') {
      f.model.quaternion.copy(f.body.quaternion);
    }

    const speed = Math.hypot(f.body.velocity.x, f.body.velocity.z);
    let state = 'idle';
    if (f.state === 'ko') state = 'dead';
    else if (f.state === 'tripped') state = 'dead';
    else if (f.state === 'downed') state = 'downed';
    else if (f.state === 'latch') state = 'latch';
    else if (f.atk) state = 'attack';
    else if (speed > 0.4) state = 'move';
    f.anim.setState(state);

    if (f.landCrouch > 0) f.landCrouch = Math.max(0, f.landCrouch - dt * 2.4);

    // вспышка при попадании (жертва «горит» красным долю секунды)
    if (f.flashT > 0) {
      f.flashT -= dt;
      const k = Math.max(0, f.flashT / 0.16);
      f.model.traverse((m) => {
        if (!m.isMesh || !m.material || !m.material.emissive) return;
        const mat = m.material;
        if (!mat.userData._baseEm) mat.userData._baseEm = mat.emissive.clone();
        if (k > 0) mat.emissive.setRGB(0.85 * k, 0.22 * k, 0.1 * k);
        else mat.emissive.copy(mat.userData._baseEm);
      });
    }

    // окружение для физических ног (IK по рельефу)
    const heading = new THREE.Vector3(
      Math.sin(f.model.rotation.y), 0, Math.cos(f.model.rotation.y),
    );
    let moveDir = heading;
    if (speed > 0.9) {
      moveDir = new THREE.Vector3(f.body.velocity.x, 0, f.body.velocity.z).normalize();
    }
    const env = {
      ray: (x, z) => this._groundAt(x, z),
      moveDir, heading,
      tuck: f.state === 'airborne' && !f.landPrep,
      extend: f.state === 'airborne' && !!f.landPrep,
      crouch: f.landCrouch || 0,
    };
    f.anim.update(dt, speed, env);
  }

  /** Высота и нормаль земли под точкой (рейкаст по арене). */
  _groundAt(x, z) {
    if (!this._grRay) this._grRay = new THREE.Raycaster();
    if (!this._grOrigin) this._grOrigin = new THREE.Vector3();
    this._grOrigin.set(x, 80, z);
    this._grRay.set(this._grOrigin, DOWN);
    this._grRay.far = 160;
    try {
      const hits = this._grRay.intersectObjects(this.arena.groundMeshes || [], false);
      if (hits.length) {
        const h = hits[0];
        let n = UPV;
        if (h.face) {
          n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        }
        return { y: h.point.y, nx: n.x, ny: n.y, nz: n.z };
      }
    } catch { /* ignore */ }
    return { y: 0, nx: 0, ny: 1, nz: 0 };
  }

  _spec(f, kind, opp = null) {
    const L = f.sp.length;
    // + габарит жертвы: у крупных бойцов коллайдеры шире их «достижимой» дистанции
    const O = opp ? opp.sp.length : L;
    const reach = O * 0.35;
    if (kind === 'bite') return { range: L * 0.5 + 1.6 + reach, dmg: f.sp.dmg, cd: 0.6, dur: 0.5, activeAt: 0.2, kb: 3, kind };
    if (kind === 'swipe') return { range: L * 0.55 + 2.0 + reach, dmg: f.sp.dmg * 1.35, cd: 1.0, dur: 0.55, activeAt: 0.25, kb: 5, kind };
    return { range: L * 0.6 + 2.6 + reach, dmg: f.sp.dmg * 0.5, cd: 3.5, dur: 0.6, activeAt: 0.3, kb: 7, kind };
  }

  _startAttack(f, kind) {
    const spec = this._spec(f, kind);
    f.cds[kind] = spec.cd;
    f.atk = { kind, t: 0, hitDone: false, active: false };
    f.anim.playOverlay(kind === 'bite' ? 'bite' : kind, spec.dur);
    // рывок вперёд при выпаде — атака «идёт телом», а не на месте
    if (kind !== 'roar' && f.grounded && f.state !== 'downed') {
      const fx = Math.sin(f.model.rotation.y);
      const fz = Math.cos(f.model.rotation.y);
      this.phy.muscleLunge(f.body, fx, fz, f.sp.speed * (kind === 'swipe' ? 0.5 : 0.38));
    }
  }

  _resolve(att, vic) {
    if (!att.atk?.active) return;
    att.atk.active = false;
    if (vic.state === 'ko') return;
    const spec = this._spec(att, att.atk.kind, vic);
    const dx = vic.model.position.x - att.model.position.x;
    const dz = vic.model.position.z - att.model.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > spec.range) return;

    // автонаводка: можно слегка сбоку, но в основном перед собой
    const fx = Math.sin(att.model.rotation.y);
    const fz = Math.cos(att.model.rotation.y);
    const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
    if (dot < 0.35) return;

    const nx = dist > 0.01 ? dx / dist : fx;
    const nz = dist > 0.01 ? dz / dist : fz;

    // ---- добивание поваленного ----
    if (vic.state === 'downed') {
      const pinDmg = spec.dmg * 2.4;
      vic.hp = Math.max(0, vic.hp - pinDmg);
      vic.pinT = 1.6;
      vic.downT = Math.max(vic.downT, 2.2);
      this._wound(att, vic, 'stomp');
      this.phy.knockback(vic.body, nx, nz, 1, 0);
      if (vic.hp <= 0) this._ko(att, vic);
      return;
    }

    vic.hp = Math.max(0, vic.hp - spec.dmg);
    vic.hitT = 0.34;
    this.phy.knockback(vic.body, nx, nz, spec.kb, att.atk.kind === 'roar' ? 3 : 0);
    this._wound(att, vic, att.atk.kind === 'swipe' ? 'scratch' : 'bite');

    // ---- «вес» удара: заморозка кадра, тряска камеры, вспышка, флеш модели ----
    const heavy = spec.dmg >= 16;
    this.hitStop = Math.max(this.hitStop || 0, heavy ? 0.09 : 0.055);
    this.shake = Math.max(this.shake || 0, heavy ? 0.95 : 0.55);
    vic.flashT = 0.16;
    vic.anim.playOverlay('flinch', 0.3);

    // ---- повал боковым ударом ----
    if (att.sp.knockdown && att.atk.kind === 'swipe' && vic.state !== 'downed' &&
        vic.state !== 'ko' && Math.random() < 0.4) {
      this._knockDown(att, vic, nx, nz);
    }

    if (vic.hp <= 0) this._ko(att, vic);
  }

  _knockDown(att, vic, nx, nz) {
    vic.state = 'downed';
    vic.downT = 3.4;
    vic.pinT = 0;
    vic.hitT = 0;
    vic.atk = null;
    vic.latch = null;
    // падаем ПОДАЛЬШЕ от атакующего: локальный бок
    const toAx = att.model.position.x - vic.model.position.x;
    const toAz = att.model.position.z - vic.model.position.z;
    const ang = -vic.model.rotation.y;
    const lx = toAx * Math.cos(ang) - toAz * Math.sin(ang);
    const side = lx >= 0 ? 1 : -1;
    vic.rollTarget = side * 1.45;
    vic.body.velocity.y = 3;
    this.phy.knockback(vic.body, nx, nz, 4, 0);
  }

  /** лёгкий отбрас (для царапаний захвата) */
  _knock(vic, att, kb, lift) {
    const dx = vic.body.position.x - att.body.position.x;
    const dz = vic.body.position.z - att.body.position.z;
    const l = Math.hypot(dx, dz) || 1;
    this.phy.knockback(vic.body, dx / l, dz / l, kb, lift);
  }

  _ko(winner, victim) {
    victim.hp = 0;
    victim.state = 'ko';
    victim.latch = null;
    victim.atk = null;
    const dx = victim.model.position.x - winner.model.position.x;
    const dz = victim.model.position.z - winner.model.position.z;
    const l = Math.hypot(dx, dz) || 1;
    this.phy.enableRagdoll(victim.body, dx / l, dz / l);
    this.over = true;
    this.winner = winner.side;
    winner.anim.setState('idle');
  }

  _timeUp() {
    const w = this.fighters[0].hp === this.fighters[1].hp ? null
      : (this.fighters[0].hp > this.fighters[1].hp ? 0 : 1);
    if (w === null) { this.timer = 99; return; } // ничья — ещё раунд
    const winner = this.fighters[w];
    const loser = this.fighters[1 - w];
    this._ko(winner, loser);
  }

  // ---- раны: рейкаст по жертве → uv в текстуру ----
  _wound(att, vic, kind) {
    if (!vic.woundMesh) return;
    const origin = new THREE.Vector3(att.model.position.x, att.model.position.y + att.sp.length * 0.2, att.model.position.z);
    const target = new THREE.Vector3(vic.model.position.x, vic.model.position.y + vic.sp.length * 0.2, vic.model.position.z);
    const dir = target.sub(origin);
    const len = dir.length();
    if (len < 0.01) return;
    dir.normalize();
    this._ray.set(origin, dir);
    this._ray.far = len + vic.sp.length * 0.4;
    let hits = [];
    try { hits = this._ray.intersectObject(vic.woundMesh, false); } catch { hits = []; }
    const uv = hits[0]?.uv || { x: 0.35 + Math.random() * 0.3, y: 0.35 + Math.random() * 0.3 };
    paintWound(vic.woundMesh, uv, kind);
  }

  // ================= ИИ — живая рептилия =================
  _stepAI(f, opp, dt) {
    if (this.over || f.state === 'ko' || f.state === 'downed' || f.state === 'latch') {
      f._aiAxis = { x: 0, y: 0 };
      return;
    }
    const ai = f.ai;
    ai.t -= dt;

    const dx = opp.model.position.x - f.model.position.x;
    const dz = opp.model.position.z - f.model.position.z;
    const dist = Math.hypot(dx, dz);
    const aggr = f.sp.aiAggression;

    if (ai.t <= 0) {
      ai.t = 0.5 + Math.random() * 0.6;
      const r = Math.random();

      const L = f.sp.length;
      const biteR = this._spec(f, 'bite', opp).range;
      const swipeR = this._spec(f, 'swipe', opp).range;
      const hpF = f.hp / f.maxhp;
      const hpO = opp.hp / opp.maxhp;
      ai.jumpOne = false;
      ai.autoSwipe = false;
      ai.dodgeSide = Math.random() < 0.5 ? 1 : -1;

      if (opp.state === 'downed') {
        // добиваем поваленного — заходим и бьём
        ai.mode = dist > biteR * 0.75 ? 'stalk' : 'finish';
        if (dist <= swipeR * 0.95 && f.cds.swipe <= 0 && r < 0.7) ai.autoSwipe = true;
      } else if (opp.atk && dist < biteR * 1.3 && r < 0.5 + aggr * 0.2) {
        ai.mode = 'dodge';           // уклон от готовящегося выпада
        ai.t = 0.4;
      } else if (hpF < 0.2 && hpO > 0.5 && r < 0.55) {
        ai.mode = 'retreat';         // отступаем, только когда реально опасно
        ai.t = 0.8;
      } else if (dist <= biteR * 0.95) {
        // В ЗОНЕ: давим — атака или смещение, а не трусость
        if (f.cds.bite <= 0.25) {
          ai.mode = 'commit';
          ai.t = 1.6;
        } else {
          ai.mode = 'reposition';    // боком перестраиваемся, пока кд
          ai.t = 0.7;
        }
        if (dist <= swipeR * 0.95 && f.cds.swipe <= 0 && r < 0.35 + aggr * 0.35) {
          ai.autoSwipe = true;       // свип/нокаут-виды бьют когда готовы
          ai.mode = 'commit';
          ai.t = 1.2;
        }
      } else if (dist <= biteR * 1.9) {
        // средняя: заход на атаку / боковой заход / финт
        ai.mode = r < 0.62 ? 'commit' : r < 0.9 ? 'circle' : 'feint';
        if (ai.mode === 'commit') ai.t = 2.0;
        if (ai.mode === 'feint') { ai.phase = 0; ai.t = 1.0; }
      } else {
        // далеко: быстрый заход, без «посмотреть по сторонам»
        ai.mode = r < 0.85 ? 'stalk' : 'feint';
        if (ai.mode === 'feint') { ai.phase = 0; ai.t = 1.0; }
      }

      // раптор: прыжковый захват с дистанции
      if (f.sp.jump && dist > L * 1.2 && dist < L * 2.6 && r > 0.5) ai.jumpOne = true;
    }

    // базис относительно направления к цели
    const ux = dist > 0.01 ? dx / dist : 1;
    const uz = dist > 0.01 ? dz / dist : 0;
    let ax = 0, ay = 0; // оси камеры: y — вперёд (к цели), x — вбок

    const toCam = (wx, wz) => {
      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      camDir.y = 0; camDir.normalize();
      const camRight = new THREE.Vector3(-camDir.z, 0, camDir.x);
      return { x: wx * camRight.x + wz * camRight.z, y: wx * camDir.x + wz * camDir.z };
    };

    switch (ai.mode) {
      case 'stalk': {
        const c = toCam(ux, uz);
        ax = c.x * 0.9; ay = c.y * 0.9;
        break;
      }
      case 'reposition': {
        // боком, чуть подстраховываясь вперёд — давление не пропадает
        const px = -uz * (ai.dodgeSide || 1) + ux * 0.3;
        const pz = ux * (ai.dodgeSide || 1) + uz * 0.3;
        const c = toCam(px, pz);
        ax = c.x * 0.85; ay = c.y * 0.85;
        break;
      }
      case 'observe':
        ax = 0; ay = 0;
        break;
      case 'feint': {
        ai.phaseT = (ai.phaseT || 0) + dt;
        if (ai.phaseT < 0.4) {
          const c = toCam(ux, uz);
          ax = c.x; ay = c.y;               // рывок вперёд
        } else {
          const c = toCam(-ux, -uz);
          ax = c.x * 0.9; ay = c.y * 0.9;   // и назад
        }
        break;
      }
      case 'circle': {
        const px = -uz, pz = ux;
        const c = toCam(px, pz);
        const s = f.side === 0 ? 1 : -1;
        ax = c.x * 0.85 * s; ay = c.y * 0.85 * s;
        break;
      }
      case 'commit': {
        const range = this._spec(f, 'bite', opp).range * 0.85;
        if (dist > range) {
          const c = toCam(ux, uz);
          ax = c.x; ay = c.y;
        } else {
          ax = 0; ay = 0;
          ai.autoAttack = true;
        }
        break;
      }
      case 'dodge': {
        const px = -uz, pz = ux;               // вбок от цели
        const c = toCam(px, pz);
        const sgn = (ai.dodgeSide || 1);
        ax = c.x * sgn; ay = c.y * sgn;
        break;
      }
      case 'retreat': {
        const c = toCam(-ux, -uz);
        ax = c.x * 0.95; ay = c.y * 0.95;
        break;
      }
      case 'finish': {
        if (dist > this._spec(f, 'bite', opp).range * 0.8) {
          const c = toCam(ux, uz);
          ax = c.x; ay = c.y;
        } else {
          ai.autoAttack = true;
        }
        break;
      }
    }

    f._aiAxis = {
      x: Math.max(-1, Math.min(1, ax)),
      y: Math.max(-1, Math.min(1, ay)),
      jump: !!ai.jumpOne,
      autoAttack: !!ai.autoAttack,
      autoSwipe: !!ai.autoSwipe,
    };
    ai.autoAttack = false;
    ai.autoSwipe = false;
    ai.jumpOne = false;

    // иногда рык на средней дистанции
    if (ai.mode === 'observe' && Math.random() < 0.005 && f.cds.roar <= 0) {
      this._startAttack(f, 'roar');
    }
  }

  // ================= КАМЕРА =================
  _updateCamera(dt, p1, p2) {
    const p = p1.model.position;
    // камера ВСЕГДА за спиной модели (направление взгляда модели);
    // лока на противнике нет — модель сама смотрит по движению/в бою
    const fwd = new THREE.Vector3(
      Math.sin(p1.model.rotation.y), 0, Math.cos(p1.model.rotation.y),
    );
    const dir = fwd;
    this._camDir.lerp(dir, Math.min(1, dt * 5)).normalize();

    const L = p1.sp.length;
    const dist = Math.max(9, Math.min(22, 3 + L * 1.15));
    const h = Math.min(11, 2 + L * 0.42);
    const camTarget = new THREE.Vector3(
      p.x - this._camDir.x * dist,
      p.y + h,
      p.z - this._camDir.z * dist,
    );
    const k = 1 - Math.pow(0.002, dt);
    this._camPos.lerp(camTarget, k);
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(
      p.x + this._camDir.x * (3 + L * 0.4),
      p.y + L * 0.33 + 1.6,
      p.z + this._camDir.z * (3 + L * 0.4),
    );
    // тряска от ударов
    if (this.shake > 0.003) {
      const sh = this.shake;
      this.camera.position.x += (Math.random() - 0.5) * sh;
      this.camera.position.y += (Math.random() - 0.5) * sh * 0.6;
      this.camera.position.z += (Math.random() - 0.5) * sh;
      this.shake = sh * Math.exp(-dt * 7);
    }
  }

  _hud() {
    const [a, b] = this.fighters;
    if (!a || !b) return null;
    return {
      hp1: a.hp, max1: a.maxhp, name1: a.name,
      hp2: b.hp, max2: b.maxhp, name2: b.name,
      timer: this.timer, round: this.round,
      over: this.over, winner: this.winner,
      shift: this.shiftLock,
      downed: a.state === 'downed' || b.state === 'downed',
      tripped: a.state === 'tripped' || b.state === 'tripped',
    };
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._resize);
    this.scene.traverse((o) => {
      o.geometry?.dispose?.();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { m.map?.dispose?.(); m.dispose?.(); });
      }
    });
    this.renderer.dispose();
  }
}
