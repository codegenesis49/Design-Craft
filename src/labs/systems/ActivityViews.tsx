// Renderers for SystemsCraft activities. Each takes the shared RenderProps
// (artefact, onChange, mode, feedback, onCheck) so the same view works in
// the Challenges page and inside a Teaching Studio assignment.
import { Link } from 'react-router-dom';
import { CheckPanel } from '../core/CheckPanel';
import type { ActivityDefinition, FeedbackPolicy, MarkResult, Mode } from '../core/activity';
import {
  BUILD_OFFICE,
  BUILD_VIDEO,
  EMBEDDED_CLASSIFY,
  FDE_PREDICT,
  MEMORY_QUIZ,
  OS_QUIZ,
  PERFORMANCE,
  PROGRAM_SUM,
  PROGRAM_TRIPLE,
  STORAGE,
  STORAGE_SET,
  TROUBLESHOOT,
  TROUBLE_SET,
  UTILITY_QUIZ,
  type BuildArtefact,
  type CpuProgramArtefact,
  type PredictArtefact,
  type QuizArtefact,
  type QuizItem,
  type StorageArtefact,
  type TroubleArtefact,
  type UpgradeArtefact,
} from './activities';
import { BuilderWorkspace } from './Builder';
import { CpuWorkspace } from './CpuLab';
import { PROGRAMS } from './cpu';
import { CHARACTERISTICS, DEVICES } from './storage';
import { UPGRADES, WORKLOADS, BASE_CPU } from './performance';
import { FaultCase } from './Troubleshoot';
import { GADGETS } from './embedded';

export type ViewProps<A> = {
  artefact: A;
  onChange: (a: A) => void;
  mode: Mode;
  feedback: FeedbackPolicy;
  onCheck: (r: MarkResult) => void;
};

function Panel<A>({ def, p }: { def: ActivityDefinition<A>; p: ViewProps<A> }) {
  return (
    <CheckPanel
      def={def}
      mode={p.mode}
      feedback={p.feedback}
      check={() => {
        const r = def.mark(p.artefact);
        p.onCheck(r);
        return r;
      }}
    />
  );
}

