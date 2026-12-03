/**
 * Профили видов. Определяются по имени zip-файла.
 * axis: 'vertical' — модель в архиве стоит носом в пол, запекаем поворот.
 * length — длина тела в метрах (крупные виды — в разы больше прежнего).
 * speed — максимальная скорость; разгон/торможение плавные (движок).
 */
export const SPECIES = {
  velociraptor: {
    id: 'velociraptor', name: 'Velociraptor',
    plan: 'biped', axis: 'horizontal',
    length: 5.2, speed: 11.0, turn: 4.2, hp: 120, dmg: 9, mass: 180,
    jump: true, latch: true, knockdown: false, arms: true,
    bite: 'snap',
    tail: { joints: 8, stiffness: 0.22, whip: 1.5 },   // хлыст
    aiAggression: 0.55,
  },
  carcharodontosaurus: {
    id: 'carcharodontosaurus', name: 'Carcharodontosaurus',
    plan: 'biped', axis: 'vertical',
    length: 22, speed: 6.5, turn: 1.3, hp: 200, dmg: 20, mass: 3200,
    jump: false, latch: false, knockdown: true, arms: true,
    bite: 'lunge',                                  // выпад корпусом и головой
    tail: { joints: 6, stiffness: 0.6, whip: 0.6 },
    aiAggression: 0.7,
  },
  parasaurolophus: {
    id: 'parasaurolophus', name: 'Parasaurolophus',
    plan: 'quad', axis: 'vertical',
    length: 17, speed: 7.2, turn: 2.0, hp: 165, dmg: 11, mass: 1900,
    jump: false, latch: false, knockdown: false, arms: false,
    bite: 'head',
    tail: { joints: 5, stiffness: 0.4, whip: 1.1 },
    aiAggression: 0.35,                             // пугливый травоядный
  },
  spinosaurus: {
    id: 'spinosaurus', name: 'Spinosaurus',
    plan: 'biped', axis: 'horizontal',
    length: 26, speed: 6.0, turn: 1.15, hp: 215, dmg: 22, mass: 3900,
    jump: false, latch: false, knockdown: true, arms: true,
    bite: 'lunge',
    tail: { joints: 7, stiffness: 0.5, whip: 0.85 },
    aiAggression: 0.65,
  },
  triceratops: {
    id: 'triceratops', name: 'Triceratops',
    plan: 'quad', axis: 'vertical',
    length: 16, speed: 5.5, turn: 1.6, hp: 210, dmg: 18, mass: 2800,
    jump: false, latch: false, knockdown: true, arms: false,
    bite: 'horn',
    tail: { joints: 4, stiffness: 0.8, whip: 0.4 },  // почти не двигается
    aiAggression: 0.6,
  },
};

const GENERIC = {
  id: 'unknown', name: 'Dino',
  plan: 'biped', axis: 'horizontal',
  length: 12, speed: 8, turn: 2.2, hp: 150, dmg: 14, mass: 900,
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
