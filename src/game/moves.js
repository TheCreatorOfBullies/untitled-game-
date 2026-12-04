// ХОДЫ и ростер персонажей. Множители оружия накладываются при старте атаки.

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
  // выпад в беге — рывок с ударом
  rush: {
    windup: 0.09, active: 0.12, recovery: 0.26,
    dmg: 11, kb: 300, stun: 0.34, kind: 'slash',
  },
};

export const ROSTER = [
  {
    id: 'twinBlades',
    name: 'МАСТЕР КЛИНКА',
    epithet: 'Танцующая тень',
    speed: 1.0, power: 1.0, mass: 1.0,
    stats: { speed: 86, power: 62, control: 78 },
    desc: 'Сбалансированный боец: быстрые цепочки, финты и вихревой рывок.',
  },
  {
    id: 'berserk',
    name: 'КРОВАВЫЙ ГРОМ',
    epithet: 'Удар тяжелее жизни',
    speed: 0.88, power: 1.28, mass: 1.18,
    stats: { speed: 62, power: 92, control: 58 },
    desc: 'Медленный, но каждый удар — как обвал. Пробивает блок чаще.',
  },
  {
    id: 'ghost',
    name: 'ПРИЗРАК',
    epithet: 'Не коснёшься',
    speed: 1.22, power: 0.84, mass: 0.88,
    stats: { speed: 96, power: 52, control: 88 },
    desc: 'Лёгкий и злой: быстрые уклонения, короткие окна, много финтов.',
  },
];

// Каждый боец доступен — выбор влияет только на статы.
ROSTER.forEach((c) => { c.locked = false; if (!c.desc) c.desc = ''; });

export const STAGES = ['bg/stage1.jpg', 'bg/stage2.jpg', 'bg/stage3.jpg'];
