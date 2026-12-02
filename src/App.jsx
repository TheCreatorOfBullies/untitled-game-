import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Engine } from './game/engine.js';
import { SoundFX } from './game/audio.js';
import { CHARACTERS } from './game/characters.js';

const KEYMAP = {
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'jump', w: 'jump', W: 'jump',
  j: 'punch', J: 'punch',
  k: 'kick', K: 'kick',
  l: 'block', L: 'block',
  u: 'special', U: 'special',
  i: 'fatality', I: 'fatality',
};

export default function App() {
  const [screen, setScreen] = useState('menu'); // menu | select | fight | result
  const [selected, setSelected] = useState(CHARACTERS[0]);
  const [hud, setHud] = useState(null);
  const [banner, setBanner] = useState(null);
  const [result, setResult] = useState(null);
  const [paused, setPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [showHow, setShowHow] = useState(false);
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const sfxRef = useRef(null);
  const bannerTimer = useRef(null);

  const showBanner = useCallback((text, ms = 1200) => {
    setBanner({ text, key: Date.now() });
    clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), ms);
  }, []);

  const ensureEngine = useCallback(() => {
    if (!sfxRef.current) sfxRef.current = new SoundFX();
    sfxRef.current.init();
    if (!engineRef.current) {
      engineRef.current = new Engine(
        canvasRef.current,
        sfxRef.current,
        (h) => setHud(h),
        showBanner,
        (winnerIdx) => {
          setResult(winnerIdx);
          setScreen('result');
        }
      );
    }
    return engineRef.current;
  }, [showBanner]);

  const startFight = useCallback((def) => {
    const engine = ensureEngine();
    sfxRef.current.resume();
    sfxRef.current.ui();
    const aiDef = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
    setSelected(def);
    setResult(null);
    setPaused(false);
    setScreen('fight');
    // дать React смонтировать canvas
    setTimeout(() => engine.start(def, aiDef), 50);
  }, [ensureEngine]);

  // клавиатура
  useEffect(() => {
    if (screen !== 'fight') return;
    const down = (e) => {
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { setPaused((p) => !p); return; }
      const action = KEYMAP[e.key];
      if (action) {
        e.preventDefault();
        engineRef.current?.setInput('p1', action, true);
      }
    };
    const up = (e) => {
      const action = KEYMAP[e.key];
      if (action) engineRef.current?.setInput('p1', action, false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [screen]);

  // пауза останавливает цикл движка через timeScale-флаг
  useEffect(() => {
    if (!engineRef.current) return;
    engineRef.current.running = !paused;
    if (!paused) engineRef.current.clock.start();
  }, [paused]);

  const bindBtn = (action) => ({
    onPointerDown: (e) => { e.preventDefault(); engineRef.current?.setInput('p1', action, true); },
    onPointerUp: () => engineRef.current?.setInput('p1', action, false),
    onPointerLeave: () => engineRef.current?.setInput('p1', action, false),
    onPointerCancel: () => engineRef.current?.setInput('p1', action, false),
  });

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    if (sfxRef.current) sfxRef.current.enabled = next;
  };

  return (
    <div className="app">
      <canvas ref={canvasRef} className={`game-canvas ${screen === 'fight' || screen === 'result' ? 'visible' : ''}`} />

      {screen === 'menu' && (
        <div className="screen menu-screen">
          <div className="age-badge">18+</div>
          <div className="logo-sub">3D FIGHTING // NEON ARENA</div>
          <h1 className="logo">FATAL<span> ARENA</span></h1>
          <p className="tagline">МОРТАЛ-СТИЛЬ • 3D • КРОВЬ • FATALITY</p>
          <div className="warning-box">⚠️ <b>18+</b> — кровь, добивания, насилие. Не для детей.</div>
          <button className="cta" onClick={() => { ensureEngine(); setScreen('select'); }}>⚔️ ВЫБРАТЬ БОЙЦА</button>
          <button className="ghost-btn" onClick={() => setShowHow(true)}>КАК ИГРАТЬ?</button>
          <button className="ghost-btn" onClick={toggleSound}>{soundOn ? '🔊 ЗВУК: ВКЛ' : '🔇 ЗВУК: ВЫКЛ'}</button>
          <p className="hint">📱 Играй горизонтально • Клавиатура: A/D + J/K/L/U/I</p>
        </div>
      )}

      {screen === 'select' && (
        <div className="screen select-screen">
          <h2>ВЫБЕРИ БОЙЦА</h2>
          <div className="cards">
            {CHARACTERS.map((c) => (
              <div key={c.id} className={`card ${selected.id === c.id ? 'picked' : ''}`} style={{ '--glow': c.colors.glow }} onClick={() => { setSelected(c); sfxRef.current?.ui(); }}>
                <div className="card-emoji">{c.id === 'malakar' ? '😈' : c.id === 'vex' ? '🥷' : '🤖'}</div>
                <h3>{c.name}</h3>
                <div className="card-title">{c.title}</div>
                <p>{c.desc}</p>
                <div className="stat"><span>СИЛА</span><div className="bar"><i style={{ width: `${c.stats.power * 10}%` }} /></div></div>
                <div className="stat"><span>СКОРОСТЬ</span><div className="bar"><i style={{ width: `${c.stats.speed * 10}%` }} /></div></div>
                <div className="stat"><span>ДАЛЬНОСТЬ</span><div className="bar"><i style={{ width: `${c.stats.range * 10}%` }} /></div></div>
                <div className="special-tag">✨ {c.specialName}</div>
              </div>
            ))}
          </div>
          <button className="cta" onClick={() => startFight(selected)}>🔥 В БОЙ! (CPU: случайный)</button>
          <button className="ghost-btn" onClick={() => setScreen('menu')}>← НАЗАД</button>
        </div>
      )}

      {screen === 'fight' && hud && (
        <>
          <div className="hud">
            <div className="hud-side left">
              <div className="name">{selected.name}</div>
              <div className="hpbar"><div className="hpfill p1" style={{ width: `${(hud.p1hp / hud.p1max) * 100}%` }} /></div>
              <div className="pips">{[0, 1].map((i) => <span key={i} className={`pip ${hud.wins[0] > i ? 'on' : ''}`} />)}</div>
              <div className="cd">✨ {hud.p1cd > 0 ? `${hud.p1cd.toFixed(1)}с` : 'ГОТОВО!'}</div>
              {hud.p1combo > 1 && <div className="combo">{hud.p1combo} УДАРОВ!</div>}
            </div>
            <div className="hud-center">
              <div className="timer">{hud.timer}</div>
              <div className="round-label">РАУНД {hud.round}</div>
            </div>
            <div className="hud-side right">
              <div className="name">CPU</div>
              <div className="hpbar"><div className="hpfill p2" style={{ width: `${(hud.p2hp / hud.p2max) * 100}%` }} /></div>
              <div className="pips">{[0, 1].map((i) => <span key={i} className={`pip ${hud.wins[1] > i ? 'on' : ''}`} />)}</div>
              <div className="cd">✨ {hud.p2cd > 0 ? `${hud.p2cd.toFixed(1)}с` : 'ГОТОВО!'}</div>
              {hud.p2combo > 1 && <div className="combo">{hud.p2combo} УДАРОВ!</div>}
            </div>
            <button className="icon-btn pause-btn" onClick={() => setPaused(true)}>⏸</button>
          </div>

          {banner && <div key={banner.key} className="banner">{banner.text}</div>}

          <div className="touch-controls">
            <div className="tc-left">
              <button className="tc-btn" {...bindBtn('left')}>◀</button>
              <button className="tc-btn" {...bindBtn('right')}>▶</button>
              <button className="tc-btn" {...bindBtn('jump')}>⬆</button>
            </div>
            <div className="tc-right">
              <button className="tc-btn atk" {...bindBtn('punch')}>👊</button>
              <button className="tc-btn atk" {...bindBtn('kick')}>🦵</button>
              <button className="tc-btn" {...bindBtn('block')}>🛡️</button>
              <button className="tc-btn spec" {...bindBtn('special')}>✨</button>
              <button className="tc-btn fatal" {...bindBtn('fatality')}>💀</button>
            </div>
          </div>
          <div className="kbd-hint">A/D — движение • W — прыжок • J — удар • K — пинок • L — блок • U — спец • I — FATALITY • P — пауза</div>
          <div className="rotate-hint">🔄 Поверни телефон горизонтально для лучшего боя</div>
        </>
      )}

      {paused && screen === 'fight' && (
        <div className="screen overlay">
          <h2>⏸ ПАУЗА</h2>
          <button className="cta" onClick={() => setPaused(false)}>ПРОДОЛЖИТЬ</button>
          <button className="ghost-btn" onClick={() => { setPaused(false); startFight(selected); }}>ЗАНОВО</button>
          <button className="ghost-btn" onClick={() => { setPaused(false); setScreen('menu'); }}>В МЕНЮ</button>
        </div>
      )}

      {screen === 'result' && (
        <div className="screen overlay">
          <h2 className={result === 0 ? 'win' : 'dead'}>{result === 0 ? '🏆 ПОБЕДА!' : '💀 ПОРАЖЕНИЕ'}</h2>
          <p className="result-text">{result === 0 ? `${selected.name} остался стоять. Арена помнит кровь.` : 'CPU оказался сильнее. Реванш?'}</p>
          <button className="cta" onClick={() => startFight(selected)}>↻ РЕВАНШ</button>
          <button className="ghost-btn" onClick={() => setScreen('select')}>СМЕНИТЬ БОЙЦА</button>
          <button className="ghost-btn" onClick={() => setScreen('menu')}>В МЕНЮ</button>
        </div>
      )}

      {showHow && (
        <div className="screen overlay">
          <h2>КАК ИГРАТЬ</h2>
          <div className="how-grid">
            <div>🎯 Цель: довести HP врага до 0. Раунды до 2 побед, таймер 99с.</div>
            <div>👊 <b>J / удар</b> — быстрый удар. 🦵 <b>K / пинок</b> — сильнее и дальше.</div>
            <div>🛡️ <b>L / блок</b> — держи, чтобы резать урон на 85%.</div>
            <div>⬆ <b>W / прыжок</b> — уклонение от снарядов и волн.</div>
            <div>✨ <b>U / спец</b> — уникальная способность бойца (кулдаун 6с).</div>
            <div>💀 <b>I / FATALITY</b> — когда у врага ≤25 HP и ты рядом: добивание с slow-mo.</div>
            <div>🤖 CPU думает: блокирует, наказывает промахи, использует спецприёмы и FATALITY.</div>
          </div>
          <button className="cta" onClick={() => setShowHow(false)}>ПОНЯТНО</button>
        </div>
      )}
    </div>
  );
}
