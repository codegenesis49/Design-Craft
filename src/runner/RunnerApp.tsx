// Cache Dash: run, jump and slide along a giant circuit board, collect coins
// and run through the gate with the right answer. Rules are in ./engine.ts,
// drawing in ./world.ts, questions come from the ExamPrep bank.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Coins, Flag, Heart, Infinity as Endless, Pause, Play, RotateCcw, X } from 'lucide-react';
import '@fontsource/lexend/latin-400.css';
import '@fontsource/lexend/latin-600.css';
import '@fontsource/lexend/latin-700.css';
import '@fontsource/lexend/latin-800.css';
import { useReducedMotion } from '../celebrate/motion';
import { startTune } from '../celebrate/sound';
import { SoundButton, useSound } from '../celebrate/useSound';
import { useWorkspace } from '../data/workspace';
import { allItems, openAccess, topics } from '../examprep/bank';
import { csQuestions } from '../examprep/j277';
import { fetchQuestions, LIMITED, OFFLINE, useMember } from '../examprep/content/load';
import { useQuestionBank } from '../examprep/content/remote';
import { ReadAloud } from '../examprep/ui/Reading';
import { useLearning } from '../learning/session';
import { Character } from '../live/Character';
import { CAST, asAvatar, avatarOf, cleanLook, fromCast, randomLook, type Look } from '../live/look';
import { Picker } from '../live/Picker';
import { ColourMenu } from '../reading/colour';
import { createGame, reward, zoneAt, HEARTS, RACE_QUESTIONS, ZONES, type Answered, type Event, type Game, type Options } from './engine';
import { deal, gather, suits, type GateQuestion } from './questions';
import { read, write, type Saved } from './save';
import '../live/live.css';
import './runner.css';

const LOOK_KEY = 'itcraft.live.look'; // the same character as in ITCraft Live
const LETTERS = ['A', 'B', 'C'];
const seed = () => Math.random().toString(36).slice(2);

function myLook(): Look {
  try {
    const saved = localStorage.getItem(LOOK_KEY);
    if (saved) return fromCast(cleanLook(JSON.parse(saved), 'Player'));
  } catch {
    /* Start with a new character. */
  }
  return randomLook();
}

/** Three others to race, all different. */
const rivalsOf = (me: Look) =>
  CAST.filter((n) => n !== avatarOf(me))
    .slice(0, 3)
    .map((n) => asAvatar(randomLook(), n));

type Choice = { id: string; name: string; detail: string };
/** `small` keeps to the fixed set that needs no account and never counts towards a daily limit. */
const pool = (topic: string, small: boolean) =>
  (topic === 'j277' ? csQuestions.map((q) => q.item) : topic === 'r050' ? allItems.filter((i) => i.qualification === 'j836-r050') : allItems.filter((i) => i.topic === topic))
    .filter((i) => !small || i.sample);
/** Topics with enough short questions for a whole run. */
function choices(small: boolean): Choice[] {
  const enough = (id: string) => pool(id, small).filter(suits).reduce((n, i) => n + (i.kind === 'choice' ? 1 : 3), 0) >= RACE_QUESTIONS;
  return [
    { id: 'r050', name: 'All of R050', detail: 'J836 IT, every topic area' },
    ...topics.filter((t) => t.qualification === 'j836-r050').map((t) => ({ id: t.id, name: `${t.code} ${t.title}`, detail: 'J836 R050' })),
    { id: 'j277', name: 'Computer Science', detail: 'J277, Papers 1 and 2' },
  ].filter((c) => enough(c.id));
}

const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const ordinal = (n: number) => ['1st', '2nd', '3rd', '4th'][n - 1] ?? `${n}th`;

type Run = { questions: GateQuestion[]; options: Options; rivals: Look[]; key: string };

