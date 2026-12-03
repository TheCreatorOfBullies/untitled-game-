// ХОДЫ и ростер персонажей.

export const MOVES = {
  light1: {
    windup: 0.10, active: 0.08, recovery: 0.15,
    dmg: 7, kb: 170, stun: 0.26, kind: 'slash', next: 'light2',
  },
  light2: {
    windup: 0.09, active: 0.08, recovery: 0.17,
    dmg: 8, kb: 150, stun: 0.26, kind: 'slash', next: 'light3',
  },
  light3: {
    windup: 0.13, active: 0.11, recovery: 0.30,
    dmg: 13, kb: 340, stun: 0.4, kind: 'slash', spin: true,
  },
  heavy: {
    windup: 0.24, active: 0.10, recovery: 0.34,
    dmg: 18, kb: 400, stun: 0.5, kind: 'crush', guardBreak: true,
  },
  special: {
    windup: 0.14, active: 0.36, recovery: 0.30,
    dmg: 8, kb: 130, stun: 0.2, kind: 'whirl', cd: 6, hits: 2, range: 130,
  },
  air: {
    windup: 0.06, active: 0.18, recovery: 0.14,
    dmg: 11, kb: 220, stun: 0.3, kind: 'slash',
  },
};

export const ROSTER = [
  {
    id: 'twinBlades',
    name: 'ДВОЙНОЙ КЛИНОК',
    epithet: 'Танцующая тень',
    weapon: 'knives',
    speed: 1.0, power: 1.0, mass: 1.0,
    stats: { speed: 86, power: 62, control: 78 },
    locked: false,
    desc: 'Два коротких клинка. Быстрые цепочки, финты и вихревой рывок.',
  },
  { id: 'staff', name: 'ПОСОХ', epithet: 'Страж храма', locked: true, stats: { speed: 70, power: 70, control: 84 } },
  { id: 'katana', name: 'КАТАНА', epithet: 'Один удар', locked: true, stats: { speed: 74, power: 88, control: 66 } },
  { id: 'spear', name: 'КОПЬЁ', epithet: 'Дальний яд', locked: true, stats: { speed: 68, power: 76, control: 80 } },
  { id: 'chains', name: 'ЦЕПИ', epithet: 'Хаос', locked: true, stats: { speed: 62, power: 72, control: 58 } },
  { id: 'fists', name: 'КУЛАКИ', epithet: 'Голая воля', locked: true, stats: { speed: 92, power: 58, control: 72 } },
];

export const STAGES = ['bg/stage1.jpg', 'bg/stage2.jpg', 'bg/stage3.jpg'];
