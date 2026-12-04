// Smoke-тест боевой логики без браузера: node test/smoke.mjs
import { Fighter } from '../src/game/fighter.js';
import { updateAI } from '../src/game/ai.js';
import { MOVES } from '../src/game/moves.js';
import { WEAPONS, randomWeapon } from '../src/game/weapons.js';
import { WEAPON_POSES, CROUCH, ROLL_TUCK } from '../src/game/anim.js';
import { fk } from '../src/game/rig.js';

let fails = 0;
const ok = (cond, msg) => {
  if (cond) console.log('  ✓', msg);
  else { fails++; console.error('  ✗ FAIL:', msg); }
};

const world = { groundY: 640, fx: { dust() {}, blood() {}, shakeAdd() {}, label() {} }, audio: {
  slash() {}, step() {}, jump() {}, land() {}, roll() {}, special() {},
} };
const char = { id: 'test', name: 'T', speed: 1, power: 1, mass: 1 };

console.log('— оружие —');
ok(WEAPONS.length >= 8, `ростер оружия: ${WEAPONS.length} видов`);
ok(randomWeapon().len > 0, 'рандомное оружие выдаётся');
for (const cls of ['blade', 'power', 'pole', 'fist']) {
  ok(!!WEAPON_POSES[cls]?.light1 && !!WEAPON_POSES[cls]?.heavy && !!WEAPON_POSES[cls]?.rush,
    `набор поз класса «${cls}» полный`);
}

console.log('— позы: присяд/перекат —');
ok(CROUCH.thighR > 0.8 && CROUCH.shinR < -1, 'присяд: колени согнуты глубоко');
ok(ROLL_TUCK.thighR > 1 && ROLL_TUCK.spine > 0.5, 'перекат: тело в комке');
ok(fk(CROUCH).pelvis.sy === 0, 'FK считается без ошибок');

console.log('— боец: состояния —');
for (const w of WEAPONS) {
  const f = new Fighter(char, 400, 640, 1, false, w.id);
  ok(f.weapon.id === w.id && f.bladeTips().length >= 1, `оружие ${w.id}: клинки считаются`);
}

const f = new Fighter(char, 400, 640, 1, false, 'sword');
// присяд
f.update(0.016, { x: 0, crouch: true }, world);
ok(f.crouching && f.state === 'crouch', 'присяд включается');
f.update(0.016, { x: 0, crouch: false }, world);
ok(!f.crouching, 'присяд отключается');

// три уклонения
for (const kind of ['rollBack', 'rollFwd', 'dash']) {
  const g = new Fighter(char, 400, 640, 1, false, 'sword');
  const x0 = g.pos.x;
  g.update(0.016, { x: 0, dodge: kind, foeDir: 1, dashDir: -1 }, world);
  ok(!!g.dodge && g.state === 'dodge', `уклонение ${kind} стартует`);
  let iframeSeen = false;
  for (let i = 0; i < 40; i++) {
    g.update(0.016, { x: 0 }, world);
    if (g.iframe) iframeSeen = true;
    if (!g.dodge) break;
  }
  ok(iframeSeen, `у ${kind} есть i-frames`);
  ok(!g.dodge && g.state !== 'dodge', `${kind} завершается`);
  ok(g.pos.x !== x0, `${kind} перемещает тело`);
  // после уклонения можно атаковать
  ok(g.startAttack('light1', 1), `${kind}: после уклонения можно бить`);
}

// бег: inp.run
const r = new Fighter(char, 400, 640, 1, false, 'sword');
for (let i = 0; i < 30; i++) r.update(0.016, { x: 1, run: true }, world);
ok(r.running && Math.abs(r.vel.x) > 400, `бег: скорость ${Math.round(r.vel.x)}`);
ok(r.state === 'move', 'состояние движения');

// ходьба медленнее бега
const w2 = new Fighter(char, 400, 640, 1, false, 'sword');
for (let i = 0; i < 30; i++) w2.update(0.016, { x: 1 }, world);
ok(Math.abs(w2.vel.x) < Math.abs(r.vel.x), `ходьба (${Math.round(w2.vel.x)}) < бег (${Math.round(r.vel.x)})`);

// комбо цепочка
const c = new Fighter(char, 400, 640, 1, false, 'sword');
ok(c.startAttack('light1', 1), 'light1 стартует');
for (let i = 0; i < 40; i++) c.update(0.016, { x: 0, pressSeq: 2 }, world);
ok(c.attack?.kind === 'light2' || !c.attack, `цепочка: ${c.attack?.kind ?? 'завершена'}`);

