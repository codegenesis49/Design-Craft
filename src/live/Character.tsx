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
import { AVATARS, FONTS, avatarOf, fontOf, isAvatar, type Look } from './look';
import type { Acting, Mood } from './characters3d';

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
  gaze = null,
  heat = 0,
  className = '',
}: {
  look: Look;
  size?: number;
  mood?: Mood;
  /** Drop in from above when it first appears. */
  enter?: boolean;
  /** Draw one picture instead of moving. */
  still?: boolean;
  /** Something to look at: -1 to 1 across and up. */
  gaze?: [number, number] | null;
  /** Fire round the feet, from 1 (orange) to 3 (cosmic). */
  heat?: number;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [flat, setFlat] = useState(false);
  // Avatars take a moment to fetch. Their picture stands in until then.
  const [here, setHere] = useState(false);
  const face = isAvatar(look) ? `/avatars/${AVATARS[avatarOf(look)].id}p.webp` : null;
  const reduced = useReducedMotion();
  const calm = still || reduced;
  const acting: Acting = { mood, enter: enter && !calm, still: calm, gaze, heat };
  const latest = useRef(acting);
  latest.current = acting;
  const member = useRef<{ act: (a: Acting) => void; leave: () => void }>();
  const arrived = useRef(false);
  const { c, h, a, m } = look;
  useEffect(() => {
    let gone = false;
    setHere(false);
    load()
      .then(({ join }) => {
        if (gone || !canvas.current) return;
        member.current = join(canvas.current, { c, h, a, f: 0, m }, size * 1.8, {
          ...latest.current,
          // A changed hat should not drop in from the sky again.
          enter: latest.current.enter && !arrived.current,
        }, (ok) => !gone && (ok ? setHere(true) : setFlat(true)));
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
  }, [mood, calm, heat, gaze?.[0], gaze?.[1]]);
  return (
    <span className={'character ' + className} style={{ width: size, height: size }} aria-hidden="true">
      {face && (flat || !here) && <img src={face} alt="" />}
      {!flat ? <canvas ref={canvas} /> : !face && <Critter name={`${c} ${h}`} size={size} />}
    </span>
  );
}

/** A nickname in the lettering its owner picked. */
export function PlayerName({ look, children }: { look: Look; children: ReactNode }) {
  const font = FONTS[fontOf(look)];
  return (
    <span className="player-name" style={{ fontFamily: font.css, fontSize: `${font.size}em` }}>
      {children}
    </span>
  );
}
