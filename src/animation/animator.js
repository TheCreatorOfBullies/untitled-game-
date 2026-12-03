import * as THREE from 'three';
import { makeProcedural } from './procedural.js';

const CLIP_HINTS = {
  idle: [/idle/i, /stand/i, /breath/i, /rest/i],
  move: [/walk/i, /run/i, /sprint/i, /move/i, /locom/i],
  attack: [/attack/i, /bite/i, /chomp/i, /punch/i, /hit[^s]/i, /slash/i],
};

/**
 * АНИМАТОР: играет клипы из модели (если есть) и/или процедурные анимации.
 * Приоритет: клип состояния → процедурный слой; укус/хвост/рык — процедурный
 * оверлей поверх клипов (после mixer.update).
 */
export class Animator {
  constructor({ inner, bones, clips }) {
    this.bones = bones;
    this.proc = makeProcedural(bones);
    this.mixer = null;
    this.actions = {};
    this.current = null;

    if (clips && clips.length) {
      this.mixer = new THREE.AnimationMixer(inner);
      for (const [state, pats] of Object.entries(CLIP_HINTS)) {
        const clip = clips.find((c) => pats.some((p) => p.test(c.name)));
        if (clip) {
          const a = this.mixer.clipAction(clip);
          if (state === 'attack') {
            a.setLoop(THREE.LoopOnce, 1);
            a.clampWhenFinished = false;
          }
          this.actions[state] = a;
        }
      }
      if (!Object.keys(this.actions).length) this.mixer = null;
    }

    this.state = 'idle';
    this.phase = Math.random() * 10;
    this.speed = 0;
    this.overlay = null; // { kind: 'bite'|'swipe'|'roar', t: 0, dur: 0.35 }
    if (this.mixer) this._syncAction();
  }

  setState(s) {
    if (s !== this.state) {
      this.state = s;
      this._syncAction();
    }
  }

  playOverlay(kind, dur = 0.35) {
    this.overlay = { kind, t: 0, dur };
    if (this.actions.attack && this.actions.attack !== this.current) {
      // если есть клип атаки — проигрываем его
      const a = this.actions.attack;
      a.reset().fadeIn(0.06).play();
      if (this.current) this.current.fadeOut(0.06);
      this.current = a;
      this._attackClipUntil = 0.28;
    }
  }

  _syncAction() {
    if (!this.mixer) return;
    const want =
      this.current === this.actions.attack && this._attackClipUntil > 0
        ? this.actions.attack
        : this.state === 'move'
          ? this.actions.move
          : this.actions.idle;
    const next = want || this.actions.idle;
    if (next && next !== this.current) {
      next.reset().fadeIn(0.15).play();
      if (this.current) this.current.fadeOut(0.15);
      this.current = next;
    }
  }

  update(dt, speed) {
    this.speed = speed;
    this.phase += dt * (1.6 + speed * 1.4);

    if (this._attackClipUntil > 0) this._attackClipUntil -= dt;
    if (this.mixer) this.mixer.update(dt);

    // процедурный слой — только для состояний без клипа
    this.proc.restore();
    const moving = speed > 0.3;
    const hasMoveClip = !!this.actions.move;
    const hasIdleClip = !!this.actions.idle;

    if (moving) {
      if (!hasMoveClip) this.proc.move(this.phase, speed);
    } else {
      if (!hasIdleClip) this.proc.idle(this.phase);
    }

    if (this.overlay) {
      this.overlay.t += dt;
      const t01 = Math.min(1, this.overlay.t / this.overlay.dur);
      this.proc[this.overlay.kind]?.(t01);
      if (t01 >= 1) this.overlay = null;
    }
  }
}
