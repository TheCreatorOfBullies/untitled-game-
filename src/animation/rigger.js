import * as THREE from 'three';

/**
 * РИГЕР: подготовка модели — поиск костей по именам, нормализация роста,
 * постановка на землю. Работает и со скелетными, и с обычными моделями.
 */
const TARGET_HEIGHT = 1.9; // боевой размер всех динозавров на арене

const BONE_PATTERNS = {
  head: [/head/i, /skull/i, /cranium/i],
  jaw: [/jaw/i, /beak/i, /mouth/i, /mandible/i],
  neck: [/neck/i],
  spine: [/spine/i, /torso/i, /body$/i, /chest/i],
  tail: [/tail/i],
  legFL: [/(^|[^a-z])(l|left)[^a-z]*(leg|paw|foot|thigh|femur)/i, /(leg|paw|foot|thigh)[^a-z]*(l|left)([^a-z]|$)/i, /front[^a-z]*(l|left)/i, /(l|left)[^a-z]*front/i],
  legFR: [/(^|[^a-z])(r|right)[^a-z]*(leg|paw|foot|thigh|femur)/i, /(leg|paw|foot|thigh)[^a-z]*(r|right)([^a-z]|$)/i, /front[^a-z]*(r|right)/i, /(r|right)[^a-z]*front/i],
  legBL: [/(back|hind|rear)[^a-z]*(l|left)/i, /(l|left)[^a-z]*(back|hind|rear)/i],
  legBR: [/(back|hind|rear)[^a-z]*(r|right)/i, /(r|right)[^a-z]*(back|hind|rear)/i],
};

function measure(root) {
  root.updateMatrixWorld(true);

  // 1) ручной bbox (geometry × matrixWorld)
  const manual = new THREE.Box3().makeEmpty();
  const tmp = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox.isEmpty()) {
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      manual.union(tmp);
    }
  });

  // 2) skinning-aware bbox (кости могут масштабировать геометрию)
  const skin = new THREE.Box3().makeEmpty();
  root.traverse((o) => {
    if (o.isSkinnedMesh && o.skeleton) o.skeleton.update();
  });
  root.traverse((o) => {
    if (!o.isMesh) return;
    let b;
    if (o.isSkinnedMesh) {
      o.computeBoundingBox();
      b = o.boundingBox;
    } else {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      b = o.geometry.boundingBox;
    }
    if (b && !b.isEmpty()) {
      tmp.copy(b).applyMatrix4(o.matrixWorld);
      skin.union(tmp);
    }
  });

  const plausible = (b) => {
    const h = b.max.y - b.min.y;
    return isFinite(h) && h >= 0.3 && h <= 40 && isFinite(b.min.x) && isFinite(b.max.z);
  };
  if (plausible(manual)) return manual;
  if (plausible(skin)) return skin;
  return manual.isEmpty() ? skin : manual;
}

function mapBones(root) {
  const bones = {};
  const bonesOnly = [];
  const anyNamed = [];
  root.traverse((o) => {
    if (o === root) return;
    if (o.isBone) bonesOnly.push(o);
    if (o.name && !o.isMesh) anyNamed.push(o);
  });
  const pool = bonesOnly.length ? bonesOnly : anyNamed;
  for (const [key, pats] of Object.entries(BONE_PATTERNS)) {
    const hit = pool.find((b) => pats.some((p) => p.test(b.name)));
    if (hit && !Object.values(bones).includes(hit)) bones[key] = hit;
  }
  return bones;
}

/**
 * @param {{scene: THREE.Object3D, animations?: THREE.AnimationClip[]}} loaded
 * @returns {{model: THREE.Group, inner: THREE.Object3D, bones: Object, clips: THREE.AnimationClip[]}}
 * model — группа с ногами на y=0, её позиционирует движок.
 */
export function prepareModel(loaded) {
  const model = new THREE.Group();
  const inner = loaded.scene;
  model.add(inner);

  inner.updateMatrixWorld(true);
  const box = measure(inner);
  const h = box.max.y - box.min.y;
  if (isFinite(h) && h > 0) {
    const scale = TARGET_HEIGHT / h;
    inner.scale.multiplyScalar(scale);
  }
  inner.updateMatrixWorld(true);
  const box2 = measure(inner);
  if (isFinite(box2.min.y)) inner.position.y -= box2.min.y;

  const bones = mapBones(inner);
  inner.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  return { model, inner, bones, clips: loaded.animations || [] };
}
