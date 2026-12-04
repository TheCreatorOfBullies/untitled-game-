import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Swords, Shuffle } from 'lucide-react';
import { ROSTER, STAGES } from '../game/moves.js';
import { Fighter } from '../game/fighter.js';
import { sfx } from '../game/audio.js';

/** Иконка бойца на кубе ростера. */
function drawIcon(cv, char) {
  const ctx = cv.getContext('2d');
  const w = cv.width; const h = cv.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#070707';
  ctx.strokeStyle = char.locked ? 'rgba(230,219,196,0.25)' : 'rgba(201,162,39,0.55)';
  ctx.lineWidth = 2;
  const cx = w / 2;
  // голова + плечи (силуэт-портрет)
  ctx.beginPath();
  ctx.arc(cx, h * 0.34, w * 0.16, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.3, h * 0.86);
  ctx.quadraticCurveTo(cx - w * 0.28, h * 0.56, cx, h * 0.52);
  ctx.quadraticCurveTo(cx + w * 0.28, h * 0.56, cx + w * 0.3, h * 0.86);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // оружие
  ctx.strokeStyle = char.locked ? 'rgba(230,219,196,0.3)' : '#c9a227';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const id = char.id;
  if (id === 'twinBlades' || !id) {
    ctx.beginPath(); ctx.moveTo(cx - 34, h * 0.82); ctx.lineTo(cx + 10, h * 0.48); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 34, h * 0.82); ctx.lineTo(cx - 10, h * 0.48); ctx.stroke();
  } else if (id === 'staff') {
    ctx.beginPath(); ctx.moveTo(cx, h * 0.2); ctx.lineTo(cx, h * 0.9); ctx.stroke();
  } else if (id === 'katana') {
    ctx.beginPath(); ctx.moveTo(cx - 26, h * 0.85); ctx.lineTo(cx + 30, h * 0.35); ctx.stroke();
  } else if (id === 'spear') {
    ctx.beginPath(); ctx.moveTo(cx - 40, h * 0.7); ctx.lineTo(cx + 42, h * 0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 42, h * 0.5); ctx.lineTo(cx + 30, h * 0.42); ctx.stroke();
  } else if (id === 'chains') {
    ctx.beginPath();
    ctx.moveTo(cx - 36, h * 0.78);
    for (let i = 0; i < 6; i++) {
      ctx.quadraticCurveTo(cx - 36 + i * 14 + 7, h * (0.78 + (i % 2 ? -0.1 : 0.1)), cx - 36 + (i + 1) * 14, h * 0.78);
    }
    ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(cx - 22, h * 0.72, 10, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 22, h * 0.72, 10, 0, Math.PI * 2); ctx.stroke();
  }
  if (char.locked) {
    ctx.fillStyle = 'rgba(10,8,6,0.55)';
    ctx.fillRect(0, 0, w, h);
  }
}

/** Живая сцена слева: силуэт крутит ножи. */
function Preview({ char }) {
  const ref = useRef(null);
  const fighterRef = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv.getContext('2d');
    const bg = new Image();
    bg.src = '/' + STAGES[0];
    const world = { groundY: 560, fx: null, audio: null };
    const f = new Fighter(char, 380, 560, 1, false);
    fighterRef.current = f;
    let raf = 0; let last = performance.now();
    const loop = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      f.update(dt, { x: 0 }, world);
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (bg.complete && bg.naturalWidth) ctx.drawImage(bg, 0, 0, cv.width, cv.height);
      const g = ctx.createLinearGradient(0, 340, 0, cv.height);
      g.addColorStop(0, 'rgba(10,8,6,0)');
      g.addColorStop(1, 'rgba(10,8,6,0.5)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 340, cv.width, cv.height - 340);
      f.draw(ctx);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [char]);
  return <canvas ref={ref} width={760} height={620} className="preview-canvas" />;
}

export default function CharacterSelect({ onBack, onStart, char, setChar, weapon, rerollWeapon }) {
  const [hoverLock, setHoverLock] = useState(false);
  const pick = (c) => {
    if (c.locked) { sfx.ui(); setHoverLock(true); setTimeout(() => setHoverLock(false), 400); return; }
    sfx.ui();
    setChar(c);
  };
  return (
    <div className="screen select-screen">
      <header className="select-head">
        <button className="icon-btn" onClick={() => { sfx.ui(); onBack(); }} aria-label="Назад">
          <ChevronLeft size={20} />
        </button>
        <div className="select-title">ВЫБЕРИ ТЕНЬ</div>
        <div className="head-count">{ROSTER.length} БОЙЦОВ</div>
      </header>

      <div className="select-body">
        <section className={`select-stage ${hoverLock ? 'shake' : ''}`}>
          <Preview char={char} />
          <div className="stage-plate">
            <div className="plate-name">{char.name}</div>
            <div className="plate-epithet">{char.epithet}</div>
            <p className="plate-desc">{char.desc}</p>
            <div className="plate-stats">
              {Object.entries(char.stats || {}).map(([k, v]) => (
                <div className="stat" key={k}>
                  <span>{k === 'speed' ? 'СКОРОСТЬ' : k === 'power' ? 'СИЛА' : 'КОНТРОЛЬ'}</span>
                  <div className="stat-bar"><i style={{ width: `${v}%` }} /></div>
                </div>
              ))}
            </div>
            <div className="plate-weapon">
              <div className="weapon-info">
                <span className="weapon-label">ОРУЖИЕ · СЛУЧАЙНОЕ</span>
                <b>{weapon.name}</b>
                <em>{weapon.desc}</em>
              </div>
              <button className="reroll-btn" onClick={() => { sfx.ui(); rerollWeapon(); }}>
                <Shuffle size={16} /> ПЕРЕБРОСИТЬ
              </button>
            </div>
            <button className="menu-btn primary big" onClick={() => { sfx.ui(); onStart(); }}>
              <Swords size={20} /> НА БОЙ
            </button>
          </div>
        </section>

        <aside className="select-roster">
          {ROSTER.map((c) => (
            <button
              key={c.id}
              className={`roster-cube ${char.id === c.id ? 'selected' : ''} ${c.locked ? 'locked' : ''}`}
              onClick={() => pick(c)}
            >
              <canvas width={132} height={132} ref={(el) => { if (el) drawIcon(el, c); }} />
              <span className="cube-name">{c.name}</span>
              {c.locked && <span className="cube-lock"><Lock size={16} /></span>}
            </button>
          ))}
        </aside>
      </div>
    </div>
  );
}
