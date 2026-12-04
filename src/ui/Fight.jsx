import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Pause, Play, Home, RotateCcw } from 'lucide-react';
import { Game } from '../game/engine.js';
import FightHUD from './FightHUD.jsx';
import { sfx } from '../game/audio.js';

const isTouch = typeof window !== 'undefined'
  && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);

export default function Fight({ char, onExit, onRematch }) {
  const cvRef = useRef(null);
  const gameRef = useRef(null);
  const [hud, setHud] = useState(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const g = new Game(cvRef.current, {
      char,
      stage: Math.floor(Math.random() * 3),
      onHUD: setHud,
      onEnd: (r) => setResult(r),
    });
    gameRef.current = g;
    g.start();
    const onKey = (e) => {
      if (e.code === 'Escape') setPaused((p) => !p);
    };
    window.addEventListener('keydown', onKey);
    return () => { g.stop(); window.removeEventListener('keydown', onKey); };
  }, [char]);

  useEffect(() => {
    if (gameRef.current) gameRef.current.paused = paused && !result;
  }, [paused, result]);

  const hold = useCallback((name) => ({
    onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); gameRef.current?.setTouch(name, true); },
    onPointerUp: (e) => { e.preventDefault(); gameRef.current?.setTouch(name, false); },
    onPointerLeave: () => gameRef.current?.setTouch(name, false),
    onPointerCancel: () => gameRef.current?.setTouch(name, false),
  }), []);

  const won = result && result.winner === 0;
  const draw = result && result.winner === null;

  return (
    <div className="screen fight-screen">
      <canvas ref={cvRef} width={1280} height={720} className="fight-canvas" />
      <FightHUD hud={hud} />

      <button className="hud-pause" onClick={() => setPaused((p) => !p)} aria-label="Пауза">
        {paused ? <Play size={18} /> : <Pause size={18} />}
      </button>

      {isTouch && !result && (
        <>
          <div className="touch-pad left">
            <button className="t-btn up" {...hold('jump')}>↑</button>
            <button className="t-btn left" {...hold('left')}>←</button>
            <button className="t-btn down" {...hold('down')}>БЛОК</button>
            <button className="t-btn right" {...hold('right')}>→</button>
            <button className="t-btn crouch" {...hold('crouch')}>ПРИСЯД</button>
            <button className="t-btn dash" {...hold('dash')}>РЫВОК</button>
          </div>
          <div className="touch-pad right">
            <button className="t-btn dodgeBack" {...hold('dodgeBack')}>⟲ НАЗАД</button>
            <button className="t-btn dodgeFwd" {...hold('dodgeFwd')}>ВПЕРЁД ⟳</button>
            <button className="t-btn atk" {...hold('light')}>УДАР</button>
            <button className="t-btn heavy" {...hold('heavy')}>ТЯЖ</button>
            <button
              className={`t-btn spec ${hud && !hud.specialReady ? 'cd' : ''}`}
              {...hold('special')}
            >
              {hud && !hud.specialReady ? `${Math.ceil(hud.specialPct * 100)}%` : 'ВИХРЬ'}
            </button>
          </div>
        </>
      )}

      {paused && !result && (
        <div className="modal">
          <div className="modal-card">
            <h3>ПАУЗА</h3>
            <nav className="menu-nav">
              <button className="menu-btn primary" onClick={() => setPaused(false)}>
                <Play size={18} /> ПРОДОЛЖИТЬ
              </button>
              <button className="menu-btn" onClick={() => { sfx.ui(); onRematch(); }}>
                <RotateCcw size={18} /> РЕВАНШ
              </button>
              <button className="menu-btn" onClick={() => { sfx.ui(); onExit(); }}>
                <Home size={18} /> В МЕНЮ
              </button>
            </nav>
          </div>
        </div>
      )}

      {result && (
        <div className={`result ${won ? 'win' : draw ? 'draw' : 'lose'}`}>
          <div className="result-word">{draw ? 'НИЧЬЯ' : won ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}</div>
          <nav className="menu-nav">
            <button className="menu-btn primary" onClick={() => { sfx.ui(); onRematch(); }}>
              <RotateCcw size={18} /> РЕВАНШ
            </button>
            <button className="menu-btn" onClick={() => { sfx.ui(); onExit(); }}>
              <Home size={18} /> В МЕНЮ
            </button>
          </nav>
        </div>
      )}
    </div>
  );
}
