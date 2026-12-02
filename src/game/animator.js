// Animator: плавный микс нативных клипов + процедурные оверлеи (punch/kick/block/hitstun...)
// Поза каждый кадр восстанавливается из rest-клона, затем mixer ставит клип, затем оверлей —
// повороты не накапливаются между кадрами.
import * as THREE from 'three';

const RUN_THRESHOLD = 1.6;
const DEG = Math.PI / 180;

function pickClips(clips, groups) {
  const byName = {};
  if (Array.isArray(clips)) for (const c of clips) byName[c.name.toLowerCase()] = c;
  else for (const [n, c] of Object.entries(clips)) byName[n.toLowerCase()] = c;
  const out = {};
  for (const key of Object.keys(groups)) {
    for (const cand of groups[key]) {
      const c = byName[cand.toLowerCase()];
      if (c) { out[key] = c; break; }
    }
  }
  return out;
}

const CLIP_SETS = {
  // имя модели: список клипов
  robot: { idle: ['Idle'], walk: ['Walking'], run: ['Running'], punch: ['Punch'] },
  xbot: { idle: ['idle'], walk: ['walk'], run: ['run'], sneak: ['sneak_pose'] },
  soldier: { idle: ['Idle'], walk: ['Walk'], run: ['Run'] },
};

export class Animator {
  constructor(rigHandle, clipMap) {
    this.group = rigHandle.group;
    this.bones = rigHandle.bones;
    this.mixer = rigHandle.mixer;
    this.clips = rigHandle.clips;
    this.def = rigHandle.def;
    if (!clipMap) {
      const url = rigHandle.cfg?.url || '';
      const key = url.includes('robot') ? 'robot' : url.includes('xbot') ? 'xbot' : 'soldier';
      clipMap = buildAnimatorFor(key, rigHandle.clips);
    }

    // rest-поза для чистого восстановления
    this.rest = {};
    for (const [k, b] of Object.entries(this.bones)) {
      if (b) this.rest[k] = b.rotation.clone();
    }

    this.actions = {};
    for (const [key, clip] of Object.entries(clipMap)) {
      if (!clip) continue;
      const act = this.mixer.clipAction(clip);
      if (key === 'idle' || key === 'walk' || key === 'run') act.setLoop(THREE.LoopRepeat, Infinity);
      else act.setLoop(THREE.LoopOnce, 1);
      act.enabled = true;
      act.clampWhenFinished = true;
      this.actions[key] = act;
    }

    this.current = null;
    this.play('idle');

    this.overlayState = '';
    this.overlayT = 0;
    this.crumpleT = 0;
    this.crumplePower = 0;
    this.squashTimer = null;

    this._last = {
      rot: {}, pos: {}, vis: {},
    };
  }

  play(name, fade = 0.18) {
    const next = this.actions[name] || this.actions.idle;
    if (!next) return;
    const currentName = this.current;
    if (currentName === name) return;
    this.current = name;
    const current = currentName ? this.actions[currentName] : null;
    next.reset().play();
    next.setEffectiveWeight(1);
    if (current && current !== next) {
      current.fadeOut(fade);
      next.fadeIn(fade);
    }
  }

  update(dt, state, stateTime, moving = 0, grounded = true) {
    this.overlayState = state;
    this.overlayT = stateTime;
    if (this.crumpleT > 0) this.crumpleT = Math.max(0, this.crumpleT - dt);

    // ---- локомоция ----
    if (state === 'walk') this.play(Math.abs(moving) > RUN_THRESHOLD ? 'run' : 'walk');
    else if (state === 'idle') this.play('idle');
    else if (state === 'air' && this.actions.idle) this.play('idle');

    // ---- восстановление rest ----
    for (const k of Object.keys(this.rest)) {
      const b = this.bones[k];
      if (b) b.rotation.copy(this.rest[k]);
    }

    // ---- клип ----
    this.mixer.update(dt);

    // ---- оверлей ----
    this.overlay(this.overlayState, this.overlayT);
    if (this.crumpleT > 0) this.applyCrumple();
  }

