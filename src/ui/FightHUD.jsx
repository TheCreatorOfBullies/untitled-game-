import React from 'react';

export default function FightHUD({ hud }) {
  if (!hud) return null;
  const p1 = Math.max(0, hud.hp1 / hud.max1) * 100;
  const p2 = Math.max(0, hud.hp2 / hud.max2) * 100;
  return (
    <div className="hud">
      <div className="hud-row">
        <div className="hud-side left">
          <div className="hud-name">{hud.name1}</div>
          <div className="hp-bar">
            <i className={`hp-fill p1 ${p1 < 30 ? 'low' : ''}`} style={{ width: `${p1}%` }} />
          </div>
          {hud.weapon1 && <div className="hud-weapon">{hud.weapon1}</div>}
        </div>
        <div className="hud-timer">{hud.timer}</div>
        <div className="hud-side right">
          <div className="hud-name">{hud.name2}</div>
          <div className="hp-bar">
            <i className={`hp-fill p2 ${p2 < 30 ? 'low' : ''}`} style={{ width: `${p2}%` }} />
          </div>
          {hud.weapon2 && <div className="hud-weapon">{hud.weapon2}</div>}
        </div>
      </div>
      {hud.combo >= 2 && (
        <div className="combo" key={hud.combo}>
          <b>{hud.combo}</b> × УДАР
        </div>
      )}
      {!hud.specialReady && (
        <div className="special-cd">
          <div className="special-ring" style={{ ['--pct']: `${hud.specialPct * 360}deg` }} />
          <span>ВИХРЬ</span>
        </div>
      )}
    </div>
  );
}
