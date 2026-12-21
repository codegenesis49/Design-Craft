// Optional sound effects, made with the Web Audio API (no files, no
// network). Off by default for classrooms; the toolbar's mute button turns
// them on and the choice is remembered.
import { useCallback, useRef, useState } from 'react';

const KEY = 'itcraft.logiccraft.sound';

export function useSounds() {
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(KEY) !== 'on';
    } catch {
      return true;
    }
  });
  const ctx = useRef<AudioContext | null>(null);
  const play = useCallback(
    (kind: 'on' | 'off' | 'win' | 'tick') => {
      if (muted || typeof AudioContext === 'undefined') return;
      ctx.current ??= new AudioContext();
      const c = ctx.current;
      const notes = { on: [660, 880], off: [440, 330], win: [523, 659, 784, 1046], tick: [1200] }[kind];
      notes.forEach((f, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.frequency.value = f;
        o.type = 'triangle';
        const t = c.currentTime + i * 0.09;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o.connect(g).connect(c.destination);
        o.start(t);
        o.stop(t + 0.14);
      });
    },
    [muted],
  );
  const toggle = useCallback(() => {
    setMuted((m) => {
      try {
        localStorage.setItem(KEY, m ? 'on' : 'off');
      } catch {
        /* ignore */
      }
      return !m;
    });
  }, []);
  return { muted, play, toggle };
}
