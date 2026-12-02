import * as THREE from 'three';

// Процедурный 3D-боец с рогами: иерархия костей + анимация кодом (без внешних моделей)
function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35, ...opts });
}
function capsule(r, len, material) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), material);
  m.castShadow = true;
  return m;
}
function box(w, h, d, material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.castShadow = true;
  return m;
}

export class Fighter3D {
  constructor(scene, def, facing = 1) {
    this.def = def;
    this.facing = facing;
    this.state = 'idle';
    this.stateTime = 0;
    this.walkPhase = 0;
    this.moving = 0; // -1 назад, 0 стоит, 1 вперёд
    this.airY = 0;
    const c = def.colors;
    this.mArmor = mat(c.armor, { metalness: 0.65, roughness: 0.35 });
    this.mCloth = mat(c.cloth, { roughness: 0.85, metalness: 0.05 });
    this.mSkin = mat(c.skin, { roughness: 0.7, metalness: 0.05 });
    this.mHorn = mat(c.horn, { roughness: 0.4, metalness: 0.1 });
    this.mEye = new THREE.MeshStandardMaterial({ color: c.eye, emissive: c.eye, emissiveIntensity: 3, roughness: 0.3 });

    this.root = new THREE.Group();
    this.fall = new THREE.Group();
    this.root.add(this.fall);
    this.root.rotation.y = facing > 0 ? 0 : Math.PI;

    // --- таз ---
    this.hips = new THREE.Group();
    this.hips.position.y = 1.0;
    this.fall.add(this.hips);
    const pelvis = box(0.34, 0.22, 0.4, this.mCloth);
    this.hips.add(pelvis);
    const belt = box(0.38, 0.08, 0.44, this.mArmor);
    belt.position.y = 0.1;
    this.hips.add(belt);

    // --- торс ---
    this.torso = new THREE.Group();
    this.torso.position.y = 0.14;
    this.hips.add(this.torso);
    const chest = capsule(0.21, 0.34, this.mArmor);
    chest.position.y = 0.28;
    this.torso.add(chest);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), this.mEye);
    core.position.set(0.16, 0.3, 0);
    this.torso.add(core);
    // наплечники
    for (const s of [-1, 1]) {
      const pad = box(0.2, 0.12, 0.22, this.mArmor);
      pad.position.set(0, 0.5, s * 0.3);
      this.torso.add(pad);
    }

    // --- голова с рогами ---
    this.head = new THREE.Group();
    this.head.position.y = 0.62;
    this.torso.add(this.head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), this.mSkin);
    skull.scale.set(1.1, 1.05, 0.95);
    skull.castShadow = true;
    this.head.add(skull);
    const jaw = box(0.2, 0.1, 0.18, this.mSkin);
    jaw.position.set(0.06, -0.1, 0);
    this.head.add(jaw);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.34, 10), this.mHorn);
      horn.castShadow = true;
      horn.position.set(-0.04, 0.2, s * 0.13);
      horn.rotation.x = s * -0.5;
      horn.rotation.z = 0.35;
      this.head.add(horn);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), this.mEye);
      eye.position.set(0.13, 0.03, s * 0.07);
      this.head.add(eye);
    }
    // шлем-полоса
    const band = box(0.3, 0.06, 0.34, this.mArmor);
    band.position.y = 0.08;
    this.head.add(band);

    // --- руки ---
    const mkArm = (side) => {
      const sh = new THREE.Group();
      sh.position.set(0, 0.48, side * 0.3);
      this.torso.add(sh);
      const upper = capsule(0.07, 0.2, this.mSkin);
      upper.position.y = -0.16;
      sh.add(upper);
      const el = new THREE.Group();
      el.position.y = -0.32;
      sh.add(el);
      const fore = capsule(0.06, 0.18, this.mArmor);
      fore.position.y = -0.14;
      el.add(fore);
      const fist = box(0.12, 0.12, 0.12, this.mSkin);
      fist.position.y = -0.3;
      el.add(fist);
      return { sh, el };
    };
    this.armL = mkArm(-1);
    this.armR = mkArm(1);

    // --- ноги ---
    const mkLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(0, -0.08, side * 0.13);
      this.hips.add(hip);
      const thigh = capsule(0.09, 0.24, this.mCloth);
      thigh.position.y = -0.22;
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.y = -0.46;
      hip.add(knee);
      const shin = capsule(0.075, 0.24, this.mArmor);
      shin.position.y = -0.22;
      knee.add(shin);
      const foot = box(0.24, 0.09, 0.13, this.mCloth);
      foot.position.set(0.05, -0.46, 0);
      knee.add(foot);
      return { hip, knee };
    };
    this.legL = mkLeg(-1);
    this.legR = mkLeg(1);

    // --- плащ ---
    this.cape = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.9, 6, 6),
      new THREE.MeshStandardMaterial({ color: c.cape, side: THREE.DoubleSide, roughness: 0.9 })
    );
    this.cape.position.set(-0.2, 0.15, 0);
    this.cape.rotation.x = 0.25;
    this.torso.add(this.cape);

    scene.add(this.root);
    this.applyPose(this.poseFor('idle'), 1);
  }

  setState(s) { if (this.state !== s) { this.state = s; this.stateTime = 0; } }
  get x() { return this.root.position.x; }
  set x(v) { this.root.position.x = v; }
  get y() { return this.root.position.y; }
  set y(v) { this.root.position.y = v; }
  setFacing(f) { this.facing = f; this.root.rotation.y = f > 0 ? 0 : Math.PI; }

  poseFor(state) {
    // Базовые позы: углы суставов (радианы)
    const P = {
      hipsY: 1.0, torsoZ: 0, torsoY: 0, headZ: 0,
      shL: 0.15, elL: -0.9, shR: 0.15, elR: -0.9,
      hipL: 0, kneeL: 0, hipR: 0, kneeR: 0, fallZ: 0,
    };
    switch (state) {
      case 'idle': P.hipsY = 0.96; P.shL = 0.5; P.elL = -1.2; P.shR = 0.5; P.elR = -1.2; P.hipL = 0.15; P.hipR = -0.15; P.kneeL = -0.2; P.kneeR = -0.2; break;
      case 'walk': P.hipsY = 0.94; P.shL = 0.4; P.elL = -1.0; P.shR = 0.4; P.elR = -1.0; break;
      case 'punch': P.torsoY = 0.55; P.shR = 1.5; P.elR = -0.05; P.shL = 0.3; P.elL = -1.4; P.hipsY = 0.95; break;
      case 'kick': P.torsoZ = 0.25; P.hipR = 1.45; P.kneeR = -0.05; P.shL = -0.4; P.shR = -0.4; P.hipsY = 0.92; break;
      case 'block': P.hipsY = 0.9; P.shL = 0.85; P.elL = -1.9; P.shR = 0.85; P.elR = -1.9; P.torsoZ = -0.12; break;
      case 'hit': P.torsoZ = 0.35; P.headZ = 0.3; P.shL = -0.3; P.shR = -0.3; P.elL = -0.4; P.elR = -0.4; P.hipsY = 0.98; break;
      case 'special': P.shL = 1.2; P.shR = 1.2; P.elL = -0.2; P.elR = -0.2; P.torsoZ = -0.2; break;
      case 'fatality': P.hipsY = 0.6; P.shR = 1.6; P.elR = -0.1; P.torsoZ = -0.4; P.hipL = 0.9; P.kneeL = -1.2; P.hipR = 0.4; P.kneeR = -0.6; break;
      case 'ko': P.fallZ = Math.PI / 2; P.hipsY = 0.35; P.shL = -0.5; P.shR = 0.4; P.hipL = 0.3; P.hipR = -0.2; break;
      case 'win': P.shR = 2.6; P.elR = -0.3; P.torsoZ = -0.15; break;
    }
    return P;
  }

  applyPose(p, k = 0.2) {
    const lerp = (obj, prop, target) => { obj[prop] += (target - obj[prop]) * k; };
    lerp(this.hips.position, 'y', p.hipsY);
    lerp(this.torso.rotation, 'z', p.torsoZ);
    lerp(this.torso.rotation, 'y', p.torsoY);
    lerp(this.head.rotation, 'z', p.headZ);
    lerp(this.armL.sh.rotation, 'z', p.shL);
    lerp(this.armL.el.rotation, 'z', p.elL);
    lerp(this.armR.sh.rotation, 'z', p.shR);
    lerp(this.armR.el.rotation, 'z', p.elR);
    lerp(this.legL.hip.rotation, 'z', p.hipL);
    lerp(this.legL.knee.rotation, 'z', p.kneeL);
    lerp(this.legR.hip.rotation, 'z', p.hipR);
    lerp(this.legR.knee.rotation, 'z', p.kneeR);
    lerp(this.fall.rotation, 'z', p.fallZ);
  }

  update(dt) {
    this.stateTime += dt;
    const t = this.stateTime;
    let pose = this.poseFor(this.state);
    const speed = this.state === 'ko' ? 3 : 14;

    if (this.state === 'idle') {
      const b = Math.sin(performance.now() * 0.003) * 0.02;
      pose.hipsY += b;
      pose.shL += Math.sin(performance.now() * 0.003) * 0.05;
      pose.shR += Math.sin(performance.now() * 0.003 + 1) * 0.05;
    }
    if (this.state === 'walk' && this.moving !== 0) {
      this.walkPhase += dt * 11;
      const s = Math.sin(this.walkPhase);
      pose.hipL = s * 0.65; pose.hipR = -s * 0.65;
      pose.kneeL = Math.max(0, -s) * 0.7; pose.kneeR = Math.max(0, s) * 0.7;
      pose.shL = 0.4 - s * 0.25; pose.shR = 0.4 + s * 0.25;
      pose.hipsY = 0.94 + Math.abs(Math.cos(this.walkPhase)) * 0.03;
    }
    if (this.state === 'punch') {
      const k = Math.min(1, t / 0.32);
      const ext = Math.sin(k * Math.PI);
      pose.shR = 0.5 + ext * 1.1; pose.elR = -1.2 + ext * 1.25;
      pose.torsoY = ext * 0.6;
    }
    if (this.state === 'kick') {
      const k = Math.min(1, t / 0.45);
      const ext = Math.sin(k * Math.PI);
      pose.hipR = ext * 1.5; pose.kneeR = -0.2 + ext * 0.25;
      pose.torsoZ = 0.1 + ext * 0.25;
    }
    if (this.state === 'special') {
      const k = Math.min(1, t / 0.5);
      const ext = Math.sin(k * Math.PI);
      pose.shL = 0.5 + ext * 0.9; pose.shR = 0.5 + ext * 0.9;
      pose.torsoZ = -0.1 - ext * 0.15;
    }
    if (this.state === 'fatality') {
      const k = Math.min(1, t / 0.7);
      pose.shR = 0.5 + k * 1.2; pose.torsoZ = -0.1 - k * 0.35;
    }
    // плащ развевается
    this.cape.rotation.x = 0.25 + Math.sin(performance.now() * 0.002) * 0.08 + (this.moving !== 0 ? 0.25 : 0);
    this.applyPose(pose, 1 - Math.exp(-dt * speed));
  }

  reset(x, facing) {
    this.root.position.set(x, 0, 0);
    this.fall.rotation.z = 0;
    this.setFacing(facing);
    this.setState('idle');
    this.moving = 0;
    this.applyPose(this.poseFor('idle'), 1);
  }

  dispose(scene) { scene.remove(this.root); }
}
