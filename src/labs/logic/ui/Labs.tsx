// Learn Logic, Truth Table Lab, Expression Lab and Exam Practice.
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LabShell, usePrefs } from '../../shell';
import { useArtefact } from '../../core/store';
import { usePropagation } from '../propagation';
import { validate } from '../analyse';
import { COMPONENTS, varOf, type Circuit } from '../model';
import {
  combinationsOf, equivalent, evalAst, format, intermediates, parse, spanAt, tableOf, toCircuit, toText, variables, type Ast,
} from '../expr';
import { CHALLENGES, expectedAst, inputSpecs, letters as lettersOf, makeChallenge, outputDef, type Challenge, type ChallengeWork } from '../challenges';
import { QUESTIONS, markQuestion, questionVars, type LogicQuestion, type QuestionAnswer } from '../questions';
import { useMastery } from '../mastery';
import { Canvas, type Selection } from './Canvas';
import { GateSymbol } from './assets';
import { GateBehaviour } from './Sidebar';
import { Studio, type StudioWork } from './Studio';
import { ACCENT, LOGIC_NAV } from './pages';

// ---------------------------------------------------------------------------
// A small live circuit: click an input to toggle it and watch the signal.

export function CircuitView({
  circuit,
  values,
  onToggle,
  highlight,
  hideOutputs = false,
  height,
  label = 'Circuit',
}: {
  circuit: Circuit;
  values: Record<string, boolean>;
  onToggle?: (v: string) => void;
  highlight?: Set<string>;
  hideOutputs?: boolean;
  height?: number;
  label?: string;
}) {
  const { reduced } = usePrefs();
  const sim = usePropagation(circuit, values, { paused: false, speed: 'normal', reduced });
  const [sel, setSel] = useState<Selection>(null);
  const issues = useMemo(() => validate(circuit), [circuit]);
  const letters = Object.fromEntries(circuit.nodes.filter((n) => COMPONENTS[n.type]?.inputs.length === 0).map((n) => [varOf(n), n.label ?? varOf(n)]));
  return (
    <div className="lg-mini" style={height ? { height } : undefined}>
      <Canvas
        circuit={circuit}
        onChange={() => undefined}
        display={sim.display}
        pulses={sim.pulses}
        waveKey={sim.waveKey}
        front={sim.front}
        levels={sim.levels}
        stepMs={sim.stepMs}
        selected={sel}
        onSelect={setSel}
        onToggle={(n) => onToggle?.(varOf(n))}
        onStatus={() => undefined}
        showValues
        hideOutputs={hideOutputs}
        highlight={highlight}
        issues={issues}
        reduced={reduced}
        label={label}
        readOnly
        crop
        letters={Object.fromEntries(Object.keys(letters).map((k) => [k, '']))}
      />
    </div>
  );
}

const fit = (c: Circuit): Circuit => {
  // Tighten an auto-laid-out circuit so it reads well in a small view.
  const minX = Math.min(...c.nodes.map((n) => n.x));
  const minY = Math.min(...c.nodes.map((n) => n.y));
  return { ...c, nodes: c.nodes.map((n) => ({ ...n, x: n.x - minX + 40, y: n.y - minY + 40 })) };
};

export function circuitFor(expression: string) {
  const p = parse(expression);
  if (!p.ok) return null;
  const built = toCircuit(p.ast, { output: { type: 'lamp', label: 'P' } });
  return { ...built, circuit: fit(built.circuit), ast: p.ast };
}

// ---------------------------------------------------------------------------
// Learn Logic

const LESSONS: { gate: string; title: string; text: string; example: string; core: boolean }[] = [
  { gate: 'and', title: 'AND', text: 'The output is 1 only when every input is 1.', example: 'A streetlight that needs darkness AND movement.', core: true },
  { gate: 'or', title: 'OR', text: 'The output is 1 when at least one input is 1.', example: 'An alarm that sounds if the door OR a window opens.', core: true },
  { gate: 'not', title: 'NOT', text: 'The output is the opposite of the input. It has one input.', example: 'A door that opens when the lock is NOT on.', core: true },
  { gate: 'nand', title: 'NAND (enrichment)', text: 'NOT AND: 0 only when both inputs are 1.', example: 'Not required for J277. Any circuit can be built from NAND alone.', core: false },
  { gate: 'nor', title: 'NOR (enrichment)', text: 'NOT OR: 1 only when both inputs are 0.', example: 'Not required for J277.', core: false },
  { gate: 'xor', title: 'XOR (enrichment)', text: 'Exclusive OR: 1 when exactly one input is 1.', example: 'Not required for J277. Used in adders.', core: false },
];

