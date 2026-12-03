import { Pause, Play, House, RotateCcw, Skull, Footprints, ChevronUp } from 'lucide-react';

/**
 * HUD боя: HP, таймер/раунд, ShiftLock (фиксация камеры за спиной),
 * пауза, экран конца раунда. Управление — Controls.jsx.
 */
export default function FightHUD({ hud, paused, onPause, onExit, onRematch, gameRef }) {
  if (!hud) return null;
  const p1w = Math.max(0, (hud.hp1 / hud.max1) * 100);
  const p2w = Math.max(0, (hud.hp2 / hud.max2) * 100);
  const shiftOn = !!hud.shift;

  const toggleShift = () => {
    const g = gameRef?.current;
    if (g) g.setShiftLock(!shiftOn);
  };

  return (
    <div className="hud">
      <div className="hud-top">
        <div className="hp-side left">
          <div className="hp-name">{hud.name1}</div>
          <div className="hp-bar"><div className="hp-fill p1" style={{ width: `${p1w}%` }} /></div>
        </div>
        <div className="hud-mid">
          <div className="hud-timer-block">
            <div className="hud-timer">{hud.timer ?? 99}</div>
            <div className="hud-round">РАУНД {hud.round ?? 1}</div>
          </div>
          <button className="icon-btn" onClick={onPause} aria-label="Пауза">
            {paused ? <Play size={20} /> : <Pause size={20} />}
          </button>
        </div>
        <div className="hp-side right">
          <div className="hp-name">{hud.name2}</div>
          <div className="hp-bar"><div className="hp-fill p2" style={{ width: `${p2w}%` }} /></div>
        </div>
      </div>

      {/* ShiftLock — камера фиксируется за спиной (без лока на противнике) */}
      <button
        className={`shiftlock-btn ${shiftOn ? 'active' : ''}`}
        onClick={toggleShift}
        aria-label="Камера за спиной"
      >
        <ChevronUp size={16} />
        <span>ShiftLock</span>
      </button>

      {hud.downed && !hud.over && (
        <div className="downed-hint">ПОВАЛЕН — ДОБИВАЙ △</div>
      )}

      {paused && (
        <div className="overlay">
          <div className="panel">
            <h2>ПАУЗА</h2>
            <button className="menu-btn" onClick={onPause}><Play size={18} /> Продолжить</button>
            <button className="menu-btn" onClick={onRematch}><RotateCcw size={18} /> Заново</button>
            <button className="menu-btn" onClick={onExit}><House size={18} /> В меню</button>
          </div>
        </div>
      )}

      {hud.over && !paused && (
        <div className="overlay">
          <div className="panel">
            <h2 className="win-title">
              <Skull size={28} /> {hud.winner === 0 ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ'}
            </h2>
            <p className="win-sub">
              <Footprints size={16} />{' '}
              {hud.winner === 0 ? hud.name1 : hud.name2} побеждает
            </p>
            <button className="menu-btn primary" onClick={onRematch}><RotateCcw size={18} /> Реванш</button>
            <button className="menu-btn" onClick={onExit}><House size={18} /> В меню</button>
          </div>
        </div>
      )}
    </div>
  );
}
