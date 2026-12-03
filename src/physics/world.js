import * as CANNON from 'cannon-es';

/** ФИЗИЧЕСКИЙ ДВИЖОК (cannon-es): мир, гравитация, платформа арены. */
export function createWorld() {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -30, 0) });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = false;
  // горизонталь управляется кодом полностью — трение земли гасит скорость
  world.defaultContactMaterial.friction = 0;
  world.defaultContactMaterial.restitution = 0;
  return world;
}

/** Тело бойца: коробка с фиксированным вращением (крутит модель аниматор). */
export function addFighterBody(world, x, z, half = { x: 0.7, y: 0.9, z: 1.1 }) {
  const body = new CANNON.Body({
    mass: 90,
    shape: new CANNON.Box(new CANNON.Vec3(half.x, half.y, half.z)),
    position: new CANNON.Vec3(x, half.y + 0.05, z),
    fixedRotation: true,
    linearDamping: 0.6,
  });
  body.updateMassProperties();
  world.addBody(body);
  return { body, half };
}

/** Статическая платформа (пол арены). */
export function addPlatform(world, halfX, halfZ, topY = 0) {
  const h = 1;
  const body = new CANNON.Body({
    type: CANNON.Body.STATIC,
    shape: new CANNON.Box(new CANNON.Vec3(halfX, h / 2, halfZ)),
    position: new CANNON.Vec3(0, topY - h / 2, 0),
  });
  world.addBody(body);
  return body;
}
