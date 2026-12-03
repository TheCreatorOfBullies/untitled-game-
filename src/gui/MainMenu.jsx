import React from 'react';
import { Play, Info, X } from 'lucide-react';

export default function MainMenu({ onPlay }) {
  const [info, setInfo] = React.useState(false);
  return (
    <div className="screen main-menu">
      <div className="title-block">
        <div className="title">DINO ARENA</div>
        <div className="subtitle">ВЫБЕРИ ДИНОЗАВРА · ВЫЖИВИ · ПОБЕДИ</div>
      </div>

      <div className="menu-actions">
        <button className="menu-btn primary big" onClick={onPlay}>
          <Play size={22} /> ИГРАТЬ
        </button>
        <button className="menu-btn big" onClick={() => setInfo(true)}>
          <Info size={22} /> ОБ ИГРЕ
        </button>
      </div>

      {info && (
        <div className="overlay" onClick={() => setInfo(false)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <h2>ОБ ИГРЕ</h2>
            <p className="info-text">
              Дуэли динозавров на арене, вид со спины.
              Слева — джойстик движения, справа — 4 кнопки:
            </p>
            <ul className="info-list">
              <li><b>△ укус</b> — быстрый удар с переди</li>
              <li><b>□ хвост</b> — удар хвостом, сильнее и дальше</li>
              <li><b>○ рык</b> — отбрасывает врага вокруг</li>
              <li><b>✕ прыжок</b> — уклонение и прыжки</li>
            </ul>
            <p className="info-text">
              На клавиатуре: WASD/стрелки — движение, J — укус, K — хвост, L — рык,
              Space — прыжок, P — пауза.
            </p>
            <button className="menu-btn" onClick={() => setInfo(false)}>
              <X size={18} /> Закрыть
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
