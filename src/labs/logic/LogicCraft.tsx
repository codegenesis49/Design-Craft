import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { CheckCircle2, Play } from 'lucide-react';
import { LabShell } from '../shell';
import { useLearning } from '../../learning/session';
import { ChallengeSourceContext, useChallengeCatalogue } from './remote';
import { CheckPanel } from '../core/CheckPanel';
import { useArtefact, useProgress } from '../core/store';
import type { FeedbackPolicy, MarkResult, Mode } from '../core/activity';
import { LogicEditor } from './Editor';
import { Scene } from './Scene';
import { Hub, ChallengeList, ChallengePage, Builder, Projects, ProgressPage, LOGIC_NAV } from './ui/pages';
import { Learn, TruthTableLab, ExpressionLab, ExamPractice } from './ui/Labs';
import { Arcade, ArcadeGame } from './ui/Arcade';
import { scenarioById, type LogicArtefact, type LogicScenario } from './scenarios';
import {
  combinations,
  comboKey,
  evaluate,
  outputsOf,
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
          <table className="lx-table">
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
                      <button className="lx-btn ghost xs" aria-label={`Test row ${k}`} onClick={() => setEnv(row)}>
                        {artefact.tested.includes(k) ? <CheckCircle2 size={14} /> : <Play size={14} />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {mode === 'demonstration' && <p className="lx-note">Model answer: {scenario.model}</p>}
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
  if (!s) return <p className="lx-pad">Scenario not found. <Link to="/systemscraft/logic">Back to LogicCraft</Link></p>;
  return (
    <LabShell title="LogicCraft" subtitle={s.activity.title} accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic">
      <div className="lx-modebar">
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

export default function LogicCraftApp() {
  const { client } = useLearning();
  const source = useChallengeCatalogue(client);
  return (
    <ChallengeSourceContext.Provider value={source}>
    <Routes>
      <Route index element={<Hub />} />
      <Route path="learn" element={<Learn />} />
      <Route path="builder" element={<Builder />} />
      <Route path="sandbox" element={<Navigate to="/systemscraft/logic/builder" replace />} />
      <Route path="challenges" element={<ChallengeList />} />
      <Route path="challenge/:n" element={<ChallengePage />} />
      <Route path="truth-tables" element={<TruthTableLab />} />
      <Route path="expressions" element={<ExpressionLab />} />
      <Route path="arcade" element={<Arcade />} />
      <Route path="arcade/:game" element={<ArcadeGame />} />
      <Route path="exam" element={<ExamPractice />} />
      <Route path="projects" element={<Projects />} />
      <Route path="projects/:id" element={<Builder />} />
      <Route path="progress" element={<ProgressPage />} />
      <Route path=":id" element={<ScenarioPage />} />
    </Routes>
    </ChallengeSourceContext.Provider>
  );
}
