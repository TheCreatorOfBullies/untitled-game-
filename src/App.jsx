import React, { useEffect, useRef, useState, useCallback } from 'react';
import MainMenu from './gui/MainMenu.jsx';
import CharacterSelect from './gui/CharacterSelect.jsx';
import FightHUD from './gui/FightHUD.jsx';
import Controls from './gui/Controls.jsx';
import { Game } from './game/engine.js';

// раскладка клавиатуры → действия
const KEYS = {
  KeyW: { axis: 'y', v: 1 }, KeyS: { axis: 'y', v: -1 },
  ArrowUp: { axis: 'y', v: 1 }, ArrowDown: { axis: 'y', v: -1 },
  KeyA: { axis: 'x', v: -1 }, KeyD: { axis: 'x', v: 1 },
  ArrowLeft: { axis: 'x', v: -1 }, ArrowRight: { axis: 'x', v: 1 },
  KeyJ: 'bite', KeyK: 'swipe', KeyL: 'roar',
  Space: 'jump',
};

function Fight({ entry, onExit, onRematch }) {
  const canvasRef = useRef(null);
  const gameRef = useRef(null);
  const keys = useRef({});
  const [hud, setHud] = useState(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let dead = false;
    const g = new Game(canvasRef.current, {
      onHUD: (h) => { if (!dead && h) setHud(h); },
      onEnd: () => {},
    });
    gameRef.current = g;
    window.__game = g;
    g.start(entry).catch((e) => console.error('start failed', e));

    const applyKeys = () => {
      let x = 0, y = 0;
      for (const [code, v] of Object.entries(keys.current)) {
        const m = KEYS[code];
        if (!m || typeof m === 'string') continue;
        if (m.axis === 'x') x += m.v * (v ? 1 : 0);
        if (m.axis === 'y') y += m.v * (v ? 1 : 0);
      }
      g.setAxis(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
    };
    const down = (e) => {
      if (e.repeat) return;
      const m = KEYS[e.code];
      if (!m) return;
      if (e.code === 'KeyP' || e.code === 'Escape') {
        setPaused((p) => { g.setPaused(!p); return !p; });
        return;
      }
      e.preventDefault();
      keys.current[e.code] = true;
      if (typeof m === 'string') g.setAction(m, true);
      else applyKeys();
    };
    const up = (e) => {
      const m = KEYS[e.code];
      if (!m) return;
      keys.current[e.code] = false;
      if (typeof m === 'string') g.setAction(m, false);
      else applyKeys();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);

    return () => {
      dead = true;
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      g.dispose();
      gameRef.current = null;
      if (window.__game === g) window.__game = null;
    };
    // Fight монтируется заново при каждом matchKey — здесь одно создание Game
  }, [entry]);

  const togglePause = useCallback(() => {
    setPaused((p) => {
      gameRef.current?.setPaused(!p);
      return !p;
    });
  }, []);

  return (
    <div className="screen fight-screen">
      <canvas ref={canvasRef} className="game-canvas" />
      <FightHUD
        hud={hud}
        paused={paused}
        onPause={togglePause}
        onExit={onExit}
        onRematch={onRematch}
        gameRef={gameRef}
      />
      <Controls game={gameRef} />
      <div className="key-hint">
        WASD — движение · J укус · K хвост · L рык · Space прыжок · P пауза
      </div>
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState('main');
  const [entry, setEntry] = useState(null);
  const [matchKey, setMatchKey] = useState(0);

  const startFight = (sel) => {
    setEntry(sel?.stub ? null : sel);
    setMatchKey((k) => k + 1);
    setScreen('fight');
  };
  const rematch = () => setMatchKey((k) => k + 1);

  return (
    <div className="app">
      {screen === 'main' && <MainMenu onPlay={() => setScreen('select')} />}
      {screen === 'select' && (
        <CharacterSelect onBack={() => setScreen('main')} onStart={startFight} />
      )}
      {screen === 'fight' && (
        <Fight
          key={matchKey}
          entry={entry}
          onExit={() => setScreen('select')}
          onRematch={rematch}
        />
      )}
    </div>
  );
}