export function QuizView({ def, items, p }: { def: ActivityDefinition<QuizArtefact>; items: QuizItem[]; p: ViewProps<QuizArtefact> }) {
  const answers = p.artefact.answers ?? {};
  const gadget = (id: string) => GADGETS.find((g) => g.id === id);
  return (
    <div className="sx-activity">
      <section className="sx-card sx-quiz">
        {items.map((q, k) => (
          <fieldset key={q.id} className="sx-q">
            <legend>
              <span className="sx-qn">{k + 1}</span> {gadget(q.id) && <span aria-hidden="true">{gadget(q.id)!.icon} </span>}
              {q.prompt}
            </legend>
            <div className={`sx-opts${q.options.length <= 2 ? ' row' : ''}`}>
              {q.options.map((o, j) => (
                <label key={j} className={answers[q.id] === j ? 'on' : ''}>
                  <input type="radio" name={`${def.id}-${q.id}`} checked={answers[q.id] === j} onChange={() => p.onChange({ answers: { ...answers, [q.id]: j } })} />
                  {o}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </section>
      <Panel def={def} p={p} />
    </div>
  );
}

function BuildView(def: ActivityDefinition<BuildArtefact>, p: ViewProps<BuildArtefact>) {
  return <BuilderWorkspace build={p.artefact.build ?? {}} onChange={(build) => p.onChange({ build })} side={<Panel def={def} p={p} />} />;
}

function PredictView(p: ViewProps<PredictArtefact>) {
  const prog = PROGRAMS.find((x) => x.id === 'add')!;
  const answers = p.artefact.answers ?? {};
  return (
    <CpuWorkspace
      cells={prog.cells}
      inputs={[]}
      predict="forced"
      answered={answers}
      onPredict={(index, choice) => p.onChange({ answers: { ...answers, [index]: choice } })}
      side={<Panel def={FDE_PREDICT} p={p} />}
    />
  );
}

function ProgramView(def: ActivityDefinition<CpuProgramArtefact>, tests: { inputs: number[] }[], p: ViewProps<CpuProgramArtefact>) {
  return (
    <CpuWorkspace
      cells={p.artefact.cells ?? {}}
      onCellsChange={(cells) => p.onChange({ cells })}
      inputs={tests[0].inputs}
      editable
      side={
        <>
          <Panel def={def} p={p} />
          <p className="sx-small">Type an instruction (for example LOAD 14) or a number into each memory cell, then press Play to test with the first test inputs. Check runs every test.</p>
        </>
      }
    />
  );
}

function PerformanceView(p: ViewProps<UpgradeArtefact>) {
  const choices = p.artefact.choices ?? {};
  return (
    <div className="sx-activity">
      <section className="sx-card sx-quiz">
        <p>
          Starting processor: {BASE_CPU.clock} GHz, {BASE_CPU.cores} cores, {BASE_CPU.cache} MB cache. Test ideas in the <Link to="/systemscraft/performance">Performance Lab</Link>.
        </p>
        {WORKLOADS.filter((w) => w.id !== 'browse').map((w, k) => (
          <fieldset key={w.id} className="sx-q">
            <legend>
              <span className="sx-qn">{k + 1}</span> {w.name}
            </legend>
            <div className="sx-opts">
              {UPGRADES.map((u) => (
                <label key={u.id} className={choices[w.id] === u.id ? 'on' : ''}>
                  <input type="radio" name={`perf-${w.id}`} checked={choices[w.id] === u.id} onChange={() => p.onChange({ choices: { ...choices, [w.id]: u.id } })} />
                  {u.label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </section>
      <Panel def={PERFORMANCE} p={p} />
    </div>
  );
}

function StorageView(p: ViewProps<StorageArtefact>) {
  const choices = p.artefact.choices ?? {};
  const set = (id: string, v: Partial<{ device: string; because: (typeof CHARACTERISTICS)[number]['id'][] }>) =>
    p.onChange({ choices: { ...choices, [id]: { ...(choices[id] ?? { because: [] }), ...v } as StorageArtefact['choices'][string] } });
  return (
    <div className="sx-activity">
      <section className="sx-card sx-quiz">
        {STORAGE_SET.map((s, k) => {
          const c = choices[s.id] ?? { because: [] };
          return (
            <fieldset key={s.id} className="sx-q">
              <legend>
                <span className="sx-qn">{k + 1}</span> {s.story}
              </legend>
              <label className="sx-prop">
                Device
                <select value={c.device ?? ''} onChange={(e) => set(s.id, { device: e.target.value || undefined })} aria-label={`Device for customer ${k + 1}`}>
                  <option value="">Choose…</option>
                  {DEVICES.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="sx-opts row">
                {CHARACTERISTICS.map((ch) => {
                  const on = c.because.includes(ch.id);
                  return (
                    <label key={ch.id} className={on ? 'on' : ''}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => set(s.id, { because: on ? c.because.filter((x) => x !== ch.id) : [...c.because, ch.id].slice(-2) })}
                      />
                      {ch.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </section>
      <Panel def={STORAGE} p={p} />
    </div>
  );
}

function TroubleView(p: ViewProps<TroubleArtefact>) {
  const cases = p.artefact.cases ?? {};
  return (
    <div className="sx-activity">
      <section className="sx-quiz">
        {TROUBLE_SET.map((f) => (
          <FaultCase key={f.id} fault={f} showResult={false} value={cases[f.id] ?? { tests: [], cause: null, fix: null }} onChange={(d) => p.onChange({ cases: { ...cases, [f.id]: d } })} />
        ))}
      </section>
      <Panel def={TROUBLESHOOT} p={p} />
    </div>
  );
}

/** Activity id → view. Used by the Challenges page and the Teaching Studio. */
export const SYSTEMS_RENDERERS: Record<string, (p: ViewProps<any>) => JSX.Element> = {
  [BUILD_OFFICE.id]: (p) => BuildView(BUILD_OFFICE, p),
  [BUILD_VIDEO.id]: (p) => BuildView(BUILD_VIDEO, p),
  [FDE_PREDICT.id]: (p) => PredictView(p),
  [PROGRAM_SUM.def.id]: (p) => ProgramView(PROGRAM_SUM.def, PROGRAM_SUM.tests, p),
  [PROGRAM_TRIPLE.def.id]: (p) => ProgramView(PROGRAM_TRIPLE.def, PROGRAM_TRIPLE.tests, p),
  [PERFORMANCE.id]: (p) => PerformanceView(p),
  [STORAGE.id]: (p) => StorageView(p),
  [TROUBLESHOOT.id]: (p) => TroubleView(p),
  [OS_QUIZ.def.id]: (p) => <QuizView def={OS_QUIZ.def} items={OS_QUIZ.items} p={p} />,
  [UTILITY_QUIZ.def.id]: (p) => <QuizView def={UTILITY_QUIZ.def} items={UTILITY_QUIZ.items} p={p} />,
  [MEMORY_QUIZ.def.id]: (p) => <QuizView def={MEMORY_QUIZ.def} items={MEMORY_QUIZ.items} p={p} />,
  [EMBEDDED_CLASSIFY.def.id]: (p) => <QuizView def={EMBEDDED_CLASSIFY.def} items={EMBEDDED_CLASSIFY.items} p={p} />,
};
