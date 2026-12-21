// SystemsCraft: interactive computer systems laboratory (J277 1.1, 1.2, 1.5).
import { useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Circle, Clock } from 'lucide-react';
import { allActivities, type Mode } from '../core/activity';
import { useArtefact, useProgress } from '../core/store';
import { objectiveLabel } from '../core/curriculum';
import { HomeComputer, type HotspotId } from './art';
import { BuilderWorkspace } from './Builder';
import { CpuWorkspace, useProgramCells } from './CpuLab';
import { PerformanceLab, MemoryLab, StorageLab } from './Explorations';
import { OsLab, UtilityLab } from './SoftwareLabs';
import { TroubleshootLab } from './Troubleshoot';
import { SYSTEMS_RENDERERS } from './ActivityViews';
import { EMBEDDED_CLASSIFY, SYSTEMS_ACTIVITIES } from './activities';
import { BRIEFS, exampleBuild, type Build } from './builder';
import { LEVELS, LevelProvider, Intro, SECTIONS, SysShell, readRecent, useLevel, useRecordVisit, type Level } from './common';
import { PROGRAMS } from './cpu';

const HOTSPOTS: Record<HotspotId, { to: string; label: string; text: string }> = {
  cpu: { to: '/systemscraft/cpu', label: 'CPU Lab', text: 'The processor: control unit, ALU, cache and registers.' },
  ram: { to: '/systemscraft/memory', label: 'Memory Lab', text: 'RAM, ROM, cache and virtual memory.' },
  storage: { to: '/systemscraft/storage', label: 'Storage Lab', text: 'Hard disk, SSD and optical drives.' },
  monitor: { to: '/systemscraft/os', label: 'Operating Systems', text: 'The desktop and what the OS does behind it.' },
  embedded: { to: '/systemscraft/embedded', label: 'Embedded Systems', text: 'The thermostat and washing machine have computers inside.' },
  utility: { to: '/systemscraft/utility', label: 'Utility Software', text: 'Defragment, compress and encrypt.' },
  fan: { to: '/systemscraft/performance', label: 'Performance Lab', text: 'Clock speed, cores and cache.' },
  logic: { to: '/systemscraft/logic', label: 'LogicCraft', text: 'Build logic circuits from gates.' },
  board: { to: '/systemscraft/builder', label: 'Computer Builder', text: 'Assemble a computer from parts and switch it on.' },
  troubleshoot: { to: '/systemscraft/troubleshoot', label: 'Troubleshooting', text: 'Diagnose computers that will not work.' },
};

const LEVEL_FOR: Record<string, Level> = {
  'systems.build-office': 'ks3',
  'systems.memory': 'ks3',
  'embedded.classify': 'ks3',
  'systems.troubleshoot': 'ks3',
  'systems.fde-predict': 'core',
  'systems.program-sum': 'core',
  'systems.performance': 'core',
  'systems.storage': 'core',
  'systems.os-functions': 'core',
  'systems.utility': 'core',
  'systems.build-video': 'challenge',
  'systems.program-triple': 'challenge',
};
const ORDER: Level[] = ['ks3', 'core', 'challenge'];
const ALL = [...SYSTEMS_ACTIVITIES, EMBEDDED_CLASSIFY.def];

