import React, { useRef, useCallback, useEffect } from 'react';

/**
 * УПРАВЛЕНИЕ: виртуальный джойстик слева + 4 кнопки как на консоли:
 *   △ (сверху) — УКУС
 *   ✕ (снизу)  — ПРЫЖОК
 *   □ (слева)  — ХВОСТ
 *   ○ (справа) — РЫК
 * Пишет прямо в game.input. Работает и от мыши, и от тача (pointer events).
 */
const BUTTONS = [
  { action: 'bite', glyph: '△', cls: 'top', label: 'Укус' },
  { action: 'swipe', glyph: '□', cls: 'left', label: 'Хвост' },
  { action: 'roar', glyph: '○', cls: 'right', label: 'Рык' },
  { action: 'jump', glyph: '✕', cls: 'bottom', label: 'Прыжок' },
];

export default function Controls({ game }) {
  const baseRef = useRef(null);
  const knobRef = useRef(null);
  const activeId = useRef(null);

  const emit = useCallback(
    (x, y) => {
      if (game?.current) game.current.setAxis(x, y);
    },
    [game],
  );

  const move = useCallback(
    (clientX, clientY) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const max = rect.width / 2;
      const len = Math.hypot(dx, dy) || 1;
      const cl = Math.min(len, max);
      dx = (dx / len) * cl;
      dy = (dy / len) * cl;
      if (knobRef.current) knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
      emit(dx / max, -dy / max);
    },
    [emit],
  );

  const reset = useCallback(() => {
    activeId.current = null;
    if (knobRef.current) knobRef.current.style.transform = 'translate(0px, 0px)';
    emit(0, 0);
  }, [emit]);

  const onDown = (e) => {
    e.preventDefault();
    activeId.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    move(e.clientX, e.clientY);
  };
  const onMove = (e) => {
    if (activeId.current !== e.pointerId) return;
    move(e.clientX, e.clientY);
  };
  const onUp = (e) => {
    if (activeId.current === e.pointerId) reset();
  };

  // на десктопе кнопки умели и с клавиатуры — их держит Fight.jsx,
  // здесь только pointer
  const press = (action, down) => (e) => {
    e.preventDefault();
    if (game?.current) game.current.setAction(action, down);
    e.currentTarget.classList.toggle('held', down);
  };

  useEffect(() => reset, [reset]);

  return (
    <div className="controls">
      <div
        className="joystick"
        ref={baseRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <div className="joy-knob" ref={knobRef} />
      </div>

      <div className="pad">
        {BUTTONS.map((b) => (
          <button
            key={b.action}
            className={`pad-btn ${b.cls}`}
            aria-label={b.label}
            onPointerDown={press(b.action, true)}
            onPointerUp={press(b.action, false)}
            onPointerLeave={press(b.action, false)}
            onPointerCancel={press(b.action, false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <span className="glyph">{b.glyph}</span>
            <span className="pad-label">{b.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