  set(boneName, axis, value) {
    const bone = this.bones[boneName];
    if (!bone) return;
    bone.rotation[axis] += value;
  }

  // локальный поворот кости (для поз, зависящих от прошлых оверлеев не нужно — мы на rest)
  loc(boneName, axis, value) {
    this.set(boneName, axis, value);
  }

  squash(amount = 0.16) {
    if (this.squashTimer) clearTimeout(this.squashTimer);
    const g = this.group;
    g.scale.y = 1 - amount;
    g.scale.x = 1 + amount * 0.6;
    this.squashTimer = setTimeout(() => { g.scale.set(1, 1, 1); }, 100);
  }

  crumple(power = 1) {
    this.crumplePower = power;
    this.crumpleT = 0.25 * power;
  }

  applyCrumple() {
    const p = (this.crumpleT / 0.25) * this.crumplePower;
    const rnd = (i) => (Math.sin(i * 12.9898 + this.crumpleT * 40) * 43758.5453) % 1;
    this.set('spine', 'x', p * 10 * DEG * rnd(1));
    this.set('spine', 'z', p * 8 * DEG * rnd(2));
    this.set('chest', 'x', p * 8 * DEG * rnd(3));
    this.set('upLegL', 'x', p * 12 * DEG);
    this.set('upLegR', 'x', p * 8 * DEG);
    this.set('legL', 'x', -p * 14 * DEG);
    this.set('legR', 'x', -p * 10 * DEG);
    this.set('armL', 'z', p * 15 * DEG);
    this.set('armR', 'z', -p * 15 * DEG);
    this.set('head', 'z', p * 10 * DEG * rnd(4));
  }

