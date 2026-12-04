import React, { useState } from 'react';
import { Swords, Volume2, VolumeX, BookOpen, X } from 'lucide-react';
import { sfx } from '../game/audio.js';

export default function MainMenu({ sound, onToggleSound, onPlay }) {
  const [help, setHelp] = useState(false);
  return (
    <div className="screen menu-screen">
      <div className="menu-bg" />
      <div className="menu-vignette" />
      <div className="menu-content">
        <div className="menu-kicker">ДУЭЛИ СИЛУЭТОВ</div>
        <h1 className="menu-title">ТЕНИ</h1>
        <div className="menu-rule" />
        <nav className="menu-nav">
          <button className="menu-btn primary" onClick={() => { sfx.ui(); onPlay(); }}>
            <Swords size={20} /> БОЙ
          </button>
          <button className="menu-btn" onClick={() => { sfx.ui(); setHelp(true); }}>
            <BookOpen size={18} /> УПРАВЛЕНИЕ
          </button>
          <button className="menu-btn" onClick={() => { sfx.ui(); onToggleSound(); }}>
            {sound ? <Volume2 size={18} /> : <VolumeX size={18} />} ЗВУК {sound ? 'ВКЛ' : 'ВЫКЛ'}
          </button>
        </nav>
        <div className="menu-foot">силуэт · сталь · тень</div>
      </div>

      {help && (
        <div className="modal" onClick={() => setHelp(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <button className="modal-x" onClick={() => setHelp(false)}><X size={18} /></button>
            <h3>УПРАВЛЕНИЕ</h3>
            <ul className="keys">
              <li><b>A / D</b><span>ходьба · двойной тап — бег</span></li>
              <li><b>W / ПРОБЕЛ</b><span>прыжок</span></li>
              <li><b>S / ↓</b><span>защита (блок)</span></li>
              <li><b>C / CTRL</b><span>присяд (уклон от верхних)</span></li>
              <li><b>Q</b><span>перекат назад</span></li>
              <li><b>E</b><span>перекат вперёд</span></li>
              <li><b>SHIFT</b><span>рывок-уклонение</span></li>
              <li><b>J</b><span>удар — комбо из трёх</span></li>
              <li><b>K</b><span>тяжёлый (пробивает блок)</span></li>
              <li><b>L</b><span>спец-вихрь</span></li>
              <li><b>ESC</b><span>пауза</span></li>
            </ul>
            <p className="hint">
              На телефоне — экранные кнопки: ⟲/⟳ перекаты, РЫВОК, ПРИСЯД, двойной тап по ←/→ — бег.
              Попадания по голове злее. Оружие выпадает случайно — у врага своё.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
