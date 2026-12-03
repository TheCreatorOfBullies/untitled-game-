import React, { useMemo, useState } from 'react';
import { ChevronLeft, Swords, Footprints, Sparkles } from 'lucide-react';
import { listDinosaurs } from '../dinosaurs/registry.js';

/**
 * МЕНЮ ВЫБОРА: список берётся из реестра (все зипы из папки dinosaurs/).
 * Если зипов ещё нет — карточка-заглушка, чтобы можно было поиграть.
 */
export default function CharacterSelect({ onBack, onStart }) {
  const list = useMemo(() => listDinosaurs(), []);
  const cards = list.length ? list : [{ id: '__stub', name: 'ЗАГЛУШКА', stub: true }];
  const [sel, setSel] = useState(cards[0]);

  return (
    <div className="screen select-screen">
      <header className="select-head">
        <button className="icon-btn" onClick={onBack} aria-label="Назад">
          <ChevronLeft size={22} />
        </button>
        <h1>ВЫБЕРИ ДИНОЗАВРА</h1>
        <div className="head-spacer" />
      </header>

      <div className="cards">
        {cards.map((d) => (
          <button
            key={d.id}
            className={`dino-card ${sel?.id === d.id ? 'selected' : ''}`}
            onClick={() => setSel(d)}
          >
            <div className="card-icon">
              {d.stub ? <Sparkles size={40} /> : <Footprints size={40} />}
            </div>
            <div className="card-name">{d.name}</div>
            {d.stub && <div className="card-note">положи .zip в папку dinosaurs/</div>}
          </button>
        ))}
      </div>

      <footer className="select-foot">
        <button className="menu-btn primary big" disabled={!sel} onClick={() => onStart(sel)}>
          <Swords size={22} /> НА БОЙ
        </button>
      </footer>
    </div>
  );
}
