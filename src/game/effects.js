import * as THREE from 'three';

// Кровь, gore, декали, снаряды. Пул частиц + физика капель.
export class Effects {
  constructor(scene) {
    this.scene = scene;
    // --- кровь (Points) ---
    this.maxP = 900;
    this.pPos = new Float32Array(this.maxP * 3);
    this.pCol = new Float32Array(this.maxP * 3);
    this.pVel = new Float32Array(this.maxP * 3);
    this.pLife = new Float32Array(this.maxP);
    this.pMax = new Float32Array(this.maxP);
    this.pSize = new Float32Array(this.maxP);
    this.pGround = new Uint8Array(this.maxP);
    this.pCursor = 0;
    this.pPos.fill(-10); // прятать неиспользованные частицы
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.bloodMat = new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, sizeAttenuation: true });
    this.blood = new THREE.Points(geo, this.bloodMat);
    this.blood.frustumCulled = false;
    scene.add(this.blood);
    this.pCount = 0;

    // --- декали крови на полу ---
    this.decals = [];
    this.maxDecals = 90;
    const dGeo = new THREE.CircleGeometry(1, 14);
    dGeo.rotateX(-Math.PI / 2);
    this.decalGeo = dGeo;

    // --- gore-осколки (маленькие сгустки) ---
    this.chunks = [];
    this.maxChunks = 40;
    const cGeo = new THREE.IcosahedronGeometry(0.05, 0);
    this.chunkGeo = cGeo;
    this.chunkMat = new THREE.MeshStandardMaterial({ color: 0x7a0a12, roughness: 0.6 });

    // --- искры ---
    this.sparks = [];
    this.maxSparks = 60;
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.maxSparks * 3), 3));
    this.sparkGeoAttr = sGeo.getAttribute('position');
    this.sparkVel = new Float32Array(this.maxSparks * 3);
    this.sparkLife = new Float32Array(this.maxSparks);
    const sparkPos = sGeo.getAttribute('position');
    for (let i = 0; i < this.maxSparks; i++) sparkPos.setXYZ(i, 0, -10, 0);
    this.sparkPts = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xffcc66, size: 0.06, transparent: true, depthWrite: false }));
    this.sparkPts.frustumCulled = false;
    this.sparkCursor = 0;
    scene.add(this.sparkPts);

    // --- снаряды ---
    this.projectiles = [];
    // --- волны ---
    this.waves = [];
    // --- вспышки (дэш, спец) ---
    this.bursts = [];
  }

  // ============ КРОВЬ ============
  bloodSpray(x, y, z, dirX, count = 16, power = 1) {
    const base = new THREE.Color(0x8a0f1a);
    const bright = new THREE.Color(0xd41a2a);
    for (let i = 0; i < count; i++) {
      const idx = this.pCursor = (this.pCursor + 1) % this.maxP;
      this.pPos[idx * 3] = x + (Math.random() - 0.5) * 0.15;
      this.pPos[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.25;
      this.pPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.3;
      const spread = 0.9;
      this.pVel[idx * 3] = dirX * (2.2 + Math.random() * 3.5 * power) + (Math.random() - 0.5) * spread;
      this.pVel[idx * 3 + 1] = 1.5 + Math.random() * 3.2 * power;
      this.pVel[idx * 3 + 2] = (Math.random() - 0.5) * spread * 1.6;
      const c = base.clone().lerp(bright, Math.random());
      this.pCol[idx * 3] = c.r; this.pCol[idx * 3 + 1] = c.g; this.pCol[idx * 3 + 2] = c.b;
      this.pLife[idx] = this.pMax[idx] = 0.7 + Math.random() * 0.9;
      this.pSize[idx] = 1;
      this.pGround[idx] = 0;
    }
    this.recount();
  }

  arterial(x, y, z, dirX, count = 30) {
    this.bloodSpray(x, y, z, dirX, count, 1.8);
    // длинные струи
    for (let i = 0; i < 6; i++) {
      const idx = this.pCursor = (this.pCursor + 1) % this.maxP;
      this.pPos[idx * 3] = x; this.pPos[idx * 3 + 1] = y; this.pPos[idx * 3 + 2] = z;
      this.pVel[idx * 3] = dirX * (5 + Math.random() * 4);
      this.pVel[idx * 3 + 1] = 2 + Math.random() * 4;
      this.pVel[idx * 3 + 2] = (Math.random() - 0.5) * 1.5;
      this.pCol[idx * 3] = 0.85; this.pCol[idx * 3 + 1] = 0.08; this.pCol[idx * 3 + 2] = 0.12;
      this.pLife[idx] = this.pMax[idx] = 1.2;
      this.pSize[idx] = 1.6;
      this.pGround[idx] = 0;
    }
    this.recount();
  }

  recount() {
    let n = 0;
    for (let i = 0; i < this.maxP; i++) if (this.pLife[i] > 0) n++;
    this.pCount = n;
  }

  // ============ ДЕКАЛИ ============
  addDecal(x, z, size = 0.4, color = 0x5a0810) {
    const m = new THREE.Mesh(this.decalGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x, 0.015 + Math.random() * 0.004, z);
    const s = size * (0.7 + Math.random() * 0.6);
    m.scale.set(s, 1, s * (0.7 + Math.random() * 0.6));
    m.rotation.y = Math.random() * Math.PI * 2;
    m.renderOrder = 1;
    this.scene.add(m);
    this.decals.push(m);
    if (this.decals.length > this.maxDecals) {
      const old = this.decals.shift();
      this.scene.remove(old);
      old.material.dispose();
    }
  }

  // ============ GORE-ОСКОЛКИ ============
  spawnChunks(x, y, z, count = 8, power = 1) {
    for (let i = 0; i < count; i++) {
      if (this.chunks.length >= this.maxChunks) {
        const old = this.chunks.shift();
        this.scene.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(this.chunkGeo, this.chunkMat);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(0.6 + Math.random() * 1.4);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.chunks.push({
        mesh,
        vx: (Math.random() - 0.5) * 6 * power,
        vy: 2 + Math.random() * 5 * power,
        vz: (Math.random() - 0.5) * 6,
        rx: Math.random() * 8, ry: Math.random() * 8,
        life: 4 + Math.random() * 2,
        splatted: false,
      });
    }
  }

  // ============ ИСКРЫ ============
  spark(x, y, z, dirX, count = 8) {
    for (let i = 0; i < count; i++) {
      const idx = this.sparkCursor = (this.sparkCursor + 1) % this.maxSparks;
      this.sparkGeoAttr.setXYZ(idx, x, y, z);
      this.sparkVel[idx * 3] = dirX * (1.5 + Math.random() * 3) + (Math.random() - 0.5) * 2;
      this.sparkVel[idx * 3 + 1] = 1 + Math.random() * 3;
      this.sparkVel[idx * 3 + 2] = (Math.random() - 0.5) * 2;
      this.sparkLife[idx] = 0.35 + Math.random() * 0.3;
    }
  }

  // ============ СНАРЯДЫ ============
  fireball(x, y, z, dir, speed, color = 0xff6a00, side = 0) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 3, roughness: 0.3 })
    );
    mesh.position.set(x, y, z);
    const light = new THREE.PointLight(color, 6, 6);
    mesh.add(light);
    this.scene.add(mesh);
    this.projectiles.push({ mesh, vx: dir * speed, dir, side, life: 2.4, trail: 0 });
  }

  // ============ ВОЛНЫ ============
  shockwave(x, dir, side = 0) {
    const geo = new THREE.TorusGeometry(0.5, 0.07, 8, 32);
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x05d9e8, transparent: true, opacity: 0.9 }));
    mesh.position.set(x, 0.08, 0);
    this.scene.add(mesh);
    this.waves.push({ mesh, dir, side, life: 0.55, max: 0.55, hitDone: false });
  }

  // ============ ВСПЫШКИ ============
  burst(x, y, z, color, n = 14) {
    for (let i = 0; i < n; i++) {
      const idx = this.pCursor = (this.pCursor + 1) % this.maxP;
      this.pPos[idx * 3] = x; this.pPos[idx * 3 + 1] = y; this.pPos[idx * 3 + 2] = z;
      this.pVel[idx * 3] = (Math.random() - 0.5) * 7;
      this.pVel[idx * 3 + 1] = (Math.random() - 0.3) * 6;
      this.pVel[idx * 3 + 2] = (Math.random() - 0.5) * 5;
      const c = new THREE.Color(color);
      this.pCol[idx * 3] = c.r; this.pCol[idx * 3 + 1] = c.g; this.pCol[idx * 3 + 2] = c.b;
      this.pLife[idx] = this.pMax[idx] = 0.5 + Math.random() * 0.5;
      this.pSize[idx] = 0.8;
      this.pGround[idx] = 1; // не оставляет декаль
    }
    this.recount();
  }

  // ============ ОБНОВЛЕНИЕ ============
  update(dt) {
    // кровь
    let alive = 0;
    for (let i = 0; i < this.maxP; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= dt;
      if (this.pLife[i] <= 0) { this.pPos[i * 3 + 1] = -10; continue; }
      const vx = this.pVel[i * 3], vy = this.pVel[i * 3 + 1], vz = this.pVel[i * 3 + 2];
      this.pVel[i * 3 + 1] = vy - 14 * dt;
      this.pPos[i * 3] += vx * dt;
      this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
      this.pPos[i * 3 + 2] += vz * dt;
      // земля → декаль
      if (this.pPos[i * 3 + 1] <= 0.03 && this.pVel[i * 3 + 1] < 0 && !this.pGround[i]) {
        this.pGround[i] = 1;
        if (Math.random() < 0.3) this.addDecal(this.pPos[i * 3], this.pPos[i * 3 + 2], 0.18 + Math.random() * 0.25);
        this.pLife[i] = Math.min(this.pLife[i], 0.25);
        this.pPos[i * 3 + 1] = 0.03;
      }
      alive++;
    }
    this.pCount = alive;
    this.blood.geometry.attributes.position.needsUpdate = true;
    this.blood.geometry.attributes.color.needsUpdate = true;

    // декали живут до конца раунда (engine чистит)

    // gore-осколки
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      c.life -= dt;
      c.vy -= 16 * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.rx * dt;
      c.mesh.rotation.y += c.ry * dt;
      if (c.mesh.position.y <= 0.05) {
        c.mesh.position.y = 0.05;
        if (!c.splatted) {
          c.splatted = true;
          this.addDecal(c.mesh.position.x, c.mesh.position.z, 0.22, 0x6a0a12);
          c.vy *= -0.3; c.vx *= 0.5; c.vz *= 0.5;
        } else { c.vy = 0; c.vx *= 0.8; c.vz *= 0.8; }
      }
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.chunks.splice(i, 1);
      }
    }

    // искры
    let anySpark = false;
    for (let i = 0; i < this.maxSparks; i++) {
      if (this.sparkLife[i] <= 0) continue;
      anySpark = true;
      this.sparkLife[i] -= dt;
      this.sparkVel[i * 3 + 1] -= 10 * dt;
      this.sparkGeoAttr.setXYZ(i,
        this.sparkGeoAttr.getX(i) + this.sparkVel[i * 3] * dt,
        Math.max(0.02, this.sparkGeoAttr.getY(i) + this.sparkVel[i * 3 + 1] * dt),
        this.sparkGeoAttr.getZ(i) + this.sparkVel[i * 3 + 2] * dt);
      if (this.sparkLife[i] <= 0) this.sparkGeoAttr.setXYZ(i, 0, -10, 0);
    }
    if (anySpark) this.sparkGeoAttr.needsUpdate = true;

    // снаряды
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.mesh.position.x += p.vx * dt;
      p.life -= dt;
      p.trail -= dt;
      if (p.trail <= 0) {
        p.trail = 0.03;
        const idx = this.pCursor = (this.pCursor + 1) % this.maxP;
        this.pPos[idx * 3] = p.mesh.position.x; this.pPos[idx * 3 + 1] = p.mesh.position.y; this.pPos[idx * 3 + 2] = p.mesh.position.z;
        this.pVel[idx * 3] = -p.vx * 0.2; this.pVel[idx * 3 + 1] = 0.5; this.pVel[idx * 3 + 2] = 0;
        this.pCol[idx * 3] = 1; this.pCol[idx * 3 + 1] = 0.5; this.pCol[idx * 3 + 2] = 0.1;
        this.pLife[idx] = this.pMax[idx] = 0.3;
        this.pGround[idx] = 1;
        this.recount();
      }
      if (p.life <= 0 || Math.abs(p.mesh.position.x) > 11) {
        this.burst(p.mesh.position.x, p.mesh.position.y, p.mesh.position.z, 0xff6a00, 10);
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose(); p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // волны
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= dt;
      const t = 1 - w.life / w.max;
      const r = 0.5 + t * 4.5;
      w.mesh.scale.set(r, r, r);
      w.mesh.position.x += w.dir * dt * 3;
      w.mesh.material.opacity = 0.9 * (1 - t);
      if (w.life <= 0) {
        this.scene.remove(w.mesh);
        w.mesh.geometry.dispose(); w.mesh.material.dispose();
        this.waves.splice(i, 1);
      }
    }
  }

  checkProjectileHit(px, py, pr, tx, ty) {
    return Math.abs(px - tx) < pr + 0.45 && Math.abs(py - ty) < pr + 0.9;
  }

  // очистка между раундами (кровь-частицы убираем, декали оставляем — арена помнит кровь)
  clearRoundBlood() {
    this.pLife.fill(0);
    this.pPos.fill(-10);
    this.recount();
    for (const p of this.projectiles) { this.scene.remove(p.mesh); }
    this.projectiles = [];
    for (const w of this.waves) { this.scene.remove(w.mesh); }
    this.waves = [];
    for (const c of this.chunks) this.scene.remove(c.mesh);
    this.chunks = [];
  }

  clearAll() {
    this.clearRoundBlood();
    for (const d of this.decals) { this.scene.remove(d); d.material.dispose(); }
    this.decals = [];
  }
}
