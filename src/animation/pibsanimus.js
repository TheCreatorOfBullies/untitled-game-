import * as THREE from 'three';

/* ============================================================================
   PibsAnimus — автоматический ригер + аниматор.
   1) Определяет вид по zip (см. species.js).
   2) Строит скелет по плану тела (biped/quad), включая челюсть и хвост
      (число суставов и жёсткость — от вида).
   3) Каждой вершине назначает веса по регионам тела (хвост/голова/лапы/корпус).
   4) Анимирует процедурно: idle, ходьба/бег, укус-выпад, удар хвостом, рык,
      уклонение, прыжок (раптор), захват-царапанье (раптор), хит, повал.
============================================================================ */

const V = () => new THREE.Vector3();
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

// ---------------- АВТО-РИГ ----------------

function distToSegment(p, a, b) {
  _v.subVectors(b, a);
  const len2 = _v.lengthSq();
  if (len2 < 1e-9) return p.distanceTo(a);
  let t = ((p.x - a.x) * _v.x + (p.y - a.y) * _v.y + (p.z - a.z) * _v.z) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + _v.x * t), p.y - (a.y + _v.y * t), p.z - (a.z + _v.z * t));
}

/**
 * Строит скелет и перерисовывает geometry в SkinnedMesh.
 * @returns {{root: THREE.Bone, bones: Object, boneList: THREE.Bone[]}}
 */
