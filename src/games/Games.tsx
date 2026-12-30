// The Games page: join the teacher's live game, or play something alone.
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Brain, CircuitBoard, Database, Play, ShieldCheck, Zap } from 'lucide-react';
import { AVATARS, CAST, pinFrom } from '../live/look';
import { useWorkspace } from '../data/workspace';
import { read } from '../runner/save';
import './games.css';

const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Characters that wave from the join card. */
const CREW = [CAST[0], CAST[1], CAST[3]].map((n) => AVATARS[n]);

const more = [
  { to: '/sqlcraft/challenges', icon: Database, name: 'SQL challenges', about: 'Write queries and build a streak.' },
  { to: '/systemscraft/logic', icon: CircuitBoard, name: 'Logic circuits', about: 'Wire up gates to solve each puzzle.' },
  { href: 'cybercraft/', icon: ShieldCheck, name: 'Cyber missions', about: 'Investigate attacks and stop them.' },
  { to: '/examprep/flashcards', icon: Brain, name: 'Flashcards', about: 'Quick revision, one card at a time. Needs a student account.' },
];

export default function Games() {
  const { storage } = useWorkspace();
  const go = useNavigate();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [best] = useState(() => read(storage));
  useEffect(() => {
    document.title = 'Games · ITCraft Lab';
  }, []);

  function join(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin)) return setError('Enter the 6-digit game PIN.');
    go('/join-game?pin=' + pin);
  }
  return (
    <section className="games">
      <h1>Games</h1>

      <form className="games-join" onSubmit={join} noValidate>
        <div>
          <h2>
            <Zap size={24} aria-hidden="true" /> Join a live game
          </h2>
          <p>Playing in class? Enter the PIN on your teacher&apos;s screen.</p>
          <div className="games-pin">
            <input
              aria-label="Game PIN"
              inputMode="numeric"
              autoComplete="off"
              placeholder="123456"
              value={pin}
              onChange={(e) => {
                setPin(pinFrom(e.target.value));
                setError('');
              }}
              aria-invalid={!!error}
              aria-describedby={error ? 'games-error' : undefined}
            />
            <button type="submit">
              Join game <ArrowRight size={20} aria-hidden="true" />
            </button>
          </div>
          {error && (
            <p role="alert" id="games-error">
              {error}
            </p>
          )}
        </div>
        <div className="games-crew" aria-hidden="true">
          {CREW.map((a) => (
            <img key={a.id} src={`/avatars/${a.id}p.webp`} alt="" width="320" height="320" />
          ))}
        </div>
      </form>

      <h2>Play on your own</h2>
      <div className="games-solo">
        <Link to="/cache-dash?mode=race">
          <img src="/games/race.webp" alt="" width="800" height="450" />
          <span>
            <strong>Cache Dash: Race</strong>
            <span>Run, jump and slide past three computer racers. Right answers make you faster.</span>
            {best.bestTime !== null && <em>Best time {minutes(best.bestTime)}</em>}
            <b>
              <Play size={18} aria-hidden="true" /> Play
            </b>
          </span>
        </Link>
        <Link to="/cache-dash?mode=endless">
          <img src="/games/endless.webp" alt="" width="800" height="450" />
          <span>
            <strong>Cache Dash: Endless run</strong>
            <span>Collect coins and see how far you can go with three hearts.</span>
            {best.bestDistance > 0 && <em>Best run {best.bestDistance} m</em>}
            <b>
              <Play size={18} aria-hidden="true" /> Play
            </b>
          </span>
        </Link>
      </div>

      <h2>More challenges</h2>
      <div className="games-more">
        {more.map(({ to, href, icon: Icon, name, about }) => {
          const inside = (
            <>
              <Icon size={26} aria-hidden="true" />
              <span>
                <strong>{name}</strong>
                <span>{about}</span>
              </span>
            </>
          );
          return to ? (
            <Link key={name} to={to}>
              {inside}
            </Link>
          ) : (
            <a key={name} href={href}>
              {inside}
            </a>
          );
        })}
      </div>
    </section>
  );
}
