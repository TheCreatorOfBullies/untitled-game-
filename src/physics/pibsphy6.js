import * as CANNON from 'cannon-es';

/**
 * PibsPhy6 — физический движок проекта.
 *  · вес       — масса вида влияет на инерцию и сопротивление отбрасыванию;
 *  · мышцы    — импульсы лунга/прыжка (muscleLunge) с учётом массы;
 *  · хвост    — пружинная цепь с жёсткостью вида (PibsAnimus.tailStep);
 *  · ragdoll  — при KO тело теряет фиксацию вращения и падает как тряпичный
 *               кукольный (tumble), учитывая вес и баланс.
 */
export class PibsPhy6 {
  constructor() {
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -30, 0) });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.allowSleep = false;
    world.defaultContactMaterial.friction = 0;
    world.defaultContactMaterial.restitution = 0;
    this.world = world;
  }

  /** Платформа арены (x/z — опциональное смещение, для камней). */
  addPlatform(halfX, halfZ, topY = 0, x = 0, z = 0) {
    const h = 2;
    const body = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Box(new CANNON.Vec3(halfX, h / 2, halfZ)),
      position: new CANNON.Vec3(x, topY - h / 2, z),
    });
    this.world.addBody(body);
    return body;
  }

  /** Тело бойца: масса вида, коробка по габаритам, вращение фиксируется (включается в ragdoll). */
  addFighter({ x, z, len, height, mass }) {
    const half = {
      x: Math.max(0.6, len * 0.16),
      y: Math.max(0.7, height * 0.45),
      z: Math.max(0.8, len * 0.4),
    };
    const body = new CANNON.Body({
      mass,
      shape: new CANNON.Box(new CANNON.Vec3(half.x, half.y, half.z)),
      position: new CANNON.Vec3(x, half.y + 0.05, z),
      fixedRotation: true,
      linearDamping: 0.55,
      angularDamping: 0.6,
    });
    body.updateMassProperties();
    this.world.addBody(body);
    return { body, half };
  }

  /** Фактор веса: лёгких отбрасывает сильно, тяжёлые стоят (физика веса). */
  weightFactor(mass) {
    return Math.min(2.2, Math.max(0.15, Math.sqrt(90 / Math.max(20, mass))));
  }

  /** Мышцы: толчок самого бойца (лунг, прыжок) — имульс, делённый на массу. */
  muscleLunge(body, dirX, dirZ, power) {
    const m = Math.max(30, body.mass);
    const k = power / Math.sqrt(m);
    body.velocity.x += dirX * k * 10;
    body.velocity.z += dirZ * k * 10;
  }

  /** Отбрасывание цели с учётом её веса. */
  knockback(victimBody, dirX, dirZ, power, vertical = 0) {
    const f = this.weightFactor(victimBody.mass);
    victimBody.velocity.x += dirX * power * f;
    victimBody.velocity.z += dirZ * power * f;
    if (vertical) victimBody.velocity.y += vertical * f;
  }

  /** Ragdoll: KO — включаем вращение, даём толчок и момент → падение кувырком. */
  enableRagdoll(body, dirX, dirZ, spin = 1) {
    body.fixedRotation = false;
    body.updateMassProperties();
    const f = this.weightFactor(body.mass);
    body.velocity.x += dirX * 4 * f;
    body.velocity.z += dirZ * 4 * f;
    body.velocity.y += 2.5;
    body.angularVelocity.set(
      (Math.random() - 0.5) * 6 * spin,
      (Math.random() - 0.5) * 4 * spin,
      (Math.random() - 0.5) * 8 * spin,
    );
  }

  disableRagdoll(body) {
    body.fixedRotation = true;
    body.angularVelocity.set(0, 0, 0);
    body.quaternion.set(0, 0, 0, 1);
    body.updateMassProperties();
  }

  step(dt) {
    this.world.step(1 / 60, dt, 3);
  }
}
