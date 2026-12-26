import { useState, type CSSProperties } from 'react';
import { Dices } from 'lucide-react';
import { Podest } from './Arena';
import { Character, PlayerName } from './Character';
import {
  CHARACTERS,
  COLOURS,
  EXTRAS,
  FONTS,
  HEROES,
  HERO_MOVES,
  MOVES,
  OWN_COLOURS,
  POWERS,
  asHero,
  fontOf,
  heroOf,
  isHero,
  randomLook,
  withCharacter,
  withFont,
  type Look,
} from './look';

const TABS = ['Heroes', 'Creatures', 'Colour', 'Power', 'Name', 'Move'] as const;
type Tab = (typeof TABS)[number];
/** Creatures wear hats where heroes have powers. */
const label = (tab: Tab, hero: boolean) => (tab === 'Power' && !hero ? 'Hat' : tab);

/** As large as the window allows, without pushing the choices off the page. */
const stageSize = () => (window.innerWidth < 380 ? 100 : window.innerWidth < 720 ? 132 : window.innerWidth < 1100 ? 250 : Math.min(400, window.innerHeight * 0.4));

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
  const [tab, setTab] = useState<Tab>(isHero(look) ? 'Heroes' : 'Creatures');
  const [size] = useState(stageSize);
  const choice = (name: string, picked: boolean, next: Look, inside: React.ReactNode) => (
    <button
      key={name}
      type="button"
      className="pick"
      aria-pressed={picked}
      aria-label={name}
      onClick={() => onChange(next)}
    >
      {inside}
    </button>
  );
  const hero = isHero(look);
  const me = heroOf(look);
  return (
    <section className="picker" aria-label="Make your character">
      <div className="picker-stage">
        <Podest>
          {/* A new hero drops in from the sky. */}
          <Character key={look.c} look={look} size={size} mood={tab === 'Move' ? 'dance' : 'idle'} enter />
        </Podest>
        <strong>
          <PlayerName look={look}>{nickname}</PlayerName>
        </strong>
        <p className="picker-title">
          {hero ? (
            <>
              <b>{HEROES[me].name}</b> {HEROES[me].title}
            </>
          ) : (
            <b>{CHARACTERS[look.c]}</b>
          )}
        </p>
        <button type="button" className="ghost" onClick={() => onChange(randomLook())}>
          <Dices size={20} aria-hidden="true" /> Surprise me
        </button>
      </div>
      <div className="picker-choices">
        <div className="picker-tabs">
          {TABS.map((t) => (
            <button key={t} type="button" aria-pressed={t === tab} onClick={() => setTab(t)}>
              {label(t, hero)}
            </button>
          ))}
        </div>
        <div className="picks" data-tab={label(tab, hero)}>
          {tab === 'Heroes' &&
            HEROES.map(({ id, name }, n) =>
              choice(name, hero && me === n, asHero(look, n), (
                <>
                  <img src={`/heroes/${id}.webp`} alt="" loading="lazy" />
                  <span>{name}</span>
                </>
              )),
            )}
          {tab === 'Creatures' &&
            CHARACTERS.map((name, c) =>
              choice(name, look.c === c, withCharacter(look, c), (
                <Character look={{ ...withCharacter(look, c), a: 0 }} size={74} still />
              )),
            )}
          {tab === 'Colour' && hero &&
            choice('Own colours', look.h === OWN_COLOURS, { ...look, h: OWN_COLOURS }, <span>Own colours</span>)}
          {tab === 'Colour' &&
            COLOURS.map(({ name, hex }, h) =>
              choice(name, look.h === h, { ...look, h }, <i style={{ background: hex }} />),
            )}
          {tab === 'Power' &&
            (hero
              ? POWERS.map(({ name, core, mid, out }, a) =>
                  choice(name, look.a === a, { ...look, a }, (
                    <>
                      <i className="orb" data-off={!a || undefined} style={{ '--core': core, '--mid': mid, '--out': out } as CSSProperties} />
                      <span>{name}</span>
                    </>
                  )),
                )
              : EXTRAS.map((name, a) =>
                  choice(name, look.a === a, { ...look, a }, <Character look={{ ...look, a }} size={68} still />),
                ))}
          {tab === 'Name' &&
            FONTS.map(({ name }, f) =>
              choice(name, fontOf(look) === f, withFont(look, f), (
                <PlayerName look={withFont(look, f)}>{nickname.slice(0, 12)}</PlayerName>
              )),
            )}
          {tab === 'Move' && (hero ? HERO_MOVES : MOVES).map((name, m) => choice(name, look.m === m, { ...look, m }, name))}
        </div>
      </div>
    </section>
  );
}
