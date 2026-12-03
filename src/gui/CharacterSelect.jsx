import React, { useMemo, useState } from 'react';
import { ChevronLeft, Swords, Footprints, Sparkles, Zap, Shield, Gauge } from 'lucide-react';
import { listDinosaurs } from '../dinosaurs/registry.js';
import { detectSpecies } from '../game/species.js';

/** МЕНЮ ВЫБОРА: каменные плиты со статами вида (из species.js). */
export default function CharacterSelect({ onBack, onStart }) {
  const list = useMemo(() => listDinosaurs(), []);
  const cards = list.length ? list : [{ id: '__stub', name: 'ЗАГЛУШКА', stub: true }];
  const [sel, setSel] = useState(cards[0]);

  const sp = sel && !sel.stub ? detectSpecies(sel.id) : null;

  const bar = (label, val, pct, icon) => (
    <div className="stat-row">
      <span className="stat-label">{icon}{label}</span>
      <span className="stat-track"><span className="stat-fill" style={{ width: `${Math.min(100, pct)}%` }} /></span>
      <span className="stat-val">{val}</span>
    </div>
  );

  return (
    <div className="screen select-screen v2">
      <header className="select-head">
        <button className="icon-btn" onClick={onBack} aria-label="Назад">
          <ChevronLeft size={22} />
        </button>
        <h1>ВЫБЕРИ БОЙЦА</h1>
        <div className="head-count">{cards.length} ВИДОВ</div>
      </header>

      <div className="cards v2">
        {cards.map((d) => {
          const s = d.stub ? null : detectSpecies(d.id);
          const traits = [];
          if (s) {
            if (s.jump) traits.push('ПРЫЖОК');
            if (s.knockdown) traits.push('ПОВАЛ');
            if (s.plan === 'quad') traits.push('4 НОГИ'); else traits.push('БИПЕД');
            if (s.tail.whip >= 1.1) traits.push('ХВОСТ-ХЛЁСТ');
            if (s.bite === 'lunge') traits.push('ВЫПАД');
          }
          return (
            <button
              key={d.id}
              className={`dino-card v2 ${sel?.id === d.id ? 'selected' : ''}`}
              onClick={() => setSel(d)}
            >
              <div className="card-top">
                <div className="card-icon">
                  {d.stub ? <Sparkles size={26} /> : <Footprints size={26} />}
                </div>
                <div className="card-name">{d.name}</div>
              </div>
              {s && (
                <div className="card-stats">
                  {bar('ДЛ', `${s.length}м`, (s.length / 26) * 100, null)}
                  {bar('СК', `${s.speed}`, (s.speed / 13) * 100, <Gauge size={11} />)}
                  {bar('УР', `${s.dmg}`, (s.dmg / 22) * 100, <Zap size={11} />)}
                  {bar('HP', `${s.hp}`, (s.hp / 215) * 100, <Shield size={11} />)}
                </div>
              )}
              {traits.length > 0 && (
                <div className="card-traits">
                  {traits.map((t) => <span key={t} className="trait">{t}</span>)}
                </div>
              )}
              {d.stub && <div className="card-note">положи .zip в папку dinosaurs/</div>}
            </button>
          );
        })}
      </div>

      <footer className="select-foot">
        <div className="sel-summary">
          {sp ? (
            <>
              <b>{sp.name}</b>
              <span>{sp.length} м · {sp.speed} м/с · {sp.hp} HP</span>
            </>
          ) : <span>выбери динозавра</span>}
        </div>
        <button className="menu-btn primary big carve" disabled={!sel} onClick={() => onStart(sel)}>
          <Swords size={22} /> НА БОЙ
        </button>
      </footer>
    </div>
  );
}