export default function RunnerApp() {
  const { client } = useLearning();
  const { storage } = useWorkspace();
  const bank = useQuestionBank(client);
  const member = useMember();
  const [params] = useSearchParams();
  const [saved, setSaved] = useState<Saved>(() => {
    const s = read(storage);
    const mode = params.get('mode');
    return mode === 'race' || mode === 'endless' ? { ...s, mode } : s;
  });
  const [look, setLook] = useState(myLook);
  const [run, setRun] = useState<Run | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | string>('idle');
  const sound = useSound('pupil');
  const list = useMemo(() => (bank === 'loading' ? [] : choices(!member && !openAccess)), [bank, member]);
  const wanted = params.get('topic');
  const [topic, setTopic] = useState(wanted ?? saved.topic);
  const chosen = list.find((c) => c.id === topic) ?? list[0];

  const keep = useCallback(
    (change: (s: Saved) => Saved) =>
      setSaved((s) => {
        const next = change(s);
        write(storage, next);
        return next;
      }),
    [storage],
  );
  const pickLook = (next: Look) => {
    setLook(next);
    try {
      localStorage.setItem(LOOK_KEY, JSON.stringify(next));
    } catch {
      /* The character still holds for this visit. */
    }
  };

  async function play() {
    if (!chosen || state === 'loading') return;
    setState('loading');
    keep((s) => ({ ...s, topic: chosen.id }));
    try {
      const s = seed();
      const load = (small: boolean) => fetchQuestions(client, gather(pool(chosen.id, small), s));
      let got = await load(!member && !openAccess);
      let questions = deal(got.items, s);
      // The day's new questions have run out: the game carries on with the fixed set.
      if (got.limited && questions.length < RACE_QUESTIONS) {
        got = await load(true);
        questions = deal(got.items, s);
      }
      if (!questions.length) {
        setState(got.limited ? LIMITED : got.member ? OFFLINE : 'sign-in');
        return;
      }
      setRun({
        questions,
        options: { mode: saved.mode, pace: saved.pace, untimed: saved.untimed },
        rivals: saved.mode === 'race' ? rivalsOf(look) : [],
        key: s,
      });
      setState('idle');
    } catch {
      setState(OFFLINE);
    }
  }

  if (run)
    return (
      <Track
        key={run.key}
        run={run}
        look={look}
        saved={saved}
        topic={chosen?.id ?? ''}
        sound={sound}
        onDone={(g) =>
          keep((s) => ({
            ...s,
            runs: s.runs + 1,
            coins: s.coins + g.coins,
            bestStreak: Math.max(s.bestStreak, g.bestStreak),
            bestDistance: run.options.mode === 'endless' ? Math.max(s.bestDistance, Math.floor(g.dist)) : s.bestDistance,
            bestTime: run.options.mode === 'race' && g.phase === 'finished' ? Math.min(s.bestTime ?? Infinity, g.time) : s.bestTime,
          }))
        }
        onAgain={() => void play()}
        again={state}
        onHome={() => {
          setRun(null);
          setState('idle');
        }}
      />
    );

  return (
    <div className="cd-page">
      <header className="cd-top">
        <Link className="cd-chip cd-back" to="/games">
          <ArrowLeft size={18} aria-hidden="true" /> Games
        </Link>
        <SoundButton sound={sound} className="cd-chip" />
        <ColourMenu className="cd-chip" />
      </header>
      <main className="cd-home">
        <div className="cd-hero">
          <h1>Cache Dash</h1>
          <p>Run, collect coins and go through the gate with the right answer.</p>
        </div>

        <div className="cd-setup">
          <section className="cd-picker live-student">
            <Picker look={look} small onChange={pickLook} />
          </section>

          <section className="cd-game-options" aria-label="Your game">
            <label className="cd-field">
              <span>Topic</span>
              {bank === 'loading' ? (
                <span role="status">Loading topics…</span>
              ) : (
                <select value={chosen?.id} onChange={(e) => setTopic(e.target.value)}>
                  {list.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.detail})
                    </option>
                  ))}
                </select>
              )}
            </label>

            <div className="cd-field">
              <span id="cd-mode">Game</span>
              <div className="cd-segments" role="group" aria-labelledby="cd-mode">
                <button type="button" aria-pressed={saved.mode === 'race'} onClick={() => keep((s) => ({ ...s, mode: 'race' }))}>
                  <Flag size={20} aria-hidden="true" /> Race
                </button>
                <button type="button" aria-pressed={saved.mode === 'endless'} onClick={() => keep((s) => ({ ...s, mode: 'endless' }))}>
                  <Endless size={20} aria-hidden="true" /> Endless run
                </button>
              </div>
              <small>
                {saved.mode === 'race' ? `Beat three racers to the finish. ${RACE_QUESTIONS} questions.` : `See how far you can go with ${HEARTS} hearts.`}
                {saved.mode === 'race' && saved.bestTime !== null && <b> Best time {minutes(saved.bestTime)}</b>}
                {saved.mode === 'endless' && saved.bestDistance > 0 && <b> Best run {saved.bestDistance} m</b>}
              </small>
            </div>

            <div className="cd-field">
              <span id="cd-speed">Speed</span>
              <div className="cd-segments" role="group" aria-labelledby="cd-speed">
                {(['gentle', 'normal', 'fast'] as const).map((p) => (
                  <button key={p} type="button" aria-pressed={saved.pace === p} onClick={() => keep((s) => ({ ...s, pace: p }))}>
                    {p[0].toUpperCase() + p.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <label className="cd-check">
              <input type="checkbox" checked={saved.untimed} onChange={(e) => keep((s) => ({ ...s, untimed: e.target.checked }))} />
              No time limit for questions
            </label>

            <button type="button" className="cd-main" disabled={!chosen || state === 'loading'} onClick={() => void play()}>
              <Play size={22} aria-hidden="true" /> {state === 'loading' ? 'Getting your questions…' : 'Play'}
            </button>
            <Problem state={state} />
          </section>
        </div>

        <details className="cd-help">
          <summary>How to play</summary>
          <ul className="cd-how">
            <li><span className="cd-keys"><kbd><ArrowLeft size={16} aria-label="Left" /></kbd><kbd><ArrowRight size={16} aria-label="Right" /></kbd></span> Change lane</li>
            <li><span className="cd-keys"><kbd><ArrowUp size={16} aria-label="Up" /></kbd></span> Jump over the striped barriers</li>
            <li><span className="cd-keys"><kbd><ArrowDown size={16} aria-label="Down" /></kbd></span> Slide under the yellow bars</li>
            <li><span className="cd-keys"><kbd>P</kbd></span> Pause</li>
          </ul>
          <p className="cd-touch">On a phone or tablet, swipe left, right, up or down.</p>
        </details>
      </main>
    </div>
  );
}

function Problem({ state }: { state: string }) {
  if (state === 'idle' || state === 'loading') return null;
  if (state === 'sign-in')
    return (
      <p role="alert" className="cd-problem">
        These questions need a free account. <Link to="/login">Sign in or create one</Link>
      </p>
    );
  return <p role="alert" className="cd-problem">{state}</p>;
}

type Hud = { phase: Game['phase']; coins: number; hearts: number; place: number; dist: number; left: number | null; lane: number; streak: number; zone: number; finish: number | null; progress: { me: number; rivals: number[] } };
const hudOf = (g: Game): Hud => {
  // Eight questions, each worth an equal share of the bar, then the finish.
  const whole = 180 + (RACE_QUESTIONS - 1) * 150;
  const at = (d: number) => Math.min(1, Math.max(0, d / whole));
  const mine = g.phase === 'finished' ? 1 : Math.min(0.985, at(g.dist));
  return {
    phase: g.phase, coins: g.coins, hearts: g.hearts, place: g.place, dist: Math.floor(g.dist), left: g.left, lane: g.lane, streak: g.streak, zone: zoneAt(g.dist), finish: g.finish,
    progress: { me: mine, rivals: g.rivals.map((r) => Math.min(1, Math.max(0, mine + (r.dist - g.dist) / whole))) },
  };
};

const HINTS: [number, string][] = [[14, 'Jump over the barriers'], [32, 'Move to the clear lane'], [49, 'Slide under the bars']];

function Track({ run, look, saved, topic, sound, onDone, onAgain, again, onHome }: {
  run: Run;
  look: Look;
  saved: Saved;
  topic: string;
  sound: ReturnType<typeof useSound>;
  onDone: (g: Game) => void;
  onAgain: () => void;
  again: string;
  onHome: () => void;
}) {
  const calm = useReducedMotion();
  const game = useMemo(() => createGame(run.questions, run.options), [run]);
  const holder = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState(() => hudOf(game));
  const [count, setCount] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [broken, setBroken] = useState(false);
  const [toast, setToast] = useState<{ text: string; more?: string; good: boolean } | null>(null);
  const [before] = useState(saved);
  const live = useRef({ paused, onDone, play: sound.play });
  live.current = { paused: paused || count !== null, onDone, play: sound.play };
  const toastTimer = useRef(0);
  const say = useCallback((text: string, good: boolean, more?: string) => {
    window.clearTimeout(toastTimer.current);
    setToast({ text, good, more });
    toastTimer.current = window.setTimeout(() => setToast(null), more ? 4200 : 1500);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // ---- The picture and the clock
  useEffect(() => {
    let gone = false;
    let id = 0;
    let world: import('./world').World | undefined;
    // A new canvas each time: a closed 3D context cannot be opened again.
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    holder.current?.append(canvas);
    const size = new ResizeObserver(() => world?.resize());
    size.observe(canvas);
    void import('./world')
      .then(({ createWorld }) => {
        if (gone) return;
        world = createWorld(canvas, { me: look, rivals: run.rivals }, calm);
        canvas.addEventListener('webglcontextlost', () => !gone && setBroken(true));
        setCount((c) => c ?? 3);
        let last = performance.now();
        let shown = 0;
        let phase = game.phase;
        let zone = 0;
        let told = -9; // when the last answer was explained
        let run1 = 0; // coins in a row, for the rising sound
        const react = (e: Event) => {
          const { play } = live.current;
          if (e === 'coin') {
            play('coin', run1++);
            world!.coin(game.x, game.y);
          } else if (e === 'hit') {
            play('bump');
            world!.bump();
            run1 = 0;
          } else if (e === 'jump') play('jump');
          else if (e === 'question') play('reveal');
          else if (e === 'right') {
            play(game.streak >= 3 ? 'streak' : 'correct', game.streak);
            world!.cheer(game.x);
            told = game.time;
            say(game.streak >= 3 ? `${game.streak} in a row! +${reward(game.streak)} coins` : `Correct! +${reward(game.streak)} coins`, true, game.last?.q.why);
          } else if (e === 'wrong') play('wrong');
          else if (e === 'overtake' && game.time - told > 4.4) say(`You are ${ordinal(game.place)}!`, true);
          else if (e === 'finished') {
            play('fanfare');
            world!.cheer(0);
          }
        };
        const frame = (now: number) => {
          id = requestAnimationFrame(frame);
          const dt = Math.min(0.1, (now - last) / 1000);
          last = now;
          if (!live.current.paused) {
            // Small steps, so nothing is ever run through on a slow computer.
            const steps = Math.max(1, Math.ceil(dt / 0.02));
            const events: Event[] = [];
            for (let i = 0; i < steps; i++) events.push(...game.step(dt / steps));
            events.forEach(react);
          }
          world!.draw(game, live.current.paused && game.phase !== 'ready' ? 0 : dt);
          const z = zoneAt(game.dist);
          // Wait until the explanation of the last answer has been read.
          if (z !== zone && game.phase === 'run' && game.time - told > 4.4) {
            zone = z;
            say(ZONES[z], true);
          }
          if (game.phase !== phase || now - shown > 90) {
            phase = game.phase;
            shown = now;
            setHud(hudOf(game));
          }
        };
        id = requestAnimationFrame(frame);
        if (import.meta.env.DEV) Object.assign(window, { __dash: { game, world } });
      })
      .catch(() => !gone && setBroken(true));
    return () => {
      gone = true;
      cancelAnimationFrame(id);
      size.disconnect();
      world?.dispose();
      canvas.remove();
    };
  }, [game, look, run, calm, say]);

  // ---- 3, 2, 1
  useEffect(() => {
    if (count === null || paused) return;
    if (count === 0) {
      sound.play('go');
      game.start();
      setCount(null);
      return;
    }
    sound.play('count');
    const t = window.setTimeout(() => setCount(count - 1), 800);
    return () => window.clearTimeout(t);
  }, [count, paused, game, sound.play]);

  // ---- Music follows the game, and stops with it
  const music = !sound.on || paused || broken || count !== null ? null : hud.phase === 'read' || hud.phase === 'dash' ? 'question' : hud.phase === 'run' ? 'lobby' : null;
  useEffect(() => {
    if (!music) return;
    const tune = startTune(music);
    return () => tune.stop();
  }, [music]);

  const running = hud.phase === 'run' || hud.phase === 'read' || hud.phase === 'dash';
  const canPause = running && !broken;
  useEffect(() => {
    const hide = () => document.hidden && setPaused(true);
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  // ---- Keys
  useEffect(() => {
    if (!canPause && count === null) return;
    function down(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPaused((p) => !p);
        return;
      }
      if (live.current.paused) return;
      const onButton = (e.target as HTMLElement).closest?.('button, a, input');
      const n = '123'.indexOf(e.key);
      const l = 'abc'.indexOf(e.key.toLowerCase());
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const act =
        key === 'ArrowLeft' ? () => game.left_()
        : key === 'ArrowRight' ? () => game.right_()
        : key === 'ArrowUp' || key === 'w' ? () => game.jump()
        : key === 'ArrowDown' || key === 's' ? () => game.slide()
        : key === ' ' && !onButton ? () => game.jump()
        : key === 'Enter' && !onButton ? () => game.go()
        : n >= 0 ? () => game.choose(n)
        : game.phase === 'read' && l >= 0 ? () => game.choose(l)
        : key === 'a' ? () => game.left_()
        : key === 'd' ? () => game.right_()
        : null;
      if (!act) return;
      e.preventDefault();
      if (e.repeat && (key === ' ' || key === 'Enter' || key === 'ArrowUp')) return;
      act();
      setHud(hudOf(game));
    }
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [canPause, count, game]);

  // ---- Swipes
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const swipe = {
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.target as Element).closest('button, a')) return;
      touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const t = touch.current;
      if (!t || t.id !== e.pointerId || live.current.paused) return;
      const dx = e.clientX - t.x;
      const dy = e.clientY - t.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
      touch.current = null; // one move for each swipe
      if (Math.abs(dx) > Math.abs(dy)) (dx > 0 ? game.right_ : game.left_)();
      else (dy > 0 ? game.slide : game.jump)();
      setHud(hudOf(game));
    },
    onPointerUp: () => void (touch.current = null),
    onPointerCancel: () => void (touch.current = null),
  };

  const race = run.options.mode === 'race';
  const q = hud.phase === 'read' || hud.phase === 'dash' ? game.question : null;
  const wrong = hud.phase === 'explain' ? game.last : null;
  const ended = hud.phase === 'finished' || hud.phase === 'over';
  const recorded = useRef(false);
  useEffect(() => {
    if (!ended || recorded.current) return;
    recorded.current = true;
    live.current.onDone(game);
  }, [ended, game]);
  const hint = hud.phase === 'run' && game.answered.length === 0 ? HINTS.find(([from], i) => hud.dist >= from && hud.dist < (HINTS[i + 1]?.[0] ?? 68)) : null;

  if (broken)
    return (
      <div className="cd-page cd-broken">
        <h1>The game could not start</h1>
        <p>This browser or computer cannot show 3D pictures at the moment. You can practise the same questions in ExamPrep.</p>
        <Link className="cd-main" to="/examprep">Open ExamPrep</Link>
        <button type="button" className="cd-second" onClick={onHome}>Back</button>
      </div>
    );

  return (
    <div className="cd-game" data-phase={hud.phase} {...swipe}>
      <div className="cd-view" ref={holder} />

      {!ended && (
        <div className="cd-hud">
          <span className="cd-pill"><Coins size={20} aria-hidden="true" /> <b>{hud.coins}</b><span className="cd-sr"> coins</span></span>
          {race ? (
            <span className="cd-pill cd-place"><b>{ordinal(hud.place)}</b></span>
          ) : (
            <>
              <span className="cd-pill" role="img" aria-label={`${hud.hearts} of ${HEARTS} hearts`}>
                {Array.from({ length: HEARTS }, (_, i) => <Heart key={i} size={20} className={i < hud.hearts ? 'full' : ''} />)}
              </span>
              <span className="cd-pill"><b>{hud.dist}</b> m</span>
            </>
          )}
          <span className="cd-gap" />
          <SoundButton sound={sound} className="cd-pill cd-press" />
          <button type="button" className="cd-pill cd-press" onClick={() => setPaused(true)} disabled={!canPause}>
            <Pause size={18} aria-hidden="true" /> <span className="cd-word">Pause</span>
          </button>
        </div>
      )}
      {race && !ended && !q && !wrong && (
        <div className="cd-lane" aria-hidden="true">
          {hud.progress.rivals.map((p, i) => <i key={i} style={{ left: `${p * 100}%` }}><Character look={run.rivals[i]} size={24} still /></i>)}
          <i className="me" style={{ left: `${hud.progress.me * 100}%` }}><Character look={look} size={32} still /></i>
          <Flag size={20} />
        </div>
      )}

      {hint && !paused && <p className="cd-hint" role="status">{hint[1]}</p>}
      {toast && hud.phase === 'run' && !hint && (
        <div className="cd-toast" role="status">
          <strong>{toast.good && toast.more && <Check size={20} aria-hidden="true" />}{toast.text}</strong>
          {toast.more && <span>{toast.more}</span>}
        </div>
      )}
      {count !== null && count > 0 && <p className="cd-count" key={count} role="status">{count}</p>}
      {count === null && hud.phase === 'ready' && <p className="cd-hint" role="status">Getting the track ready…</p>}

      {q && !paused && <Question game={game} q={q} hud={hud} refresh={() => setHud(hudOf(game))} />}
      {wrong && (
        <Explain a={wrong} hearts={race ? null : hud.hearts} onNext={() => {
          game.resume();
          setHud(hudOf(game));
        }} />
      )}
      {paused && !ended && (
        <Panel title="Paused">
          <button type="button" autoFocus className="cd-main" onClick={() => setPaused(false)}><Play size={20} aria-hidden="true" /> Carry on</button>
          <button type="button" className="cd-second" onClick={onHome}>Leave this run</button>
        </Panel>
      )}
      {ended && <Results game={game} race={race} before={before} look={look} topic={topic} again={again} onAgain={onAgain} onHome={onHome} />}
    </div>
  );
}

function Question({ game, q, hud, refresh }: { game: Game; q: GateQuestion; hud: Hud; refresh: () => void }) {
  const reading = hud.phase === 'read';
  const long = Math.max(...q.options.map((o) => o?.length ?? 0)) > 34;
  const open = q.options[hud.lane] !== null;
  const aloud = [q.ask, q.item, ...q.options.map((o, i) => o && `${LETTERS[i]}. ${o}`)].filter(Boolean).join('. ');
  return (
    <section className={'cd-question' + (long ? ' long' : '')} aria-label="Question">
      <div className="cd-ask">
        <p>{q.ask}</p>
        {q.item && <p className="cd-item">{q.item}</p>}
      </div>
      <div className="cd-answers">
        {q.options.map((o, i) =>
          o === null ? (
            <span key={i} className="cd-shut" aria-hidden="true">Closed</span>
          ) : (
            <button key={i} type="button" data-gate={i} aria-pressed={hud.lane === i} onClick={() => { game.choose(i); refresh(); }}>
              <b>{LETTERS[i]}</b> <span>{o}</span>
            </button>
          ),
        )}
      </div>
      <div className="cd-under">
        {reading && hud.left !== null ? (
          <span className="cd-time" role="timer" aria-label={`${Math.ceil(hud.left)} seconds left`}>
            <i style={{ width: `${(hud.left / game.limit) * 100}%` }} />
          </span>
        ) : (
          <span className="cd-free">{reading ? 'Take your time' : ''}</span>
        )}
        {/* Listening takes longer than reading, so it stops the clock. */}
        <span onClickCapture={() => { game.hold(); refresh(); }}>
          <ReadAloud text={aloud} />
        </span>
        <button type="button" className="cd-go" disabled={!reading || !open} onClick={() => { game.go(); refresh(); }}>
          {open ? 'Go!' : 'Pick a gate'} {open && <ArrowUp size={18} aria-hidden="true" />}
        </button>
      </div>
    </section>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="cd-veil">
      <div className="cd-panel" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

function Explain({ a, hearts, onNext }: { a: Answered; hearts: number | null; onNext: () => void }) {
  return (
    <Panel title={a.chose === null ? 'That gate was closed' : 'Not that gate'}>
      <p className="cd-asked">{a.q.ask}{a.q.item && <b> {a.q.item}</b>}</p>
      {a.chose !== null && <p className="cd-line bad"><X size={20} aria-hidden="true" /> <span><small>You chose</small>{a.q.options[a.chose]}</span></p>}
      <p className="cd-line good"><Check size={20} aria-hidden="true" /> <span><small>Right answer</small>{a.q.options[a.q.answer]}</span></p>
      <p>{a.q.why}</p>
      {hearts !== null && <p className="cd-note">{hearts > 0 ? `You have ${hearts} ${hearts === 1 ? 'heart' : 'hearts'} left.` : 'That was your last heart.'}</p>}
      <button type="button" autoFocus className="cd-main" onClick={onNext}>{hearts === 0 ? 'See how you did' : 'Keep running'}</button>
    </Panel>
  );
}

function Results({ game, race, before, look, topic, again, onAgain, onHome }: {
  game: Game; race: boolean; before: Saved; look: Look; topic: string; again: string; onAgain: () => void; onHome: () => void;
}) {
  const right = game.answered.filter((a) => a.right).length;
  const missed = game.answered.filter((a) => !a.right);
  const dist = Math.floor(game.dist);
  const best = race ? before.bestTime === null || game.time < before.bestTime : dist > before.bestDistance;
  const title = race ? (game.place === 1 ? 'You won the race!' : `You finished ${ordinal(game.place)}`) : `You ran ${dist} m`;
  return (
    <div className="cd-veil cd-end">
      <div className="cd-panel" role="dialog" aria-modal="true" aria-label={title}>
        <Character look={look} size={96} mood={right >= game.answered.length / 2 ? 'dance' : 'idle'} />
        <h2>{title}</h2>
        {best && <p className="cd-new">New personal best</p>}
        <dl className="cd-scores">
          <div><dt>Right answers</dt><dd>{right} of {game.answered.length}</dd></div>
          <div><dt>Coins</dt><dd>{game.coins}</dd></div>
          {race ? <div><dt>Time</dt><dd>{minutes(game.time)}</dd></div> : <div><dt>Best in a row</dt><dd>{game.bestStreak}</dd></div>}
        </dl>
        <div className="cd-buttons">
          <button type="button" autoFocus className="cd-main" disabled={again === 'loading'} onClick={onAgain}><RotateCcw size={20} aria-hidden="true" /> {again === 'loading' ? 'Getting questions…' : 'Play again'}</button>
          <button type="button" className="cd-second" onClick={onHome}>Change game</button>
        </div>
        <Problem state={again} />
        {missed.length > 0 && (
          <section className="cd-missed">
            <h3>Look at these again</h3>
            <ul>
              {missed.map((a, i) => (
                <li key={i}>
                  <p>{a.q.ask}{a.q.item && <b> {a.q.item}</b>}</p>
                  <p className="cd-line good"><Check size={18} aria-hidden="true" /> <span>{a.q.options[a.q.answer]}</span></p>
                  <p>{a.q.why}</p>
                </li>
              ))}
            </ul>
            <Link to={topic === 'j277' ? '/examprep/spec/j277' : topic === 'r050' ? '/examprep/spec/j836-r050' : `/examprep/topics/${topic}`}>Practise this topic in ExamPrep</Link>
          </section>
        )}
      </div>
    </div>
  );
}
