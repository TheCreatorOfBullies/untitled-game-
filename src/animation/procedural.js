import * as THREE from 'three';

/**
 * ПРОЦЕДУРНЫЕ АНИМАЦИИ: дышит, идёт, кусается — кодом, без клипов.
 * Каждый кадр кости восстанавливаются из rest-позиции и заново накладываются
 * (никакого накопления поворотов).
 */
export function makeProcedural(bones) {
  const entries = [];
  for (const [key, obj] of Object.entries(bones)) {
    if (!obj || !obj.quaternion) continue;
    entries.push({ key, obj, restQ: obj.quaternion.clone(), restP: obj.position.clone() });
  }
  const by = Object.fromEntries(entries.map((e) => [e.key, e]));
  const _e = new THREE.Euler();
  const _q = new THREE.Quaternion();

  const setRot = (key, x, y = 0, z = 0) => {
    const b = by[key];
    if (!b) return;
    _e.set(x, y, z);
    b.obj.quaternion.copy(b.restQ).multiply(_q.setFromEuler(_e));
  };

  return {
    restore() {
      for (const e of entries) {
        e.obj.quaternion.copy(e.restQ);
        e.obj.position.copy(e.restP);
      }
    },

    idle(t) {
      setRot('spine', Math.sin(t * 1.3) * 0.03);
      setRot('neck', Math.sin(t * 1.1 + 1) * 0.04);
      setRot('head', Math.sin(t * 0.9) * 0.04, Math.sin(t * 0.5) * 0.18);
      setRot('tail', 0, Math.sin(t * 1.2) * 0.25);
      setRot('jaw', Math.max(0, Math.sin(t * 0.7) - 0.92) * 1.2); // лёгкое зевание
    },

    move(t, speed) {
      const amp = Math.min(1, speed / 6) * 0.75;
      const s = Math.sin(t * 4.2);
      setRot('legFL', s * amp);
      setRot('legBR', s * amp);
      setRot('legFR', -s * amp);
      setRot('legBL', -s * amp);
      setRot('spine', Math.abs(s) * 0.06 - 0.03, s * 0.05);
      setRot('neck', -0.08 + Math.abs(s) * 0.04);
      setRot('head', 0, s * 0.06);
      setRot('tail', 0, Math.sin(t * 4.2 + 0.6) * 0.35);
      setRot('jaw', 0);
    },

    // t01: 0 → 1 за время атаки; открытие в первой трети, щелчок в конце
    bite(t01) {
      const open = t01 < 0.35 ? t01 / 0.35 : Math.max(0, 1 - (t01 - 0.35) / 0.65);
      if (by.jaw) {
        setRot('jaw', open * 0.95);
        setRot('neck', open * 0.18);
      } else {
        setRot('neck', open * 0.4);
        setRot('head', open * 0.2);
      }
    },

    // замах хвостом: вращение корпуса + хвост
    swipe(t01) {
      const w = Math.sin(t01 * Math.PI);
      setRot('spine', 0, w * 0.55);
      setRot('tail', 0, w * 1.3);
      setRot('neck', 0, w * 0.2);
    },

    roar(t01) {
      const w = Math.sin(t01 * Math.PI);
      setRot('jaw', w * 0.9);
      setRot('neck', -w * 0.35);
      setRot('spine', -w * 0.12);
    },
  };
}
