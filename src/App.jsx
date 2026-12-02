import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Swords, Skull, Gamepad2, Flame, Wind, Hammer, Cpu, Users, Trophy,
  Timer, Zap, Shield, Hand, Footprints, Volume2, VolumeX, Play, Pause,
  RotateCcw, Info, X, ArrowLeft, ArrowRight, ArrowUp, ArrowDown,
  ChevronRight, ChevronLeft, Heart, Sparkles, Crosshair, Gauge, House,
} from 'lucide-react';
import { Engine } from './game/engine.js';
import { SoundFX } from './game/audio.js';
import { CHARACTERS, DIFFICULTIES } from './game/characters.js';

const CHAR_ICON = { flame: Flame, wind: Wind, hammer: Hammer };

// Физические коды клавиш (не зависят от раскладки)
const P1_CODES = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', // стрелки = P1 только против CPU
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  KeyJ: 'punch', KeyK: 'kick', KeyL: 'block', KeyU: 'special', KeyI: 'fatality',
};
const P2_CODES = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  Comma: 'punch', Period: 'kick', Slash: 'block',
  Numpad1: 'punch', Numpad2: 'kick', Numpad3: 'block',
  Semicolon: 'special', Numpad0: 'special', ShiftRight: 'special',
  Enter: 'fatality', NumpadEnter: 'fatality',
};
const TOUCH_ACTIONS = ['left', 'right', 'up', 'down', 'punch', 'kick', 'block', 'special', 'fatality'];

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