function Home() {
  const nav = useNavigate();
  const { level, setLevel } = useLevel();
  const { progress } = useProgress();
  const [hover, setHover] = useState<HotspotId | undefined>();
  const recent = readRecent();
  const passed = ALL.filter((a) => progress[a.id]?.passed).length;
  const recommended = ALL.filter((a) => !progress[a.id]?.passed && ORDER.indexOf(LEVEL_FOR[a.id] ?? 'core') <= ORDER.indexOf(level)).slice(0, 3);
  const h = hover ? HOTSPOTS[hover] : null;
  return (
    <SysShell title="Computer systems laboratory">
      <div className="sx-home">
        <section className="sx-hero">
          <div className="sx-hero-text">
            <h1>SystemsCraft</h1>
            <p>Explore how a computer works inside. Click any part of the computer to open its lab.</p>
            <div className={`sx-hover-card${h ? ' on' : ''}`} aria-live="polite">
              {h ? (
                <>
                  <strong>{h.label}</strong>
                  <span>{h.text}</span>
                </>
              ) : (
                <span>Point at the processor, RAM, drives, monitor or thermostat.</span>
              )}
            </div>
            <div className="sx-levels" role="radiogroup" aria-label="Learning level">
              {LEVELS.map((l) => (
                <button key={l.id} role="radio" aria-checked={level === l.id} className={level === l.id ? 'on' : ''} onClick={() => setLevel(l.id)} title={l.detail}>
                  {l.label}
                </button>
              ))}
            </div>
            <p className="sx-small">{LEVELS.find((l) => l.id === level)!.detail}</p>
          </div>
          <div className="sx-hero-art">
            <HomeComputer active={hover} onHover={setHover} onPick={(id) => nav(HOTSPOTS[id].to)} />
          </div>
        </section>
        <div className="sx-home-cols">
          <section className="sx-card">
            <h2>Laboratories</h2>
            <ul className="sx-sections">
              {SECTIONS.map((s) => (
                <li key={s.to}>
                  <Link to={s.to}>
                    <strong>{s.label}</strong>
                    <span>{s.blurb}</span>
                    <small>{s.spec}</small>
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/systemscraft/logic">
                  <strong>LogicCraft</strong>
                  <span>Logic gates and circuits.</span>
                  <small>J277 2.4</small>
                </Link>
              </li>
            </ul>
          </section>
          <section className="sx-card">
            <h2>Your progress</h2>
            <div className="sx-progress">
              <div className="sx-ring" style={{ ['--p' as string]: `${(passed / ALL.length) * 100}%` }}>
                <span>
                  {passed}/{ALL.length}
                </span>
              </div>
              <p>challenges completed</p>
            </div>
            <h3>Recommended next</h3>
            <ul className="sx-recs">
              {recommended.map((a) => (
                <li key={a.id}>
                  <Link to={a.route}>
                    {progress[a.id] ? <Circle size={14} /> : <ArrowRight size={14} />} {a.title}
                    <small>
                      {a.estimatedMinutes} min · {objectiveLabel(a.objectives[0])}
                    </small>
                  </Link>
                </li>
              ))}
              {!recommended.length && <li>All challenges at this level are done. Try the next level.</li>}
            </ul>
            <h3>Recently opened</h3>
            <ul className="sx-recent">
              {recent.length === 0 && <li className="muted">Nothing yet.</li>}
              {recent.map((r) => (
                <li key={r.path}>
                  <Link to={r.path}>
                    <Clock size={13} /> {r.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </SysShell>
  );
}

function BuilderPage() {
  useRecordVisit('/systemscraft/builder', 'Computer Builder');
  const [build, setBuild] = useArtefact<Build>('systems.builder.free', () => ({}));
  return (
    <SysShell title="Computer Builder" wide>
      <Intro title="Computer Builder" spec="KS3 · J277 1.1–1.2">
        Drag components into the case, connect the peripherals and press the power button. If something is missing, the computer will tell you what is wrong.
      </Intro>
      <div className="sx-row">
        <button className="lx-btn sm" onClick={() => setBuild({})}>
          Empty the case
        </button>
        <button className="lx-btn sm" onClick={() => setBuild(exampleBuild())}>
          Load a working computer
        </button>
        {BRIEFS.map((b) => (
          <Link key={b.id} className="lx-btn sm ghost" to={`/systemscraft/challenges/build-${b.id}`}>
            Challenge: {b.title}
          </Link>
        ))}
      </div>
      <BuilderWorkspace build={build} onChange={setBuild} />
    </SysShell>
  );
}

function CpuPage({ fde }: { fde?: boolean }) {
  useRecordVisit(fde ? '/systemscraft/fde' : '/systemscraft/cpu', fde ? 'Fetch–Decode–Execute' : 'CPU Lab');
  const { cells, inputs, load } = useProgramCells('add');
  return (
    <SysShell title={fde ? 'Fetch–Decode–Execute' : 'CPU Lab'} wide>
      <Intro title={fde ? 'Fetch–Decode–Execute simulator' : 'CPU Lab'} spec="J277 1.1.1">
        {fde
          ? 'Watch the processor fetch each instruction from memory, decode it in the control unit and execute it. Step backwards and forwards, or turn on "Predict the next step" to test yourself.'
          : 'This is a Von Neumann processor: instructions and data share one memory. Click any part of the diagram to find out what it does, then press Play to watch a program calculate 7 + 5.'}
      </Intro>
      <CpuWorkspace cells={cells} inputs={inputs} programPicker onProgram={load} initialPart={fde ? undefined : 'cu'} />
    </SysShell>
  );
}

function SandboxPage() {
  useRecordVisit('/systemscraft/sandbox', 'Sandbox');
  const [cells, setCells] = useArtefact<Record<number, string>>('systems.sandbox.cells', () => ({ ...PROGRAMS[0].cells }));
  const [inputs, setInputs] = useArtefact<number[]>('systems.sandbox.inputs', () => [5, 3]);
  const [tab, setTab] = useState<'cpu' | 'build'>('cpu');
  const [build, setBuild] = useArtefact<Build>('systems.builder.free', () => ({}));
  return (
    <SysShell title="Sandbox" wide>
      <Intro title="Sandbox" spec="Free experimentation">
        Write your own machine code programs or build any computer you like. Nothing is marked here.
      </Intro>
      <div className="sx-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'cpu'} onClick={() => setTab('cpu')}>
          Program the CPU
        </button>
        <button role="tab" aria-selected={tab === 'build'} onClick={() => setTab('build')}>
          Build a computer
        </button>
      </div>
      {tab === 'cpu' ? (
        <>
          <div className="sx-row">
            <button className="lx-btn sm" onClick={() => setCells({})}>
              Clear memory
            </button>
            {PROGRAMS.map((p) => (
              <button key={p.id} className="lx-btn sm ghost" onClick={() => (setCells({ ...p.cells }), p.inputs && setInputs(p.inputs))}>
                Load: {p.title}
              </button>
            ))}
          </div>
          <CpuWorkspace cells={cells} onCellsChange={setCells} inputs={inputs} onInputsChange={setInputs} editable />
        </>
      ) : (
        <BuilderWorkspace build={build} onChange={setBuild} />
      )}
    </SysShell>
  );
}

function ChallengesPage() {
  useRecordVisit('/systemscraft/challenges', 'Challenges');
  const { progress } = useProgress();
  const { level } = useLevel();
  return (
    <SysShell title="Challenges">
      <Intro title="Challenges" spec="Practical assessment">
        Marked tasks for every lab. Each one checks your work against clear criteria and links to the J277 specification. Your teacher can also set them in the Teaching Studio.
      </Intro>
      {ORDER.map((l) => (
        <section key={l} className={`sx-card sx-chal-group${l === level ? ' current' : ''}`}>
          <h2>{LEVELS.find((x) => x.id === l)!.label}</h2>
          <ul className="sx-chal-list">
            {ALL.filter((a) => (LEVEL_FOR[a.id] ?? 'core') === l).map((a) => {
              const p = progress[a.id];
              return (
                <li key={a.id}>
                  <Link to={a.route}>
                    {p?.passed ? <CheckCircle2 size={18} className="ok" /> : <Circle size={18} />}
                    <span>
                      <strong>{a.title}</strong>
                      <small>{a.summary}</small>
                    </span>
                    <span className="sx-chal-meta">
                      {a.objectives.slice(0, 2).map((o) => (
                        <span key={o} className="lx-chip">
                          {objectiveLabel(o)}
                        </span>
                      ))}
                      <small>
                        {a.estimatedMinutes} min{p ? ` · best ${p.best}/${p.max}` : ''}
                      </small>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </SysShell>
  );
}

function ChallengePage() {
  const { slug } = useParams();
  const def = useMemo(() => allActivities().find((a) => a.route === `/systemscraft/challenges/${slug}`), [slug]);
  if (!def || !SYSTEMS_RENDERERS[def.id]) return <Navigate replace to="/systemscraft/challenges" />;
  return <ChallengeRunner key={def.id} id={def.id} />;
}

export function ChallengeRunner({ id, back }: { id: string; back?: string }) {
  const def = allActivities().find((a) => a.id === id)!;
  useRecordVisit(def.route, def.title);
  const [artefact, setArtefact] = useArtefact<any>(def.id, def.initial);
  const [mode, setMode] = useState<Mode>('guided');
  const { record } = useProgress();
  const wide = ['systems.build-office', 'systems.build-video', 'systems.fde-predict', 'systems.program-sum', 'systems.program-triple'].includes(def.id);
  return (
    <SysShell title={def.title} wide={wide}>
      <div className="lx-modebar sx-modebar">
        <Link to={back ?? '/systemscraft/challenges'}>← All challenges</Link>
        <label>
          View as{' '}
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="guided">Guided practice</option>
            <option value="independent">Independent practice</option>
            <option value="exam">Exam conditions</option>
          </select>
        </label>
      </div>
      {SYSTEMS_RENDERERS[def.id]({
        artefact,
        onChange: setArtefact,
        mode,
        feedback: mode === 'guided' ? 'full' : mode === 'independent' ? 'criteria' : 'score',
        onCheck: (r) => record(def.id, r),
      })}
    </SysShell>
  );
}

export default function SystemsCraft() {
  return (
    <LevelProvider>
      <Routes>
        <Route index element={<Home />} />
        <Route path="builder" element={<BuilderPage />} />
        <Route path="cpu" element={<CpuPage />} />
        <Route path="fde" element={<CpuPage fde />} />
        <Route path="performance" element={<PerformanceLab />} />
        <Route path="memory" element={<MemoryLab />} />
        <Route path="storage" element={<StorageLab />} />
        <Route path="os" element={<OsLab />} />
        <Route path="utility" element={<UtilityLab />} />
        <Route path="troubleshoot" element={<TroubleshootLab />} />
        <Route path="challenges" element={<ChallengesPage />} />
        <Route path="challenges/:slug" element={<ChallengePage />} />
        <Route path="sandbox" element={<SandboxPage />} />
        <Route path="*" element={<Navigate replace to="/systemscraft" />} />
      </Routes>
    </LevelProvider>
  );
}
