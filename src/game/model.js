import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { RIGS } from './characters.js';

// Загрузка ригнутой GLTF-модели (открытые источники) + рога + тонировка + нормализация
const loaderCache = new Map();

async function loadGLTF(url) {
  if (!loaderCache.has(url)) {
    const loader = new GLTFLoader();
    loaderCache.set(url, loader.loadAsync(url));
  }
  return loaderCache.get(url);
}

// Prefer bone over mesh with same name (robot has duplicate 'Torso'/'Head')
function findBone(root, name) {
  let fallback = null;
  let found = null;
  root.traverse((o) => {
    if (o.name !== name) return;
    if (o.isBone) { if (!found) found = o; }
    else if (!fallback) fallback = o;
  });
  return found || fallback;
}

export async function createFighter(scene, def) {
  const cfg = def.model;
  const gltf = await loadGLTF(cfg.url);
  // клонируем скелет корректно (SkeletonUtils), чтобы два бойца не делили один skeleton
  const inner = skeletonClone(gltf.scene);
  const clips = gltf.animations;

  // тонировка + тени
  inner.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
      if (Array.isArray(o.material)) o.material = o.material.map((m) => m.clone());
      else o.material = o.material.clone();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        const name = (m.name || '').toLowerCase();
        if (cfg.visor && name.includes('visor')) {
          m.color = new THREE.Color(def.colors.eye);
          m.emissive = new THREE.Color(def.colors.eye);
          m.emissiveIntensity = 2.5;
        } else if (name.includes('joint')) {
          m.color = new THREE.Color(0x1a1a22);
        } else if (name.includes('black') || name.includes('grey')) {
          m.color = m.color.clone().multiply(new THREE.Color(def.colors.armor).lerp(new THREE.Color(0xffffff), 0.35));
        } else {
          m.color = m.color.clone().multiply(new THREE.Color(def.colors.armor).lerp(new THREE.Color(0xffffff), 0.55));
          if ('roughness' in m) m.roughness = 0.55;
          if ('metalness' in m) m.metalness = 0.3;
        }
      }
    }
  });

  // кости по ригу (приоритет — настоящие Bones: у робота дубли имён)
  const bones = {};
  const map = RIGS[cfg.rig] || RIGS.mixamo;
  for (const [key, name] of Object.entries(map)) {
    const b = findBone(inner, name);
    if (b) bones[key] = b;
  }

  // ===== нормализация роста — ДО декора, иначе рога в scale-100 кости ломают bbox =====
  // Методы bbox дают мусор на разных моделях:
  //  - geometry×matrixWorld: для xbot armature scale 0.01 → 0.018 (в 100 раз меньше);
  //  - skinning-aware setFromObject: для soldier 0.004, для robot 149.
  // Считаем оба и выбираем тот, чья высота похожа на натуральный рост бойца (0.8..8).
  inner.updateWorldMatrix(true, true);
  const plausible = (b) => {
    const h = b.max.y - b.min.y;
    return isFinite(h) && h >= 0.8 && h <= 8 && isFinite(b.min.x) && isFinite(b.max.z);
  };
  const manualBox = () => {
    const box = new THREE.Box3().makeEmpty();
    const tmp = new THREE.Box3();
    inner.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (!o.geometry.boundingBox.isEmpty()) {
        tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        box.union(tmp);
      }
    });
    return box;
  };
  const skinBox = () => {
    // updateMatrixWorld (не updateWorldMatrix!) — он пересчитывает bindMatrixInverse
    // у SkinnedMesh, без чего applyBoneTransform даёт мусор на свежем клоне
    inner.updateMatrixWorld(true);
    inner.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.update(); });
    const box = new THREE.Box3().makeEmpty();
    const tmp = new THREE.Box3();
    inner.traverse((o) => {
      if (!o.isMesh) return;
      if (o.isSkinnedMesh) { o.computeBoundingBox(); tmp.copy(o.boundingBox); }
      else {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        tmp.copy(o.geometry.boundingBox);
      }
      if (!tmp.isEmpty()) { tmp.applyMatrix4(o.matrixWorld); box.union(tmp); }
    });
    return box;
  };
  let bbox = manualBox();
  const alt = skinBox();
  if (!plausible(bbox) && plausible(alt)) bbox = alt;
  if (bbox.isEmpty()) bbox.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1.7, 1));
  const height = bbox.max.y - bbox.min.y || 1.7;
  const scale = cfg.height / height;
  inner.scale.setScalar(scale);
  inner.position.y = -bbox.min.y * scale;

  const group = new THREE.Group();
  const facing = new THREE.Group();
  facing.add(inner);
  group.add(facing);
  scene.add(group);

  // ===== декор (рога/глаза) на кости головы, в МИРОВЫХ метрах =====
  const head = bones.head;
  if (head) {
    group.updateWorldMatrix(true, true);
    const ws = new THREE.Vector3();
    head.getWorldScale(ws);
    const avg = Math.max(1e-6, (Math.abs(ws.x) + Math.abs(ws.y) + Math.abs(ws.z)) / 3);
    // deco-группа компенсирует масштаб кости: её содержимое задано в метрах
    const deco = new THREE.Group();
    deco.name = 'deco';
    deco.scale.setScalar(1 / avg);
    head.add(deco);

    const hornMat = new THREE.MeshStandardMaterial({ color: def.colors.horn, roughness: 0.35, metalness: 0.15 });
    const isRobot = cfg.rig === 'robot';
    const hornLen = isRobot ? 0.38 : 0.3;
    const hornR = isRobot ? 0.05 : 0.045;
    const hornUp = isRobot ? 0.26 : 0.15;
    const hornOut = isRobot ? 0.15 : 0.09;
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(hornR, hornLen, 10), hornMat);
      horn.castShadow = true;
      horn.position.set(s * hornOut, hornUp, 0);
      horn.rotation.z = s * -0.5;
      deco.add(horn);
    }
    if (!cfg.visor) {
      const eyeMat = new THREE.MeshStandardMaterial({ color: def.colors.eye, emissive: def.colors.eye, emissiveIntensity: 3 });
      const depth = cfg.forward * (isRobot ? 0.14 : 0.11);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat);
        eye.position.set(s * 0.055, 0.04, depth);
        deco.add(eye);
      }
    }
  }

  const mixer = new THREE.AnimationMixer(inner);
  const clipMap = {};
  for (const c of clips) clipMap[c.name] = c;

  return { group, facing, inner, bones, mixer, clips: clipMap, def, cfg, scale };
}
