import React, { useState, useCallback } from 'react';
import MainMenu from './ui/MainMenu.jsx';
import CharacterSelect from './ui/CharacterSelect.jsx';
import Fight from './ui/Fight.jsx';
import { ROSTER } from './game/moves.js';
import { setSound, initAudio } from './game/audio.js';

export default function App() {
  const [screen, setScreen] = useState('menu');
  const [char, setChar] = useState(ROSTER[0]);
  const [sound, setSnd] = useState(true);
  const [fightKey, setFightKey] = useState(0);

  const toggleSound = useCallback(() => {
    initAudio();
    setSnd((v) => {
      setSound(!v);
      return !v;
    });
  }, []);

  const goFight = useCallback(() => {
    initAudio();
    setFightKey((k) => k + 1);
    setScreen('fight');
  }, []);

  return (
    <div className="app">
      {screen === 'menu' && (
        <MainMenu
          sound={sound}
          onToggleSound={toggleSound}
          onPlay={() => { initAudio(); setScreen('select'); }}
        />
      )}
      {screen === 'select' && (
        <CharacterSelect
          onBack={() => setScreen('menu')}
          onStart={goFight}
          char={char}
          setChar={setChar}
        />
      )}
      {screen === 'fight' && (
        <Fight
          key={fightKey}
          char={char}
          onExit={() => setScreen('select')}
          onRematch={goFight}
        />
      )}
    </div>
  );
}