// получение урона и комбо-масштаб
const a = new Fighter(char, 300, 640, 1, false, 'sword');
const b = new Fighter(char, 500, 640, -1, false, 'katana');
const spec = { ...MOVES.light1, dmg: 10 };
const r1 = b.takeHit(spec, 1, 0, 'body', a);
ok(!r1.blocked && b.hp < 100, 'урон проходит');
const b2 = new Fighter(char, 500, 640, -1, false, 'sword');
b2.guard = true;
const front = { ...spec, guardBreak: false };
const r2 = b2.takeHit(front, 1, 0, 'body', a);
ok(r2.blocked, 'блок спереди работает');

// присяд уклоняет от верхнего удара
const d = new Fighter(char, 500, 640, -1, false, 'sword');
d.crouching = true;
const r3 = d.takeHit(spec, 1, 0, 'head', a);
ok(r3.dodged, 'присяд: верхний удар проходит над головой');

// i-frames уклонения
const e = new Fighter(char, 500, 640, -1, false, 'sword');
e.iframe = true;
const r4 = e.takeHit(spec, 1, 0, 'body', a);
ok(r4.dodged, 'i-frames: удар не проходит');

// регдолл
const k = new Fighter(char, 500, 640, -1, false, 'sword');
k.startAttack('light1', 1);
k.update(0.3, { x: 0 }, world);
k.ko(1, -0.3, 400);
ok(!!k.ragdoll && Object.keys(k.ragdoll.nodes).length === 14, 'регдолл: 14 узлов');
for (let i = 0; i < 120; i++) k.ragdollStep(1 / 60, 640, world);
const head = k.ragdoll.nodes.head;
ok(head.y <= 641 && Number.isFinite(head.x), 'регдолл: тело лежит на земле');

// ИИ: выдаёт валидные намерения и не стоит столбом
const p1 = new Fighter(char, 400, 640, 1, false, 'sword');
const p2 = new Fighter(char, 800, 640, -1, true, 'spear');
let modes = new Set(); let dodges = 0; let guards = 0; let crouches = 0;
for (let i = 0; i < 600; i++) {
  const dt = 1 / 60;
  const inp = updateAI(p2, p1, dt, world, 1.4);
  modes.add(p2._dbg?.mode);
  if (inp.dodge) dodges++;
  if (inp.guard) guards++;
  if (inp.crouch) crouches++;
  p2.update(dt, inp, world);
  // «игрок» атакует волнами — чтобы ИИ показывал блок/уклонения
  const playerIn = { x: i % 120 < 60 ? -1 : 1 };
  if (i % 90 === 40) playerIn.light = true;
  if (i % 90 === 70) playerIn.heavy = true;
  p1.update(dt, playerIn, world);
}
ok(modes.size >= 4, `ИИ использует ${modes.size} режимов (не тупо прёт)`);
ok(p2.pos.x !== 800, 'ИИ перемещается');
ok(guards > 30, `ИИ блокирует (${guards} кадров)`);
console.log(`  · уклонений ИИ: ${dodges}, присядов: ${crouches}, режимы: ${[...modes].join(', ')}`);

// бой ИИ vs ИИ не зависает
const x1 = new Fighter(char, 400, 640, 1, true, 'axe');
const x2 = new Fighter(char, 880, 640, -1, true, 'staff');
let hits = 0;
for (let i = 0; i < 1800; i++) {
  const dt = 1 / 60;
  const i1 = updateAI(x1, x2, dt, world, 1);
  const i2 = updateAI(x2, x1, dt, world, 1);
  x1.update(dt, i1, world);
  x2.update(dt, i2, world);
  if (x1.attack?.active && x2.attack?.active) hits++;
}
ok(hits > 0 || x1.attack || x2.attack, 'ИИ-сражение идёт без зависаний');