  overlay(state, t) {
    // t — stateTime в секундах (для проходящих атак), для циклических — фаза
    switch (state) {
      case 'punch': case 'crouchPunch': {
        const t1 = 0.15, t2 = 0.27; // кадры в секундах (по frame data /60)
        const crouch = state === 'crouchPunch';
        if (crouch) {
          this.set('upLegL', 'x', -70 * DEG); this.set('upLegR', 'x', -70 * DEG);
          this.set('legL', 'x', 85 * DEG); this.set('legR', 'x', 85 * DEG);
          this.set('hips', 'y', -0.25);
        }
        if (t < t1) {
          const p = t / t1;
          this.set('armR', 'x', -40 * DEG * p);
          this.set('foreR', 'x', -90 * DEG * p);
          this.set('chest', 'y', -18 * DEG * p);
          this.set('spine', 'y', -10 * DEG * p);
        } else if (t < t2) {
          const p = (t - t1) / (t2 - t1);
          this.set('armR', 'x', (-40 + 135 * p) * DEG);
          this.set('foreR', 'x', (-90 + 85 * p) * DEG);
          this.set('chest', 'y', (-18 + 38 * p) * DEG);
          this.set('spine', 'y', (-10 + 20 * p) * DEG);
          this.set('armL', 'x', 20 * DEG * p);
          this.set('foreL', 'x', 40 * DEG * p);
        } else {
          const p = Math.min(1, (t - t2) / 0.14);
          this.set('armR', 'x', (95 - 95 * p) * DEG);
          this.set('foreR', 'x', (-5 + 5 * p) * DEG);
          this.set('chest', 'y', (20 - 20 * p) * DEG);
          this.set('spine', 'y', (10 - 10 * p) * DEG);
        }
        break;
      }
      case 'kick': {
        const t1 = 0.18, t2 = 0.35;
        if (t < t1) {
          const p = t / t1;
          this.set('upLegR', 'x', -90 * DEG * p);
          this.set('legR', 'x', 70 * DEG * p);
          this.set('spine', 'x', 12 * DEG * p);
          this.set('armR', 'x', -30 * DEG * p);
          this.set('armL', 'x', 30 * DEG * p);
        } else if (t < t2) {
          const p = (t - t1) / (t2 - t1);
          this.set('upLegR', 'x', (-90 + 90 * p) * DEG);
          this.set('legR', 'x', (70 - 160 * p) * DEG);
          this.set('spine', 'x', (12 - 4 * p) * DEG);
          this.set('armR', 'x', (-30 + 20 * p) * DEG);
          this.set('armL', 'x', (30 - 20 * p) * DEG);
          this.set('hips', 'y', 15 * DEG * p);
        } else {
          const p = Math.min(1, (t - t2) / 0.16);
          this.set('upLegR', 'x', (-0 + 0) * DEG * (1 - p) - 0);
          this.set('legR', 'x', (-90 + 90 * p) * DEG);
          this.set('spine', 'x', (8 - 8 * p) * DEG);
        }
        break;
      }
      case 'sweep': {
        const p = Math.min(1, t / 0.16);
        this.set('upLegR', 'x', -120 * DEG);
        this.set('legR', 'x', 30 * DEG);
        this.set('hips', 'y', 25 * DEG * p);
        this.set('spine', 'x', 25 * DEG);
        this.set('chest', 'x', 15 * DEG);
        this.set('armL', 'x', 50 * DEG);
        this.set('foreL', 'x', -30 * DEG);
        break;
      }
      case 'special': {
        if (t < 0.14) {
          const p = t / 0.14;
          this.set('armR', 'x', -150 * DEG * p);
          this.set('foreR', 'x', -40 * DEG * p);
          this.set('chest', 'y', -30 * DEG * p);
          this.set('spine', 'y', -15 * DEG * p);
          this.set('armL', 'x', -40 * DEG * p);
        } else if (t < 0.32) {
          const p = (t - 0.14) / 0.18;
          this.set('armR', 'x', (-150 + 245 * p) * DEG);
          this.set('foreR', 'x', (-40 + 25 * p) * DEG);
          this.set('chest', 'y', (-30 + 65 * p) * DEG);
          this.set('spine', 'y', (-15 + 30 * p) * DEG);
          this.set('armL', 'x', (-40 + 70 * p) * DEG);
        } else {
          const p = Math.min(1, (t - 0.32) / 0.2);
          this.set('armR', 'x', (95 - 95 * p) * DEG);
          this.set('foreR', 'x', (-15 + 15 * p) * DEG);
          this.set('chest', 'y', (35 - 35 * p) * DEG);
        }
        break;
      }
      case 'dash': {
        const p = Math.min(1, t / 0.24);
        this.set('spine', 'x', 30 * DEG);
        this.set('chest', 'x', 20 * DEG);
        this.set('armL', 'x', -50 * DEG);
        this.set('armR', 'x', -50 * DEG);
        this.set('foreL', 'x', -50 * DEG);
        this.set('foreR', 'x', -50 * DEG);
        this.set('upLegL', 'x', -50 * DEG * p);
        this.set('upLegR', 'x', 30 * DEG * p);
        break;
      }
      case 'jump': {
        this.set('upLegL', 'x', -35 * DEG);
        this.set('upLegR', 'x', -20 * DEG);
        this.set('legL', 'x', 50 * DEG);
        this.set('legR', 'x', 40 * DEG);
        this.set('armL', 'z', 25 * DEG);
        this.set('armR', 'z', -25 * DEG);
        this.set('spine', 'x', 8 * DEG);
        break;
      }
      case 'block': {
        this.set('armR', 'x', -115 * DEG);
        this.set('foreR', 'x', -75 * DEG);
        this.set('armR', 'z', -35 * DEG);
        this.set('armL', 'x', -95 * DEG);
        this.set('foreL', 'x', -85 * DEG);
        this.set('armL', 'z', 40 * DEG);
        this.set('chest', 'y', -20 * DEG);
        this.set('head', 'x', -6 * DEG);
        break;
      }
      case 'blockCrouch': {
        this.set('upLegL', 'x', -70 * DEG); this.set('upLegR', 'x', -70 * DEG);
        this.set('legL', 'x', 85 * DEG); this.set('legR', 'x', 85 * DEG);
        this.set('hips', 'y', -0.25);
        this.set('armR', 'x', -100 * DEG);
        this.set('foreR', 'x', -80 * DEG);
        this.set('armR', 'z', -30 * DEG);
        this.set('armL', 'x', -90 * DEG);
        this.set('foreL', 'x', -85 * DEG);
        break;
      }
      case 'crouch': {
        this.set('upLegL', 'x', -70 * DEG); this.set('upLegR', 'x', -70 * DEG);
        this.set('legL', 'x', 85 * DEG); this.set('legR', 'x', 85 * DEG);
        this.set('hips', 'y', -0.25);
        this.set('armL', 'x', -20 * DEG);
        this.set('foreL', 'x', -30 * DEG);
        this.set('spine', 'x', 12 * DEG);
        break;
      }
      case 'hitstun': {
        const shake = Math.sin(t * 80) * 6 * DEG;
        this.set('spine', 'x', 14 * DEG + shake);
        this.set('chest', 'x', 10 * DEG);
        this.set('head', 'x', -20 * DEG);
        this.set('head', 'z', 10 * DEG);
        this.set('armL', 'x', 35 * DEG); this.set('foreL', 'x', -25 * DEG);
        this.set('armR', 'x', 30 * DEG); this.set('foreR', 'x', -30 * DEG);
        this.set('upLegL', 'x', -10 * DEG); this.set('upLegR', 'x', 8 * DEG);
        break;
      }
      case 'ko': {
        this.set('spine', 'x', 60 * DEG);
        this.set('chest', 'x', 30 * DEG);
        this.set('head', 'x', -30 * DEG);
        this.set('armL', 'x', 60 * DEG); this.set('foreL', 'x', -40 * DEG);
        this.set('armR', 'x', 55 * DEG); this.set('foreR', 'x', -35 * DEG);
        this.set('upLegL', 'x', -30 * DEG); this.set('upLegR', 'x', -15 * DEG);
        this.set('legL', 'x', 50 * DEG); this.set('legR', 'x', 35 * DEG);
        break;
      }
      case 'dizzy': {
        const sway = Math.sin(t * 6) * 14 * DEG;
        this.set('spine', 'x', 15 * DEG);
        this.set('head', 'x', -15 * DEG);
        this.set('head', 'z', sway);
        this.set('chest', 'y', sway * 0.5);
        this.set('armL', 'x', 20 * DEG); this.set('foreL', 'x', -20 * DEG);
        this.set('armR', 'x', 18 * DEG); this.set('foreR', 'x', -18 * DEG);
        this.set('upLegL', 'x', -5 * DEG); this.set('upLegR', 'x', 5 * DEG);
        break;
      }
      case 'fatality': {
        const wind = Math.min(1, t / 0.35);
        const strike = t > 0.35 ? Math.min(1, (t - 0.35) / 0.18) : 0;
        this.set('armR', 'x', (-60 - 120 * wind + 200 * strike) * DEG);
        this.set('foreR', 'x', (-40 + 30 * wind) * DEG);
        this.set('chest', 'y', (-25 * wind + 55 * strike) * DEG);
        this.set('spine', 'y', (-12 * wind + 28 * strike) * DEG);
        this.set('spine', 'x', (10 * wind - 18 * strike) * DEG);
        this.set('armL', 'x', (30 * wind - 50 * strike) * DEG);
        this.set('foreL', 'x', (-30 - 30 * wind) * DEG);
        break;
      }
      case 'win': {
        const pulse = (Math.sin(t * 5) + 1) * 0.5;
        this.set('armR', 'x', -160 * DEG);
        this.set('foreR', 'x', -60 * DEG);
        this.set('armR', 'z', -25 * DEG - 8 * DEG * pulse);
        this.set('chest', 'y', -15 * DEG);
        this.set('head', 'x', -8 * DEG);
        this.set('armL', 'x', -20 * DEG);
        this.set('foreL', 'x', -40 * DEG);
        break;
      }
      default:
        break;
    }
  }
}

export function buildAnimatorFor(rigKey, clips) {
  const set = CLIP_SETS[rigKey] || CLIP_SETS.soldier;
  return pickClips(clips, set);
}
