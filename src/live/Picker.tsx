import { useState } from 'react';
import { Dices } from 'lucide-react';
import { Character, PlayerName } from './Character';
import {
  CHARACTERS,
  CLOTH,
  COLOURS,
  EXTRAS,
  FONTS,
  HAIR,
  MOVES,
  SKINS,
  STYLES,
  asPerson,
  fontOf,
  isCovered,
  isPerson,
  personOf,
  randomLook,
  withCharacter,
  withFont,
  type Look,
} from './look';

const TABS = ['People', 'Creatures', 'Colour', 'Hat', 'Name', 'Move'] as const;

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
  const [tab, setTab] = useState<(typeof TABS)[number]>('People');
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
  const me = personOf(look);
  const person = isPerson(look);
  const covered = person && isCovered(me.style);
  const small = window.innerWidth < 720;
  const swatches = (title: string, inside: React.ReactNode) => (
    <div className="swatches" role="group" aria-label={title}>
      <span>{title}</span>
      {inside}
    </div>
  );
  return (
    <section className="picker" aria-label="Make your character">
      <div className="picker-stage">
        <Character look={look} size={small ? 104 : 170} mood={tab === 'Move' ? 'dance' : 'idle'} enter />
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
        {tab === 'People' && (
          <>
            {swatches('Skin', SKINS.map((hex, skin) =>
              choice(`Skin tone ${skin + 1}`, person && me.skin === skin, asPerson(look, { skin }), <i style={{ background: hex }} />),
            ))}
            {swatches(covered ? 'Cloth' : 'Hair', (covered ? CLOTH : HAIR).map(({ name, hex }, hair) =>
              choice(`${name} ${covered ? 'cloth' : 'hair'}`, person && me.hair === hair, asPerson(look, { hair }), <i style={{ background: hex }} />),
            ))}
          </>
        )}
        <div className="picks" data-tab={tab}>
          {tab === 'People' &&
            STYLES.map((name, style) =>
              choice(name, person && me.style === style, asPerson(look, { style }), (
                <Character look={{ ...asPerson(look, { style }), a: 0 }} size={62} still />
              )),
            )}
          {tab === 'Creatures' &&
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
              choice(name, fontOf(look) === f, withFont(look, f), (
                <PlayerName look={withFont(look, f)}>{nickname.slice(0, 12)}</PlayerName>
              )),
            )}
          {tab === 'Move' && MOVES.map((name, m) => choice(name, look.m === m, { ...look, m }, name))}
        </div>
      </div>
    </section>
  );
}
