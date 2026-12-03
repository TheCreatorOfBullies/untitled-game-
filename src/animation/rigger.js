import * as THREE from 'three';

/**
 * Подготовка модели перед PibsAnimus:
 *  1) запекает поворот оси (некоторые модели стоят «носом в пол»);
 *  2) масштабирует по РЕАЛИСТИЧНОЙ длине вида (species.length);
 *  3) ставит ноги на землю, включает тени, чинит colorSpace текстур;
 *  4) строит автоскелет (PibsAnimus.autoRig).
 */

function measure(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().makeEmpty();
  const tmp = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox.isEmpty()) {
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      box.union(tmp);
    }
  });
  return box;
}

export function prepareModel(loaded, sp) {
  const model = new THREE.Group();
  const inner = loaded.scene;
  model.add(inner);

  // 1) ось: «носом в пол» → запечь поворот в геометрию
  if (sp.axis === 'vertical') {
    const rot = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    inner.traverse((o) => {
      if (o.isMesh && o.geometry) {
        // сначала локальный трансформ узла — в геометрию
        if (!o.matrix.equals(new THREE.Matrix4())) {
          o.geometry.applyMatrix4(o.matrix);
          o.matrix.identity();
          o.matrixWorld.identity();
        }
        o.geometry.applyMatrix4(rot);
        o.geometry.computeBoundingBox();
        o.geometry.computeBoundingSphere();
      }
    });
  }

  // 2) масштаб по длине
  inner.updateMatrixWorld(true);
  const box = measure(inner);
  const len = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) || 1;
  const scale = sp.length / len;
  inner.scale.multiplyScalar(scale);
  inner.updateMatrixWorld(true);
  const box2 = measure(inner);
  inner.position.y -= box2.min.y; // ноги на земле

  // 3) тени и цвета текстур
  inner.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
        m.map.colorSpace = THREE.SRGBColorSpace;
        m.needsUpdate = true;
      }
      // MTL-Kd часто тёмный/чёрный — при наличии текстуры цвет должен быть белым,
      // иначе color × map = чёрная модель
      if (m.map && m.color) m.color.set(0xffffff);
      // лёгкая подсветка по текстуре — тёмные JPOG-текстуры не «сгорают» в чёрное
      if (m.map && 'emissive' in m) {
        m.emissiveMap = m.map;
        m.emissive.set(0x4a4a4a);
      }
      if ('metalness' in m) m.metalness = 0;
      if ('roughness' in m) m.roughness = 0.92;
      if ('shininess' in m) m.shininess = 18;
      m.side = THREE.FrontSide;
      m.needsUpdate = true;
    }
  });

  // 4) автоскелет — только для самого крупного меша (в зипах их обычно 1)
  let target = null;
  let best = 0;
  inner.traverse((o) => {
    if (o.isMesh && o.geometry) {
      const pos = o.geometry.attributes.position;
      const score = pos ? pos.count : 0;
      if (score > best) { best = score; target = o; }
    }
  });

  return { model, inner, mesh: target, sp, clips: loaded.animations || [] };
}
