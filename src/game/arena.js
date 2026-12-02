import * as THREE from 'three';

// Арена: неоновый пол, колонны, портал, туман, свет с тенями
function floorTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#0d0a18';
  x.fillRect(0, 0, 512, 512);
  x.strokeStyle = 'rgba(185,103,255,0.35)';
  x.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke();
  }
  x.strokeStyle = 'rgba(255,42,109,0.8)';
  x.lineWidth = 6;
  x.strokeRect(6, 6, 500, 500);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  return t;
}

export function buildArena(scene) {
  scene.fog = new THREE.FogExp2(0x07030d, 0.028);
  scene.background = new THREE.Color(0x07030d);

  const hemi = new THREE.HemisphereLight(0xb967ff, 0x1a0a0a, 0.7);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 1.6);
  dir.position.set(4, 10, 6);
  dir.castShadow = true;
  dir.shadow.mapSize.set(2048, 2048);
  dir.shadow.camera.left = -12; dir.shadow.camera.right = 12;
  dir.shadow.camera.top = 8; dir.shadow.camera.bottom = -4;
  scene.add(dir);
  const spot1 = new THREE.SpotLight(0xff2a6d, 60, 30, 0.5, 0.5);
  spot1.position.set(-8, 8, 5);
  scene.add(spot1);
  const spot2 = new THREE.SpotLight(0x05d9e8, 60, 30, 0.5, 0.5);
  spot2.position.set(8, 8, 5);
  scene.add(spot2);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 14),
    new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.35, metalness: 0.6 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // колонны с неоном
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1a1428, roughness: 0.6, metalness: 0.4 });
  const neonMat = new THREE.MeshStandardMaterial({ color: 0xff2a6d, emissive: 0xff2a6d, emissiveIntensity: 2 });
  const neonMat2 = new THREE.MeshStandardMaterial({ color: 0x05d9e8, emissive: 0x05d9e8, emissiveIntensity: 2 });
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5 + Math.random() * 2, 0.7), pillarMat);
    p.position.set(i * 3.4, 2.5, -4.5);
    p.castShadow = true;
    scene.add(p);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 0.74), i % 2 ? neonMat : neonMat2);
    strip.position.set(i * 3.4, 4.2, -4.5);
    scene.add(strip);
  }

  // портал-луна
  const portal = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.14, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0xb967ff, emissive: 0xb967ff, emissiveIntensity: 2.5 })
  );
  portal.position.set(0, 4.2, -6);
  scene.add(portal);
  const portalCore = new THREE.Mesh(
    new THREE.CircleGeometry(2.0, 32),
    new THREE.MeshBasicMaterial({ color: 0x2a0a4a, transparent: true, opacity: 0.85 })
  );
  portalCore.position.set(0, 4.2, -6.1);
  scene.add(portalCore);

  // парящие угли
  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(120 * 3);
  for (let i = 0; i < 120; i++) {
    emberPos[i * 3] = (Math.random() - 0.5) * 24;
    emberPos[i * 3 + 1] = Math.random() * 6;
    emberPos[i * 3 + 2] = -2 - Math.random() * 4;
  }
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ color: 0xff8844, size: 0.06, transparent: true, opacity: 0.8 }));
  scene.add(embers);

  return { embers, portal };
}