export default function App() {
  const [screen, setScreen] = useState('menu'); // menu | mode | select | fight | result
  const [mode, setMode] = useState('cpu');       // cpu | 2p
  const [difficulty, setDifficulty] = useState(1);
  const [pickStep, setPickStep] = useState(0);   // в 2p: 0 = P1 выбирает, 1 = P2
  const [p1Char, setP1Char] = useState(CHARACTERS[0]);
  const [p2Char, setP2Char] = useState(CHARACTERS[1]);
  const [hud, setHud] = useState(null);
  const [banner, setBanner] = useState(null);
  const [result, setResult] = useState(null);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [showHow, setShowHow] = useState(false);
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const sfxRef = useRef(null);
  const bannerTimer = useRef(null);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const modeRef = useRef(mode);
  modeRef.current = mode;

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
        (winnerSide) => { setResult(winnerSide); setScreen('result'); }
      );
      window.__engine = engineRef.current; // отладка
    }
    return engineRef.current;
  }, [showBanner]);

  const startFight = useCallback(async (c1, c2, m = mode, diff = difficulty) => {
    const engine = ensureEngine();
    sfxRef.current.resume();
    sfxRef.current.ui();
    setResult(null);
    setPaused(false);
    setHud(null);
    setLoading(true);
    setScreen('fight');
    try {
      await engine.start(c1, c2, { mode: m, difficulty: diff });
    } finally {
      setLoading(false);
    }
  }, [ensureEngine, mode, difficulty]);

  // клавиатура
  useEffect(() => {
    const down = (e) => {
      if (screenRef.current !== 'fight') return;
      if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); setPaused((p) => !p); return; }
      if (e.repeat) return;
      const is2p = modeRef.current === '2p';
      let side = -1, action = null;
      if (is2p) {
        if (P2_CODES[e.code] && !(e.code.startsWith('Arrow'))) { side = 1; action = P2_CODES[e.code]; }
        else if (P1_CODES[e.code] && !e.code.startsWith('Arrow')) { side = 0; action = P1_CODES[e.code]; }
        else if (P2_CODES[e.code]) { side = 1; action = P2_CODES[e.code]; }
      } else {
        action = P1_CODES[e.code];
        side = 0;
      }
      if (action) { e.preventDefault(); engineRef.current?.setInput(side, action, true); }
    };
    const up = (e) => {
      if (screenRef.current !== 'fight') return;
      const is2p = modeRef.current === '2p';
      let side = -1, action = null;
      if (is2p) {
        if (P2_CODES[e.code] && !(e.code.startsWith('Arrow'))) { side = 1; action = P2_CODES[e.code]; }
        else if (P1_CODES[e.code] && !e.code.startsWith('Arrow')) { side = 0; action = P1_CODES[e.code]; }
        else if (P2_CODES[e.code]) { side = 1; action = P2_CODES[e.code]; }
      } else {
        action = P1_CODES[e.code];
        side = 0;
      }
      if (action) engineRef.current?.setInput(side, action, false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  // пауза
  useEffect(() => {
    if (engineRef.current) engineRef.current.paused = paused;
  }, [paused]);
  // при уходе с экрана боя — стоп симуляции
  useEffect(() => {
    if (engineRef.current && screen !== 'fight') engineRef.current.paused = true;
    if (engineRef.current && screen === 'fight' && !paused) engineRef.current.paused = false;
  }, [screen, paused]);

  const bindBtn = (action, side = 0) => ({
    onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); engineRef.current?.setInput(side, action, true); },
    onPointerUp: () => engineRef.current?.setInput(side, action, false),
    onPointerCancel: () => engineRef.current?.setInput(side, action, false),
    onPointerLeave: () => engineRef.current?.setInput(side, action, false),
    onContextMenu: (e) => e.preventDefault(),
  });

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    if (sfxRef.current) sfxRef.current.enabled = next;
    if (next) sfxRef.current?.ui();
  };

  const toMenu = () => { setPaused(false); setScreen('menu'); };

  const finishPick = (c) => {
    if (mode === '2p' && pickStep === 0) { setP1Char(c); setPickStep(1); sfxRef.current?.ui(); return; }
    if (mode === '2p') { setP2Char(c); setPickStep(0); startFight(p1Char, c, '2p', difficulty); }
    else { setP1Char(c); startFight(c, CHARACTERS[Math.floor(Math.random() * 3)], 'cpu', difficulty); }
  };

  const fatPrompt = hud && hud.finish !== null && hud.finish !== undefined
    ? (hud.finish === 0
      ? (hud.fatReady ? 'ДОБЕЙ! [I]' : 'ПОДОЙДИ БЛИЖЕ…')
      : (mode === '2p' ? 'ДОБЕЙ! [ВВОД]' : 'CPU ЗАВЕРШАЕТ…'))
    : null;

  return (
    <div className="app">
      <canvas ref={canvasRef} className={`game-canvas ${screen === 'fight' || screen === 'result' ? 'visible' : ''}`} />

      {/* ================= МЕНЮ ================= */}
      {screen === 'menu' && (
        <div className="screen menu-screen">
          <div className="age-badge">18+</div>
          <div className="logo-sub">3D FIGHTING // NEON ARENA</div>
          <h1 className="logo">FATAL<span> ARENA</span></h1>
          <p className="tagline">MORTAL-СТИЛЬ • 3D • КРОВЬ • FATALITY</p>
          <div className="warning-box"><Heart size={14} style={{ verticalAlign: -2 }} /> <b>18+</b> — кровь, добивания, расчленение. Не для детей.</div>
          <button className="cta" onClick={() => { ensureEngine(); setScreen('mode'); }}>
            <Swords size={20} style={{ verticalAlign: -4, marginRight: 8 }} />НАЧАТЬ БОЙ
          </button>
          <div className="menu-row">
            <button className="ghost-btn" onClick={() => setShowHow(true)}>
              <Info size={15} style={{ verticalAlign: -3, marginRight: 6 }} />КАК ИГРАТЬ
            </button>
            <button className="ghost-btn" onClick={toggleSound}>
              {soundOn ? <Volume2 size={15} style={{ verticalAlign: -3, marginRight: 6 }} /> : <VolumeX size={15} style={{ verticalAlign: -3, marginRight: 6 }} />}
              ЗВУК {soundOn ? 'ВКЛ' : 'ВЫКЛ'}
            </button>
          </div>
          <p className="hint">🖥 Клавиатура и геймпад • 📱 Тач-управление • Горизонтальный режим</p>
          <p className="credits">Модели: three.js examples (Mixamo / RobotExpressive) — открытые источники</p>
        </div>
      )}

      {/* ================= ВЫБОР РЕЖИМА ================= */}
      {screen === 'mode' && (
        <div className="screen">
          <h2><Gamepad2 size={30} style={{ verticalAlign: -6, marginRight: 10 }} />РЕЖИМ БОЯ</h2>
          <div className="mode-grid">
            <button className="mode-card" onClick={() => { setMode('cpu'); setScreen('select'); setPickStep(0); sfxRef.current?.ui(); }}>
              <Cpu size={46} />
              <h3>VS CPU</h3>
              <p>Бой с ИИ. Три уровня сложности, умный противник блокирует и наказывает.</p>
            </button>
            <button className="mode-card" onClick={() => { setMode('2p'); setScreen('select'); setPickStep(0); sfxRef.current?.ui(); }}>
              <Users size={46} />
              <h3>2 ИГРОКА</h3>
              <p>Двоим за одним экраном. P1: WASD+J/K/L/U/I • P2: стрелки+,./</p>
            </button>
          </div>
          {mode === 'cpu' && (
            <div className="diff-row">
              <span className="diff-label"><Gauge size={15} style={{ verticalAlign: -2 }} /> СЛОЖНОСТЬ:</span>
              {DIFFICULTIES.map((d, i) => (
                <button key={d.id} className={`diff-pill ${difficulty === i ? 'on' : ''}`} onClick={() => { setDifficulty(i); sfxRef.current?.ui(); }}>
                  {d.name}
                </button>
              ))}
            </div>
          )}
          <button className="ghost-btn" onClick={() => setScreen('menu')}>
            <ChevronLeft size={15} style={{ verticalAlign: -3, marginRight: 4 }} />НАЗАД
          </button>
        </div>
      )}

      {/* ================= ВЫБОР БОЙЦА ================= */}
      {screen === 'select' && (
        <div className="screen">
          <h2><Crosshair size={28} style={{ verticalAlign: -6, marginRight: 10 }} />ВЫБЕРИ БОЙЦА</h2>
          {mode === '2p' && (
            <div className="pick-step">
              <span className={pickStep === 0 ? 'on' : ''}>ИГРОК 1</span>
              <ChevronRight size={16} />
              <span className={pickStep === 1 ? 'on' : ''}>ИГРОК 2</span>
            </div>
          )}
          <div className="cards">
            {CHARACTERS.map((c) => {
              const Icon = CHAR_ICON[c.icon] || Swords;
              const glow = hex(c.colors.accent);
              return (
                <div key={c.id} className="card" style={{ '--glow': glow }} onClick={() => finishPick(c)}>
                  <div className="card-icon" style={{ color: glow }}><Icon size={44} /></div>
                  <h3>{c.name}</h3>
                  <div className="card-title">{c.title}</div>
                  <p>{c.desc}</p>
                  <div className="stat"><span>СИЛА</span><div className="bar"><i style={{ width: `${c.stats.power * 10}%` }} /></div></div>
                  <div className="stat"><span>СКОРОСТЬ</span><div className="bar"><i style={{ width: `${c.stats.speed * 10}%` }} /></div></div>
                  <div className="stat"><span>ДАЛЬНОСТЬ</span><div className="bar"><i style={{ width: `${c.stats.range * 10}%` }} /></div></div>
                  <div className="special-tag"><Zap size={12} style={{ verticalAlign: -2 }} /> {c.special.name}</div>
                  <div className="fat-tag"><Skull size={12} style={{ verticalAlign: -2 }} /> {c.fatality.name}</div>
                </div>
              );
            })}
          </div>
          <button className="ghost-btn" onClick={() => { if (mode === '2p' && pickStep === 1) setPickStep(0); else setScreen('mode'); }}>
            <ChevronLeft size={15} style={{ verticalAlign: -3, marginRight: 4 }} />НАЗАД
          </button>
        </div>
      )}

      {/* ================= БОЙ ================= */}
      {screen === 'fight' && (
        <>
          {loading && (
            <div className="screen overlay loading-screen">
              <Sparkles size={40} className="spin" />
              <h2>ЗАГРУЗКА БОЙЦОВ…</h2>
            </div>
          )}
          {hud && !loading && (
            <>
              <div className="hud">
                <div className="hud-side left">
                  <div className="name"><Swords size={13} style={{ verticalAlign: -2 }} /> {hud.p1name}</div>
                  <div className="hpbar"><div className="hpfill p1" style={{ width: `${(hud.p1hp / hud.p1max) * 100}%` }} /></div>
                  <div className="meterbar"><div className={`meterfill m1 ${hud.p1meter >= 25 ? 'ready' : ''}`} style={{ width: `${hud.p1meter}%` }} /><i className="tick" style={{ left: '25%' }} /><i className="tick" style={{ left: '50%' }} /><i className="tick" style={{ left: '75%' }} /></div>
                  <div className="sub-row">
                    <span className="pips">{[0, 1].map((i) => <span key={i} className={`pip ${hud.wins[0] > i ? 'on' : ''}`} />)}</span>
                    {hud.p1meter >= 25 && <span className="ready-tag"><Zap size={11} /> СПЕЦ ГОТОВ</span>}
                  </div>
                  {hud.p1combo > 1 && <div className="combo">{hud.p1combo} УДАРОВ!</div>}
                </div>
                <div className="hud-center">
                  <div className="timer"><Timer size={16} style={{ verticalAlign: -2 }} /> {hud.timer}</div>
                  <div className="round-label">РАУНД {hud.round}</div>
                </div>
                <div className="hud-side right">
                  <div className="name">{hud.p2name} <Swords size={13} style={{ verticalAlign: -2 }} /></div>
                  <div className="hpbar"><div className="hpfill p2" style={{ width: `${(hud.p2hp / hud.p2max) * 100}%` }} /></div>
                  <div className="meterbar"><div className={`meterfill m2 ${hud.p2meter >= 25 ? 'ready' : ''}`} style={{ width: `${hud.p2meter}%` }} /><i className="tick" style={{ right: '25%' }} /><i className="tick" style={{ right: '50%' }} /><i className="tick" style={{ right: '75%' }} /></div>
                  <div className="sub-row" style={{ justifyContent: 'flex-end' }}>
                    {hud.p2meter >= 25 && <span className="ready-tag"><Zap size={11} /> СПЕЦ ГОТОВ</span>}
                    <span className="pips">{[0, 1].map((i) => <span key={i} className={`pip ${hud.wins[1] > i ? 'on' : ''}`} />)}</span>
                  </div>
                  {hud.p2combo > 1 && <div className="combo right">{hud.p2combo} УДАРОВ!</div>}
                </div>
                <button className="icon-btn pause-btn" onClick={() => setPaused(true)} aria-label="Пауза">
                  <Pause size={16} />
                </button>
              </div>

              {banner && <div key={banner.key} className="banner">{banner.text}</div>}
              {fatPrompt && !banner && (
                <div className={`fat-prompt ${hud.fatReady ? 'go' : ''}`}><Skull size={26} /> {fatPrompt}</div>
              )}

              <div className="touch-controls">
                <div className="tc-left">
                  <div className="tc-dpad">
                    <button className="tc-btn dir up" {...bindBtn('up')}><ArrowUp size={22} /></button>
                    <button className="tc-btn dir left" {...bindBtn('left')}><ArrowLeft size={22} /></button>
                    <button className="tc-btn dir down" {...bindBtn('down')}><ArrowDown size={22} /></button>
                    <button className="tc-btn dir right" {...bindBtn('right')}><ArrowRight size={22} /></button>
                  </div>
                </div>
                <div className="tc-right">
                  <button className="tc-btn atk" {...bindBtn('punch')} aria-label="Удар"><Hand size={24} /></button>
                  <button className="tc-btn atk" {...bindBtn('kick')} aria-label="Пинок"><Footprints size={24} /></button>
                  <button className="tc-btn blk" {...bindBtn('block')} aria-label="Блок"><Shield size={22} /></button>
                  <button className="tc-btn spec" {...bindBtn('special')} aria-label="Спец"><Zap size={22} /></button>
                  <button className={`tc-btn fatal ${hud.fatReady ? 'glow' : ''}`} {...bindBtn('fatality')} aria-label="Fatality"><Skull size={22} /></button>
                </div>
              </div>
              <div className="kbd-hint">
                {mode === '2p'
                  ? 'P1: A/D/W/S + J/K/L/U/I • P2: ←→↑↓ + , . / + ;(спец) + Enter(FAT) • P — пауза'
                  : 'A/D — движение • W — прыжок • S — присед • J — удар • K — пинок • L — блок • U — спец • I — FATALITY • P — пауза'}
              </div>
              <div className="rotate-hint"><RotateCcw size={16} /> Поверни телефон горизонтально</div>
            </>
          )}
        </>
      )}

      {/* ================= ПАУЗА ================= */}
      {paused && screen === 'fight' && (
        <div className="screen overlay">
          <h2><Pause size={28} style={{ verticalAlign: -6, marginRight: 8 }} />ПАУЗА</h2>
          <button className="cta" onClick={() => setPaused(false)}><Play size={18} style={{ verticalAlign: -4, marginRight: 8 }} />ПРОДОЛЖИТЬ</button>
          <div className="menu-row">
            <button className="ghost-btn" onClick={() => { setPaused(false); startFight(p1Char, p2Char, mode, difficulty); }}>
              <RotateCcw size={15} style={{ verticalAlign: -3, marginRight: 6 }} />ЗАНОВО
            </button>
            <button className="ghost-btn" onClick={toggleSound}>
              {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />} ЗВУК
            </button>
            <button className="ghost-btn" onClick={toMenu}><House size={15} style={{ verticalAlign: -3, marginRight: 6 }} />В МЕНЮ</button>
          </div>
        </div>
      )}

      {/* ================= РЕЗУЛЬТАТ ================= */}
      {screen === 'result' && result !== null && (
        <div className="screen overlay">
          <h2 className={result === 0 ? 'win' : 'dead'}>
            <Trophy size={32} style={{ verticalAlign: -7, marginRight: 10 }} />
            {result === 0 ? 'ПОБЕДА!' : (mode === '2p' ? 'ИГРОК 2 ПОБЕДИЛ' : 'ПОРАЖЕНИЕ')}
          </h2>
          <p className="result-text">
            {result === 0
              ? `${hud?.p1name || p1Char.name} остался стоять. Арена помнит кровь.`
              : (mode === '2p' ? `${hud?.p2name || p2Char.name} забрал раунды.` : 'CPU оказался сильнее. Реванш?')}
          </p>
          <div className="result-score">{hud ? `${hud.wins[0]} : ${hud.wins[1]}` : ''}</div>
          <div className="menu-row">
            <button className="cta" onClick={() => startFight(p1Char, p2Char, mode, difficulty)}>
              <RotateCcw size={18} style={{ verticalAlign: -4, marginRight: 8 }} />РЕВАНШ
            </button>
          </div>
          <div className="menu-row">
            <button className="ghost-btn" onClick={() => { setPickStep(0); setScreen('select'); }}>
              <Crosshair size={15} style={{ verticalAlign: -3, marginRight: 6 }} />СМЕНИТЬ БОЙЦА
            </button>
            <button className="ghost-btn" onClick={toMenu}><House size={15} style={{ verticalAlign: -3, marginRight: 6 }} />В МЕНЮ</button>
          </div>
        </div>
      )}

      {/* ================= КАК ИГРАТЬ ================= */}
      {showHow && (
        <div className="screen overlay">
          <h2><Info size={28} style={{ verticalAlign: -6, marginRight: 8 }} />КАК ИГРАТЬ</h2>
          <div className="how-grid">
            <div><Trophy size={15} /> Раунды до 2 побед, таймер 99с. Обнули HP — добей врага!</div>
            <div><Hand size={15} /> <b>J</b> — удар рукой: быстро, комбо в цепочку (J→J→K).</div>
            <div><Footprints size={15} /> <b>K</b> — пинок: дальше и сильнее. Присед (S) + K = свип — сбивает с ног.</div>
            <div><Shield size={15} /> <b>L</b> — блок: режет урон на ~85%. Стои назад от врага тоже блокирует. Присед-блок бьёт по низу!</div>
            <div><ArrowUp size={15} /> <b>W</b> — прыжок: уклонение от снарядов. В воздухе J/K — удары сверху.</div>
            <div><Zap size={15} /> <b>U</b> — спецприём за 25% шкалы: огненный шар / теневой рывок / сейсмика.</div>
            <div><Skull size={15} /> <b>I</b> — FATALITY, когда враг оглушён («ДОБЕЙ ЕГО!») и ты рядом. Slow-mo и расчленение.</div>
            <div><Gauge size={15} /> Двойное нажатие A/D — рывок. ИИ блокирует, контрит и добивает.</div>
          </div>
          <button className="cta" onClick={() => setShowHow(false)}>ПОНЯТНО</button>
        </div>
      )}
    </div>
  );
}
