import React from 'react';
import { Play, Info, X, Swords, Skull, Footprints } from 'lucide-react';

export default function MainMenu({ onPlay }) {
  const [info, setInfo] = React.useState(false);
  return (
    <div className="screen main-menu v2">
      <div className="dust" aria-hidden>
        <i /><i /><i /><i />
      </div>

      <div className="title-block">
        <div className="claw-marks" aria-hidden><span /><span /><span /></div>
        <div className="title">DINO ARENA</div>
        <div className="subtitle">ДИНОЗАВРЫ · АРЕНА · ВЫЖИВАНИЕ</div>
      </div>

      <div className="menu-actions">
        <button className="menu-btn primary big carve" onClick={onPlay}>
          <Swords size={22} /> НАЧАТЬ БОЙ
        </button>
        <button className="menu-btn big" onClick={() => setInfo(true)}>
          <Info size={22} /> ОБ ИГРЕ
        </button>
      </div>

      <div className="menu-foot">
        <span><Footprints size={14} /> 5 видов</span>
        <span><Skull size={14} /> PibsAnimus · PibsPhy6</span>
      </div>

      {info && (
        <div className="overlay" onClick={() => setInfo(false)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <h2>ОБ ИГРЕ</h2>
            <p className="info-text">
              Дуэли динозавров на арене, вид со спины. Слева — джойстик движения,
              справа — 4 кнопки как на консоли:
            </p>
            <ul className="info-list">
              <li><b>△ укус</b> — быстрый удар впереди, с автонаводкой</li>
              <li><b>□ хвост</b> — удар хвостом, сильнее; может валить на спину</li>
              <li><b>○ рык</b> — отбрасывает врага вокруг</li>
              <li><b>✕ прыжок</b> — у раптора: разбег, полёт и захват сбоку</li>
            </ul>
            <p className="info-text">
              Поваленного подойди и добей △. Камень на пути прыжка — споткнёшься.
              ShiftLock в бою фиксирует камеру за спиной.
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
