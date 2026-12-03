import * as THREE from 'three';

/* ============================================================================
   Арена: голубое небо, солнце, облака, большие земляные площади с детальными
   процедурными текстурами 1024² (трава + грязь + камни), валуны, кусты травы.
============================================================================ */

// --- шум для процедурных текстур ---
function makeNoise(seed = 1) {
  const rand = (() => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const grid = [];
  const N = 64;
  for (let i = 0; i < N * N; i++) grid.push(rand());
  return (x, y) => {
    const xi = Math.floor(x) % N, yi = Math.floor(y) % N;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const s = (a, b) => grid[((a % N) + N) % N * N + ((b % N) + N) % N];
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return s(xi, yi) * (1 - u) * (1 - v) + s(xi + 1, yi) * u * (1 - v) +
           s(xi, yi + 1) * (1 - u) * v + s(xi + 1, yi + 1) * u * v;
  };
}

function fbm(noise, x, y, oct = 4) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += noise(x * f, y * f) * a; f *= 2; a *= 0.5; }
  return v;
}

/** Трава с пятнами грязи и камешками — 1024². */
function makeGroundTexture() {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const n1 = makeNoise(7), n2 = makeNoise(23), n3 = makeNoise(99);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S * 16, v = y / S * 16;
      const grass = fbm(n1, u, v, 5);
      const dirtMask = fbm(n2, u * 0.5 + 3, v * 0.5 + 3, 4);
      const speck = n3(x / 3, y / 3);
      // база: трава
      let r = 66 + grass * 60, g = 105 + grass * 70, b = 44 + grass * 40;
      // грязь там, где dirtMask высокий
      const dm = Math.max(0, dirtMask - 0.52) * 2.4;
      if (dm > 0) {
        const dr = 105 + grass * 55, dg = 78 + grass * 40, db = 50 + grass * 26;
        r = r * (1 - dm) + dr * dm;
        g = g * (1 - dm) + dg * dm;
        b = b * (1 - dm) + db * dm;
      }
      // камешки
      if (speck > 0.965) { r = 130; g = 126; b = 118; }
      // мелкий шум-детализация
      const d = (speck - 0.5) * 26;
      const i = (y * S + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, r + d));
      img.data[i + 1] = Math.max(0, Math.min(255, g + d));
      img.data[i + 2] = Math.max(0, Math.min(255, b + d));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // тропинка-пятно в центре (вытоптанная земля)
  const grad = ctx.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S * 0.30);
  grad.addColorStop(0, 'rgba(122,94,62,0.75)');
  grad.addColorStop(1, 'rgba(122,94,62,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.anisotropy = 8;
  return tex;
}