export function autoRig(mesh, sp) {
  const geo = mesh.geometry;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const W = bb.max.x - bb.min.x || 1;
  const H = bb.max.y - bb.min.y || 1;
  const L = bb.max.z - bb.min.z || 1;
  const cx = (bb.min.x + bb.max.x) / 2;
  const cz = (bb.min.z + bb.max.z) / 2;

  const quad = sp.plan === 'quad';
  const hipY = quad ? H * 0.60 : H * 0.50;
  const hipZ = cz - (quad ? L * 0.20 : L * 0.08);
  const chestZ = cz + (quad ? L * 0.22 : L * 0.12);
  const neckZ = cz + L * 0.32;
  const headZ = cz + L * 0.42;
  const headY = quad ? H * 0.70 : H * 0.62;
  const legTop = quad ? H * 0.55 : H * 0.45;
  const halfW = W / 2;

  const bones = {};
  const boneList = [];
  const abs = {}; // абсолютные (mesh-local) позиции костей

  function mk2(name, x, y, z, parentName) {
    const b = new THREE.Bone();
    b.name = name;
    const p = parentName ? abs[parentName] : null;
    if (p) b.position.set(x - p.x, y - p.y, z - p.z);
    else b.position.set(x, y, z);
    if (parentName) bones[parentName].add(b);
    abs[name] = new THREE.Vector3(x, y, z);
    bones[name] = b;
    boneList.push(b);
    return b;
  }

  // --- корпус/шея/голова/челюсть ---
  const root = mk2('hips', cx, hipY, hipZ, null);
  mk2('spine1', cx, hipY + H * 0.04, hipZ + (chestZ - hipZ) * 0.4, 'hips');
  mk2('spine2', cx, hipY + H * 0.05, chestZ, 'spine1');
  mk2('neck1', cx, headY - H * 0.02, neckZ, 'spine2');
  mk2('neck2', cx, headY, neckZ + (headZ - neckZ) * 0.55, 'neck1');
  mk2('head', cx, headY + H * 0.02, headZ, 'neck2');
  mk2('jaw', cx, headY - H * 0.03, headZ - L * 0.01, 'head');

  // --- хвост ---
  const tj = sp.tail.joints;
  const tailStartZ = hipZ - L * 0.02;
  const tailEndZ = cz - L * 0.5;
  const tailStartY = hipY - H * 0.02;
  const tailEndY = hipY - H * (quad ? 0.10 : 0.18);
  let prev = 'hips';
  for (let i = 1; i <= tj; i++) {
    const t = i / tj;
    const name = `tail${i}`;
    mk2(name,
      cx,
      tailStartY + (tailEndY - tailStartY) * t,
      tailStartZ + (tailEndZ - tailStartZ) * t,
      prev);
    prev = name;
  }

  // --- лапы ---
  const legs = {};
  const legDefs = quad
    ? [
        ['FL', -halfW * 0.6, chestZ + L * 0.06, 'spine2'],
        ['FR', halfW * 0.6, chestZ + L * 0.06, 'spine2'],
        ['BL', -halfW * 0.6, hipZ - L * 0.04, 'hips'],
        ['BR', halfW * 0.6, hipZ - L * 0.04, 'hips'],
      ]
    : [
        ['BL', -halfW * 0.55, hipZ, 'hips'],
        ['BR', halfW * 0.55, hipZ, 'hips'],
      ];
  for (const [side, x, z, parent] of legDefs) {
    const kneeZ = z + (quad ? L * 0.02 : L * 0.05);
    const ankleZ = z - (quad ? L * 0.03 : L * 0.02);
    mk2(`leg${side}a`, x, hipY * 0.55, z, parent);
    mk2(`leg${side}b`, x, hipY * 0.25, kneeZ, `leg${side}a`);
    mk2(`leg${side}c`, x, H * 0.03, ankleZ, `leg${side}b`);
    legs[side] = [`leg${side}a`, `leg${side}b`, `leg${side}c`];
  }

  // --- руки (тероподы) ---
  const arms = {};
  if (sp.arms) {
    for (const s of [-1, 1]) {
      const side = s < 0 ? 'L' : 'R';
      const x = cx + s * halfW * 0.7;
      mk2(`arm${side}a`, x, hipY + H * 0.08, chestZ + L * 0.04, 'spine2');
      mk2(`arm${side}b`, x, hipY + H * 0.02, chestZ + L * 0.10, `arm${side}a`);
      arms[side] = [`arm${side}a`, `arm${side}b`];
    }
  }

  // --- сегменты для весов ---
  const P = abs;
  const seg = (boneName, a, b) => ({ bone: bones[boneName], a, b });
  const tailSegs = [];
  for (let i = 1; i <= tj; i++) {
    const a = i === 1 ? P.hips : P[`tail${i - 1}`];
    tailSegs.push(seg(`tail${i}`, a, P[`tail${i}`]));
  }
  const spineSegs = [
    seg('spine1', P.hips, P.spine1),
    seg('spine2', P.spine1, P.spine2),
    seg('neck1', P.spine2, P.neck1),
    seg('neck2', P.neck1, P.neck2),
    seg('head', P.neck2, P.head),
  ];
  const legSegs = [];
  for (const [side, chain] of Object.entries(legs)) {
    legSegs.push(seg(chain[0], P[chain[0]], P[chain[1]]));
    legSegs.push(seg(chain[1], P[chain[1]], P[chain[2]]));
    legSegs.push(seg(chain[2], P[chain[2]], P[chain[2]].clone().add(new THREE.Vector3(0, -H * 0.02, L * 0.04))));
  }
  const armSegs = [];
  for (const chain of Object.values(arms)) {
    armSegs.push(seg(chain[0], P[chain[0]], P[chain[1]]));
    armSegs.push(seg(chain[1], P[chain[1]], P[chain[1]].clone().add(new THREE.Vector3(0, -H * 0.04, L * 0.03))));
  }
  const jawSeg = seg('jaw', P.jaw, P.jaw.clone().add(new THREE.Vector3(0, -H * 0.02, L * 0.10)));

  // --- веса вершин ---
  const posAttr = geo.attributes.position;
  const n = posAttr.count;
  const skinIndex = new Uint16Array(n * 4);
  const skinWeight = new Float32Array(n * 4);
  const boneIndexOf = new Map();
  boneList.forEach((b, i) => boneIndexOf.set(b, i));

  const headZ0 = neckZ;
  const tailZ0 = hipZ - L * 0.05;

  const pick = (p, segs, count) => {
    const scored = segs.map((s) => ({ s, d: distToSegment(p, s.a, s.b) }));
    scored.sort((x, y) => x.d - y.d);
    return scored.slice(0, count);
  };

  for (let i = 0; i < n; i++) {
    const p = new THREE.Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
    let picks;
    if (p.z < tailZ0) {
      picks = pick(p, tailSegs, 2);
    } else if (p.y < legTop && legSegs.length) {
      picks = pick(p, legSegs, 2);
    } else if (p.z > headZ0 && p.y > H * 0.35) {
      const jawWanted =
        p.z > P.head.z - L * 0.02 && p.y < P.head.y - H * 0.015 && p.y > H * 0.25;
      picks = jawWanted
        ? [{ s: jawSeg, d: 0 }, { s: spineSegs[4], d: distToSegment(p, spineSegs[4].a, spineSegs[4].b) * 0.5 }]
        : pick(p, [...spineSegs.slice(3), ...armSegs], 2);
    } else {
      picks = pick(p, [...spineSegs.slice(0, 3), ...armSegs, ...legSegs], 3);
    }
    const raw = picks.map(({ s, d }) => ({ b: s.bone, w: 1 / (d + 0.02) }));
    const sum = raw.reduce((a, x) => a + x.w, 0) || 1;
    for (let k = 0; k < 4; k++) {
      const item = raw[k];
      skinIndex[i * 4 + k] = item ? boneIndexOf.get(item.b) ?? 0 : 0;
      skinWeight[i * 4 + k] = item ? item.w / sum : 0;
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));

  // --- сборка SkinnedMesh ---
  const skinned = new THREE.SkinnedMesh(geo, mesh.material);
  skinned.name = mesh.name;
  skinned.position.copy(mesh.position);
  skinned.quaternion.copy(mesh.quaternion);
  skinned.scale.copy(mesh.scale);
  skinned.castShadow = true;
  skinned.receiveShadow = true;

  const parent = mesh.parent;
  parent.add(skinned);
  parent.remove(mesh);

  skinned.add(root);
  skinned.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);
  skinned.bind(skeleton);

  return { skinned, root, bones, boneList, legs, arms, dims: { W, H, L, cx, cz, hipY, hipZ, chestZ, neckZ, headZ, headY } };
}

