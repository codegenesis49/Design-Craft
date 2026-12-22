// Logic Arcade: six original games. Each has a timed mode and an untimed
// practice option, records personal bests and feeds topic mastery.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bug, Gamepad2, Lightbulb, Sprout, Timer, Wrench, Zap } from 'lucide-react';
import { LabShell, usePrefs } from '../../shell';
import { combinationsOf, equivalent, evalAst, parse, toCircuit, toText, variables, type Ast } from '../expr';
import { evaluate, outputsOf } from '../model';
import { CHALLENGES, diagnose, expectedAst, letters, outputDef, startCircuit, varDefs, type Challenge } from '../challenges';
import { greenhouse, ENVIRONMENTS } from '../environments';
import { useMastery, type Topic } from '../mastery';
import { ACCENT, LOGIC_NAV } from './pages';
import { CircuitView, circuitFor } from './Labs';
import { SCENES } from '../worlds/scenes';
import { WORLDS } from '../worlds/models';
import { SimulationPanel } from '../worlds/SimulationPanel';
import { useWorld } from '../worlds/store';
import '../worlds/worlds.css';

/** Small seeded random generator so a round can be replayed and tested. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

const POOL = [
  ['A', 'NOT A', 'A AND B', 'A OR B', 'B AND NOT C', 'NOT B'],
  ['A AND NOT B', 'B OR C', 'NOT (A AND C)', 'A OR NOT C', '(A OR B) AND C'],
  ['(A AND B) OR C', 'A AND (B OR C)', 'NOT (A OR B) OR C', '(A OR NOT B) AND NOT C', 'A AND B AND NOT C'],
  ['(A AND NOT B) OR (B AND C)', 'NOT (A AND B) AND (B OR C)', '(A OR B) AND (NOT A OR C)', 'NOT ((A OR B) AND C)'],
];
const ast = (s: string) => (parse(s) as { ast: Ast }).ast;

/** Random expression for a level: deeper levels use the harder pools. */
export function expressionFor(level: number, r: () => number) {
  const pool = POOL[Math.min(POOL.length - 1, Math.floor(level / 3))];
  return pool[Math.floor(r() * pool.length)];
}

const GAMES = [
  { id: 'light-it-up', title: 'Light It Up', icon: Lightbulb, text: 'Find the switch settings that light every bulb at once.', topics: ['gate-and', 'gate-or', 'gate-not'] as Topic[] },
  { id: 'circuit-rescue', title: 'Circuit Rescue', icon: Wrench, text: 'Repair broken circuits before the system loses power.', topics: ['debugging'] as Topic[] },
  { id: 'gate-rush', title: 'Gate Rush', icon: Zap, text: 'Predict the outputs of increasingly complex circuits.', topics: ['multi-gate', 'compound'] as Topic[] },
  { id: 'save-the-greenhouse', title: 'Save the Greenhouse', icon: Sprout, text: 'Choose the logic that keeps the plants healthy for two days.', topics: ['real-world'] as Topic[] },
  { id: 'automation-engineer', title: 'Automation Engineer', icon: Gamepad2, text: 'Customers keep asking for more. Write the logic for each request.', topics: ['expressions', 'real-world'] as Topic[] },
  { id: 'logic-detective', title: 'Logic Detective', icon: Bug, text: 'A system misbehaves. Find the situation and the condition that cause it.', topics: ['debugging'] as Topic[] },
];

export function Arcade() {
  const { record } = useMastery();
  return (
    <LabShell title="LogicCraft" subtitle="Logic Arcade" accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic">
      <div className="lg-page">
        <h1>Logic Arcade</h1>
        <p className="lg-lead">Every game has a timed mode and an untimed practice mode. Personal bests are saved on this device.</p>
        <div className="lg-games">
          {GAMES.map((g) => (
            <Link key={g.id} to={g.id} className="lg-game">
              <span className="lg-game-art" aria-hidden="true"><g.icon size={30} /></span>
              <b>{g.title}</b>
              <small>{g.text}</small>
              <span className="lg-chip">Best: {record.best[g.title] ?? '–'}</span>
            </Link>
          ))}
        </div>
      </div>
    </LabShell>
  );
}