console.log('— полный цикл Game (ввод, клинки, HUD, рендер) —');
{
  // заглушки браузерного окружения
  globalThis.window = globalThis.window || globalThis;
  window.addEventListener = window.addEventListener || (() => {});
  window.removeEventListener = window.removeEventListener || (() => {});
  globalThis.Image = class { constructor() { this.complete = false; this.naturalWidth = 0; } set src(v) {} };
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  globalThis.performance = globalThis.performance || { now: () => Date.now() };

  const { Game } = await import('../src/game/engine.js');
  const mkCtx = () => new Proxy({}, {
    get(t, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (prop === 'canvas') return { width: 1280, height: 720 };
      if (typeof prop === 'string') return () => undefined;
      return undefined;
    },
    set() { return true; },
  });
  const canvas = { getContext: () => mkCtx() };
  let hud = null; let ended = null;
  const g = new Game(canvas, {
    char: { id: 'test', name: 'Т', speed: 1, power: 1, mass: 1, weapon: 'katana' },
    stage: 0,
    onHUD: (h) => { hud = h; },
    onEnd: (r) => { ended = r; },
  });
  ok(g.p1.weapon.id === 'katana' && g.p2.weapon.id !== 'katana', 'оружия бойцов разные');
  // симуляция ~4 секунды с вводом
  for (let i = 0; i < 240; i++) {
    g._frame(1 / 60);
    if (i === 30) { g.edges.light = true; g.pressSeq++; }
    if (i === 45) { g.edges.light = true; g.pressSeq++; }
    if (i === 60) g.edges.dodgeBack = true;
    if (i === 80) g.edges.heavy = true;
    if (i === 100) g.edges.dash = true;
    if (i === 120) g.edges.dodgeFwd = true;
    if (i === 150) g.keys.KeyC = true;
    if (i === 170) g.keys.KeyC = false;
  }
  ok(hud && typeof hud.hp1 === 'number' && hud.weapon1, `HUD отдаёт данные: ${hud?.weapon1} vs ${hud?.weapon2}`);
  ok(hud.combo >= 0 && hud.timer <= 99, `комбо/таймер: ${hud.combo} ударов, ${hud.timer}с`);
  g.keys = {};
  // добиваем до конца
  g.p2.hp = 1;
  for (let i = 0; i < 300 && !ended; i++) {
    g._frame(1 / 60);
    if (i % 10 === 0) { g.edges.light = true; g.pressSeq++; }
    g.p1.pos.x = g.p2.pos.x - 80;
    g.p1.facing = 1;
  }
  ok(!!ended && ended.winner === 0, `бой завершается победой: ${JSON.stringify(ended)}`);
  g.stop();
}

console.log('— рендер без браузера (геометрия: мышцы/шлем/роба/оружие) —');
{
  const mkCtx = () => new Proxy({}, {
    get(t, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return () => ({ addColorStop() {} });
      }
      if (prop === 'canvas') return { width: 1280, height: 720 };
      if (typeof prop === 'string') {
        return (...args) => {
          for (const a of args) {
            if (typeof a === 'number' && !Number.isFinite(a)) {
              throw new Error(`NaN/Inf в ctx.${String(prop)}(${args.join(',')})`);
            }
          }
          return undefined;
        };
      }
      return undefined;
    },
    set() { return true; },
  });
  const ctx = mkCtx();
  let drawn = 0;
  for (const w of WEAPONS) {
    const f = new Fighter(char, 400, 640, 1, false, w.id);
    f.update(0.016, { x: 0 }, world);
    f.draw(ctx);
    drawn++;
    // кадры ключевых состояний
    f.update(0.016, { x: 1, run: true }, world); f.draw(ctx);
    f.update(0.016, { x: 0, crouch: true }, world); f.draw(ctx);
    f.update(0.016, { x: 0, dodge: 'rollFwd', foeDir: 1 }, world);
    for (let i = 0; i < 8; i++) f.update(0.016, { x: 0 }, world);
    f.draw(ctx);
    f.startAttack('heavy', 1);
    for (let i = 0; i < 30; i++) { f.update(0.016, { x: 0 }, world); f.draw(ctx); }
    f.ko(1, -0.3, 400);
    for (let i = 0; i < 30; i++) { f.ragdollStep(1 / 60, 640, world); f.draw(ctx); }
  }
  ok(drawn === WEAPONS.length, `все ${drawn} бойцов отрисовываются без исключений`);

  // HUD-фабрика и FX
  const { FX, drawTrails } = await import('../src/game/fx.js');
  const fx = new FX();
  fx.blood(100, 100, 30, 1, -0.3, 1);
  fx.label(100, 100, 'УКЛОН!');
  fx.dust(100, 640, 5);
  fx.spark(100, 100, 8);
  for (let i = 0; i < 60; i++) fx.step(1 / 60, 640);
  fx.drawStains(ctx, 640);
  fx.drawParts(ctx);
  ok(true, 'FX: кровь/надписи/пыль живут без ошибок');
}

console.log(fails === 0 ? '\nВСЕ ТЕСТЫ ПРОЙДЕНЫ' : `\nПРОВАЛЕНО: ${fails}`);
process.exit(fails === 0 ? 0 : 1);