// ---------------- АНИМАТОР ----------------

export class PibsAnimus {
  constructor(rig, sp) {
    this.rig = rig;
    this.bones = rig.bones;
    this.legs = rig.legs;
    this.arms = rig.arms;
    this.sp = sp;
    this.state = 'idle';
    this.t = 0;
    this.phase = Math.random() * 10;
    this.speed = 0;
    this.overlay = null; // {kind, t, dur}
    this.airT = 0;

    // rest-поза
    for (const b of rig.boneList) {
      b.userData.restQ = b.quaternion.clone();
      b.userData.restP = b.position.clone();
    }
    this.tailN = sp.tail.joints;
    this.tailCur = new Array(this.tailN).fill(0);
    this.tailTarget = new Array(this.tailN).fill(0);
  }

  setState(s) {
    if (s !== this.state) { this.state = s; this.t = 0; }
  }

  playOverlay(kind, dur = 0.45) {
    this.overlay = { kind, t: 0, dur };
    if (kind === 'jump') this.airT = 0;
  }

  _set(boneName, x = 0, y = 0, z = 0) {
    const b = this.bones[boneName];
    if (!b) return;
    _e.set(x, y, z);
    b.quaternion.copy(b.userData.restQ).multiply(_q.setFromEuler(_e));
  }

  _pos(boneName, x = 0, y = 0, z = 0) {
    const b = this.bones[boneName];
    if (!b) return;
    b.position.copy(b.userData.restP);
    b.position.x += x; b.position.y += y; b.position.z += z;
  }

  _resetAll() {
    for (const b of this.rig.boneList) {
      b.quaternion.copy(b.userData.restQ);
      b.position.copy(b.userData.restP);
    }
  }

