import { useEffect, useMemo, useState } from 'react';
import { Link, Route, Routes, useParams } from 'react-router-dom';
import { CheckCircle2, Circle, Cpu, Play } from 'lucide-react';
import { LabShell } from '../shell';
import { CheckPanel } from '../core/CheckPanel';
import { useArtefact, useProgress } from '../core/store';
import type { FeedbackPolicy, MarkResult, Mode } from '../core/activity';
import { LogicEditor } from './Editor';
import { Scene } from './Scene';
import { SCENARIOS, scenarioById, type LogicArtefact, type LogicScenario } from './scenarios';
import {
  circuitInputs,
  combinations,
  comboKey,
  COMPONENTS,
  evaluate,
  expression,
  outputsOf,
  truthTable,
  type Circuit,
} from './model';

const ACCENT = '#7c3aed';

/** A scenario activity. Used standalone, in missions and in assignments. */
export function LogicActivity({
  scenario,
  artefact,
  onChange,
  mode,
  feedback,
  onCheck,
}: {
  scenario: LogicScenario;
  artefact: LogicArtefact;
  onChange: (a: LogicArtefact) => void;
  mode: Mode;
  feedback: FeedbackPolicy;
  onCheck?: (r: MarkResult) => void;
}) {
  const vars = scenario.variables.map((v) => v.id);
  const [env, setEnv] = useState<Record<string, boolean>>(() => Object.fromEntries(vars.map((v) => [v, false])));
  const target = outputsOf(artefact.circuit).find((n) => n.type === scenario.output.type);
  const result = useMemo(() => evaluate(artefact.circuit, env), [artefact.circuit, env]);
  const on = target ? !!result.out[target.id] : false;

  // Every combination the circuit has actually been run under counts as tested.
  useEffect(() => {
    if (!target) return;
    const k = comboKey(vars, env);
    if (!artefact.tested.includes(k)) onChange({ ...artefact, tested: [...artefact.tested, k] });
  }, [env, target?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setVar = (id: string, v: boolean) => setEnv((e) => ({ ...e, [id]: v }));
  const rows = combinations(vars);

  return (
    <div className="lc-layout">
      <div className="lc-main">
        <Scene scenario={scenario} env={env} on={on} setVar={setVar} />
        <LogicEditor
          circuit={artefact.circuit}
          onChange={(circuit) => onChange({ ...artefact, circuit })}
          palette={scenario.palette}
          env={env}
          onToggle={(v) => setVar(v, !env[v])}
          label={`${scenario.activity.title} circuit`}
        />
      </div>
      <CheckPanel
        def={scenario.activity}
        mode={mode}
        feedback={feedback}
        check={() => {
          const r = scenario.activity.mark(artefact);
          onCheck?.(r);
          return r;
        }}
      >
        <section>
          <h3>Test every combination</h3>
          <table className="lab-table">
            <thead>
              <tr>
                {scenario.variables.map((v) => (
                  <th key={v.id} scope="col">{v.label}</th>
                ))}
                <th scope="col">{scenario.output.label}</th>
                {mode === 'demonstration' && <th scope="col">Expected</th>}
                <th scope="col">
                  <span className="sr-only">Test</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const k = comboKey(vars, row);
                const out = target ? !!evaluate(artefact.circuit, row).out[target.id] : false;
                const current = k === comboKey(vars, env);
                return (
                  <tr key={k} className={current ? 'current' : ''}>
                    {vars.map((v) => (
                      <td key={v}>{row[v] ? 1 : 0}</td>
                    ))}
                    <td className={out ? 'one' : ''}>{target && artefact.tested.includes(k) ? (out ? 1 : 0) : '?'}</td>
                    {mode === 'demonstration' && <td>{scenario.expected(row) ? 1 : 0}</td>}
                    <td>
                      <button className="lab-btn ghost xs" aria-label={`Test row ${k}`} onClick={() => setEnv(row)}>
                        {artefact.tested.includes(k) ? <CheckCircle2 size={14} /> : <Play size={14} />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {mode === 'demonstration' && <p className="lab-note">Model answer: {scenario.model}</p>}
        </section>
      </CheckPanel>
    </div>
  );
}

function ScenarioPage() {
  const { id = '' } = useParams();
  const s = scenarioById(id);
  const [mode, setMode] = useState<Mode>('guided');
  const [artefact, setArtefact] = useArtefact<LogicArtefact>(`logic.${id}`, s?.activity.initial ?? (() => ({ circuit: { nodes: [], wires: [] }, tested: [] })));
  const { record } = useProgress();
  if (!s) return <p className="lab-pad">Scenario not found. <Link to="/systemscraft/logic">Back to LogicCraft</Link></p>;
  return (
    <LabShell title="LogicCraft" subtitle={s.activity.title} accent={ACCENT} back="/systemscraft/logic">
      <div className="lab-modebar">
        <label>
          View as{' '}
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="guided">Pupil: guided practice</option>
            <option value="independent">Pupil: independent practice</option>
            <option value="demonstration">Teacher: demonstration (shows the answer)</option>
          </select>
        </label>
      </div>
      <LogicActivity
        scenario={s}
        artefact={artefact}
        onChange={setArtefact}
        mode={mode}
        feedback={mode === 'independent' ? 'criteria' : 'full'}
        onCheck={(r) => record(s.activity.id, r)}
      />
    </LabShell>
  );
}

const SANDBOX_PALETTE = ['switch', 'ldr', 'pir', 'thermo', 'and', 'or', 'not', 'xor', 'lamp', 'buzzer', 'motor'].map((type) => ({ type }));

function Sandbox() {
  const [circuit, setCircuit] = useArtefact<Circuit>('logic.sandbox', () => ({ nodes: [], wires: [] }));
  const vars = circuitInputs(circuit);
  const outs = outputsOf(circuit);
  const names = Object.fromEntries(vars.map((v, i) => [v.id, String.fromCharCode(65 + i)]));
  const table = vars.length <= 4 ? truthTable(circuit, vars.map((v) => v.id)) : [];
  return (
    <LabShell title="LogicCraft" subtitle="Free build" accent={ACCENT} back="/systemscraft/logic">
      <div className="lc-layout">
        <div className="lc-main">
          <LogicEditor circuit={circuit} onChange={setCircuit} palette={SANDBOX_PALETTE} />
        </div>
        <aside className="lab-panel" aria-label="Truth table">
          <div className="lab-panel-head">
            <h2>Truth table</h2>
            <p>Updates as you build. Inputs are lettered in the order you added them.</p>
          </div>
          {vars.length === 0 || outs.length === 0 ? (
            <p className="lab-note">Add at least one input and one output.</p>
          ) : vars.length > 4 ? (
            <p className="lab-note">Truth tables are shown for up to four inputs.</p>
          ) : (
            <table className="lab-table">
              <thead>
                <tr>
                  {vars.map((v) => (
                    <th key={v.id} scope="col" title={v.label}>{names[v.id]}</th>
                  ))}
                  {outs.map((o) => (
                    <th key={o.id} scope="col">{o.label ?? COMPONENTS[o.type].label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.map((r, i) => (
                  <tr key={i}>
                    {vars.map((v) => (
                      <td key={v.id}>{r.inputs[v.id] ? 1 : 0}</td>
                    ))}
                    {r.outputs.map((o, j) => (
                      <td key={j} className={o ? 'one' : ''}>{o ? 1 : 0}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {outs.length > 0 && vars.length > 0 && (
            <section>
              <h3>Boolean expression</h3>
              {outs.map((o) => (
                <p key={o.id} className="lab-mono">
                  {o.label ?? COMPONENTS[o.type].label} = {expression(circuit, o.id, names)}
                </p>
              ))}
              <p className="lab-note">
                {vars.map((v) => `${names[v.id]} = ${v.label}`).join(' · ')}
              </p>
            </section>
          )}
        </aside>
      </div>
    </LabShell>
  );
}

function Hub() {
  const { progress } = useProgress();
  return (
    <LabShell title="LogicCraft" subtitle="SystemsCraft · Boolean logic" accent={ACCENT} back="/labs">
      <div className="lab-hub">
        <header>
          <h1>LogicCraft</h1>
          <p>Build logic circuits, toggle the inputs and watch the signals travel. Every wire carrying a 1 lights up.</p>
        </header>
        <Link to="/systemscraft/logic/sandbox" className="lab-card feature">
          <Cpu size={28} />
          <div>
            <h2>Free build</h2>
            <p>An open editor with switches, sensors, AND, OR and NOT gates, outputs and a live truth table.</p>
          </div>
        </Link>
        <h2>Scenario challenges</h2>
        <div className="lab-grid">
          {SCENARIOS.map((s) => {
            const p = progress[s.activity.id];
            return (
              <Link key={s.id} to={`/systemscraft/logic/${s.id}`} className="lab-card">
                <h3>
                  {p?.passed ? <CheckCircle2 size={16} className="ok" /> : <Circle size={16} />} {s.activity.title}
                </h3>
                <p>{s.activity.summary}</p>
                <small>
                  {s.variables.length} inputs · {s.activity.estimatedMinutes} min
                  {p ? ` · best ${p.best}/${p.max}` : ''}
                </small>
              </Link>
            );
          })}
        </div>
      </div>
    </LabShell>
  );
}

export default function LogicCraftApp() {
  return (
    <Routes>
      <Route index element={<Hub />} />
      <Route path="sandbox" element={<Sandbox />} />
      <Route path=":id" element={<ScenarioPage />} />
    </Routes>
  );
}
