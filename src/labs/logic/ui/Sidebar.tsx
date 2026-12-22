// Right-hand sidebar of the studio: challenge requirements, selected
// component properties, live values, Boolean expression, truth table, test
// results (diagnostic table) and progressive hints.
import { useMemo, useState } from 'react';
import { CheckCircle2, CircleDashed, Lightbulb, RotateCcw, RotateCw, Trash2, XCircle } from 'lucide-react';
import type { ActivityDefinition, Mode } from '../../core/activity';
import type { GraphNode } from '../../core/sim';
import { objectiveLabel } from '../../core/curriculum';
import { sensorByType, actuatorByType } from '../../core/devices';
import { COMPONENTS, ENRICHMENT, varOf, type Circuit } from '../model';
import { circuitTable, inputVars, type Issue } from '../analyse';
import { ENVIRONMENTS, type EnvId } from '../environments';
import { expectedAst, expectedText, outputDef, rowKey, varDefs, type Challenge, type ChallengeResult } from '../challenges';
import { evalAst } from '../expr';
import type { Snapshot } from '../propagation';
import type { Selection } from './Canvas';
import type { World } from '../worlds/store';
import { ExpressionStrip } from './Studio';
import { GateSymbol } from './assets';

export type Tab = 'challenge' | 'properties' | 'values' | 'expression' | 'table' | 'tests' | 'hints';

/** The content of one drawer tab (the drawer and its tabs belong to the studio). */
export function Sidebar(p: {
  tab: Tab;
  setTab: (t: Tab) => void;
  challenge: Challenge | null;
  def: ActivityDefinition<any> | null;
  mode: Mode;
  circuit: Circuit;
  selected: Selection;
  updateNode: (id: string, patch: Partial<GraphNode>) => void;
  rotate: (deg: number) => void;
  removeSelected: () => void;
  display: Snapshot;
  world: World;
  letters: Record<string, string>;
  envId: EnvId;
  applyRow: (row: Record<string, boolean>) => void;
  issues: Issue[];
  result: ChallengeResult | null;
  fullResult: ChallengeResult | null;
  check: () => void;
  hintsUsed: number;
  useHint: () => void;
  tested: string[];
  onHighlight: (s: Set<string> | undefined) => void;
  outputs: Record<string, boolean | undefined>;
}) {
  return (
    <div className="lg-tabpanel" role="tabpanel">
      {p.tab === 'challenge' && p.challenge && <ChallengeTab {...p} challenge={p.challenge} />}
      {p.tab === 'properties' && <Properties {...p} />}
      {p.tab === 'values' && <Values {...p} />}
      {p.tab === 'expression' && (
        <section>
          <h3>Boolean expression</h3>
          <p className="lg-note">Point at part of the expression to highlight its gates and wires.</p>
          <ExpressionStrip circuit={p.circuit} letters={p.letters} challenge={p.challenge} onHighlight={p.onHighlight} />
          <h4>Mathematical notation (optional)</h4>
          <ExpressionStrip circuit={p.circuit} letters={p.letters} challenge={p.challenge} onHighlight={p.onHighlight} notation="math" />
          <p className="lg-note">A · B means A AND B, A + B means A OR B and ¬A means NOT A.</p>
        </section>
      )}
      {p.tab === 'table' && <TableTab {...p} />}
      {p.tab === 'tests' && p.challenge && <TestsTab {...p} challenge={p.challenge} />}
      {p.tab === 'hints' && p.challenge && <HintsTab {...p} challenge={p.challenge} />}
    </div>
  );
}