export function ArcadeGame() {
  const { game = '' } = useParams();
  const g = GAMES.find((x) => x.id === game);
  if (!g) return <p className="lx-pad">Game not found. <Link to="/systemscraft/logic/arcade">Logic Arcade</Link></p>;
  const Body = { 'light-it-up': LightItUp, 'circuit-rescue': CircuitRescue, 'gate-rush': GateRush, 'save-the-greenhouse': SaveGreenhouse, 'automation-engineer': AutomationEngineer, 'logic-detective': LogicDetective }[g.id]!;
  return (
    <LabShell title="LogicCraft" subtitle={`Logic Arcade · ${g.title}`} accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic/arcade">
      <GameFrame game={g}>{(api) => <Body {...api} />}</GameFrame>
    </LabShell>
  );
}

type GameApi = { timed: boolean; running: boolean; score: number; add: (n: number, correct: boolean) => void; end: () => void; seed: number; timeLeft: number };

function GameFrame({ game, children }: { game: (typeof GAMES)[number]; children: (api: GameApi) => ReactNode }) {
  const [timed, setTimed] = useState(true);
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState<null | { score: number; pb: boolean }>(null);
  const [seed, setSeed] = useState(1);
  const [timeLeft, setTimeLeft] = useState(90);
  const mastery = useMastery();
  const scoreRef = useRef(0);
  scoreRef.current = score;
  const end = () => {
    if (!running) return;
    setRunning(false);
    const pb = timed ? mastery.best(game.title, scoreRef.current) : false;
    setOver({ score: scoreRef.current, pb });
  };
  useEffect(() => {
    if (!running || !timed) return;
    if (timeLeft <= 0) return end();
    const t = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [running, timed, timeLeft]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = () => {
    setScore(0);
    setOver(null);
    setSeed(Math.floor(Math.random() * 1e6) + 1);
    setTimeLeft(90);
    setRunning(true);
  };
  const add = (n: number, correct: boolean) => {
    setScore((s) => s + n);
    mastery.attempt({ activity: `arcade.${game.id}`, context: `arcade:${game.id}`, topics: game.topics, correct, hints: 0 });
  };
  return (
    <div className="lg-page">
      <header className="lg-game-head">
        <h1>{game.title}</h1>
        <div className="lg-seg" role="group" aria-label="Game mode">
          <button className={timed ? 'on' : ''} aria-pressed={timed} onClick={() => !running && setTimed(true)} disabled={running}>
            <Timer size={14} /> Timed
          </button>
          <button className={!timed ? 'on' : ''} aria-pressed={!timed} onClick={() => !running && setTimed(false)} disabled={running}>
            Untimed practice
          </button>
        </div>
        <span className="lg-chip">Score {score}</span>
        {running && timed && <span className={`lg-chip${timeLeft <= 10 ? ' warn' : ''}`} role="timer">{timeLeft}s</span>}
        {running ? <button className="lg-btn" onClick={end}>Finish</button> : <button className="lg-check" onClick={start}>{over ? 'Play again' : 'Start'}</button>}
      </header>
      <p className="lg-lead">{game.text}</p>
      {over && (
        <div className="lg-score ok big">
          <strong>{over.score} points</strong>
          <span>{over.pb ? 'New personal best!' : timed ? 'Well played.' : 'Practice round finished.'}</span>
          {over.pb && <div className="lg-celebrate" aria-hidden="true">{[...Array(12).keys()].map((i) => <i key={i} style={{ ['--i' as string]: i }} />)}</div>}
        </div>
      )}
      {running && children({ timed, running, score, add, end, seed, timeLeft })}
    </div>
  );
}

// 1. Light It Up -------------------------------------------------------------

/** A level: bulbs whose expressions are all true for one hidden switch setting. */
export function lightLevel(level: number, seed: number) {
  const r = rng(seed + level * 7919);
  const target = { A: r() < 0.5, B: r() < 0.5, C: r() < 0.5 };
  const n = Math.min(4, 2 + Math.floor(level / 2));
  const bulbs: string[] = [];
  let guard = 0;
  while (bulbs.length < n && guard++ < 400) {
    const e = expressionFor(level, r);
    if (!bulbs.includes(e) && evalAst(ast(e), target)) bulbs.push(e);
  }
  return { bulbs, target };
}

function LightItUp({ add, seed }: GameApi) {
  const [level, setLevel] = useState(0);
  const [sw, setSw] = useState({ A: false, B: false, C: false });
  const { bulbs } = useMemo(() => lightLevel(level, seed), [level, seed]);
  const lit = bulbs.map((b) => evalAst(ast(b), sw));
  const all = lit.every(Boolean);
  useEffect(() => {
    if (!all) return;
    const t = setTimeout(() => {
      add(10 + level * 2, true);
      setLevel((l) => l + 1);
      setSw({ A: false, B: false, C: false });
    }, 700);
    return () => clearTimeout(t);
  }, [all]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="lg-light">
      <p className="lg-note">Level {level + 1}. Set the switches so every bulb lights at the same time.</p>
      <div className="lg-bulbs">
        {bulbs.map((b, i) => (
          <figure key={b} className={`lg-bulbcard${lit[i] ? ' on' : ''}`}>
            <svg viewBox="0 0 60 70" width="60" height="70" aria-hidden="true">
              <circle cx="30" cy="28" r={lit[i] ? 30 : 0} className="ls-bulbglow" />
              <path d="M18,46 Q4,30 14,14 Q30,-4 46,14 Q56,30 42,46 Z" className={`ls-bulb${lit[i] ? ' on' : ''}`} />
              <rect x="20" y="48" width="20" height="12" rx="3" fill="#94a3b8" />
            </svg>
            <figcaption>{b}</figcaption>
          </figure>
        ))}
      </div>
      <div className="lg-row">
        {(['A', 'B', 'C'] as const).map((k) => (
          <button key={k} className={`lg-switch${sw[k] ? ' on' : ''}`} aria-pressed={sw[k]} onClick={() => setSw((s) => ({ ...s, [k]: !s[k] }))}>
            <span /> {k} = {sw[k] ? 1 : 0}
          </button>
        ))}
      </div>
    </div>
  );
}

// 2. Circuit Rescue -------------------------------------------------------------

/** A broken circuit: one AND/OR gate swapped. Options are "change gate n". */
export function rescueRound(level: number, seed: number) {
  const r = rng(seed + level * 104729);
  let target = expressionFor(level + 2, r);
  for (let i = 0; i < 20 && !/AND|OR/.test(target); i++) target = expressionFor(level + 2, r);
  const good = ast(target);
  const gates: Ast[] = [];
  const walk = (n: Ast) => {
    if (n.kind === 'bin' && (n.op === 'and' || n.op === 'or')) gates.push(n);
    if (n.kind === 'not') walk(n.arg);
    if (n.kind === 'bin') {
      walk(n.left);
      walk(n.right);
    }
  };
  walk(good);
  const broken = Math.floor(r() * gates.length);
  const swap = (a: Ast, which: number): Ast => {
    let k = -1;
    const go = (n: Ast): Ast => {
      if (n.kind === 'bin' && (n.op === 'and' || n.op === 'or')) {
        k++;
        const op = k === which ? (n.op === 'and' ? 'or' : 'and') : n.op;
        return { ...n, op, left: go(n.left), right: go(n.right) };
      }
      if (n.kind === 'not') return { ...n, arg: go(n.arg) };
      return n;
    };
    return go(a);
  };
  const faulty = swap(good, broken);
  const options = gates.map((_, i) => ({ label: `Change gate ${i + 1} to ${gatesOf(faulty)[i] === 'and' ? 'OR' : 'AND'}`, fixed: swap(faulty, i) }));
  return { target, good, faulty, options, answer: options.findIndex((o) => equivalent(o.fixed, good)) };
}
const gatesOf = (a: Ast) => {
  const out: string[] = [];
  const walk = (n: Ast) => {
    if (n.kind === 'bin' && (n.op === 'and' || n.op === 'or')) out.push(n.op);
    if (n.kind === 'not') walk(n.arg);
    if (n.kind === 'bin') {
      walk(n.left);
      walk(n.right);
    }
  };
  walk(a);
  return out;
};

function CircuitRescue({ add, seed, timed }: GameApi) {
  const [level, setLevel] = useState(0);
  const [power, setPower] = useState(100);
  const [msg, setMsg] = useState('');
  const round = useMemo(() => rescueRound(level, seed), [level, seed]);
  const built = useMemo(() => toCircuit(round.faulty, { output: { type: 'lamp', label: 'Q' } }), [round]);
  const labelled = useMemo(() => {
    let k = 0;
    return { ...built.circuit, nodes: built.circuit.nodes.map((n) => (n.type === 'and' || n.type === 'or' ? { ...n, label: `${++k}: ${n.type.toUpperCase()}` } : n)) };
  }, [built]);
  useEffect(() => {
    if (!timed) return;
    const t = setInterval(() => setPower((p) => Math.max(0, p - 2)), 400);
    return () => clearInterval(t);
  }, [timed, level]);
  useEffect(() => {
    if (timed && power === 0) {
      setMsg('Power lost! A new circuit has arrived.');
      add(0, false);
      setLevel((l) => l + 1);
      setPower(100);
    }
  }, [power]); // eslint-disable-line react-hooks/exhaustive-deps
  const vars = variables(round.good).sort();
  const [v, setV] = useState<Record<string, boolean>>({});
  // Gate order in the drawing follows the build order, which matches gatesOf for these expressions.
  return (
    <div>
      {timed && <div className="lg-power" aria-label={`Power ${power}%`}><i style={{ width: `${power}%` }} /></div>}
      <p className="lg-note">Required: Q = {round.target}. One gate is wrong. Toggle inputs on the circuit to investigate, then choose the repair.</p>
      <div className="lg-split">
        <CircuitView circuit={labelled} values={v} onToggle={(k) => setV((s) => ({ ...s, [k]: !s[k] }))} label="Broken circuit" />
        <table className="lg-table">
          <thead><tr>{vars.map((x) => <th key={x}>{x}</th>)}<th>Required</th><th>Actual</th></tr></thead>
          <tbody>{combinationsOf(vars).map((r, i) => { const e = evalAst(round.good, r); const a = evalAst(round.faulty, r); return <tr key={i} className={e !== a ? 'wrong' : ''}>{vars.map((x) => <td key={x}>{r[x] ? 1 : 0}</td>)}<td>{e ? 1 : 0}</td><td>{a ? 1 : 0}</td></tr>; })}</tbody>
        </table>
      </div>
      <div className="lg-options">
        {round.options.map((o, i) => (
          <button key={i} className="lg-option" onClick={() => {
            const ok = i === round.answer || equivalent(o.fixed, round.good);
            setMsg(ok ? 'Circuit rescued!' : `That repair gives the wrong output when ${vars.map((x) => x).join(', ')} = ${combinationsOf(vars).find((r) => evalAst(o.fixed, r) !== evalAst(round.good, r)) ? Object.values(combinationsOf(vars).find((r) => evalAst(o.fixed, r) !== evalAst(round.good, r))!).map(Number).join('') : ''}.`);
            add(ok ? 10 + Math.round(power / 10) : 0, ok);
            if (ok) {
              setLevel((l) => l + 1);
              setPower(100);
              setV({});
            }
          }}>
            {o.label}
          </button>
        ))}
      </div>
      {msg && <p className="lg-note" role="status">{msg}</p>}
    </div>
  );
}

// 3. Gate Rush -------------------------------------------------------------

function GateRush({ add, seed }: GameApi) {
  const [n, setN] = useState(0);
  const [streak, setStreak] = useState(0);
  const [msg, setMsg] = useState('');
  const round = useMemo(() => {
    const r = rng(seed + n * 31337);
    const e = expressionFor(Math.floor(n / 2), r);
    const vars = variables(ast(e)).sort();
    const row = Object.fromEntries(vars.map((v) => [v, r() < 0.5]));
    return { e, row, built: circuitFor(e)! };
  }, [n, seed]);
  const answer = evalAst(round.built.ast, round.row);
  return (
    <div>
      <p className="lg-note">Round {n + 1} · streak {streak}. What is P?</p>
      <p className="lg-given">{Object.entries(round.row).map(([k, v]) => `${k} = ${v ? 1 : 0}`).join('   ')}</p>
      <CircuitView circuit={round.built.circuit} values={round.row} hideOutputs label="Gate Rush circuit" height={300} />
      <div className="lg-row">
        {[0, 1].map((b) => (
          <button key={b} className="lg-check big" onClick={() => {
            const ok = !!b === answer;
            add(ok ? 5 + streak : 0, ok);
            setStreak(ok ? streak + 1 : 0);
            setMsg(ok ? 'Correct! Next circuit.' : `Not quite: that circuit gave P = ${answer ? 1 : 0} (P = ${toText(round.built.ast)}). Next circuit.`);
            setN((x) => x + 1);
          }}>P = {b}</button>
        ))}
      </div>
      {msg && <p className="lg-note" role="status">{msg}</p>}
    </div>
  );
}

// 4. Save the Greenhouse -------------------------------------------------------

const SPRINKLER = ['dry', 'dry AND NOT rain', 'dry AND water AND NOT rain', 'water OR dry'];
const VENT = ['hot', 'hot AND NOT rain', 'NOT hot', 'rain'];

/** Runs two simulated days with fixed weather and returns plant health and water used. */
export function greenhouseRun(sprinkler: string, vent: string) {
  const s = ast(sprinkler);
  const v = ast(vent);
  let g = greenhouse.initial();
  let health = 0;
  let steps = 0;
  let waterUsed = 0;
  const thresholds = (x: typeof g) => ({ dry: x.moisture < 35, water: x.tank > 20, rain: x.raining, hot: x.temp > 25 });
  for (let t = 0; t < 48; t += 0.25) {
    const hour = t % 24;
    g = { ...g, raining: (t > 14 && t < 18) || (t > 30 && t < 33) };
    const c = thresholds(g);
    const act = { sprinkler: evalAst(s, c), vent: evalAst(v, c) };
    if (act.sprinkler && g.tank > 0) waterUsed += 0.25 * 12;
    g = greenhouse.step({ ...g, hour }, act, 0.25);
    health += g.health;
    steps++;
  }
  return { health: Math.round(health / steps), final: Math.round(g.health), tank: Math.round(g.tank), waterUsed: Math.round(waterUsed) };
}

function SaveGreenhouse({ add, end, timed }: GameApi) {
  const [sp, setSp] = useState(SPRINKLER[0]);
  const [vt, setVt] = useState(VENT[0]);
  const [tries, setTries] = useState(0);
  const [res, setRes] = useState<ReturnType<typeof greenhouseRun> | null>(null);
  const Green = SCENES.greenhouse;
  const g0 = useMemo(() => WORLDS.greenhouse.initial(), []);
  return (
    <div>
      <p className="lg-note">Choose the logic for the sprinkler and the roof vent, then run two days of weather (rain on both afternoons). Healthy plants and less wasted water score more. {timed ? `You have ${3 - tries} runs left.` : ''}</p>
      <div className="lg-row">
        <label className="lg-field">Sprinkler = <select value={sp} onChange={(e) => setSp(e.target.value)}>{SPRINKLER.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="lg-field">Vent = <select value={vt} onChange={(e) => setVt(e.target.value)}>{VENT.map((x) => <option key={x}>{x}</option>)}</select></label>
        <button className="lg-check" disabled={timed && tries >= 3} onClick={() => {
          const r = greenhouseRun(sp, vt);
          setRes(r);
          const pts = Math.max(0, r.health - Math.round(r.waterUsed / 10));
          add(pts, r.health >= 70);
          setTries((t) => t + 1);
          if (timed && tries + 1 >= 3) setTimeout(end, 1500);
        }}>Run two days</button>
      </div>
      <div className="lg-scene small"><Green state={res ? { ...g0, health: res.final, tank: res.tank } : g0} outputs={{}} cond={{}} uses={() => true} reduced /></div>
      {res && (
        <div className={`lg-score ${res.health >= 70 ? 'ok' : 'fail'}`}>
          <strong>Plant health {res.health}%</strong>
          <span>Water used {res.waterUsed} units · tank {res.tank}% at the end. {res.health < 70 ? 'The plants struggled: check when the sprinkler and vent run.' : 'The plants thrived.'}</span>
        </div>
      )}
    </div>
  );
}

// 5. Automation Engineer -------------------------------------------------------

const REQUESTS = CHALLENGES.filter((c) => c.kind === 'build' && c.env !== 'bench').sort((a, b) => a.vars.length - b.vars.length || a.n - b.n);

function AutomationEngineer({ add }: GameApi) {
  const [i, setI] = useState(0);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const c = REQUESTS[i % REQUESTS.length];
  const names = letters(c);
  const submit = () => {
    const p = parse(text);
    if (!p.ok) return setMsg(p.error);
    const back = Object.fromEntries(Object.entries(names).map(([k, l]) => [l, k]));
    const ren = (a: Ast): Ast => (a.kind === 'var' ? { ...a, name: back[a.name.toUpperCase()] ?? a.name } : a.kind === 'not' ? { ...a, arg: ren(a.arg) } : a.kind === 'bin' ? { ...a, left: ren(a.left), right: ren(a.right) } : a);
    const ok = equivalent(ren(p.ast), expectedAst(c), c.vars);
    add(ok ? 10 * c.vars.length : 0, ok);
    setMsg(ok ? `Customer happy! Next request.` : 'The customer tested it and it misbehaved. Check each condition.');
    if (ok) {
      setI((x) => x + 1);
      setText('');
    }
  };
  return (
    <div>
      <p className="lg-kicker">Request {i + 1} · {ENVIRONMENTS[c.env].title}</p>
      <p className="lg-brief">{c.brief}</p>
      <ul className="lg-meanings">{varDefs(c).map((v, k) => <li key={v.id}><b>{String.fromCharCode(65 + k)}</b> = 1 when {v.on}</li>)}</ul>
      <label className="lg-field big">{outputDef(c).label} = <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} spellCheck={false} placeholder="for example A AND NOT B" /></label>
      <button className="lg-check" onClick={submit}>Deliver</button>
      {msg && <p className="lg-note" role="status">{msg}</p>}
    </div>
  );
}

// 6. Logic Detective -------------------------------------------------------

const FAULTS: Record<number, string> = {
  31: 'Only one condition is needed when both should be (OR used instead of AND)',
  32: 'A condition is used the wrong way round (a NOT gate is missing)',
  33: 'Conditions are grouped wrongly (a wire goes to the wrong gate)',
  34: 'The output device is not connected',
  35: 'A sensor is set up incorrectly (its threshold direction is wrong)',
  36: 'A sensor reports the opposite of what the circuit needs',
  37: 'A required safety condition is ignored',
  38: 'Conditions are grouped wrongly (a wire goes to the wrong gate)',
};
const CASES = CHALLENGES.filter((c) => FAULTS[c.n]);

function LogicDetective({ add, seed }: GameApi) {
  const [k, setK] = useState(seed % CASES.length);
  const c = CASES[k % CASES.length];
  const [row, setRow] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const faulty = useMemo(() => startCircuit(c), [c]);
  const diag = useMemo(() => diagnose(c, faulty), [c, faulty]);
  const { reduced } = usePrefs();
  const [replay, setReplay] = useState(0);
  const world = useWorld(c.env, true, reduced);
  const current = diag.rows[replay % diag.rows.length];
  useEffect(() => {
    current.key.split('').forEach((b, i) => world.set(c.vars[i], b === '1'));
  }, [replay, c]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = setInterval(() => setReplay((r) => r + 1), 2200);
    return () => clearInterval(t);
  }, []);
  const target = outputsOf(faulty).find((n) => n.type === outputDef(c).type);
  const out = target ? !!evaluate(faulty, world.values).out[target.id] : false;
  const options = useMemo(() => {
    const all = [...new Set(Object.values(FAULTS))];
    const right = FAULTS[c.n];
    const r = rng(seed + c.n);
    const others = all.filter((x) => x !== right).sort(() => r() - 0.5).slice(0, 3);
    return [right, ...others].sort(() => r() - 0.5);
  }, [c, seed]);
  return (
    <div>
      <p className="lg-brief">{c.brief}</p>
      <div className="lg-scene"><DetectiveScene c={c} world={world} out={target ? out : undefined} reduced={reduced} /></div>
      <p className="lg-note">The system is replaying every situation. Step 1: click a situation in the table where it behaves incorrectly.</p>
      <table className="lg-table">
        <thead><tr>{varDefs(c).map((v) => <th key={v.id}>{v.label}</th>)}<th>{outputDef(c).label} does</th></tr></thead>
        <tbody>
          {diag.rows.map((r) => (
            <tr key={r.key} className={`${row === r.key ? (r.correct ? 'wrong' : 'right') : ''}${current.key === r.key ? ' current' : ''}`} onClick={() => setRow(r.key)} tabIndex={0}>
              {c.vars.map((v) => <td key={v}>{r.inputs[v] ? 1 : 0}</td>)}
              <td>{r.actual === null ? '–' : r.actual ? outputDef(c).on : outputDef(c).off}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {row && (diag.rows.find((r) => r.key === row)!.correct ? <p className="lg-note warn">That situation behaves correctly. Look for one that breaks the requirement.</p> : (
        <>
          <p className="lg-note">Step 2: which condition caused the problem?</p>
          <div className="lg-options">
            {options.map((o) => (
              <button key={o} className="lg-option" onClick={() => {
                const ok = o === FAULTS[c.n];
                add(ok ? 20 : 0, ok);
                setMsg(ok ? 'Case solved!' : 'Not that. Watch the lit wires again.');
                if (ok) {
                  setK((x) => x + 1);
                  setRow(null);
                }
              }}>{o}</button>
            ))}
          </div>
        </>
      ))}
      {msg && <p className="lg-note" role="status">{msg}</p>}
      <p className="lg-note">Want to repair it? <Link to={`/systemscraft/logic/challenge/${c.n}`}>Open this circuit in the Debugging Lab</Link>.</p>
    </div>
  );
}

function DetectiveScene({ c, world, out, reduced }: { c: Challenge; world: ReturnType<typeof useWorld>; out: boolean | undefined; reduced: boolean }) {
  const outputs = useMemo(() => ({ [c.output]: out }), [c.output, out]);
  useEffect(() => world.store.setOutputs(outputs), [world.store, outputs]);
  const uses = useCallback((id: string) => c.vars.includes(id) || id === c.output, [c]);
  return (
    <SimulationPanel store={world.store} outputs={outputs} uses={uses} letters={letters(c)} outLetter="Q" reduced={reduced} muted onMute={() => undefined} expanded={false} onExpand={() => undefined} />
  );
}

export { GAMES };