  _gait(t, amp, freq) {
    const legs = Object.values(this.legs);
    legs.forEach((chain, i) => {
      const off = i % 2 === 0 ? 0 : Math.PI;           // диагональный шаг
      const s = Math.sin(t * freq + off);
      const s2 = Math.sin(t * freq + off + 1.1);
      this._set(chain[0], s * amp, 0, 0);
      this._set(chain[1], Math.max(0, -s2) * amp * 1.4, 0, 0);
      this._set(chain[2], Math.max(0, s2) * amp * 0.5, 0, 0);
    });
    // корпус
    this._pos('hips', 0, Math.abs(Math.sin(t * freq)) * amp * 0.06 * this.rig.dims.H, 0);
    this._set('spine1', Math.sin(t * freq * 2) * 0.03, Math.sin(t * freq) * 0.05, 0);
    this._set('neck1', -0.05 + Math.sin(t * freq) * 0.04, 0, 0);
    this._set('head', Math.sin(t * freq + 1) * 0.05, Math.sin(t * freq * 0.5) * 0.08, 0);
    // руки прижаты
    for (const chain of Object.values(this.arms)) {
      this._set(chain[0], 0.3, 0, 0);
      this._set(chain[1], -0.6, 0, 0);
    }
    // хвост — цель для пружины PibsPhy6
    for (let i = 0; i < this.tailN; i++) {
      this.tailTarget[i] = Math.sin(t * freq * 0.8 - i * 0.55) * 0.09 * (1 + this.sp.tail.whip * 0.4);
    }
  }

  _idle(t) {
    const b = Math.sin(t * 1.4);
    this._pos('hips', 0, b * this.rig.dims.H * 0.012, 0);
    this._set('spine1', b * 0.03, 0, 0);
    this._set('spine2', Math.sin(t * 1.4 + 0.6) * 0.02, 0, 0);
    this._set('neck1', Math.sin(t * 1.1) * 0.05, Math.sin(t * 0.6) * 0.1, 0);
    this._set('neck2', Math.sin(t * 1.2 + 1) * 0.04, Math.sin(t * 0.5 + 1) * 0.08, 0);
    this._set('head', Math.sin(t * 0.9) * 0.04, Math.sin(t * 0.45) * 0.18, 0);
    this._set('jaw', Math.max(0, Math.sin(t * 0.5) - 0.95) * 1.4, 0, 0);
    for (const chain of Object.values(this.legs)) {
      this._set(chain[0], 0.04, 0, 0);
      this._set(chain[1], -0.08, 0, 0);
    }
    for (const chain of Object.values(this.arms)) {
      this._set(chain[0], 0.35, 0, 0);
      this._set(chain[1], -0.7, 0, 0);
    }
    for (let i = 0; i < this.tailN; i++) {
      this.tailTarget[i] = Math.sin(t * 1.1 - i * 0.5) * 0.07 * (0.5 + this.sp.tail.whip * 0.5);
    }
  }

  /** Укус-выпад (carnо) / обычный укус. */
  _bite(t01, kind) {
    const sp = this.sp;
    let coil = 0, extend = 0, jaw = 0, rootFwd = 0;
    if (kind === 'lunge') {
      // замах → выпад вперёд с открытой пастью → щелчок → возврат
      coil = t01 < 0.3 ? t01 / 0.3 : Math.max(0, 1 - (t01 - 0.3) / 0.7);
      extend = t01 < 0.3 ? 0 : Math.sin(Math.min(1, (t01 - 0.3) / 0.5) * Math.PI);
      jaw = t01 < 0.25 ? 0 : t01 < 0.55 ? (t01 - 0.25) / 0.3 : Math.max(0, 1 - (t01 - 0.55) / 0.25);
      rootFwd = extend * this.rig.dims.L * 0.10;
    } else {
      // snap: быстрый хват
      jaw = t01 < 0.4 ? t01 / 0.4 : Math.max(0, 1 - (t01 - 0.4) / 0.4);
      extend = Math.sin(t01 * Math.PI) * 0.6;
      coil = 0;
      rootFwd = extend * this.rig.dims.L * 0.05;
    }
    this._pos('hips', 0, -coil * this.rig.dims.H * 0.05, rootFwd);
    this._set('spine1', coil * 0.18 - extend * 0.22, 0, 0);
    this._set('spine2', coil * 0.15 - extend * 0.2, 0, 0);
    this._set('neck1', coil * 0.35 - extend * 0.45, 0, 0);
    this._set('neck2', coil * 0.3 - extend * 0.4, 0, 0);
    this._set('head', coil * 0.2 - extend * 0.25, 0, 0);
    this._set('jaw', jaw * 0.95, 0, 0);
    for (const chain of Object.values(this.legs)) {
      this._set(chain[0], 0.1 + coil * 0.25 - extend * 0.15, 0, 0);
      this._set(chain[1], -0.2 - coil * 0.3 + extend * 0.1, 0, 0);
    }
    for (let i = 0; i < this.tailN; i++) {
      this.tailTarget[i] = (0.12 + extend * 0.25) * Math.min(1, (i + 1) / 3) * (0.5 + sp.tail.whip * 0.5);
    }
  }

