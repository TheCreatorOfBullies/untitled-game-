import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, House, RotateCcw, Zap, Skull, Footprints } from 'lucide-react';

/**
 * HUD боя: полоски HP, пауза, экран конца раунда.
 * Управление (джойстик + 4 кнопки) — в Controls.jsx, оно же пишет в game.input.
 */
export default function FightHUD({ hud, paused, onPause, onExit, onRematch }) {
  if (!hud) return null;
  const p1w = Math.max(0, (hud.hp1 / hud.max1) * 100);
  const p2w = Math.max(0, (hud.hp2 / hud.max2) * 100);

  return (
    <div className="hud">
      <div className="hud-top">
        <div className="hp-side left">
          <div className="hp-name">{hud.name1}</div>
          <div className="hp-bar"><div className="hp-fill p1" style={{ width: `${p1w}%` }} /></div>
        </div>
        <div className="hud-mid">
          <button className="icon-btn" onClick={onPause} aria-label="Пауза">
            {paused ? <Play size={20} /> : <Pause size={20} />}
          </button>
        </div>
        <div className="hp-side right">
          <div className="hp-name">{hud.name2}</div>
          <div className="hp-bar"><div className="hp-fill p2" style={{ width: `${p2w}%` }} /></div>
        </div>
      </div>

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
            <p className="win-sub">{hud.winner === 0 ? hud.name1 : hud.name2} побеждает</p>
            <button className="menu-btn primary" onClick={onRematch}><RotateCcw size={18} /> Реванш</button>
            <button className="menu-btn" onClick={onExit}><House size={18} /> В меню</button>
          </div>
        </div>
      )}
    </div>
  );
}