export function Learn() {
  const [vals, setVals] = useState<Record<string, Record<string, boolean>>>({});
  const [binary, setBinary] = useState(false);
  return (
    <LabShell title="LogicCraft" subtitle="Learn Logic" accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic">
      <div className="lg-page">
        <h1>Learn Logic</h1>
        <section className="lg-learn-intro">
          <div>
            <h2 className="lg-h2">1. Inputs are 1 or 0</h2>
            <p>Computers work with two states. In LogicCraft every input has a written meaning, for example <b>A = 1 when it is dark</b>. A 1 does not mean "good" or "on" in general: it means exactly what the input says.</p>
            <button className={`lg-switch${binary ? ' on' : ''}`} aria-pressed={binary} onClick={() => setBinary((b) => !b)}>
              <span /> Switch A is {binary ? 'on: A = 1' : 'off: A = 0'}
            </button>
          </div>
          <svg viewBox="0 0 120 120" width="120" height="120" aria-label={binary ? 'Bulb on' : 'Bulb off'} role="img">
            <circle cx="60" cy="50" r={binary ? 48 : 0} className="ls-bulbglow" />
            <path d="M40,80 Q14,50 32,22 Q60,-10 88,22 Q106,50 80,80 Z" className={`ls-bulb${binary ? ' on' : ''}`} />
            <rect x="44" y="82" width="32" height="20" rx="4" fill="#94a3b8" />
          </svg>
        </section>
        <h2 className="lg-h2">2. Logic gates</h2>
        <p className="lg-note">OCR J277 2.4 requires AND, OR and NOT, their truth tables and circuits combining them (up to three inputs). NAND, NOR and XOR are shown as enrichment only.</p>
        <div className="lg-lessons">
          {LESSONS.map((l) => {
            const v = vals[l.gate] ?? { A: false, B: false };
            const t = COMPONENTS[l.gate];
            const out = !!t.evaluate({ a: v.A, b: v.B }, { props: {}, env: {} }).out;
            return (
              <article key={l.gate} className={`lg-lesson${l.core ? '' : ' enrich'}`}>
                <h3>{l.title}</h3>
                <svg viewBox="-30 0 160 56" className="lg-lesson-gate" role="img" aria-label={`${l.title} gate. Output ${out ? 1 : 0}`}>
                  <g transform="translate(0,0)"><GateSymbol type={l.gate} on={out} /></g>
                  {t.inputs.map((p, i) => (
                    <text key={p} x={-22} y={t.inputs.length === 1 ? 32 : i ? 42 : 23} className={`lg-bit-text${v[p.toUpperCase()] ? ' on' : ''}`}>{v[p.toUpperCase()] ? 1 : 0}</text>
                  ))}
                  <text x={88} y={32} className={`lg-bit-text${out ? ' on' : ''}`}>{out ? 1 : 0}</text>
                </svg>
                <div className="lg-row">
                  {t.inputs.map((p) => {
                    const k = p.toUpperCase();
                    return (
                      <button key={k} className={`lg-ctl${v[k] ? ' on' : ''}`} aria-pressed={!!v[k]} onClick={() => setVals((s) => ({ ...s, [l.gate]: { ...v, [k]: !v[k] } }))}>
                        {k} = {v[k] ? 1 : 0}
                      </button>
                    );
                  })}
                </div>
                <p>{l.text}</p>
                <p className="lg-note">{l.example}</p>
                <GateBehaviour type={l.gate} />
              </article>
            );
          })}
        </div>
        <h2 className="lg-h2">3. Combining gates</h2>
        <p>The output of one gate can feed the input of another. Work through a circuit from the inputs to the output, one gate at a time. Brackets in an expression show which gate is worked out first: in <b>A AND (B OR C)</b> the OR is worked out before the AND.</p>
        <CombineDemo />
        <h2 className="lg-h2">4. Notation</h2>
        <table className="lg-table">
          <thead><tr><th>Words (used by OCR)</th><th>Mathematical (optional)</th><th>Meaning</th></tr></thead>
          <tbody>
            <tr><td>A AND B</td><td>A · B</td><td>both</td></tr>
            <tr><td>A OR B</td><td>A + B</td><td>either or both</td></tr>
            <tr><td>NOT A</td><td>¬A</td><td>the opposite</td></tr>
          </tbody>
        </table>
        <div className="lg-row">
          <Link className="lg-check" to="/systemscraft/logic/challenge/1">Start the challenges</Link>
          <Link className="lg-btn" to="/systemscraft/logic/truth-tables">Truth Table Lab</Link>
          <Link className="lg-btn" to="/systemscraft/logic/expressions">Expression Lab</Link>
        </div>
      </div>
    </LabShell>
  );
}