  /** Удар хвостом. */
  _swipe(t01) {
    const w = Math.sin(t01 * Math.PI);
    this._set('spine1', 0, w * 0.35, 0);
    this._set('spine2', 0, w * 0.4, 0);
    this._set('neck1', 0, -w * 0.15, 0);
    for (let i = 0; i < this.tailN; i++) {
      const whip = this.sp.tail.whip;
      this.tailTarget[i] = Math.sin(t01 * Math.PI * (1 + i * 0.18)) * (0.35 + i * 0.14) * whip;
    }
    for (const chain of Object.values(this.legs)) {
      this._set(chain[0], 0.08, 0, 0);
    }
  }

  _roar(t01) {
    const w = Math.sin(t01 * Math.PI);
    this._set('spine1', -w * 0.15, 0, 0);
    this._set('neck1', -w * 0.4, 0, 0);
    this._set('neck2', -w * 0.3, 0, 0);
    this._set('head', -w * 0.25, 0, 0);
    this._set('jaw', w * 0.9, 0, 0);
    this._pos('hips', 0, w * this.rig.dims.H * 0.04, 0);
    for (let i = 0; i < this.tailN; i++) this.tailTarget[i] = w * 0.2 * (i / this.tailN);
  }

  /** Прыжок-выпад (раптор): разбег-оттолкновение → полёт → приземление. */
  _jump(t01) {
    // фаза полёта: тело вытянуто, лапы подобраны, хвост вверх
    const fly = Math.sin(Math.min(1, t01) * Math.PI);
    this._set('spine1', -fly * 0.15, 0, 0);
    this._set('spine2', -fly * 0.1, 0, 0);
    this._set('neck1', -fly * 0.2, 0, 0);
    this._set('head', -fly * 0.1, 0, 0);
    this._set('jaw', fly * 0.5, 0, 0);
    const legs = Object.values(this.legs);
    legs.forEach((chain, i) => {
      const tuck = i < 2 ? -0.9 : -1.2; // задние поджаты сильнее
      this._set(chain[0], fly * tuck, 0, 0);
      this._set(chain[1], fly * 1.4, 0, 0);
      this._set(chain[2], -fly * 0.5, 0, 0);
    });
    for (const chain of Object.values(this.arms)) {
      this._set(chain[0], -fly * 1.2, 0, fly * 0.4);
      this._set(chain[1], -fly * 0.8, 0, 0);
    }
    for (let i = 0; i < this.tailN; i++) this.tailTarget[i] = fly * 0.18 * (i / this.tailN + 0.3);
  }

  /** Захват на боку + царапанье (раптор). */
  _latch(t) {
    const s = Math.sin(t * 18);
    this._set('spine1', 0.1, s * 0.15, 0);
    this._set('neck1', 0.35, 0, 0);
    this._set('jaw', 0.5 + Math.abs(s) * 0.4, 0, 0);
    const arms = Object.values(this.arms);
    arms.forEach((chain, i) => {
      const sw = Math.sin(t * 18 + i * Math.PI);
      this._set(chain[0], -0.8 + sw * 0.7, 0, 0);
      this._set(chain[1], -1.0 + Math.max(0, sw) * 0.9, 0, 0);
    });
    const legs = Object.values(this.legs);
    legs.forEach((chain) => {
      this._set(chain[0], -0.7, 0, 0);
      this._set(chain[1], 1.1, 0, 0);
    });
    for (let i = 0; i < this.tailN; i++) this.tailTarget[i] = Math.sin(t * 10 - i * 0.4) * 0.2;
  }

