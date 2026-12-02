import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const V = (x, y, z) => new CANNON.Vec3(x, y, z);

// Рэгдолл на cannon-es: сегменты тела + разрушаемые суставы (для gore/фаталити)
export class RagdollSystem {
  constructor(scene) {
    this.scene = scene;
    this.world = new CANNON.World({ gravity: V(0, -24, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;
    const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(ground);
    for (const s of [-1, 1]) {
      const wall = new CANNON.Body({ mass: 0, shape: new CANNON.Box(V(0.3, 5, 8)) });
      wall.position.set(s * 9.4, 2.5, 0);
      this.world.addBody(wall);
    }
    this.segs = new Map();
    this.joints = []; // {c, parts:[a,b], tag}
    this.group = null;
    this.life = 0;
    this.mats = [];
    this.geoms = [];
  }

  spawn({ x, facing, colors, detach = null, boost = null }) {
    this.clear();
    const g = new THREE.Group();
    this.scene.add(g);
    this.group = g;
    this.life = 0;
    const armor = new THREE.MeshStandardMaterial({ color: colors.armor, roughness: 0.5, metalness: 0.35, transparent: true });
    const skin = new THREE.MeshStandardMaterial({ color: 0xb08050, roughness: 0.7, transparent: true });
    const hornM = new THREE.MeshStandardMaterial({ color: colors.horn, roughness: 0.4, transparent: true });
    const eyeM = new THREE.MeshStandardMaterial({ color: colors.eye, emissive: colors.eye, emissiveIntensity: 3, transparent: true });
    this.mats = [armor, skin, hornM, eyeM];

    const mk = (name, half, mass, pos, geom, mat) => {
      const body = new CANNON.Body({ mass, shape: new CANNON.Box(V(half[0], half[1], half[2])), position: V(x + pos[0], pos[1], pos[2]) });
      body.linearDamping = 0.12;
      body.angularDamping = 0.5;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = true;
      g.add(mesh);
      this.segs.set(name, { body, mesh, half });
      this.world.addBody(body);
      this.geoms.push(geom);
      return body;
    };

    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    mk('pelvis', [0.16, 0.12, 0.13], 4, [0, 1.0, 0], box(0.32, 0.24, 0.26), armor);
    mk('chest', [0.17, 0.15, 0.14], 5, [0, 1.3, 0], box(0.34, 0.3, 0.28), armor);
    const headBody = mk('head', [0.13, 0.14, 0.13], 2.5, [0, 1.62, 0], new THREE.SphereGeometry(0.15, 10, 10), skin);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.26, 8), hornM);
      horn.position.set(s * 0.08, 0.14, 0.03);
      horn.rotation.z = s * -0.4;
      this.segs.get('head').mesh.add(horn);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeM);
      eye.position.set(s * 0.055, 0.03, 0.12);
      this.segs.get('head').mesh.add(eye);
      this.geoms.push(horn.geometry, eye.geometry);
    }
    mk('upperArmL', [0.055, 0.14, 0.055], 1.2, [0, 1.18, -0.26], new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), armor);
    mk('lowerArmL', [0.05, 0.13, 0.05], 0.9, [0, 0.88, -0.26], new THREE.CapsuleGeometry(0.05, 0.14, 4, 8), armor);
    mk('upperArmR', [0.055, 0.14, 0.055], 1.2, [0, 1.18, 0.26], new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), armor);
    mk('lowerArmR', [0.05, 0.13, 0.05], 0.9, [0, 0.88, 0.26], new THREE.CapsuleGeometry(0.05, 0.14, 4, 8), armor);
    mk('upperLegL', [0.08, 0.17, 0.08], 2.4, [0, 0.62, -0.1], new THREE.CapsuleGeometry(0.075, 0.2, 4, 8), armor);
    mk('lowerLegL', [0.07, 0.17, 0.07], 1.6, [0, 0.24, -0.1], new THREE.CapsuleGeometry(0.065, 0.2, 4, 8), armor);
    mk('upperLegR', [0.08, 0.17, 0.08], 2.4, [0, 0.62, 0.1], new THREE.CapsuleGeometry(0.075, 0.2, 4, 8), armor);
    mk('lowerLegR', [0.07, 0.17, 0.07], 1.6, [0, 0.24, 0.1], new THREE.CapsuleGeometry(0.065, 0.2, 4, 8), armor);

    const link = (a, b, pa, pb, angle, tag) => {
      const A = this.segs.get(a).body, B = this.segs.get(b).body;
      const c = new CANNON.ConeTwistConstraint(A, B, {
        pivotA: V(...pa), pivotB: V(...pb),
        axisA: V(0, 1, 0), axisB: V(0, 1, 0),
        angle, twistAngle: angle * 0.6,
      });
      this.world.addConstraint(c);
      this.joints.push({ c, parts: [a, b], tag });
    };
    link('pelvis', 'chest', [0, 0.12, 0], [0, -0.15, 0], 0.5, 'spine');
    link('chest', 'head', [0, 0.15, 0], [0, -0.14, 0], 0.7, 'neck');
    for (const s of ['L', 'R']) {
      const z = s === 'L' ? -0.17 : 0.17;
      const zArm = s === 'L' ? -0.26 : 0.26;
      link('chest', `upperArm${s}`, [0, 0.1, z], [0, 0.14, 0], 1.1, `shoulder${s}`);
      link(`upperArm${s}`, `lowerArm${s}`, [0, -0.14, 0], [0, 0.13, 0], 1.0, `elbow${s}`);
      link('pelvis', `upperLeg${s}`, [0, -0.12, s === 'L' ? -0.1 : 0.1], [0, 0.17, 0], 0.9, `hip${s}`);
      link(`upperLeg${s}`, `lowerLeg${s}`, [0, -0.17, 0], [0, 0.17, 0], 0.9, `knee${s}`);
    }

    // стартовый импульс от последнего удара
    const b = boost || { x: 0, y: 2, z: 0 };
    for (const { body } of this.segs.values()) {
      body.velocity.set(b.x, b.y, b.z);
      body.angularVelocity.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    }
    if (detach) this.detach(detach, facing);
    return this;
  }

  detach(kind, facing = 1) {
    const kill = (pred) => {
      for (let i = this.joints.length - 1; i >= 0; i--) {
        if (pred(this.joints[i])) {
          this.world.removeConstraint(this.joints[i].c);
          this.joints.splice(i, 1);
        }
      }
    };
    const part = (n) => this.segs.get(n);
    if (kind === 'head') {
      kill((j) => j.tag === 'neck');
      const h = part('head').body;
      h.velocity.set(-facing * 2, 7, (Math.random() - 0.5) * 3);
      h.angularVelocity.set(12, 8, 5);
      return { pos: new THREE.Vector3(h.position.x, h.position.y, h.position.z) };
    }
    if (kind === 'arm') {
      kill((j) => j.tag === 'shoulderR' || j.tag === 'elbowR');
      const a = part('upperArmR').body, l = part('lowerArmR').body;
      a.velocity.set(facing * 3, 6, 4); a.angularVelocity.set(8, 4, 10);
      l.velocity.set(facing * 4, 5, 5); l.angularVelocity.set(10, 6, 8);
      return { pos: new THREE.Vector3(a.position.x, a.position.y, a.position.z) };
    }
    if (kind === 'burst') {
      kill(() => true);
      let n = 0;
      for (const { body } of this.segs.values()) {
        body.velocity.set((Math.random() - 0.5) * 10, 4 + Math.random() * 6, (Math.random() - 0.5) * 10);
        body.angularVelocity.set((Math.random() - 0.5) * 15, (Math.random() - 0.5) * 15, (Math.random() - 0.5) * 15);
        n++;
      }
      return { pos: new THREE.Vector3(part('chest').body.position.x, 1.2, 0), count: n };
    }
    return null;
  }

  getPos(name) {
    const s = this.segs.get(name);
    return s ? new THREE.Vector3(s.body.position.x, s.body.position.y, s.body.position.z) : null;
  }

  update(dt) {
    if (!this.group || dt <= 0) return;
    this.life += dt;
    this.world.step(1 / 60, Math.min(dt, 0.05), 3);
    for (const { body, mesh } of this.segs.values()) {
      mesh.position.copy(body.position);
      mesh.quaternion.copy(body.quaternion);
    }
    if (this.life > 6.5) {
      const o = Math.max(0, 1 - (this.life - 6.5) / 1.5);
      for (const m of this.mats) m.opacity = o;
      if (o <= 0) this.clear();
    }
  }

  clear() {
    for (const j of this.joints) this.world.removeConstraint(j.c);
    this.joints = [];
    for (const { body } of this.segs.values()) this.world.removeBody(body);
    this.segs = new Map();
    if (this.group) { this.scene.remove(this.group); this.group = null; }
    for (const g of this.geoms) g.dispose();
    this.geoms = [];
    for (const m of this.mats) m.dispose();
    this.mats = [];
    this.life = 0;
  }
}
