import { useState } from 'react';
import { Dices } from 'lucide-react';
import { Character, PlayerName } from './Character';
import {
  CHARACTERS,
  COLOURS,
  EXTRAS,
  FONTS,
  MOVES,
  randomLook,
  withCharacter,
  type Look,
} from './look';

const TABS = ['Character', 'Colour', 'Hat', 'Name', 'Move'] as const;

/** Lets a pupil build their character while the class is joining. */
export function Picker({
  look,
  nickname,
  onChange,
}: {
  look: Look;
  nickname: string;
  onChange: (look: Look) => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Character');
  const choice = (label: string, picked: boolean, next: Look, inside: React.ReactNode) => (
    <button
      key={label}
      type="button"
      className="pick"
      aria-pressed={picked}
      aria-label={label}
      onClick={() => onChange(next)}
    >
      {inside}
    </button>
  );
  return (
    <section className="picker" aria-label="Make your character">
      <div className="picker-stage">
        <Character look={look} size={170} mood={tab === 'Move' ? 'dance' : 'idle'} enter />
        <strong>
          <PlayerName look={look}>{nickname}</PlayerName>
        </strong>
        <button type="button" className="ghost" onClick={() => onChange(randomLook())}>
          <Dices size={20} aria-hidden="true" /> Surprise me
        </button>
      </div>
      <div className="picker-choices">
        <div className="picker-tabs">
          {TABS.map((t) => (
            <button key={t} type="button" aria-pressed={t === tab} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="picks" data-tab={tab}>
          {tab === 'Character' &&
            CHARACTERS.map((name, c) =>
              choice(name, look.c === c, withCharacter(look, c), (
                <Character look={{ ...withCharacter(look, c), a: 0 }} size={58} still />
              )),
            )}
          {tab === 'Colour' &&
            COLOURS.map(({ name, hex }, h) =>
              choice(name, look.h === h, { ...look, h }, <i style={{ background: hex }} />),
            )}
          {tab === 'Hat' &&
            EXTRAS.map((name, a) =>
              choice(name, look.a === a, { ...look, a }, <Character look={{ ...look, a }} size={52} still />),
            )}
          {tab === 'Name' &&
            FONTS.map(({ name }, f) =>
              choice(name, look.f === f, { ...look, f }, (
                <PlayerName look={{ ...look, f }}>{nickname.slice(0, 12)}</PlayerName>
              )),
            )}
          {tab === 'Move' && MOVES.map((name, m) => choice(name, look.m === m, { ...look, m }, name))}
        </div>
      </div>
    </section>
  );
}
