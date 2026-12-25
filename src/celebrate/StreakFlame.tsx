import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from './motion';
import { tierOf } from './streak';
import './celebrate.css';

const load = () => import('./flame3d');
/** Fetches the 3D part ahead of time, while the player is waiting. */
export const preloadFlame = () => void load().catch(() => undefined);

/** Ember and the streak number in 3D, or a drawing where 3D is unavailable. */
export default function StreakFlame({ streak, className = '' }: { streak: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<'loading' | '3d' | 'flat'>('loading');
  const still = useReducedMotion();
  const tier = tierOf(streak);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    load()
      .then(({ mountFlame }) => {
        if (gone || !canvas.current) return;
        stop = mountFlame(canvas.current, { streak, tier, still });
        setMode('3d');
      })
      // No WebGL, or the file did not arrive: the drawing says the same thing.
      .catch(() => !gone && setMode('flat'));
    return () => {
      gone = true;
      stop?.();
    };
  }, [streak, tier, still]);
  return (
    <div className={'streak-flame ' + className} data-tier={tier} role="img" aria-label={`Streak of ${streak}`}>
      {/* A released 3D canvas cannot be reused, so each run gets a new one. */}
      <canvas key={`${streak}-${still}`} ref={canvas} hidden={mode === 'flat'} />
      {mode === 'flat' && (
        <>
          <FlameIcon size={110} />
          <b>{streak}</b>
        </>
      )}
    </div>
  );
}

/** The small flat flame used in counters. Coloured by the text around it. */
export function FlameIcon({ size = 20 }: { size?: number }) {
  return (
    <svg className="flame-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12.6 1.2c.5 3.6-1.3 5.2-3.2 7.2C7.6 10.3 5 12.2 5 15.8 5 19.9 8.1 23 12 23s7-3.1 7-7.2c0-2.7-1.2-4.9-2.7-6.9-.3 1.5-.9 2.5-2 3.2.5-4.2-.1-7.9-1.7-10.9z" />
      <path fill="#fff" fillOpacity=".55" d="M12.2 12.6c.2 1.7-2.9 2.7-2.9 5.5 0 1.7 1.2 2.9 2.7 2.9s2.7-1.2 2.7-2.9c0-2.2-1.4-3.5-2.5-5.5z" />
    </svg>
  );
}
