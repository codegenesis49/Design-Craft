import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { playSound, type Sound } from './sound';

/**
 * A remembered on/off choice for sound. The teacher's screen starts with sound
 * on; pupil screens start silent, so a class of thirty does not all play at once.
 */
export function useSound(where: 'host' | 'pupil') {
  const key = 'itcraft.sound.' + where;
  const [on, setOn] = useState(() => {
    try {
      return (localStorage.getItem(key) ?? (where === 'host' ? 'on' : 'off')) === 'on';
    } catch {
      return where === 'host';
    }
  });
  const latest = useRef(on);
  useEffect(() => {
    latest.current = on;
  }, [on]);
  const play = useCallback((kind: Sound, level?: number) => {
    if (latest.current) playSound(kind, level);
  }, []);
  const toggle = useCallback(() => {
    const next = !latest.current;
    latest.current = next;
    setOn(next);
    try {
      localStorage.setItem(key, next ? 'on' : 'off');
    } catch {
      /* The choice still holds until the page closes. */
    }
    if (next) playSound('lock');
  }, [key]);
  return { on, play, toggle };
}

export function SoundButton({
  sound,
  className,
}: {
  sound: { on: boolean; toggle: () => void };
  className?: string;
}) {
  const Icon = sound.on ? Volume2 : VolumeX;
  return (
    <button type="button" className={className} aria-pressed={sound.on} onClick={sound.toggle}>
      <Icon size={18} aria-hidden="true" /> <span className="sound-label">Sound {sound.on ? 'on' : 'off'}</span>
    </button>
  );
}
