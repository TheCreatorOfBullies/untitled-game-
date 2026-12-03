// ИИ тени: дистанции, чтение атак, наказание за промахи, цепочки, давление.

export function updateAI(self, foe, dt, world, difficulty = 1) {
  const ai = self.ai || (self.ai = {
    mode: 'approach', t: 0, seq: 0, guardT: 0, reactT: 0,
    strafe: Math.random() < 0.5 ? 1 : -1, pressT: 0, jumpT: 0,
  });
  ai.t -= dt;
  if (ai.guardT > 0) ai.guardT -= dt;
  if (ai.reactT > 0) ai.reactT -= dt;
  if (ai.pressT > 0) ai.pressT -= dt;
  if (ai.jumpT > 0) ai.jumpT -= dt;

  const intent = { x: 0, jump: false, guard: false, light: false, heavy: false, special: false, pressSeq: ai.seq };
  if (self.state === 'ko' || foe.state === 'ko') return intent;

  const dx = foe.pos.x - self.pos.x;
  const dist = Math.abs(dx);
  const dir = Math.sign(dx) || self.facing;
  const reach = 150;
  const aggr = 0.55 + difficulty * 0.25 + (self.hp / self.maxhp < 0.3 ? -0.15 : 0.1);

  // ---- чтение атаки противника: реакция с задержкой ----
  const foeAttacking = !!foe.attack && foe.attack.t < foe.attack.m.windup + foe.attack.m.active;
  if (foeAttacking && dist < 260 && ai.reactT <= 0) {
    ai.reactT = (0.34 - difficulty * 0.12) + Math.random() * 0.15;
    const roll = Math.random();
    if (roll < 0.32 + difficulty * 0.2) ai.guardT = 0.45;          // блок
    else if (roll < 0.55 + difficulty * 0.15) ai.mode = 'backstep'; // отход
  }

  // ---- окно наказания: противник в откате ----
  const foeWhiffed = !!foe.attack && foe.attack.t > foe.attack.m.windup + foe.attack.m.active;

  // ---- решение раз в 0.35-0.6с ----
  if (ai.t <= 0) {
    ai.t = 0.35 + Math.random() * 0.25;
    const r = Math.random();

    if (dist > 420) {
      ai.mode = 'approach';
    } else if (dist > reach + 60) {
      ai.mode = r < 0.55 + aggr * 0.2 ? 'approach' : (r < 0.85 ? 'circle' : 'feint');
      if (ai.mode === 'feint') ai.t = 0.5;
    } else {
      // в зоне досягаемости
      if (foeWhiffed && r < 0.75) ai.mode = 'punish';
      else if (self.cds.special <= 0 && dist < 240 && r < 0.25 + difficulty * 0.1) ai.mode = 'whirl';
      else if (r < 0.15) ai.mode = 'circle';
      else if (r < 0.3 && foe.guard) ai.mode = 'break';  // пробивной тяжёлый
      else ai.mode = 'strike';
      ai.strafe = Math.random() < 0.5 ? 1 : -1;
    }
  }

  // ---- исполнение режимов ----
  switch (ai.mode) {
    case 'approach':
      intent.x = dir;
      break;
    case 'circle':
      intent.x = ai.strafe * 0.7 + dir * 0.25;
      break;
    case 'feint':
      // притворный рывок и ступенька назад
      if (ai.t > 0.25) intent.x = dir;
      else intent.x = -dir * 0.6;
      break;
    case 'backstep':
      intent.x = -dir;
      if (ai.t <= 0) ai.mode = 'approach';
      break;
    case 'punish':
      intent.x = dist > reach * 0.8 ? dir * 0.6 : 0;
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
        intent.light = true;
        ai.pressT = 0.55;  // окно: соперник может блокировать/отвечать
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

  // прыжковый вход / уход (редко)
  if (ai.jumpT <= 0 && self.grounded && Math.random() < 0.006 * (1 + difficulty)) {
    intent.jump = true;
    ai.jumpT = 2.5;
    if (dist > 300 && Math.random() < 0.5) intent.x = dir; // прыжок-вход
  }

  intent.pressSeq = ai.seq;
  self._dbg = { mode: ai.mode, pressT: +ai.pressT.toFixed(2), x: +intent.x.toFixed(2), light: intent.light, dist: Math.round(Math.abs(foe.pos.x - self.pos.x)) };
  return intent;
}
