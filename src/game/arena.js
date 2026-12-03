import * as THREE from 'three';
import { addPlatform } from '../physics/world.js';

/** АРЕНА: круглый помост, колонны, свет. Физическая платформа + визуал. */
export function buildArena(scene, world, radius = 14) {
  // помост
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius + 0.6, 1, 64),
    new THREE.MeshStandardMaterial({ color: 0x6a5c46, roughness: 0.92, metalness: 0.05 }),
  );
  floor.position.y = -0.5;
  floor.receiveShadow = true;
  scene.add(floor);

  // светящееся кольцо по краю
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.14, 10, 120),
    new THREE.MeshBasicMaterial({ color: 0x8a6a2e }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.03;
  scene.add(ring);

  // круги на полу
  for (const r of [4, 8]) {
    const c = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.04, 6, 80),
      new THREE.MeshBasicMaterial({ color: 0x4a4030, transparent: true, opacity: 0.7 }),
    );
    c.rotation.x = Math.PI / 2;
    c.position.y = 0.02;
    scene.add(c);
  }

  // внешний тёмный грунт
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshStandardMaterial({ color: 0x241c14 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.02;
  ground.receiveShadow = true;
  scene.add(ground);

  // колонны вокруг
  const pilMat = new THREE.MeshStandardMaterial({ color: 0x554a3a, roughness: 1 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 6, 8), pilMat);
    pil.position.set(Math.cos(a) * (radius + 3), 3, Math.sin(a) * (radius + 3));
    pil.castShadow = true;
    scene.add(pil);
  }

  // свет
  scene.add(new THREE.HemisphereLight(0x8a7a60, 0x2a1e14, 0.55));
  const sun = new THREE.DirectionalLight(0xffd9a8, 1.35);
  sun.position.set(12, 20, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const c = sun.shadow.camera;
  c.left = -25; c.right = 25; c.top = 25; c.bottom = -25;
  c.near = 1; c.far = 60;
  scene.add(sun);
  const rim = new THREE.PointLight(0xff8a3a, 70, 70);
  rim.position.set(0, 7, -12);
  scene.add(rim);
  const rim2 = new THREE.PointLight(0xffb060, 45, 70);
  rim2.position.set(0, 7, 12);
  scene.add(rim2);

  // физика: коробка-платформа (радиус держим clamp'ом в движке)
  addPlatform(world, radius, radius, 0);
  return { radius };
}
