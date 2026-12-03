import * as THREE from 'three';

/**
 * ЗАГЛУШКА — процедурный «динозаврик» на костях, чтобы играть,
 * пока в папку dinosaurs/ не положены зипы. Имеет те же кости,
 * что и настоящая модель: head/jaw/neck/spine/tail/4 лапы.
 */
export function buildPlaceholder(color = 0xff6a3d) {
  const model = new THREE.Group();
  const inner = new THREE.Group();
  model.add(inner);

  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20202a, roughness: 0.85 });
  const cast = (m) => { m.castShadow = true; return m; };

  // корпус — «spine»
  const body = cast(new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.05, 2.5), mat));
  body.position.y = 1.15;
  inner.add(body);

  // шея — pivot
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.55, 1.05);
  inner.add(neckPivot);
  const neck = cast(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.75), mat));
  neck.position.set(0, 0.15, 0.25);
  neckPivot.add(neck);

  // голова — pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.4, 0.45);
  neckPivot.add(headPivot);
  const head = cast(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.85), mat));
  head.position.set(0, 0.1, 0.32);
  headPivot.add(head);

  // челюсть — pivot у задней части пасти
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.04, 0.0);
  headPivot.add(jawPivot);
  const jaw = cast(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.8), dark));
  jaw.position.set(0, -0.1, 0.3);
  jawPivot.add(jaw);

  // хвост — pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.3, -1.2);
  inner.add(tailPivot);
  const tail = cast(new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.3, 8), mat));
  tail.rotation.x = -Math.PI / 2; // конус смотрит в -Z
  tail.position.set(0, 0, -1.1);
  tailPivot.add(tail);

  // лапы — pivots
  const bones = {
    spine: body,
    neck: neckPivot,
    head: headPivot,
    jaw: jawPivot,
    tail: tailPivot,
  };
  const legDefs = [
    [-0.5, 0.95, 0.75, 'legFL'],
    [0.5, 0.95, 0.75, 'legFR'],
    [-0.5, 0.95, -0.75, 'legBL'],
    [0.5, 0.95, -0.75, 'legBR'],
  ];
  for (const [x, y, z, key] of legDefs) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    inner.add(pivot);
    const leg = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 1.9, 8), dark));
    leg.position.y = -0.95;
    pivot.add(leg);
    bones[key] = pivot;
  }

  return { model, inner, bones, clips: [] };
}
