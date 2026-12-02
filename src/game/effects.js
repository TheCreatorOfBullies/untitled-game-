import * as THREE from 'three';

// Частицы: кровь, искры, огонь, ударные волны, снаряды
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.projectiles = [];
    this.waves = [];
    this.max = 900;
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(this.max * 3);
    this.colors = new Float32Array(this.max * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  burst(x, y, z, colorHex, count = 20, speed = 4, life = 0.7, gravity = -9) {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count && this.particles.length < this.max; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.9);
      this.particles.push({
        x, y, z,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7 + 1.5, vz: (Math.random() - 0.5) * 2,
        life: life * (0.5 + Math.random() * 0.8), maxLife: life,
        r: col.r, g: col.g, b: col.b, gravity,
      });
    }
  }

  blood(x, y) { this.burst(x, y, 0, 0xcc0000, 26, 4.5, 0.8); this.burst(x, y, 0, 0xff2222, 12, 3, 0.6); }
  sparks(x, y) { this.burst(x, y, 0, 0xffcc33, 16, 5, 0.4, -4); }
  fire(x, y) { this.burst(x, y, 0, 0xff6600, 22, 4, 0.6, 2); this.burst(x, y, 0, 0xffcc00, 12, 3, 0.4, 2); }
  magic(x, y) { this.burst(x, y, 0, 0xb967ff, 20, 3.5, 0.6, 0); }

  fireball(x, y, dir, onHit) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xff5500, emissive: 0xff3300, emissiveIntensity: 3 })
    );
    mesh.position.set(x, y, 0);
    const light = new THREE.PointLight(0xff5500, 8, 6);
    mesh.add(light);
    this.scene.add(mesh);
    this.projectiles.push({ mesh, vx: dir * 11, life: 2.2, onHit, type: 'fireball' });
  }

  shockwave(x, dir, onHit) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.12, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xffaa00, emissive: 0xff7700, emissiveIntensity: 2.5, transparent: true })
    );
    mesh.position.set(x, 0.35, 0);
    mesh.rotation.y = Math.PI / 2;
    this.scene.add(mesh);
    this.waves.push({ mesh, vx: dir * 7, life: 1.1, onHit, type: 'slam', hitDone: false });
  }

  update(dt) {
    // частицы
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.3; }
    }
    for (let i = 0; i < this.max; i++) {
      const p = this.particles[i];
      if (p) {
        this.positions[i * 3] = p.x; this.positions[i * 3 + 1] = p.y; this.positions[i * 3 + 2] = p.z;
        const k = Math.max(0, p.life / p.maxLife);
        this.colors[i * 3] = p.r * k; this.colors[i * 3 + 1] = p.g * k; this.colors[i * 3 + 2] = p.b * k;
      } else {
        this.positions[i * 3 + 1] = -50;
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;

    // снаряды
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.mesh.position.x += pr.vx * dt;
      this.fire(pr.mesh.position.x, pr.mesh.position.y);
      if (pr.life <= 0 || Math.abs(pr.mesh.position.x) > 12) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
        if (pr.life <= 0) pr.onHit && pr.onHit(pr.mesh.position.x, false);
      }
    }
    // волны
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= dt;
      w.mesh.position.x += w.vx * dt;
      w.mesh.scale.setScalar(1 + (1.1 - w.life) * 2);
      w.mesh.material.opacity = Math.max(0, w.life);
      if (w.life <= 0 || Math.abs(w.mesh.position.x) > 11) {
        this.scene.remove(w.mesh);
        this.waves.splice(i, 1);
      }
    }
  }

  checkProjectileHit(x, y, radius, targetX, targetY) {
    return Math.abs(x - targetX) < radius && Math.abs(y - targetY) < 1.6;
  }
  checkWaveHit(x, targetX, hitDone) {
    return !hitDone && Math.abs(x - targetX) < 0.9;
  }
}
