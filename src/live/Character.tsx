import { useEffect, useRef, useState, type ReactNode } from 'react';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/bangers/latin-400.css';
import '@fontsource/pacifico/latin-400.css';
import '@fontsource/creepster/latin-400.css';
import '@fontsource/orbitron/latin-800.css';
import '@fontsource/permanent-marker/latin-400.css';
import { useReducedMotion } from '../celebrate/motion';
import { Critter } from './Critter';
import { FONTS, type Look } from './look';
import type { Mood } from './characters3d';

const load = () => import('./troupe');
/** Fetches the 3D part while the player is still typing a nickname. */
export const preloadCharacters = () => void load().catch(() => undefined);

/**
 * A pupil's 3D character. `size` is roughly the height of the character; hats
 * and jumps may reach outside the box, so give it some air.
 */
export function Character({
  look,
  size = 96,
  mood = 'idle',
  enter = false,
  still = false,
  className = '',
}: {
  look: Look;
  size?: number;
  mood?: Mood;
  /** Drop in from above when it first appears. */
  enter?: boolean;
  /** Draw one picture instead of moving. */
  still?: boolean;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [flat, setFlat] = useState(false);
  const reduced = useReducedMotion();
  const calm = still || reduced;
  const acting = { mood, enter: enter && !calm, still: calm };
  const latest = useRef(acting);
  latest.current = acting;
  const member = useRef<{ act: (a: typeof acting) => void; leave: () => void }>();
  const arrived = useRef(false);
  const { c, h, a, m } = look;
  useEffect(() => {
    let gone = false;
    load()
      .then(({ join }) => {
        if (gone || !canvas.current) return;
        member.current = join(canvas.current, { c, h, a, f: 0, m }, size * 1.8, {
          ...latest.current,
          // A changed hat should not drop in from the sky again.
          enter: latest.current.enter && !arrived.current,
        });
        arrived.current = true;
      })
      // No 3D on this computer: the drawn character stands in.
      .catch(() => !gone && setFlat(true));
    return () => {
      gone = true;
      member.current?.leave();
      member.current = undefined;
    };
  }, [c, h, a, m, size]);
  useEffect(() => {
    member.current?.act(latest.current);
  }, [mood, calm]);
  return (
    <span className={'character ' + className} style={{ width: size, height: size }} aria-hidden="true">
      {flat ? <Critter name={`${c} ${h}`} size={size} /> : <canvas ref={canvas} />}
    </span>
  );
}

/** A nickname in the lettering its owner picked. */
export function PlayerName({ look, children }: { look: Look; children: ReactNode }) {
  const font = FONTS[look.f];
  return (
    <span className="player-name" style={{ fontFamily: font.css, fontSize: `${font.size}em` }}>
      {children}
    </span>
  );
}
