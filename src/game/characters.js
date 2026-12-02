// Бойцы FATAL ARENA. Модели из открытых источников (three.js examples / Mixamo / Sketchfab CC).
// Frame data — в кадрах при 60 FPS (startup / active / recovery).

export const MOVES = {
  punch1: { startup: 4, active: 3, recovery: 11, dmg: 6, range: 1.75, height: 'mid', hitstun: 14, push: 1.6, cancels: ['punch2', 'kick1', 'special'], anim: 'punch', sfx: 'punch' },
  punch2: { startup: 5, active: 3, recovery: 14, dmg: 7, range: 1.8, height: 'mid', hitstun: 16, push: 2.4, cancels: ['kick1', 'special'], anim: 'punch', sfx: 'punch' },
  kick1: { startup: 7, active: 4, recovery: 18, dmg: 10, range: 2.3, height: 'mid', hitstun: 18, push: 3.4, cancels: ['special'], anim: 'kick', sfx: 'kick' },
  sweep: { startup: 8, active: 4, recovery: 19, dmg: 9, range: 2.15, height: 'low', hitstun: 20, push: 1.2, knockdown: true, anim: 'sweep', sfx: 'kick' },
  crouchPunch: { startup: 4, active: 3, recovery: 12, dmg: 5, range: 1.6, height: 'mid', antiAir: true, hitstun: 13, push: 1.4, cancels: ['kick1', 'special'], anim: 'crouchPunch', sfx: 'punch' },
  airPunch: { startup: 4, active: 5, recovery: 9, dmg: 9, range: 1.65, height: 'overhead', hitstun: 17, push: 2, anim: 'punch', sfx: 'punch' },
  airKick: { startup: 6, active: 6, recovery: 11, dmg: 11, range: 2.0, height: 'overhead', hitstun: 19, push: 2.8, anim: 'kick', sfx: 'kick' },
};

const MIXAMO_BONES = {
  hips: 'mixamorig:Hips', spine: 'mixamorig:Spine', chest: 'mixamorig:Spine2', neck: 'mixamorig:Neck', head: 'mixamorig:Head',
  shoulderL: 'mixamorig:LeftShoulder', armL: 'mixamorig:LeftArm', foreL: 'mixamorig:LeftForeArm', handL: 'mixamorig:LeftHand',
  shoulderR: 'mixamorig:RightShoulder', armR: 'mixamorig:RightArm', foreR: 'mixamorig:RightForeArm', handR: 'mixamorig:RightHand',
  upLegL: 'mixamorig:LeftUpLeg', legL: 'mixamorig:LeftLeg', footL: 'mixamorig:LeftFoot',
  upLegR: 'mixamorig:RightUpLeg', legR: 'mixamorig:RightLeg', footR: 'mixamorig:RightFoot',
};

const ROBOT_BONES = {
  hips: 'Hips', spine: 'Abdomen', chest: 'Torso', neck: 'Neck', head: 'Head',
  shoulderL: 'Shoulder.L', armL: 'UpperArm.L', foreL: 'LowerArm.L', handL: 'Palm1.L',
  shoulderR: 'Shoulder.R', armR: 'UpperArm.R', foreR: 'LowerArm.R', handR: 'Palm1.R',
  upLegL: 'UpperLeg.L', legL: 'LowerLeg.L', footL: 'Foot.L',
  upLegR: 'UpperLeg.R', legR: 'LowerLeg.R', footR: 'Foot.R',
};

export const CHARACTERS = [
  {
    id: 'malakar', name: 'МАЛАКАР', title: 'Пепельный Клинок',
    desc: 'Экзекутор пепельного культа. Быстрые комбо и сжигающие добивания.',
    hp: 100, speed: 3.4, power: 1.0,
    model: { url: '/models/soldier.glb', rig: 'mixamo', height: 1.85, forward: -1, nativePunch: false, tint: 'body', visor: true },
    colors: { armor: 0x5a1613, horn: 0xf2e6c8, eye: 0xff6a00, accent: 0xff3b1f, ragdoll: 0x5a1613 },
    special: { name: 'ОГНЕННЫЙ ШАР', type: 'projectile', startup: 11, active: 6, recovery: 20, cost: 25, dmg: 14, speed: 10, range: 0.7, height: 'mid', hitstun: 22, push: 4, anim: 'special', sfx: 'fireball' },
    fatality: { name: 'ОБОРВАТЬ ГОЛОВУ', detach: 'head' },
    stats: { power: 8, speed: 7, range: 7 },
    icon: 'flame',
  },
  {
    id: 'vex', name: 'ВЕКС', title: 'Теневая Секта',
    desc: 'Убийца из теней. Рывки сквозь пространство и беспощадные добивания.',
    hp: 95, speed: 3.8, power: 0.95,
    model: { url: '/models/xbot.glb', rig: 'mixamo', height: 1.8, forward: 1, nativePunch: false, tint: 'body', visor: false },
    colors: { armor: 0x2a1550, horn: 0xd8d8ff, eye: 0x00e5ff, accent: 0xb967ff, ragdoll: 0x2a1550 },
    special: { name: 'ТЕНЕВОЙ РЫВОК', type: 'dash', startup: 8, active: 4, recovery: 16, cost: 25, dmg: 13, range: 2.1, height: 'mid', hitstun: 20, push: 3, anim: 'dash', sfx: 'dash' },
    fatality: { name: 'ОТРУБИТЬ РУКУ', detach: 'arm' },
    stats: { power: 7, speed: 10, range: 6 },
    icon: 'wind',
  },
  {
    id: 'titan', name: 'ТИТАН-9', title: 'Железный Суд',
    desc: 'Прототип кайдзю-класса. Медленный, но сокрушительный удар.',
    hp: 115, speed: 2.9, power: 1.15,
    model: { url: '/models/robot.glb', rig: 'robot', height: 2.1, forward: 1, nativePunch: 'Punch', tint: 'main', visor: false },
    colors: { armor: 0x33414f, horn: 0xcfd8e0, eye: 0xff2a2a, accent: 0x05d9e8, ragdoll: 0x33414f },
    special: { name: 'СЕЙСМИКА', type: 'slam', startup: 12, active: 6, recovery: 24, cost: 25, dmg: 16, range: 3.6, height: 'mid', hitstun: 24, push: 4, knockdown: true, aoe: true, anim: 'special', sfx: 'explosion' },
    fatality: { name: 'РАЗОРВАТЬ НАПОЛОВИНУ', detach: 'burst' },
    stats: { power: 10, speed: 4, range: 8 },
    icon: 'hammer',
  },
];

export const RIGS = { mixamo: MIXAMO_BONES, robot: ROBOT_BONES };

export const DIFFICULTIES = [
  { id: 'easy', name: 'НОВИЧОК', reaction: 22, block: 0.45, combo: 0.3, punish: 0.3, special: 0.35, fatality: 0.4 },
  { id: 'normal', name: 'БОЕЦ', reaction: 14, block: 0.7, combo: 0.6, punish: 0.6, special: 0.6, fatality: 0.75 },
  { id: 'hard', name: 'КАССЕТНЫЙ УБИЙЦА', reaction: 8, block: 0.9, combo: 0.85, punish: 0.85, special: 0.85, fatality: 0.95 },
];