function CombineDemo() {
  const built = useMemo(() => circuitFor('A AND (B OR C)')!, []);
  const [v, setV] = useState<Record<string, boolean>>({ A: true, B: false, C: false });
  return (
    <div className="lg-combine">
      <CircuitView circuit={built.circuit} values={v} onToggle={(k) => setV((s) => ({ ...s, [k]: !s[k] }))} label="A AND (B OR C) circuit" />
      <p className="lg-note">Click A, B or C on the circuit to change them and watch the signal travel.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Truth Table Lab

const TT_EXPRESSIONS = ['A AND B', 'A OR B', 'NOT A', 'A AND NOT B', '(A AND B) OR C', 'A AND (B OR C)', 'NOT (A OR B)', '(A OR B) AND NOT C'];
const CONSTRUCT = ['A AND NOT B', 'NOT (A OR B)', '(A AND B) OR C', 'A AND (B OR NOT C)'];

type TTMode = 'watch' | 'complete' | 'predict' | 'construct';

export function TruthTableLab() {
  const [mode, setMode] = useState<TTMode>('watch');
  const [expr, setExpr] = useState('(A AND B) OR C');
  return (
    <LabShell title="LogicCraft" subtitle="Truth Table Lab" accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic">
      <div className="lg-modebar">
        <div className="lg-seg" role="group" aria-label="Mode">
          {(['watch', 'complete', 'predict', 'construct'] as TTMode[]).map((m) => (
            <button key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => setMode(m)}>{m[0].toUpperCase() + m.slice(1)}</button>
          ))}
        </div>
        {mode !== 'construct' && mode !== 'watch' && (
          <label>
            Circuit{' '}
            <select value={expr} onChange={(e) => setExpr(e.target.value)}>
              {TT_EXPRESSIONS.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
        )}
      </div>
      {mode === 'watch' && <Watch />}
      {mode === 'complete' && <Complete key={expr} expression={expr} />}
      {mode === 'predict' && <Predict key={expr} expression={expr} />}
      {mode === 'construct' && <Construct />}
    </LabShell>
  );
}

/** Watch: the complete table for a real-world challenge; selecting a row drives the circuit and environment. */
function Watch() {
  const options = CHALLENGES.filter((c) => c.kind === 'build' && c.env !== 'bench' && c.vars.length <= 4);
  const [id, setId] = useState(options.find((c) => c.n === 21)?.id ?? options[0].id);
  const c = options.find((x) => x.id === id)!;
  const modelOf = (ch: Challenge) => toCircuit(expectedAst(ch), { inputs: inputSpecs(ch), output: { type: outputDef(ch).type, label: outputDef(ch).label } }).circuit;
  const [work, setWork] = useState<StudioWork>(() => ({ circuit: modelOf(c), tested: [] }));
  return (
    <>
      <div className="lg-modebar">
        <label>
          System{' '}
          <select
            value={id}
            onChange={(e) => {
              const nc = options.find((x) => x.id === e.target.value)!;
              setId(nc.id);
              setWork({ circuit: modelOf(nc), tested: [] });
            }}
          >
            {options.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
          </select>
        </label>
        <span className="lg-note">The table is complete. Select a row in the Truth table panel: the circuit and the environment change to match.</span>
      </div>
      <Studio key={id} challenge={c} work={work} onWork={setWork} mode="demonstration" initialTab="table" />
    </>
  );
}

/** Complete: fill in intermediate and output columns. Wrong cells explain which gate gave the unexpected result. */
function Complete({ expression }: { expression: string }) {
  const p = parse(expression);
  const ast = p.ok ? p.ast : null;
  const t = ast ? tableOf(ast) : null;
  const mids = ast ? intermediates(ast) : [];
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [checked, setChecked] = useState(false);
  const built = useMemo(() => circuitFor(expression), [expression]);
  const [row, setRow] = useState<Record<string, boolean>>({});
  const mastery = useMastery();
  if (!t || !ast || !built) return null;
  const cols = [...t.columns.map((col, i) => ({ key: `m${i}`, label: col, node: mids[i] })), { key: 'out', label: `P = ${toText(ast)}`, node: ast }];
  const wrongCells: string[] = [];
  t.rows.forEach((r, i) => cols.forEach((col, j) => {
    const v = j < t.columns.length ? r.mids[j] : r.out;
    if (answers[`${i}:${col.key}`] !== v) wrongCells.push(`${i}:${col.key}`);
  }));
  const explain = (i: number, col: (typeof cols)[number]) => {
    const n = col.node;
    const r = t.rows[i].inputs;
    if (n.kind === 'not') return `NOT gives the opposite of ${toText(n.arg)}, which is ${evalAst(n.arg, r) ? 1 : 0}.`;
    if (n.kind === 'bin') {
      const l = evalAst(n.left, r) ? 1 : 0;
      const rr = evalAst(n.right, r) ? 1 : 0;
      return `${n.op.toUpperCase()} receives ${l} and ${rr}: ${n.op === 'and' ? 'both must be 1' : n.op === 'or' ? 'either can be 1' : 'see its truth table'}, so it gives ${evalAst(n, r) ? 1 : 0}.`;
    }
    return '';
  };
  return (
    <div className="lg-page">
      <h1>Complete the truth table</h1>
      <p className="lg-lead">Fill in every column, working from the inputs to the output. The circuit shows the row you select.</p>
      <div className="lg-split">
        <table className="lg-table big">
          <thead>
            <tr>
              {t.vars.map((v) => <th key={v}>{v}</th>)}
              {cols.map((c) => <th key={c.key} className={c.key === 'out' ? '' : 'mid'}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={i} onClick={() => setRow(r.inputs)} className={JSON.stringify(row) === JSON.stringify(r.inputs) ? 'current' : ''}>
                {t.vars.map((v) => <td key={v}>{r.inputs[v] ? 1 : 0}</td>)}
                {cols.map((c) => {
                  const k = `${i}:${c.key}`;
                  const a = answers[k];
                  const bad = checked && wrongCells.includes(k);
                  return (
                    <td key={c.key} className={bad ? 'wrong' : checked ? 'right' : ''} title={bad ? explain(i, c) : undefined}>
                      <div className="lg-bitpick" role="group" aria-label={`${c.label}, row ${i + 1}`}>
                        {[0, 1].map((b) => <button key={b} className={a === !!b ? 'on' : ''} aria-pressed={a === !!b} onClick={(e) => { e.stopPropagation(); setAnswers((s) => ({ ...s, [k]: !!b })); setChecked(false); }}>{b}</button>)}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <CircuitView circuit={built.circuit} values={row} onToggle={(v) => setRow((s) => ({ ...s, [v]: !s[v] }))} label={`Circuit for ${expression}`} />
      </div>
      <button className="lg-check" onClick={() => {
        setChecked(true);
        mastery.attempt({ activity: `tt.complete.${expression}`, context: 'truth-table-lab', topics: ['truth-tables'], correct: wrongCells.length === 0, hints: 0 });
      }}>Check</button>
      {checked && (
        <div className={`lg-score ${wrongCells.length ? 'fail' : 'ok'}`}>
          <strong>{t.rows.length * cols.length - wrongCells.length} / {t.rows.length * cols.length}</strong>
          <span>{wrongCells.length ? 'Red cells are wrong. Point at one to see which gate produced the value and why.' : 'Every cell is correct.'}</span>
        </div>
      )}
      {checked && wrongCells.length > 0 && (
        <ul className="lg-issues">
          {wrongCells.slice(0, 3).map((k) => {
            const [i, key] = k.split(':');
            const col = cols.find((c) => c.key === key)!;
            return <li key={k} className="warning">Row {Number(i) + 1}, {col.label}: {explain(Number(i), col)}</li>;
          })}
        </ul>
      )}
    </div>
  );
}

/** Predict: say what the output will be before the signal is released. */
function Predict({ expression }: { expression: string }) {
  const built = useMemo(() => circuitFor(expression), [expression]);
  const vars = built ? variables(built.ast).sort() : [];
  const rows = combinationsOf(vars);
  const [i, setI] = useState(() => Math.floor(Math.random() * rows.length));
  const [guess, setGuess] = useState<boolean | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const mastery = useMastery();
  if (!built) return null;
  const row = rows[i];
  const actual = evalAst(built.ast, row);
  return (
    <div className="lg-page">
      <h1>Predict the output</h1>
      <p className="lg-lead">P = {toText(built.ast)}. The inputs are set. Predict P before the signal is released.</p>
      <p className="lg-given">{vars.map((v) => `${v} = ${row[v] ? 1 : 0}`).join(', ')}</p>
      <CircuitView circuit={built.circuit} values={guess === null ? {} : row} hideOutputs={guess === null} label="Prediction circuit" />
      {guess === null ? (
        <div className="lg-row">
          <span>P will be:</span>
          {[0, 1].map((b) => (
            <button key={b} className="lg-check" onClick={() => {
              setGuess(!!b);
              setScore((s) => ({ right: s.right + (!!b === actual ? 1 : 0), total: s.total + 1 }));
              mastery.attempt({ activity: `tt.predict.${expression}`, context: 'truth-table-lab', topics: ['truth-tables'], correct: !!b === actual, hints: 0 });
            }}>{b}</button>
          ))}
        </div>
      ) : (
        <div className={`lg-score ${guess === actual ? 'ok' : 'fail'}`}>
          <strong>{guess === actual ? 'Correct' : 'Not quite'}</strong>
          <span>P = {actual ? 1 : 0}. {intermediates(built.ast).map((m) => `${toText(m)} = ${evalAst(m, row) ? 1 : 0}`).join('; ')}.</span>
          <button className="lg-btn" onClick={() => { setGuess(null); setI(Math.floor(Math.random() * rows.length)); }}>Next row</button>
        </div>
      )}
      <p className="lg-note">Score: {score.right} / {score.total}</p>
    </div>
  );
}

/** Construct: build a circuit that matches a given truth table. Marked over every row. */
function Construct() {
  const [k, setK] = useState(0);
  const challenge = useMemo(
    () => makeChallenge(`logic.tt.construct.${k}`, { tier: 'advanced', kind: 'build', given: 'table', title: `Construct from a truth table (${k + 1} of ${CONSTRUCT.length})`, env: 'bench', vars: ['A', 'B', 'C'].filter((v) => CONSTRUCT[k].includes(v)), output: 'lamp', expected: CONSTRUCT[k], brief: 'Build a circuit that produces exactly the truth table shown. Any correct circuit is accepted.', hints: ['Find the rows where Q = 1 and describe them in words.', 'Look for an input that must always be 1 (or 0) when Q = 1.'] }),
    [k],
  );
  const [work, setWork] = useArtefact<ChallengeWork>(challenge.id, () => ({ circuit: { nodes: [], wires: [] }, tested: [] }));
  return (
    <>
      <div className="lg-modebar">
        {CONSTRUCT.map((_, j) => <button key={j} className={`lg-btn${j === k ? ' on' : ''}`} onClick={() => setK(j)}>Table {j + 1}</button>)}
      </div>
      <Studio key={challenge.id} challenge={challenge} work={work} onWork={setWork} mode="guided" />
    </>
  );
}

// ---------------------------------------------------------------------------
// Expression Lab

export function ExpressionLab() {
  const [text, setText] = useState('A AND (B OR C)');
  const [other, setOther] = useState('(A AND B) OR (A AND C)');
  const [notation, setNotation] = useState<'words' | 'math'>('words');
  const [values, setValues] = useState<Record<string, boolean>>({});
  const [highlight, setHighlight] = useState<Set<string> | undefined>();
  const [outs, setOuts] = useState<Record<string, boolean>>({ '000': false, '001': false, '010': false, '011': true, '100': false, '101': true, '110': true, '111': true });
  const input = useRef<HTMLInputElement>(null);
  const p = parse(text);
  const built = useMemo(() => (p.ok ? circuitFor(text) : null), [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = parse(other);
  const same = p.ok && q.ok ? equivalent(p.ast, q.ast) : null;

  const selectPart = () => {
    if (!p.ok || !built || !input.current) return;
    const from = input.current.selectionStart ?? 0;
    const to = input.current.selectionEnd ?? from;
    // Spans from the parser are positions in what the pupil typed.
    const spans: { start: number; end: number; node: Ast }[] = [];
    const walk = (n: Ast) => {
      spans.push({ start: n.span[0], end: n.span[1], node: n });
      if (n.kind === 'not') walk(n.arg);
      if (n.kind === 'bin') {
        walk(n.left);
        walk(n.right);
      }
    };
    walk(p.ast);
    const s = spanAt(spans, from, Math.max(from, to));
    if (!s) return setHighlight(undefined);
    const set = new Set<string>();
    const collect = (n: Ast) => {
      const id = built.refs.get(n);
      if (id) set.add(id);
      if (n.kind === 'not') collect(n.arg);
      if (n.kind === 'bin') {
        collect(n.left);
        collect(n.right);
      }
    };
    // built.refs is keyed by the AST of the same text, parsed again: match by span.
    const match = [...built.refs.keys()].find((n) => n.span[0] === s.node.span[0] && n.span[1] === s.node.span[1]);
    if (match) collect(match);
    setHighlight(set);
  };

  // Truth table to circuit: sum of products (one AND term per row where Q = 1).
  const vars3 = ['A', 'B', 'C'];
  const minterms = combinationsOf(vars3).filter((r) => outs[vars3.map((v) => (r[v] ? 1 : 0)).join('')]);
  const sop = minterms.length === 0 ? '0' : minterms.length === 8 ? '1' : minterms.map((r) => `(${vars3.map((v) => (r[v] ? v : `NOT ${v}`)).join(' AND ')})`).join(' OR ');

  return (
    <LabShell title="LogicCraft" subtitle="Expression Lab" accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic">
      <div className="lg-page">
        <h1>Expression Lab</h1>
        <section className="lg-exprlab">
          <label className="lg-field big">
            Expression
            <input ref={input} value={text} onChange={(e) => setText(e.target.value)} onSelect={selectPart} onKeyUp={selectPart} onMouseUp={selectPart} spellCheck={false} aria-describedby="expr-help" />
          </label>
          <p id="expr-help" className="lg-note">Use AND, OR, NOT and brackets, or · + ¬. Select part of the expression, for example (B OR C), to highlight its gate and wires.</p>
          {!p.ok && (
            <p className="lg-note warn" role="alert">
              {p.error}
              <br />
              <code>{text}</code>
              <br />
              <code>{' '.repeat(p.at)}^</code>
            </p>
          )}
          {p.ok && (
            <>
              <div className="lg-row">
                <span className="lg-given">P = {format(p.ast, notation).text}</span>
                <div className="lg-seg" role="group" aria-label="Notation">
                  <button className={notation === 'words' ? 'on' : ''} onClick={() => setNotation('words')}>AND OR NOT</button>
                  <button className={notation === 'math' ? 'on' : ''} onClick={() => setNotation('math')}>· + ¬</button>
                </div>
              </div>
              <div className="lg-split">
                {built && <CircuitView circuit={built.circuit} values={values} onToggle={(v) => setValues((s) => ({ ...s, [v]: !s[v] }))} highlight={highlight} label={`Circuit for ${text}`} />}
                <ExprTable ast={p.ast} notation={notation} onRow={setValues} />
              </div>
            </>
          )}
        </section>
        <section>
          <h2 className="lg-h2">Are two expressions equivalent?</h2>
          <p className="lg-note">LogicCraft compares truth tables, so differently written expressions that always give the same output are accepted.</p>
          <label className="lg-field big">
            Compare with
            <input value={other} onChange={(e) => setOther(e.target.value)} spellCheck={false} />
          </label>
          {!q.ok && <p className="lg-note warn">{q.error}</p>}
          {same !== null && <p className={`lg-score ${same ? 'ok' : 'fail'}`}><strong>{same ? 'Equivalent' : 'Not equivalent'}</strong><span>{same ? 'Every row of the truth table matches.' : `They differ when ${firstDifference(p.ok ? p.ast : null, q.ok ? q.ast : null)}.`}</span></p>}
        </section>
        <section>
          <h2 className="lg-h2">Truth table to circuit</h2>
          <p className="lg-note">Choose Q for each row. LogicCraft writes an expression with one AND term for each row where Q = 1 (enrichment method), then you can simplify it.</p>
          <div className="lg-split">
            <table className="lg-table">
              <thead><tr><th>A</th><th>B</th><th>C</th><th>Q</th></tr></thead>
              <tbody>
                {combinationsOf(vars3).map((r) => {
                  const k = vars3.map((v) => (r[v] ? 1 : 0)).join('');
                  return (
                    <tr key={k}>
                      {vars3.map((v) => <td key={v}>{r[v] ? 1 : 0}</td>)}
                      <td><div className="lg-bitpick">{[0, 1].map((b) => <button key={b} className={outs[k] === !!b ? 'on' : ''} onClick={() => setOuts((s) => ({ ...s, [k]: !!b }))}>{b}</button>)}</div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div>
              <p className="lg-given small">Q = {sop}</p>
              <button className="lg-btn" onClick={() => setText(sop)}>Open in the lab above</button>
              <p className="lg-note">Then try writing a shorter expression and use "Are two expressions equivalent?" to check it.</p>
            </div>
          </div>
        </section>
        <section>
          <h2 className="lg-h2">Scenario to expression and circuit to expression</h2>
          <div className="lg-row">
            <Link className="lg-btn" to="/systemscraft/logic/challenge/29">Scenario to expression (challenge 29)</Link>
            <Link className="lg-btn" to="/systemscraft/logic/challenge/28">Expression to circuit (challenge 28)</Link>
            <Link className="lg-btn" to="/systemscraft/logic/builder">Circuit to expression (turn on Expression in the builder)</Link>
          </div>
        </section>
      </div>
    </LabShell>
  );
}

function firstDifference(a: Ast | null, b: Ast | null) {
  if (!a || !b) return '';
  const vars = [...new Set([...variables(a), ...variables(b)])].sort();
  const r = combinationsOf(vars).find((x) => evalAst(a, x) !== evalAst(b, x));
  return r ? vars.map((v) => `${v} = ${r[v] ? 1 : 0}`).join(', ') : '';
}

function ExprTable({ ast, notation, onRow }: { ast: Ast; notation: 'words' | 'math'; onRow: (r: Record<string, boolean>) => void }) {
  const t = tableOf(ast, undefined, notation);
  if (t.vars.length > 5) return <p className="lg-note">Truth tables are shown for up to five inputs.</p>;
  return (
    <div className="lg-table-wrap">
      <table className="lg-table">
        <thead><tr>{t.vars.map((v) => <th key={v}>{v}</th>)}{t.columns.map((c) => <th key={c} className="mid">{c}</th>)}<th>P</th></tr></thead>
        <tbody>
          {t.rows.map((r, i) => (
            <tr key={i} onClick={() => onRow(r.inputs)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onRow(r.inputs)}>
              {t.vars.map((v) => <td key={v}>{r.inputs[v] ? 1 : 0}</td>)}
              {r.mids.map((m, j) => <td key={j} className={`mid${m ? ' one' : ''}`}>{m ? 1 : 0}</td>)}
              <td className={r.out ? 'one' : ''}>{r.out ? 1 : 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Exam Practice

export function ExamPractice() {
  const [answers, setAnswers] = useState<Record<string, QuestionAnswer>>({});
  const [marked, setMarked] = useState<Record<string, ReturnType<typeof markQuestion>>>({});
  const mastery = useMastery();
  const total = QUESTIONS.reduce((s, q) => s + q.marks, 0);
  const got = Object.values(marked).reduce((s, m) => s + m.score, 0);
  return (
    <LabShell title="LogicCraft" subtitle="Exam Practice" accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic">
      <div className="lg-page narrow">
        <h1>Exam Practice</h1>
        <p className="lg-lead">OCR J277 2.4 Boolean logic style questions. {Object.keys(marked).length ? `Score so far: ${got} / ${total} marks.` : `${QUESTIONS.length} questions, ${total} marks.`}</p>
        <ol className="lg-exam">
          {QUESTIONS.map((q, i) => (
            <li key={q.id}>
              <ExamQuestion
                q={q}
                n={i + 1}
                answer={answers[q.id] ?? {}}
                setAnswer={(a) => setAnswers((s) => ({ ...s, [q.id]: a }))}
                result={marked[q.id]}
                mark={() => {
                  const r = markQuestion(q, answers[q.id] ?? {});
                  setMarked((s) => ({ ...s, [q.id]: r }));
                  mastery.attempt({ activity: `exam.${q.id}`, context: 'exam', topics: q.type === 'complete-table' ? ['truth-tables'] : q.type.includes('expression') || q.type === 'build-from-scenario' ? ['expressions', 'compound'] : q.type === 'diagnose-fault' ? ['debugging'] : q.type === 'identify-gate' ? ['gate-and', 'gate-or', 'gate-not'].filter((t) => t.endsWith(q.show?.gate ?? 'x')) as never : ['real-world'], correct: r.score === r.max, hints: 0 });
                }}
              />
            </li>
          ))}
        </ol>
      </div>
    </LabShell>
  );
}

function ExamQuestion({ q, n, answer, setAnswer, result, mark }: { q: LogicQuestion; n: number; answer: QuestionAnswer; setAnswer: (a: QuestionAnswer) => void; result?: ReturnType<typeof markQuestion>; mark: () => void }) {
  const vars = questionVars(q);
  const shown = q.show?.expression ? circuitFor(q.show.expression) : null;
  return (
    <article className="lg-examq">
      <header>
        <b>Question {n}</b> <span className="lg-chip">{q.subtopic}</span> <span className="lg-marks">[{q.marks} mark{q.marks > 1 ? 's' : ''}]</span>
      </header>
      {q.scenario && <p className="lg-brief">{q.scenario}</p>}
      <p>{q.prompt}</p>
      {q.show?.gate && (
        <svg viewBox="0 0 80 56" width="140" height="98" role="img" aria-label="Logic gate symbol"><GateSymbol type={q.show.gate} /></svg>
      )}
      {shown && <CircuitView circuit={{ ...shown.circuit, nodes: shown.circuit.nodes.map((x) => (x.id === 'out_Q' ? { ...x, label: 'P' } : x)) }} values={q.given ?? {}} hideOutputs height={220} label="Exam circuit" />}
      {q.options && (
        <div className="lg-options">
          {q.options.map((o, i) => (
            <button key={i} className={`lg-option${answer.choice === i ? ' on' : ''}${result ? (o.correct ? ' right' : answer.choice === i ? ' wrong' : '') : ''}`} aria-pressed={answer.choice === i} onClick={() => setAnswer({ choice: i })}>{o.text}</button>
          ))}
        </div>
      )}
      {q.type === 'predict-output' && !q.options && (
        <div className="lg-row">P = {[0, 1].map((b) => <button key={b} className={`lg-option small${answer.choice === b ? ' on' : ''}`} onClick={() => setAnswer({ choice: b })}>{b}</button>)}</div>
      )}
      {q.type === 'complete-table' && (
        <table className="lg-table">
          <thead><tr>{vars.map((v) => <th key={v}>{v}</th>)}<th>P</th></tr></thead>
          <tbody>
            {combinationsOf(vars).map((r, i) => (
              <tr key={i}>
                {vars.map((v) => <td key={v}>{r[v] ? 1 : 0}</td>)}
                <td><div className="lg-bitpick">{[0, 1].map((b) => <button key={b} className={answer.table?.[i] === !!b ? 'on' : ''} onClick={() => { const t = [...(answer.table ?? [])]; t[i] = !!b; setAnswer({ table: t }); }}>{b}</button>)}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(q.type === 'expression-from-circuit' || q.type === 'build-from-scenario') && (
        <label className="lg-field">P = <input value={answer.expression ?? ''} onChange={(e) => setAnswer({ expression: e.target.value })} spellCheck={false} /></label>
      )}
      {q.type === 'draw-from-expression' && (
        <p className="lg-note">Build it in the studio and it is marked automatically: <Link to="/systemscraft/logic/challenge/28">open the circuit task</Link>. Or type the expression your circuit implements: <input className="lg-inline" value={answer.expression ?? ''} onChange={(e) => setAnswer({ expression: e.target.value })} /></p>
      )}
      {q.type === 'explain-suitability' && <textarea className="lg-textarea" rows={4} value={answer.text ?? ''} onChange={(e) => setAnswer({ text: e.target.value })} maxLength={1500} />}
      <div className="lg-row">
        <button className="lg-btn" onClick={mark}>Mark</button>
        {result && <span className={`lg-chip ${result.score === result.max ? 'ok' : 'warn'}`}>{result.score} / {result.max}{result.provisional ? ' (provisional)' : ''}</span>}
        {result && <span className="lg-note">{result.feedback}</span>}
      </div>
      {result && (
        <details className="lg-model">
          <summary>Mark scheme and model answer</summary>
          <ul>{q.criteria.map((c) => <li key={c}>{c}</li>)}</ul>
          <p><b>Model answer:</b> {q.model}</p>
        </details>
      )}
    </article>
  );
}

export { lettersOf };