  _flinch() {
    this._set('spine1', 0.2, 0, 0);
    this._set('spine2', 0.15, 0, 0);
    this._set('neck1', 0.3, 0.1, 0);
    this._set('head', 0.25, 0.1, 0);
    for (const chain of Object.values(this.legs)) {
      this._set(chain[0], -0.15, 0, 0);
      this._set(chain[1], 0.3, 0, 0);
    }
    for (let i = 0; i < this.tailN; i++) this.tailTarget[i] = 0.15;
  }

  _downedPose() {
    // лежит на боку (крен делает движок на model), лапы вверх, шея сверху
    const legs = Object.values(this.legs);
    legs.forEach((chain, i) => {
      this._set(chain[0], -0.5 - (i % 2) * 0.2, 0, 0.6);
      this._set(chain[1], 0.9, 0, 0);
      this._set(chain[2], -0.3, 0, 0);
    });
    this._set('neck1', 0.25, 0.2, 0);
    this._set('neck2', 0.2, 0.15, 0);
    this._set('head', 0.15, 0.2, 0);
    this._set('jaw', 0.3, 0, 0);
    this._set('spine1', 0, 0.15, 0);
    for (let i = 0; i < this.tailN; i++) this.tailTarget[i] = 0.12 * Math.sin(i * 0.9);
  }

  _deadPose() {
    const legs = Object.values(this.legs);
    legs.forEach((chain) => {
      this._set(chain[0], 0.4, 0, 0.5);
      this._set(chain[1], 0.7, 0, 0);
    });
    this._set('jaw', 0.5, 0, 0);
    this._set('neck1', 0.3, 0.1, 0);
    for (let i = 0; i < this.tailN; i++) this.tailTarget[i] = 0.08;
  }

  update(dt, speed) {
    this.speed = speed;
    this.phase += dt * (1.5 + speed * 1.1);
    this.t += dt;
    if (this.overlay) {
      this.overlay.t += dt;
      if (this.overlay.t >= this.overlay.dur && this.overlay.kind !== 'jump') this.overlay = null;
    }

    this._resetAll();

    if (this.state === 'downed') {
      this._downedPose();
    } else if (this.state === 'dead') {
      this._deadPose();
    } else if (this.state === 'latch') {
      this._latch(this.t);
    } else if (this.overlay) {
      const t01 = Math.min(1, this.overlay.t / this.overlay.dur);
      const k = this.overlay.kind;
      if (k === 'bite') this._bite(t01, this.sp.bite);
      else if (k === 'swipe') this._swipe(t01);
      else if (k === 'roar') this._roar(t01);
      else if (k === 'jump') this._jump(t01);
      else this._idle(this.phase);
    } else if (speed > 0.4) {
      const run = speed > this.sp.speed * 0.75;
      this._gait(this.phase, run ? 0.85 : 0.55, run ? 9 : 6.5);
    } else {
      this._idle(this.phase);
    }
  }

  /**
   * Применить пружинную динамику хвоста (PibsPhy6: вес/инерция/жёсткость).
   *Вызывается движком после update — хвост отстаёт и «хлестает» по-разному.
   */
  tailStep(dt, bodyYawVel = 0) {
    const st = this.sp.tail.stiffness;         // 0.2 = хлыст, 0.8 = жёсткий
    const k = 1 - Math.exp(-dt * (4 + st * 18));
    for (let i = 0; i < this.tailN; i++) {
      // инерция корпуса сильнее двигает основание хвоста
      const inertia = bodyYawVel * (1 - st) * 0.35 * ((i + 1) / this.tailN);
      const target = this.tailTarget[i] + inertia;
      this.tailCur[i] += (target - this.tailCur[i]) * k;
      const name = `tail${i + 1}`;
      const b = this.bones[name];
      if (b) {
        _e.set(0, this.tailCur[i], 0);
        b.quaternion.copy(b.userData.restQ).multiply(_q.setFromEuler(_e));
      }
    }
  }
}
