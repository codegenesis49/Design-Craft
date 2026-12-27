import { useState, type CSSProperties } from 'react';
import { Dices } from 'lucide-react';
import { Podest } from './Arena';
import { Character, PlayerName } from './Character';
import { AVATARS, AVATAR_MOVES, FONTS, POWERS, asAvatar, avatarOf, fontOf, isAvatar, randomLook, withFont, type Look } from './look';

const TABS = ['Character', 'Move', 'Power', 'Name'] as const;
type Tab = (typeof TABS)[number];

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
  const [tab, setTab] = useState<Tab>('Character');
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
  const me = isAvatar(look) ? avatarOf(look) : -1;
  return (
    <section className="picker" aria-label="Make your character">
      <div className="picker-stage">
        <Podest>
          {/* A new character drops in from the sky. */}
          <Character key={look.c} look={look} size={size} mood={tab === 'Move' ? 'dance' : 'idle'} enter />
        </Podest>
        <strong>
          <PlayerName look={look}>{nickname}</PlayerName>
        </strong>
        <p className="picker-title">
          <b>{AVATARS[me]?.name}</b>
        </p>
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
            AVATARS.map(({ id, name }, n) => choice(name, me === n, asAvatar(look, n), <img src={`/avatars/${id}p.webp`} alt="" loading="lazy" />))}
          {tab === 'Power' &&
            POWERS.map(({ name, core, mid, out }, a) =>
              choice(name, look.a === a, { ...look, a }, (
                <>
                  <i className="orb" data-off={!a || undefined} style={{ '--core': core, '--mid': mid, '--out': out } as CSSProperties} />
                  <span>{name}</span>
                </>
              )),
            )}
          {tab === 'Name' &&
            FONTS.map(({ name }, f) =>
              choice(name, fontOf(look) === f, withFont(look, f), (
                <PlayerName look={withFont(look, f)}>{nickname.slice(0, 12)}</PlayerName>
              )),
            )}
          {tab === 'Move' && AVATAR_MOVES.map((name, m) => choice(name, look.m === m, { ...look, m }, name))}
        </div>
      </div>
    </section>
  );
}
