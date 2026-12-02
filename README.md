# FATAL ARENA 3D — 18+

Горизонтальный 3D-файтинг в стиле Mortal Kombat: React + Three.js + Vercel.
Реальные 3D-модели со скелетной анимацией, скелетно-анимированные удары, ragdoll-физика,
кровь, gore и FATALITY, умный ИИ, экранные и клавиатурные контролы.

## ▶️ Запуск

```bash
npm install
npm run dev      # http://localhost:5173 (горизонтально!)
npm run build    # production-сборка в dist/
```

## 🚀 Деплой на Vercel

1. Залей репозиторий на GitHub
2. [vercel.com/new](https://vercel.com/new) → Import Git Repository
3. Framework: **Vite** (определится сам по `package.json`), Build: `npm run build`, Output: `dist`
4. Deploy — готово. Конфиг уже в `vercel.json`.

## 🎮 Управление (горизонтальный режим)

| Клавиша | Действие |
|---|---|
| A / D или ← / → | Движение |
| W / ↑ | Прыжок (уклонение от снарядов) |
| S / ↓ | Присед |
| J | Удар рукой |
| K | Пинок |
| L (держать) | Блок (−85% урона) |
| U | Спецприём бойца |
| I | FATALITY (враг оглушён «ДОБЕЙ ЕГО!» и ты рядом) |
| P / Esc | Пауза |

Второй игрок: стрелки + `,` `.` `/` `;` (спец — `ShiftRight`/`Numpad0`, фаталити — `Enter`).
На телефоне — экранные кнопки. Играй **горизонтально**.

## ✨ Что внутри

- **Реальные 3D-модели со скелетами** (`public/models/*.glb`, open-source из примеров three.js): солдат, Xbot, RobotExpressive — нормализация роста, тинты бойцов, скелетная анимация
- **Анимации** (`src/game/animator.js`): idle / walk / run / удары / блок / hitstun / KO / победа, наложения поверх клипов, squash-удары
- **Боевая система** (`src/game/engine.js`): frame data (startup/active/recovery), hitstun, blockstun, комбо, дэш, снаряды, дэйз-добивание, FATALITY с slow-mo, раунды до 2 побед, таймер 99с, геймпад
- **Ragdoll-физика** (`src/game/ragdoll.js`, cannon-es): падение при KO и расчленение на FATALITY
- **Gore** (`src/game/effects.js`): кровь, артериальный фонтан, чанки, декали на полу, hit-stop, тряска камеры
- **3 бойца** (`src/game/characters.js`): Малакар (огненный шар), Векс (теневой рывок), Титан-9 (сейсмическая волна) — разные HP/скорость/урон и FATALITY
- **Умный ИИ**: блок, дистанция, наказание промахов, спецприёмы и добивание, сложность НОВИЧОК/БОЕЦ/УБИЙЦА
- **Арена** (`src/game/arena.js`): неоновый пол, колонны, портал, угли, динамический свет, bloom
- **Звук** (`src/game/audio.js`): процедурный WebAudio-синтез без файлов
- **Иконки**: lucide-react

## 📁 Структура

```
index.html             — Vite-вход
src/main.jsx           — React root
src/App.jsx            — экраны: меню, выбор бойца, HUD, тач-кнопки
src/styles.css         — неоновый дизайн
src/game/engine.js     — бой, ИИ, камера, раунды, фаталити
src/game/model.js      — загрузка GLB, нормализация роста, тинты
src/game/animator.js   — скелетная анимация и наложения
src/game/ragdoll.js    — ragdoll-физика (cannon-es)
src/game/arena.js      — арена и свет
src/game/effects.js    — кровь, снаряды, волны, декали
src/game/characters.js — бойцы, риги, frame data
src/game/audio.js      — SFX
public/models/*.glb    — 3D-модели (three.js examples, open source)
vercel.json            — конфиг Vercel (Vite)
```

## ⚠️ 18+

Кровь, добивания, расчленения. Не рекомендуется детям и впечатлительным людям.
