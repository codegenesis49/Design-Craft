import { useState } from 'react';
import { Dices } from 'lucide-react';
import { Podest } from './Arena';
import { Character, PlayerName } from './Character';
import { AVATARS, CAST, FONTS, POWERS, asAvatar, avatarOf, fontOf, isAvatar, movesOf, randomLook, withFont, type Look } from './look';

/** As large as the window allows, without pushing the choices off the page. */
const stageSize = (small: boolean) => (window.innerWidth < 380 ? 100 : window.innerWidth < 720 ? 124 : small ? 210 : window.innerWidth < 1100 ? 230 : Math.min(330, window.innerHeight * 0.34));

/**
 * Choose a character on one side, and see them and their options on the other.
 * The live quiz and Cache Dash both use this. `small`: part of a larger page.
 */
export function Picker({
  look,
  nickname,
  onChange,
  small = false,
}: {
  look: Look;
  nickname?: string;
  onChange: (look: Look) => void;
  small?: boolean;
}) {
  const [size] = useState(() => stageSize(small));
  // A new move is shown at once, until another character is chosen.
  const [moving, setMoving] = useState(false);
  const me = isAvatar(look) ? avatarOf(look) : -1;
  const option = (label: string, names: string[], now: number, set: (n: number) => void) => (
    <label>
      <span>{label}</span>
      <select value={now} onChange={(e) => set(Number(e.target.value))}>
        {names.map((name, n) => (
          <option key={name} value={n}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <section className="picker" data-small={small || undefined} aria-label="Choose your character">
      <div className="picker-stage">
        <Podest>
          {/* A new character drops in from the sky. */}
          <Character key={look.c} look={look} size={size} mood={moving ? 'dance' : 'idle'} enter />
        </Podest>
        <strong>{nickname ? <PlayerName look={look}>{nickname}</PlayerName> : AVATARS[me]?.name}</strong>
        <div className="picker-options">
          {option('Move', movesOf(Math.max(0, me)), look.m, (m) => {
            setMoving(true);
            onChange({ ...look, m });
          })}
          {option('Power', POWERS.map((p) => p.name), look.a, (a) => onChange({ ...look, a }))}
          {nickname && option('Name style', FONTS.map((f) => f.name), fontOf(look), (f) => onChange(withFont(look, f)))}
        </div>
      </div>
      <div className="picker-choices">
        <div className="picker-head">
          <h2>Choose a character</h2>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setMoving(false);
              onChange(randomLook());
            }}
          >
            <Dices size={20} aria-hidden="true" /> Surprise me
          </button>
        </div>
        <div className="picks">
          {CAST.map((n) => (
            <button
              key={n}
              type="button"
              className="pick"
              aria-pressed={me === n}
              aria-label={AVATARS[n].name}
              onClick={() => {
                setMoving(false);
                onChange(asAvatar(look, n));
              }}
            >
              <img src={`/avatars/${AVATARS[n].id}p.webp`} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
