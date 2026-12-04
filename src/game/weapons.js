// ОРУЖИЕ: рандомный ростер в духе Shadow Fight — у каждого свой рёбра, вес и анимации.
// hands: 1 | 2 ; dual — две короткие клинки в обеих руках.
// anim: класс набора поз (blade|power|pole|fist).

export const WEAPONS = [
  {
    id: 'sword', name: 'МЕЧ', anim: 'blade',
    hands: 1, dual: false, len: 64, dmg: 1.0, speed: 1.0, kb: 1.0,
    desc: 'Классика дуэли: баланс скорости и силы.',
  },
  {
    id: 'katana', name: 'КАТАНА', anim: 'blade',
    hands: 1, dual: false, len: 74, dmg: 1.08, speed: 1.1, kb: 0.9,
    desc: 'Один точный разрез. Быстрее меча, злее.',
  },
  {
    id: 'greatsword', name: 'ДВУРУЧНЫЙ МЕЧ', anim: 'power',
    hands: 2, dual: false, len: 94, dmg: 1.55, speed: 0.78, kb: 1.45,
    desc: 'Тяжёлый замах, пробивает блок дальше, медленнее.',
  },
  {
    id: 'axe', name: 'СЕКИРА', anim: 'power',
    hands: 1, dual: false, len: 62, dmg: 1.4, speed: 0.85, kb: 1.35,
    desc: 'Рубящий удар. Мясо не прощает.',
  },
  {
    id: 'mace', name: 'БУЛАВА', anim: 'power',
    hands: 1, dual: false, len: 56, dmg: 1.3, speed: 0.9, kb: 1.3,
    desc: 'Черепа трещат, блок трещит.',
  },
  {
    id: 'staff', name: 'ПОСОХ', anim: 'pole',
    hands: 2, dual: false, len: 104, dmg: 0.82, speed: 1.12, kb: 0.85,
    desc: 'Дальний контроль, быстрые тычки и вихри.',
  },
  {
    id: 'spear', name: 'КОПЬЁ', anim: 'pole',
    hands: 2, dual: false, len: 118, dmg: 1.02, speed: 1.0, kb: 1.05,
    desc: 'Самая длинная дистанция. Выпад — смерть.',
  },
  {
    id: 'daggers', name: 'ДВОЙНЫЕ КИНЖАЛЫ', anim: 'fist',
    hands: 1, dual: true, len: 38, dmg: 0.68, speed: 1.35, kb: 0.6,
    desc: 'Шквал микро-ударов, вихрь без пауз.',
  },
  {
    id: 'fists', name: 'КУЛАКИ', anim: 'fist',
    hands: 1, dual: false, len: 14, dmg: 0.62, speed: 1.3, kb: 0.75,
    desc: 'Голая воля. Быстро, грязно, близко.',
  },
];

export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

export function randomWeapon(excludeId) {
  const pool = excludeId ? WEAPONS.filter((w) => w.id !== excludeId) : WEAPONS;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function pickWeapon(id) {
  return WEAPON_BY_ID[id] || WEAPONS[0];
}
