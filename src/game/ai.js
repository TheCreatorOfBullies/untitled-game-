// ИИ тени: чтение боя, дистанция под своё оружие, уклонения, присяд,
// наказание за промахи, цепочки, давление без тупого лобового рывка.

export function updateAI(self, foe, dt, world, difficulty = 1) {
  const ai = self.ai || (self.ai = {
    mode: 'approach', t: 0, seq: 0, guardT: 0, reactT: 0,
    strafe: Math.random() < 0.5 ? 1 : -1, pressT: 0, jumpT: 0,
    duckT: 0, dodgeCd: 0, feintT: 0,
  });
  ai.t -= dt;
  if (ai.guardT > 0) ai.guardT -= dt;
  if (ai.reactT > 0) ai.reactT -= dt;
  if (ai.pressT > 0) ai.pressT -= dt;
  if (ai.jumpT > 0) ai.jumpT -= dt;
  if (ai.duckT > 0) ai.duckT -= dt;
  if (ai.dodgeCd > 0) ai.dodgeCd -= dt;
  if (ai.feintT > 0) ai.feintT -= dt;

  const intent = {
    x: 0, jump: false, guard: false, light: false, heavy: false, special: false,
    crouch: false, dodge: null, dashDir: 0, foeDir: 1, run: false,
    pressSeq: ai.seq,
  };
  if (self.state === 'ko' || foe.state === 'ko') return intent;

  const dx = foe.pos.x - self.pos.x;
  const dist = Math.abs(dx);
  const dir = Math.sign(dx) || self.facing;
  intent.foeDir = dir;
  intent.dashDir = -dir;

  // дистанция под своё оружие vs оружие врага
  const myReach = self.weapon.len + 40;
  const foeReach = foe.weapon ? foe.weapon.len + 40 : 150;
  const reach = myReach;
  const aggr = 0.55 + difficulty * 0.25 + (self.hp / self.maxhp < 0.3 ? -0.15 : 0.1);
  // длинное оружие держит дистанцию, короткое — заходит внутрь
  const preferred = self.weapon.len > 80 ? myReach + 30 : myReach - 40;

  // ---- чтение атаки противника: реакция с задержкой ----
  const foeAttacking = !!foe.attack && foe.attack.t < foe.attack.m.windup + foe.attack.m.active;
  const foeWhiffed = !!foe.attack && foe.attack.t > foe.attack.m.windup + foe.attack.m.active;
  const foeSpecial = foe.attack && foe.attack.kind === 'special';
  const foeHeavy = foe.attack && (foe.attack.kind === 'heavy' || foe.attack.kind === 'rush');

  if (foeAttacking && dist < foeReach + 70 && ai.reactT <= 0 && ai.dodgeCd <= 0) {
    ai.reactT = (0.34 - difficulty * 0.12) + Math.random() * 0.15;
    const roll = Math.random();
    const dodgeSkill = 0.2 + difficulty * 0.16;
    if (foeSpecial || (foeHeavy && dist < foeReach)) {
      // под спец/тяжёлый — уклонение, а не голый блок
      if (roll < dodgeSkill + 0.2) {
        // вперёд сквозь удар — сразу на наказание
        if (roll < dodgeSkill * 0.5 && self.grounded) { intent.dodge = 'rollFwd'; ai.dodgeCd = 1.4; }
        else if (self.grounded) { intent.dodge = 'rollBack'; ai.dodgeCd = 1.1; }
        else ai.guardT = 0.45;
      } else if (roll < 0.75) ai.guardT = 0.5;
      else ai.mode = 'backstep';
    } else if (roll < 0.3 + difficulty * 0.2) {
      ai.guardT = 0.45;
    } else if (roll < 0.5 + difficulty * 0.15) {
      ai.mode = 'backstep';
    } else if (roll < 0.58 + difficulty * 0.1 && self.grounded) {
      intent.dodge = 'dash'; ai.dodgeCd = 1.2; // рывок-уклонение вбок
    }
  }

  // ---- решение раз в 0.35-0.6с ----
  if (ai.t <= 0) {
    ai.t = 0.35 + Math.random() * 0.25;
    const r = Math.random();

    if (dist > preferred + 200) {
      ai.mode = r < 0.7 ? 'approach' : 'circle';
      if (r > 0.9) ai.mode = 'feint';
    } else if (dist > reach + 50) {
      // зона «могу — не могу»: заходим, кружим, притворяемся
      if (foeWhiffed && r < 0.7) ai.mode = 'punish';
      else if (r < 0.4 + aggr * 0.25) ai.mode = 'approach';
      else if (r < 0.75) ai.mode = 'circle';
      else { ai.mode = 'feint'; ai.feintT = 0.45; }
      if (ai.mode === 'feint') ai.t = 0.5;
      // иногда присесть в ожидании (уклон от верхних ударов + провокация)
      if (r > 0.86 && dist > foeReach - 40 && self.weapon.len > 70) ai.duckT = 0.7;
    } else {
      // в зоне досягаемости
      if (foeWhiffed && r < 0.78) ai.mode = 'punish';
      else if (self.cds.special <= 0 && dist < 240 && r < 0.22 + difficulty * 0.1) ai.mode = 'whirl';
      else if (r < 0.14) ai.mode = 'circle';
      else if (r < 0.26 && foe.guard) ai.mode = 'break';
      else if (r < 0.34 && dist > 120 && self.grounded && ai.dodgeCd <= 0) {
        // вкатиться перекатом в ближнюю зону
        intent.dodge = 'rollFwd'; ai.dodgeCd = 1.6; ai.mode = 'strike';
      } else ai.mode = 'strike';
      ai.strafe = Math.random() < 0.5 ? 1 : -1;
    }
  }

  // ---- исполнение режимов ----
  switch (ai.mode) {
    case 'approach':
      // не лбом: до preferred — быстрее, дальше — размеренно
      intent.x = dist > preferred + 60 ? dir : dir * 0.75;
      if (dist < reach * 0.6) intent.x = dir * 0.3;
      break;
    case 'circle':
      intent.x = ai.strafe * 0.7 + dir * 0.2;
      break;
    case 'feint':
      // притворный рывок и ступенька назад
      if (ai.feintT > 0.2) intent.x = dir * 0.9;
      else intent.x = -dir * 0.7;
      break;
    case 'backstep':
      intent.x = -dir;
      if (ai.t <= 0) ai.mode = 'approach';
      break;
    case 'punish':
      intent.x = dist > reach * 0.8 ? dir * 0.8 : 0;
      if (ai.pressT <= 0 && self.grounded && !self.attack) {
        const heavy = Math.random() < 0.45;
        ai.seq++;
        intent.pressSeq = ai.seq;
        if (heavy) intent.heavy = true;
        else intent.light = true;
        ai.pressT = heavy ? 0.65 : 0.5;
        ai.mode = 'strike';
      }
      break;
    case 'whirl':
      intent.x = dir * 0.4;
      if (ai.pressT <= 0 && !self.attack) {
        ai.seq++;
        intent.pressSeq = ai.seq;
        intent.special = true;
        ai.pressT = 0.9;
        ai.mode = 'strike';
        world.audio?.special();
      }
      break;
    case 'break':
      intent.x = dist > 110 ? dir : 0;
      if (ai.pressT <= 0 && !self.attack) {
        ai.seq++;
        intent.pressSeq = ai.seq;
        intent.heavy = true;
        ai.pressT = 0.6;
        ai.mode = 'strike';
      }
      break;
    case 'strike': {
      // добиваем цепочку: жмём дальше, пока идёт серия
      if (self.attack && self.attack.m.next && ai.pressT <= 0) {
        ai.seq++;
        intent.pressSeq = ai.seq;
        intent.light = true;
        ai.pressT = 0.3;
      } else if (!self.attack && ai.pressT <= 0 && dist < reach) {
        ai.seq++;
        intent.pressSeq = ai.seq;
        if (Math.random() < 0.25 && self.cds.special <= 0) intent.special = true;
        else if (Math.random() < 0.3) intent.heavy = true;
        else intent.light = true;
        ai.pressT = 0.55;
      }
      // дожимаем дистанцию во время серии
      if (self.attack && dist > 100) intent.x = dir * 0.7;
      else if (!self.attack && dist > reach * 0.85) intent.x = dir * 0.8;
      else if (!self.attack && dist < 70) intent.x = -dir * 0.4;
      if (!self.attack && dist >= reach) ai.mode = 'approach';
      break;
    }
    default: break;
  }

  // блок по удержанию
  if (ai.guardT > 0) {
    intent.guard = true;
    intent.x *= 0.3;
  }
  // присед
  if (ai.duckT > 0) {
    intent.crouch = true;
    intent.x *= 0.5;
  }

  // прыжковый вход / уход (редко)
  if (ai.jumpT <= 0 && self.grounded && Math.random() < 0.006 * (1 + difficulty)) {
    intent.jump = true;
    ai.jumpT = 2.5;
    if (dist > 300 && Math.random() < 0.5) intent.x = dir;
  }

  intent.pressSeq = ai.seq;
  self._dbg = {
    mode: ai.mode, pressT: +ai.pressT.toFixed(2), x: +intent.x.toFixed(2),
    light: intent.light, dist: Math.round(dist), dodge: intent.dodge,
  };
  return intent;
}