/** Full challenge information, shown under the instruction bar when "Details" is open. */
export function ChallengeDetails({
  challenge: c,
  def,
  mode,
  setMode,
  result,
  tested,
  teacher,
}: {
  challenge: Challenge;
  def: ActivityDefinition<any> | null;
  mode: Mode;
  setMode?: (m: Mode) => void;
  result: ChallengeResult | null;
  tested: string[];
  teacher: boolean;
  next: { to: string; title: string } | null;
}) {
  const vars = varDefs(c);
  const out = outputDef(c);
  const guided = mode === 'guided' || mode === 'demonstration';
  return (
    <div className="lg-details">
      <div>
        <span className="lg-kicker">
          Challenge {c.n} · {c.tier === 'mastery' ? 'advanced' : c.tier} · about {c.minutes} min
        </span>
        <p className="lg-brief">{c.brief}</p>
        <h4>What each input means</h4>
        <ul className="lg-meanings">
          {vars.map((v, i) => (
            <li key={v.id}>
              <b>{String.fromCharCode(65 + i)}</b> = 1 when {v.on}. {guided && <span>({v.label})</span>}
            </li>
          ))}
          <li className="out">
            <b>Q</b> = the {out.label.toLowerCase()} ({out.on} on 1)
          </li>
        </ul>
        {c.given === 'expression' && <p className="lg-given">Q = {expectedText(c)}</p>}
        {c.given === 'table' && <GivenTable c={c} />}
        {mode === 'demonstration' && c.given === undefined && <p className="lg-given teacher">Model answer (teacher view): Q = {expectedText(c)}</p>}
      </div>
      <div>
        {setMode && (
          <label className="lg-field">
            How you are working
            <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              <option value="guided">Guided: helpful parts, explanations and hints</option>
              <option value="independent">Independent: wider choice of parts, feedback on request</option>
              <option value="exam">Exam conditions: score only, no hints</option>
              {teacher && <option value="demonstration">Teacher demonstration</option>}
            </select>
          </label>
        )}
        {def && (
          <>
            <h4>
              Success criteria <small>{def.criteria.reduce((s, x) => s + x.marks, 0)} marks</small>
            </h4>
            <ul className="lg-criteria">
              {def.criteria.map((cr) => {
                const r = result?.criteria.find((x) => x.id === cr.id);
                return (
                  <li key={cr.id} className={r ? (r.met ? 'ok' : 'fail') : ''}>
                    {r ? r.met ? <CheckCircle2 size={16} /> : <XCircle size={16} /> : <CircleDashed size={16} />}
                    <span>
                      {cr.label} <small>{cr.marks}</small>
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="lg-muted">
              Tested {tested.filter((k) => k.length === c.vars.length).length} of {1 << c.vars.length} combinations. Specification: {[...new Set(def.objectives.map(objectiveLabel))].join(' · ')}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function ChallengeTab(p: Parameters<typeof Sidebar>[0] & { challenge: Challenge }) {
  const c = p.challenge;
  const vars = varDefs(c);
  const out = outputDef(c);
  return (
    <section>
      <span className="lg-kicker">
        Challenge {c.n} · {c.tier} · {c.minutes} min
      </span>
      <h2 className="lg-h2">{c.title}</h2>
      <p className="lg-brief">{c.brief}</p>
      <h3>What each input means</h3>
      <ul className="lg-meanings">
        {vars.map((v, i) => (
          <li key={v.id}>
            <b>{String.fromCharCode(65 + i)}</b> = 1 when {v.on}. <span>({v.label})</span>
          </li>
        ))}
        <li className="out">
          <b>Q</b> = the {out.label.toLowerCase()} ({out.on} on 1)
        </li>
      </ul>
      {c.given === 'expression' && <p className="lg-given">Q = {expectedText(c)}</p>}
      {c.given === 'table' && <GivenTable c={c} />}
      {p.mode === 'demonstration' && c.given === undefined && <p className="lg-given teacher">Model answer (teacher view): Q = {expectedText(c)}</p>}
      {p.def && (
        <>
          <h3>
            Success criteria <small>{p.def.criteria.reduce((s, x) => s + x.marks, 0)} marks</small>
          </h3>
          <ul className="lg-criteria">
            {p.def.criteria.map((cr) => {
              const r = p.result?.criteria.find((x) => x.id === cr.id);
              return (
                <li key={cr.id} className={r ? (r.met ? 'ok' : 'fail') : ''}>
                  {r ? r.met ? <CheckCircle2 size={16} /> : <XCircle size={16} /> : <CircleDashed size={16} />}
                  <span>
                    {cr.label} <small>{cr.marks}</small>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="lg-note">Specification: {[...new Set(p.def.objectives.map(objectiveLabel))].join(' · ')}</p>
        </>
      )}
      {(c.kind === 'build' || c.kind === 'debug' || c.kind === 'optimise') && (
        <button className="lg-check" onClick={p.check}>
          Check my circuit
        </button>
      )}
      {(c.kind === 'build' || c.kind === 'debug' || c.kind === 'optimise') && (
        <p className="lg-note">
          Tested {p.tested.filter((k) => k.length === c.vars.length).length} of {1 << c.vars.length} combinations in the simulation.
        </p>
      )}
    </section>
  );
}

function GivenTable({ c }: { c: Challenge }) {
  const rows = [...Array(1 << c.vars.length).keys()].map((i) => Object.fromEntries(c.vars.map((v, j) => [v, !!(i & (1 << (c.vars.length - 1 - j)))])));
  return (
    <table className="lg-table given">
      <thead>
        <tr>
          {c.vars.map((_, i) => <th key={i}>{String.fromCharCode(65 + i)}</th>)}
          <th>Q</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {c.vars.map((v) => <td key={v}>{r[v] ? 1 : 0}</td>)}
            <td className={evalAst(expectedAst(c), r) ? 'one' : ''}>{evalAst(expectedAst(c), r) ? 1 : 0}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Properties(p: Parameters<typeof Sidebar>[0]) {
  const sel = p.selected;
  if (!sel)
    return (
      <section>
        <h3>Circuit</h3>
        <p className="lg-note">
          {p.circuit.nodes.length} components, {p.circuit.wires.length} wires. Select a component or a wire to inspect it.
        </p>
        <Problems issues={p.issues} />
      </section>
    );
  if (sel.kind === 'wire') {
    const w = p.circuit.wires.find((x) => x.id === sel.id);
    if (!w) return null;
    const a = p.circuit.nodes.find((n) => n.id === w.from.node);
    const b = p.circuit.nodes.find((n) => n.id === w.to.node);
    const v = !!p.display.wires[w.id];
    return (
      <section>
        <h3>Wire probe</h3>
        <p className={`lg-probe ${v ? 'one' : 'zero'}`}>
          Carries <b>{v ? 1 : 0}</b>
        </p>
        <p>
          From <b>{a?.label ?? (a && COMPONENTS[a.type]?.label)}</b> to <b>{b?.label ?? (b && COMPONENTS[b.type]?.label)}</b> (input {w.to.port.toUpperCase()}).
        </p>
        <button className="lg-btn danger" onClick={p.removeSelected}>
          <Trash2 size={14} /> Delete wire
        </button>
      </section>
    );
  }
  const n = p.circuit.nodes.find((x) => x.id === sel.id);
  if (!n) return null;
  const t = COMPONENTS[n.type];
  const sensor = sensorByType.get(n.type);
  const act = actuatorByType.get(n.type);
  const envVar = ENVIRONMENTS[p.envId].vars.find((v) => v.id === varOf(n));
  const letter = p.letters[varOf(n)];
  const out = !!p.display.ports[`${n.id}.out`];
  return (
    <section>
      <h3>{t.label}</h3>
      <label className="lg-field">
        Name
        <input value={n.label ?? ''} placeholder={t.label} maxLength={40} onChange={(e) => p.updateNode(n.id, { label: e.target.value || undefined })} />
      </label>
      <p className="lg-note">{t.description}</p>
      {t.inputs.length === 0 && (
        <p className="lg-meaning">
          {letter && <b>{letter}</b>} = 1 when {envVar ? envVar.on : (sensor?.meaning ?? '').replace(/^1 when /, '')}. Now: <b>{out ? 1 : 0}</b>
          {envVar && sensor?.reading && <span> (reading {String(p.world.values[envVar.id])} {sensor.reading.unit})</span>}
        </p>
      )}
      {sensor?.reading && (
        <fieldset className="lg-fieldset">
          <legend>Sensor setting</legend>
          <label className="lg-field">
            Gives 1 when the reading is
            <select value={String(n.props?.above ?? sensor.reading.above)} onChange={(e) => p.updateNode(n.id, { props: { above: e.target.value === 'true' } })}>
              <option value="true">above</option>
              <option value="false">below</option>
            </select>
          </label>
          <label className="lg-field">
            Set value ({sensor.reading.unit})
            <input
              type="number"
              min={sensor.reading.min}
              max={sensor.reading.max}
              value={Number(n.props?.threshold ?? sensor.reading.threshold)}
              onChange={(e) => p.updateNode(n.id, { props: { threshold: Math.max(sensor.reading!.min, Math.min(sensor.reading!.max, Number(e.target.value))) } })}
            />
          </label>
        </fieldset>
      )}
      {act && <p className="lg-meaning">On 1 it is {act.on}; on 0 it is {act.off}. Now: <b>{p.display.inputs[`${n.id}.in`] ? act.on : act.off}</b></p>}
      {t.kind === 'gate' && <GateBehaviour type={n.type} />}
      <div className="lg-row">
        <button className="lg-btn" onClick={() => p.rotate(-90)} aria-label="Rotate left"><RotateCcw size={14} /></button>
        <button className="lg-btn" onClick={() => p.rotate(90)} aria-label="Rotate right"><RotateCw size={14} /></button>
        <button className="lg-btn danger" onClick={p.removeSelected}><Trash2 size={14} /> Delete</button>
      </div>
    </section>
  );
}

export function GateBehaviour({ type }: { type: string }) {
  const t = COMPONENTS[type];
  const rows = t.inputs.length === 1 ? [[0], [1]] : [[0, 0], [0, 1], [1, 0], [1, 1]];
  return (
    <div className="lg-gatebox">
      <svg viewBox="0 0 80 56" width="96" height="68" aria-hidden="true">
        <GateSymbol type={type} />
      </svg>
      <table className="lg-table mini">
        <thead>
          <tr>
            {t.inputs.map((x) => <th key={x}>{x.toUpperCase()}</th>)}
            <th>Out</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const o = !!t.evaluate({ a: !!r[0], b: !!r[1] }, { props: {}, env: {} }).out;
            return (
              <tr key={r.join('')}>
                {r.map((v, i) => <td key={i}>{v}</td>)}
                <td className={o ? 'one' : ''}>{o ? 1 : 0}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {ENRICHMENT.has(type) && <p className="lg-note">Enrichment: not required for OCR J277.</p>}
    </div>
  );
}

function Problems({ issues }: { issues: Issue[] }) {
  if (!issues.length) return <p className="lg-ok">No wiring problems found.</p>;
  return (
    <ul className="lg-issues">
      {issues.map((i, k) => (
        <li key={k} className={i.level}>
          {i.message}
        </li>
      ))}
    </ul>
  );
}

function Values(p: Parameters<typeof Sidebar>[0]) {
  const inputs = p.circuit.nodes.filter((n) => COMPONENTS[n.type]?.inputs.length === 0);
  const outs = p.circuit.nodes.filter((n) => COMPONENTS[n.type]?.kind === 'output');
  const env = ENVIRONMENTS[p.envId];
  return (
    <section>
      <h3>Inputs</h3>
      {!inputs.length && <p className="lg-note">No inputs placed yet.</p>}
      <ul className="lg-values">
        {inputs.map((n) => {
          const v = varOf(n);
          const ev = env.vars.find((x) => x.id === v);
          const on = !!p.display.ports[`${n.id}.out`];
          return (
            <li key={n.id} className={on ? 'one' : ''}>
              <span className="lg-bit">{on ? 1 : 0}</span>
              <span>
                <b>{p.letters[v] ? `${p.letters[v]} · ` : ''}{n.label ?? COMPONENTS[n.type].label}</b>
                <small>1 when {ev ? ev.on : (sensorByType.get(n.type)?.meaning ?? '').replace(/^1 when /, '')}</small>
              </span>
            </li>
          );
        })}
      </ul>
      <h3>Outputs</h3>
      <ul className="lg-values">
        {outs.map((n) => {
          const on = !!p.display.inputs[`${n.id}.in`];
          const a = actuatorByType.get(n.type);
          return (
            <li key={n.id} className={on ? 'one' : ''}>
              <span className="lg-bit">{on ? 1 : 0}</span>
              <span>
                <b>{n.label ?? COMPONENTS[n.type].label}</b>
                <small>{on ? a?.on : a?.off}</small>
              </span>
            </li>
          );
        })}
      </ul>
      <Problems issues={p.issues} />
    </section>
  );
}

function TableTab(p: Parameters<typeof Sidebar>[0]) {
  const c = p.challenge;
  const vars = c ? c.vars : inputVars(p.circuit);
  const [showMids, setShowMids] = useState(true);
  const table = useMemo(() => (vars.length && vars.length <= 5 ? circuitTable(p.circuit, vars) : null), [p.circuit, vars.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!vars.length) return <p className="lg-note">Add inputs and an output to generate the truth table.</p>;
  if (!table) return <p className="lg-note">Truth tables are shown for up to five inputs.</p>;
  const current = rowKey(vars, Object.fromEntries(vars.map((v) => [v, !!p.world.conditions[v] || !!p.circuit.nodes.find((n) => n.id === v)?.props?.on])));
  const outIdx = c ? table.outputs.findIndex((o) => o.type === outputDef(c).type) : -1;
  const showExpected = !!c && (p.mode === 'guided' || p.mode === 'demonstration');
  return (
    <section>
      <h3>Truth table</h3>
      <p className="lg-note">Generated from your circuit. Select a row to set the inputs in the circuit and the environment.</p>
      <label className="lg-check-row">
        <input type="checkbox" checked={showMids} onChange={(e) => setShowMids(e.target.checked)} /> Show intermediate gate columns
      </label>
      <div className="lg-table-wrap">
        <table className="lg-table">
          <thead>
            <tr>
              {vars.map((v) => (
                <th key={v} title={v}>{p.letters[v] ?? v}</th>
              ))}
              {showMids && table.gates.map((g, i) => <th key={g.node} className="mid" onMouseEnter={() => p.onHighlight(new Set([g.node]))} onMouseLeave={() => p.onHighlight(undefined)}>{g.label.replace(' gate', '')}{table.gates.length > 1 ? ` ${i + 1}` : ''}</th>)}
              {table.outputs.map((o) => <th key={o.id}>{o.label ?? COMPONENTS[o.type].label}</th>)}
              {showExpected && <th>Expected</th>}
              {c && <th><span className="sr-only">Tested</span></th>}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r) => {
              const k = rowKey(vars, r.inputs);
              const exp = c ? evalAst(expectedAst(c), r.inputs) : undefined;
              const wrong = showExpected && outIdx >= 0 && r.outputs[outIdx] !== exp;
              return (
                <tr key={k} className={`${k === current ? 'current' : ''}${wrong ? ' wrong' : ''}`} onClick={() => p.applyRow(r.inputs)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && p.applyRow(r.inputs)} aria-label={`Row ${k}`}>
                  {vars.map((v) => <td key={v}>{r.inputs[v] ? 1 : 0}</td>)}
                  {showMids && r.gates.map((g, i) => <td key={i} className={`mid${g ? ' one' : ''}`}>{g ? 1 : 0}</td>)}
                  {r.outputs.map((o, i) => <td key={i} className={o ? 'one' : ''}>{o ? 1 : 0}</td>)}
                  {showExpected && <td>{exp ? 1 : 0}</td>}
                  {c && <td>{p.tested.includes(k) ? <CheckCircle2 size={14} className="ok" aria-label="tested" /> : ''}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {showExpected && table.rows.some((r) => outIdx >= 0 && r.outputs[outIdx] !== evalAst(expectedAst(c!), r.inputs)) && (
        <p className="lg-note warn">Highlighted rows do not match the requirement. Select one and follow the lit wires to find the gate that produces the unexpected value.</p>
      )}
    </section>
  );
}

function TestsTab(p: Parameters<typeof Sidebar>[0] & { challenge: Challenge }) {
  const c = p.challenge;
  const r = p.result;
  if (!r)
    return (
      <section>
        <h3>Automatic tests</h3>
        <p className="lg-note">Your circuit is tested against every combination of its inputs, not by looking for particular gates. Any correct design passes.</p>
        {(c.kind === 'build' || c.kind === 'debug' || c.kind === 'optimise') && <button className="lg-check" onClick={p.check}>Check my circuit</button>}
      </section>
    );
  const full = r.score === r.max;
  const rows = p.fullResult?.rows ?? [];
  const showRows = p.mode !== 'exam' && rows.length > 0 && r.criteria.length > 0;
  return (
    <section>
      <div className={`lg-score ${full ? 'ok' : 'fail'}`}>
        <strong>
          {r.score} / {r.max}
        </strong>
        <span>{full ? 'Every test passed.' : p.fullResult?.summary}</span>
      </div>
      {full && <div className="lg-celebrate" aria-hidden="true">{[...Array(12).keys()].map((i) => <i key={i} style={{ ['--i' as string]: i }} />)}</div>}
      <ul className="lg-criteria">
        {r.criteria.map((cr) => (
          <li key={cr.id} className={cr.met ? 'ok' : 'fail'}>
            {cr.met ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
            <span>
              <b>{cr.label}</b> <small>{cr.awarded}/{cr.marks}</small>
              <br />
              {cr.feedback}
              {cr.hint && <em className="lg-hint">Hint: {cr.hint}</em>}
            </span>
          </li>
        ))}
      </ul>
      {showRows && (
        <>
          <h3>Diagnostic table</h3>
          <div className="lg-table-wrap">
            <table className="lg-table diag">
              <thead>
                <tr>
                  {c.vars.map((v, i) => <th key={v}>Input {String.fromCharCode(65 + i)}</th>)}
                  <th>Expected</th>
                  <th>Actual</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key} className={row.correct ? '' : 'wrong'} onClick={() => p.applyRow(row.inputs)} tabIndex={0}>
                    {c.vars.map((v) => <td key={v}>{row.inputs[v] ? 1 : 0}</td>)}
                    <td>{row.expected ? 1 : 0}</td>
                    <td>{row.actual === null ? '–' : row.actual ? 1 : 0}</td>
                    <td>{row.correct ? 'Correct' : 'Incorrect'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <button className="lg-check" onClick={p.check}>Check again</button>
    </section>
  );
}

function HintsTab(p: Parameters<typeof Sidebar>[0] & { challenge: Challenge }) {
  const c = p.challenge;
  if (p.mode === 'exam') return <p className="lg-note">Hints are not available in exam conditions.</p>;
  const shown = c.hints.slice(0, p.hintsUsed);
  return (
    <section>
      <h3>Hints</h3>
      <p className="lg-note">Each hint gives a little more detail. Using hints lowers the stars and XP for this challenge, but never stops you finishing it.</p>
      <ol className="lg-hints">
        {shown.map((h, i) => (
          <li key={i}>
            <Lightbulb size={14} /> {h}
          </li>
        ))}
      </ol>
      {p.hintsUsed < c.hints.length ? (
        <button className="lg-btn" onClick={p.useHint}>
          Show hint {p.hintsUsed + 1} of {c.hints.length}
        </button>
      ) : (
        <p className="lg-note">That is every hint. Use the truth table and the wire probe to find the rest.</p>
      )}
    </section>
  );
}
