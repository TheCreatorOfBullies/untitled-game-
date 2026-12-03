/**
 * Профили видов. Определяются по имени zip-файла.
 * axis: 'vertical' — модель в архиве стоит носом в пол, запекаем поворот.
 * length — реалистичная длина в метрах (масштаб по длине, не по росту).
 */
export const SPECIES = {
  velociraptor: {
    id: 'velociraptor', name: 'Velociraptor',
    plan: 'biped', axis: 'horizontal',
    length: 2.6, speed: 8.6, turn: 5.0, hp: 90, dmg: 6, mass: 40,
    jump: true, latch: true, knockdown: false, arms: true,
    bite: 'snap',
    tail: { joints: 8, stiffness: 0.22, whip: 1.5 },   // хлыст
    aiAggression: 0.55,
  },
  carcharodontosaurus: {
    id: 'carcharodontosaurus', name: 'Carcharodontosaurus',
    plan: 'biped', axis: 'vertical',
    length: 11, speed: 6.4, turn: 1.7, hp: 135, dmg: 13, mass: 640,
    jump: false, latch: false, knockdown: true, arms: true,
    bite: 'lunge',                                  // выпад корпусом и головой
    tail: { joints: 6, stiffness: 0.6, whip: 0.6 },
    aiAggression: 0.7,
  },
  parasaurolophus: {
    id: 'parasaurolophus', name: 'Parasaurolophus',
    plan: 'quad', axis: 'vertical',
    length: 8.5, speed: 7.0, turn: 2.6, hp: 110, dmg: 7, mass: 380,
    jump: false, latch: false, knockdown: false, arms: false,
    bite: 'head',
    tail: { joints: 5, stiffness: 0.4, whip: 1.1 },
    aiAggression: 0.35,                             // пугливый травоядный
  },
  spinosaurus: {
    id: 'spinosaurus', name: 'Spinosaurus',
    plan: 'biped', axis: 'horizontal',
    length: 13, speed: 6.1, turn: 1.5, hp: 145, dmg: 14, mass: 780,
    jump: false, latch: false, knockdown: true, arms: true,
    bite: 'lunge',
    tail: { joints: 7, stiffness: 0.5, whip: 0.85 },
    aiAggression: 0.65,
  },
  triceratops: {
    id: 'triceratops', name: 'Triceratops',
    plan: 'quad', axis: 'vertical',
    length: 8, speed: 5.9, turn: 2.0, hp: 140, dmg: 12, mass: 560,
    jump: false, latch: false, knockdown: true, arms: false,
    bite: 'horn',
    tail: { joints: 4, stiffness: 0.8, whip: 0.4 },  // почти не двигается
    aiAggression: 0.6,
  },
};

const GENERIC = {
  id: 'unknown', name: 'Dino',
  plan: 'biped', axis: 'horizontal',
  length: 6, speed: 6.5, turn: 2.5, hp: 110, dmg: 9, mass: 240,
  jump: false, latch: false, knockdown: false, arms: true,
  bite: 'snap',
  tail: { joints: 6, stiffness: 0.5, whip: 0.8 },
  aiAggression: 0.55,
};

/** Определяет вид по имени файла (velociraptor.zip → velociraptor). */
export function detectSpecies(id = '') {
  const k = String(id).toLowerCase();
  for (const key of Object.keys(SPECIES)) {
    if (k.includes(key) || k.includes(key.slice(0, 6))) return SPECIES[key];
  }
  return GENERIC;
}
