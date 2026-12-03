import * as THREE from 'three';

/* ============================================================================
   Арена v2: голубое небо, круглые холмы, пушистые белые облака,
   гладкая текстура земли 2048² (без плиточных пятен), камни-препятствия
   (по ним можно споткнуться в прыжке), трава.
============================================================================ */

// --- шум для процедурных текстур (периодический — без швов) ---
function makeNoise(seed = 1) {
  const rand = (() => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const grid = [];
  const N = 64;
  for (let i = 0; i < N * N; i++) grid.push(rand());
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const s = (a, b) => grid[(((a % N) + N) % N) * N + (((b % N) + N) % N)];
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

/** Земля: мягкий градиент травы с пятнами грязи — 2048², без «квадратов». */
function makeGroundTexture() {
  const S = 2048;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const n1 = makeNoise(7), n2 = makeNoise(23), n3 = makeNoise(99), n4 = makeNoise(5);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S * 8, v = y / S * 8;
      const grass = fbm(n1, u, v, 5);                    // крупные переливы травы
      const patch = fbm(n2, u * 0.35 + 3, v * 0.35 + 3, 3); // редкие пятна земли
      const fine = fbm(n4, u * 6, v * 6, 3);             // мелкая структура
      const grain = n3(x / 2.1, y / 2.1);                // зерно
      // база: трава, мягкие переходы
      let r = 74 + grass * 46 + fine * 18;
      let g = 112 + grass * 58 + fine * 22;
      let b = 54 + grass * 34 + fine * 12;
      // грязь — плавные области
      const dm = Math.max(0, patch - 0.52) * 2.4;
      if (dm > 0) {
        const t = Math.min(1, dm);
        r = r * (1 - t) + (104 + grass * 46) * t;
        g = g * (1 - t) + (76 + grass * 38) * t;
        b = b * (1 - t) + (50 + grass * 26) * t;
      }
      // сухая трава местами
      const dry = Math.max(0, fbm(n2, u * 0.5 + 11, v * 0.5 + 11, 3) - 0.6) * 2;
      if (dry > 0) {
        const t = Math.min(0.7, dry);
        r = r * (1 - t) + (140 + grass * 40) * t;
        g = g * (1 - t) + (132 + grass * 38) * t;
        b = b * (1 - t) + (72 + grass * 24) * t;
      }
      const d = (grain - 0.5) * 16 + (fine - 0.5) * 14;
      const i = (y * S + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, r + d));
      img.data[i + 1] = Math.max(0, Math.min(255, g + d));
      img.data[i + 2] = Math.max(0, Math.min(255, b + d));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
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
      let g = 88 + base * 92;
      if (crack < 0.03) g *= 0.55;
      const i = (y * S + x) * 4;
      img.data[i] = g * 1.03; img.data[i + 1] = g; img.data[i + 2] = g * 0.93;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Пушистое белое облако — много мягких кругов, сильный пушок. */
function makeCloudTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S / 2;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S / 2);
  // нижний слой — широкая подложка
  for (let i = 0; i < 14; i++) {
    const x = S * 0.18 + Math.random() * S * 0.64;
    const y = S * 0.30 + Math.random() * S * 0.08;
    const r = 46 + Math.random() * 66;
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // верхние «гряды» — яркие шапки
  for (let i = 0; i < 30; i++) {
    const x = S * 0.20 + Math.random() * S * 0.60;
    const y = S * 0.12 + Math.random() * S * 0.16;
    const r = 26 + Math.random() * 52;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.75)');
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
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  for (let i = 0; i < 34; i++) {
    const x = 10 + Math.random() * (S - 20);
    const h = 90 + Math.random() * 140;
    const sway = (Math.random() - 0.5) * 60;
    const g = 58 + Math.random() * 60;
    ctx.strokeStyle = `rgb(${(g * 0.55) | 0},${g + 34},${(g * 0.4) | 0})`;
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
  g.addColorStop(0, '#2f6fd0');
  g.addColorStop(0.45, '#63a8e8');
  g.addColorStop(0.72, '#a3d1f4');
  g.addColorStop(1, '#d6eafa');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(520, 32, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  dome.name = 'sky';
  return dome;
}

export const ARENA_RADIUS = 100;   // радиус проходимой арены

export function buildArena(scene, phy) {
  const R = ARENA_RADIUS;

  scene.add(makeSky());
  scene.background = null;
  scene.fog = new THREE.Fog(0xc3ddf4, 190, 620);

  // земля-основа
  const groundTex = makeGroundTexture();
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(R + 4, R + 6, 2, 96),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1, metalness: 0 }),
  );
  floor.position.y = -1;
  floor.receiveShadow = true;
  scene.add(floor);

  // внешний луг
  const outerTex = groundTex.clone();
  outerTex.repeat.set(70, 70);
  outerTex.needsUpdate = true;
  const outer = new THREE.Mesh(
    new THREE.CircleGeometry(480, 64),
    new THREE.MeshStandardMaterial({ map: outerTex, roughness: 1 }),
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -2.02;
  outer.receiveShadow = true;
  scene.add(outer);

  phy.addPlatform(R + 4, R + 4, 0);

  // свет — яркий день (модели не должны быть чёрными)
  scene.add(new THREE.HemisphereLight(0xaed4fc, 0x5f7a48, 1.05));
  scene.add(new THREE.AmbientLight(0xffffff, 0.22));
  const sun = new THREE.DirectionalLight(0xfff6e4, 2.5);
  sun.position.set(80, 120, 55);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -130; sc.right = 130; sc.top = 130; sc.bottom = -130;
  sc.near = 10; sc.far = 340;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  // облака — белые пушистые, вертикальные, смотрят в центр
  const cloudTex = makeCloudTexture();
  const clouds = new THREE.Group();
  clouds.name = 'clouds';
  for (let i = 0; i < 24; i++) {
    const w = 110 + Math.random() * 200;
    const cl = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w * 0.42),
      new THREE.MeshBasicMaterial({
        map: cloudTex, transparent: true, opacity: 0.96,
        depthWrite: false, fog: false, side: THREE.DoubleSide,
      }),
    );
    const a = Math.random() * Math.PI * 2;
    const d = 140 + Math.random() * 300;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    cl.position.set(x, 90 + Math.random() * 100, z);
    cl.lookAt(0, cl.position.y, 0);           // лицом к арене
    clouds.add(cl);
  }
  scene.add(clouds);

  // валуны — внутренние служат препятствиями для спотыкания
  const rockTex = makeRockTexture();
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTex, roughness: 0.95 });
  const rocks = new THREE.Group();
  const obstacles = [];
  for (let i = 0; i < 46; i++) {
    const inside = i < 9;
    const a = Math.random() * Math.PI * 2;
    const d = inside ? R * (0.55 + Math.random() * 0.38) : R + 10 + Math.random() * 130;
    const s = inside ? 1.4 + Math.random() * 2.4 : 2 + Math.random() * 6;
    const geo = new THREE.IcosahedronGeometry(s, 2);
    const posA = geo.attributes.position;
    for (let v = 0; v < posA.count; v++) {
      posA.setXYZ(v,
        posA.getX(v) * (0.85 + Math.random() * 0.35),
        posA.getY(v) * (0.6 + Math.random() * 0.45),
        posA.getZ(v) * (0.85 + Math.random() * 0.35));
    }
    geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, rockMat);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    rock.position.set(x, s * 0.28, z);
    rock.rotation.y = Math.random() * Math.PI * 2;
    rock.castShadow = true;
    rock.receiveShadow = true;
    rocks.add(rock);
    if (inside) {
      obstacles.push({ x, z, r: s * 1.25, top: s * 0.95 });
      phy.addPlatform(s * 0.8, s * 0.8, s * 0.7, x, z);   // камень твёрдый
    }
  }
  scene.add(rocks);

  // кусты травы
  const bladeTex = makeGrassBladeTexture();
  const bladeMat = new THREE.MeshStandardMaterial({
    map: bladeTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1,
  });
  const tuftGeo = new THREE.PlaneGeometry(2.4, 2.0);
  tuftGeo.translate(0, 1.0, 0);
  const grass = new THREE.Group();
  for (let i = 0; i < 240; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 10 + Math.random() * (R - 6);
    const g1 = new THREE.Mesh(tuftGeo, bladeMat);
    g1.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    g1.rotation.y = Math.random() * Math.PI;
    const g2 = g1.clone();
    g2.rotation.y += Math.PI / 2;
    grass.add(g1, g2);
  }
  scene.add(grass);

  // холмы: покрыты травяной текстурой, низкие и дальние
  const hillTex = groundTex.clone();
  hillTex.repeat.set(6, 6);
  hillTex.needsUpdate = true;
  const hillMat = new THREE.MeshStandardMaterial({ map: hillTex, roughness: 1 });
  const hillMat2 = new THREE.MeshStandardMaterial({ map: hillTex, color: 0x9aa98a, roughness: 1 });
  const hills = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + Math.random() * 0.35;
    const d = i < 6 ? 150 + Math.random() * 80 : 280 + Math.random() * 160;
    const r = i < 6 ? 40 + Math.random() * 36 : 60 + Math.random() * 80;
    const h = r * (0.30 + Math.random() * 0.18);
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(r, 32, 20),
      Math.random() < 0.5 ? hillMat : hillMat2,
    );
    hill.scale.y = h / r;
    hill.position.set(Math.cos(a) * d, -r * 0.15, Math.sin(a) * d);
    hill.receiveShadow = true;
    hills.add(hill);
  }
  scene.add(hills);

  return { radius: R, clouds, groundMeshes: [floor, outer], obstacles };
}