/** Камень — 1024². */
function makeRockTexture() {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const n = makeNoise(31), n2 = makeNoise(55);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S * 10, v = y / S * 10;
      const base = fbm(n, u, v, 5);
      const crack = Math.abs(fbm(n2, u * 2, v * 2, 3) - 0.5);
      let g = 70 + base * 95;
      if (crack < 0.03) g *= 0.45;               // трещины
      const i = (y * S + x) * 4;
      img.data[i] = g * 1.02; img.data[i + 1] = g; img.data[i + 2] = g * 0.94;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Облако (мягкие пучки) — с альфой. */
function makeCloudTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S / 2;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S / 2);
  for (let i = 0; i < 26; i++) {
    const x = S * 0.15 + Math.random() * S * 0.7;
    const y = S * 0.18 + Math.random() * S * 0.16;
    const r = 30 + Math.random() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Куст травы (альфа-крест). */
function makeGrassBladeTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  for (let i = 0; i < 34; i++) {
    const x = 10 + Math.random() * (S - 20);
    const h = 90 + Math.random() * 140;
    const sway = (Math.random() - 0.5) * 60;
    const g = 70 + Math.random() * 80;
    ctx.strokeStyle = `rgb(${g * 0.55 | 0},${g + 40 | 0},${g * 0.4 | 0})`;
    ctx.lineWidth = 4 + Math.random() * 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, S);
    ctx.quadraticCurveTo(x + sway * 0.4, S - h * 0.6, x + sway, S - h);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Небо-купол: градиент голубой. */
function makeSky() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#3a7bd5');
  g.addColorStop(0.45, '#6fb0ea');
  g.addColorStop(0.72, '#a8d4f5');
  g.addColorStop(1, '#d8ecfa');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(480, 32, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  dome.name = 'sky';
  return dome;
}

export const ARENA_RADIUS = 66;   // радиус проходимой арены

export function buildArena(scene, phy) {
  const R = ARENA_RADIUS;

  // небо
  scene.add(makeSky());
  scene.background = null;
  scene.fog = new THREE.Fog(0xbcd9f2, 140, 460);

  // земля-основа (большая)
  const groundTex = makeGroundTexture();
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(R + 4, R + 6, 2, 96),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1, metalness: 0 }),
  );
  floor.position.y = -1;
  floor.receiveShadow = true;
  scene.add(floor);

  // внешний луг
  const outer = new THREE.Mesh(
    new THREE.CircleGeometry(460, 64),
    new THREE.MeshStandardMaterial({ map: groundTex.clone(), roughness: 1 }),
  );
  outer.material.map.repeat.set(60, 60);
  outer.material.map.needsUpdate = true;
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -2.02;
  outer.receiveShadow = true;
  scene.add(outer);

  // физика платформы
  phy.addPlatform(R + 4, R + 4, 0);

  // свет — яркий день
  scene.add(new THREE.HemisphereLight(0x9ecdfc, 0x4a6a3a, 1.15));
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.6);
  sun.position.set(60, 90, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -90; sc.right = 90; sc.top = 90; sc.bottom = -90;
  sc.near = 10; sc.far = 240;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  // облака
  const cloudTex = makeCloudTexture();
  const clouds = new THREE.Group();
  clouds.name = 'clouds';
  for (let i = 0; i < 16; i++) {
    const w = 60 + Math.random() * 120;
    const cl = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w * 0.4),
      new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false }),
    );
    const a = Math.random() * Math.PI * 2;
    const d = 80 + Math.random() * 320;
    cl.position.set(Math.cos(a) * d, 70 + Math.random() * 60, Math.sin(a) * d);
    cl.rotation.x = Math.PI / 2;
    cl.rotation.z = Math.random() * Math.PI;
    clouds.add(cl);
  }
  scene.add(clouds);

  // валуны (камни) — текстура камня 1024
  const rockTex = makeRockTexture();
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTex, roughness: 0.95 });
  const rocks = new THREE.Group();
  for (let i = 0; i < 42; i++) {
    const inside = i < 8;
    const a = Math.random() * Math.PI * 2;
    const d = inside ? R * (0.72 + Math.random() * 0.2) : R + 8 + Math.random() * 120;
    const s = inside ? 0.7 + Math.random() * 1.6 : 1.5 + Math.random() * 5;
    const geo = new THREE.IcosahedronGeometry(s, 1);
    const posA = geo.attributes.position;
    for (let v = 0; v < posA.count; v++) {
      posA.setXYZ(v,
        posA.getX(v) * (0.8 + Math.random() * 0.45),
        posA.getY(v) * (0.55 + Math.random() * 0.5),
        posA.getZ(v) * (0.8 + Math.random() * 0.45));
    }
    geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, rockMat);
    rock.position.set(Math.cos(a) * d, s * 0.25, Math.sin(a) * d);
    rock.rotation.y = Math.random() * Math.PI * 2;
    rock.castShadow = true;
    rock.receiveShadow = true;
    rocks.add(rock);
  }
  scene.add(rocks);

  // кусты травы (кресты с альфой)
  const bladeTex = makeGrassBladeTexture();
  const bladeMat = new THREE.MeshStandardMaterial({
    map: bladeTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1,
  });
  const tuftGeo = new THREE.PlaneGeometry(1.6, 1.4);
  tuftGeo.translate(0, 0.7, 0);
  const grass = new THREE.Group();
  for (let i = 0; i < 160; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 8 + Math.random() * (R - 4);
    const g1 = new THREE.Mesh(tuftGeo, bladeMat);
    g1.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    g1.rotation.y = Math.random() * Math.PI;
    g1.castShadow = false;
    const g2 = g1.clone();
    g2.rotation.y += Math.PI / 2;
    grass.add(g1, g2);
  }
  scene.add(grass);

  // дальние силуэты деревьев-скал на горизонте
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x5a7a4a, roughness: 1 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
    const d = 260 + Math.random() * 140;
    const h = 30 + Math.random() * 50;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(40 + Math.random() * 50, h, 7), hillMat);
    hill.position.set(Math.cos(a) * d, h / 2 - 4, Math.sin(a) * d);
    scene.add(hill);
  }

  return { radius: R, clouds };
}
