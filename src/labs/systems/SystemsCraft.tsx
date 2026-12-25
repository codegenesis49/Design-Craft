// SystemsCraft: interactive computer systems laboratory (J277 1.1, 1.2, 1.5).
import { useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import { allActivities, type Mode } from '../core/activity';
import { useArtefact, useProgress } from '../core/store';
import { HomeComputer, type HotspotId } from './art';
import { BuilderWorkspace } from './Builder';
import { CpuWorkspace, useProgramCells } from './CpuLab';
import { PerformanceLab, MemoryLab, StorageLab } from './Explorations';
import { OsLab, UtilityLab } from './SoftwareLabs';
import { TroubleshootLab } from './Troubleshoot';
import { SYSTEMS_RENDERERS } from './ActivityViews';
import { EMBEDDED_CLASSIFY, SYSTEMS_ACTIVITIES } from './activities';
import { exampleBuild, type Build } from './builder';
import { ChallengeLink, LevelPicker, LevelProvider, Intro, SECTION_GROUPS, SysShell, readRecent, useLevel, useRecordVisit, type Level } from './common';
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
  const { level } = useLevel();
  const { progress } = useProgress();
  const [hover, setHover] = useState<HotspotId | undefined>();
  const last = readRecent()[0];
  const passed = ALL.filter((a) => progress[a.id]?.passed).length;
  const next = ALL.find((a) => !progress[a.id]?.passed && ORDER.indexOf(LEVEL_FOR[a.id] ?? 'core') <= ORDER.indexOf(level));
  const h = hover ? HOTSPOTS[hover] : null;
  return (
    <SysShell title="Computer systems laboratory">
      <section className="sx-hero">
        <div className="sx-hero-text">
          <h1>How does a computer work?</h1>
          <p className="sx-hover" aria-live="polite">
            {h ? (
              <>
                <strong>{h.label}.</strong> {h.text}
              </>
            ) : (
              'Click any part of the picture to open its lab, or choose one below.'
            )}
          </p>
          <LevelPicker />
          <div className="sx-next">
            {next ? (
              <Link className="lx-btn primary" to={next.route}>
                Next challenge: {next.title} <ArrowRight size={16} />
              </Link>
            ) : (
              <p>You have done every challenge at this level.</p>
            )}
            <span className="sx-small">
              {passed} of {ALL.length} challenges done
            </span>
            {last && last.path !== next?.route && (
              <Link className="sx-last" to={last.path}>
                Go back to {last.title}
              </Link>
            )}
          </div>
        </div>
        <HomeComputer active={hover} onHover={setHover} onPick={(id) => nav(HOTSPOTS[id].to)} />
      </section>
      {SECTION_GROUPS.map((g) => (
        <section key={g.title}>
          <h2 className="sx-h">{g.title}</h2>
          <ul className={`sx-tiles${g.items.length === 4 ? ' four' : ''}`}>
            {g.items.map((s) => (
              <li key={s.to}>
                <Link to={s.to}>
                  <span className="sx-tile-icon" aria-hidden="true">
                    <s.icon size={20} />
                  </span>
                  <span>
                    <strong>{s.label}</strong>
                    <small>{s.blurb}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </SysShell>
  );
}

function BuilderPage() {
  useRecordVisit('/systemscraft/builder', 'Computer Builder');
  const { level } = useLevel();
  const [build, setBuild] = useArtefact<Build>('systems.builder.free', () => ({}));
  return (
    <SysShell title="Computer Builder" wide>
      <Intro
        title="Computer Builder"
        spec="KS3 · J277 1.1–1.2"
        actions={
          <>
            <button className="lx-btn sm" onClick={() => setBuild({})}>
              Empty the case
            </button>
            <button className="lx-btn sm" onClick={() => setBuild(exampleBuild())}>
              Show a finished computer
            </button>
            <ChallengeLink to={`/systemscraft/challenges/build-${level === 'challenge' ? 'video' : 'office'}`} />
          </>
        }
      >
        Drag parts into the case, then switch the computer on. It will tell you if something is missing.
      </Intro>
      <BuilderWorkspace build={build} onChange={setBuild} />
    </SysShell>
  );
}

function CpuPage({ fde }: { fde?: boolean }) {
  useRecordVisit(fde ? '/systemscraft/fde' : '/systemscraft/cpu', fde ? 'Fetch–Decode–Execute' : 'CPU Lab');
  const { cells, inputs, load } = useProgramCells('add');
  return (
    <SysShell title={fde ? 'Fetch–Decode–Execute' : 'CPU Lab'} wide>
      <Intro title={fde ? 'Fetch–Decode–Execute simulator' : 'CPU Lab'} spec="J277 1.1.1" actions={<ChallengeLink to={`/systemscraft/challenges/${fde ? 'fde-predict' : 'program-sum'}`} />}>
        {fde ? 'Press Step to fetch, decode and execute each instruction. This program works out 7 + 5.' : 'Click any part of the processor to find out what it does. Press Play to see it work out 7 + 5.'}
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
      <Intro title="Sandbox">
        Write your own programs or build any computer you like. Nothing is marked here.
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
            <select
              aria-label="Load a program"
              value=""
              onChange={(e) => {
                const p = PROGRAMS.find((x) => x.id === e.target.value)!;
                setCells({ ...p.cells });
                if (p.inputs) setInputs(p.inputs);
              }}
            >
              <option value="" disabled>
                Load a program…
              </option>
              {PROGRAMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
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
      <Intro title="Challenges" actions={<LevelPicker />}>
        Pick a task, have a go, then press Check my work.
      </Intro>
      <section className="sx-card">
        <ul className="sx-chal-list">
          {ALL.filter((a) => (LEVEL_FOR[a.id] ?? 'core') === level).map((a) => {
            const p = progress[a.id];
            return (
              <li key={a.id}>
                <Link to={a.route}>
                  {p?.passed ? <CheckCircle2 size={18} className="ok" /> : <Circle size={18} />}
                  <span>
                    <strong>{a.title}</strong>
                    <small>{a.summary}</small>
                  </span>
                  <small className="sx-chal-meta">
                    {p ? `Best ${p.best}/${p.max}` : `${a.estimatedMinutes} min`}
                  </small>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </SysShell>
  );
}

function ChallengePage() {
  const { slug } = useParams();
  const def = useMemo(() => allActivities().find((a) => a.route === `/systemscraft/challenges/${slug}`), [slug]);
  if (!def || !SYSTEMS_RENDERERS[def.id]) return <Navigate replace to="/systemscraft/challenges" />;
  return <ChallengeRunner key={def.id} id={def.id} />;
}

function ChallengeRunner({ id }: { id: string }) {
  const def = allActivities().find((a) => a.id === id)!;
  useRecordVisit(def.route, def.title);
  const [artefact, setArtefact] = useArtefact<any>(def.id, def.initial);
  const [mode, setMode] = useState<Mode>('guided');
  const { record } = useProgress();
  const wide = ['systems.build-office', 'systems.build-video', 'systems.fde-predict', 'systems.program-sum', 'systems.program-triple'].includes(def.id);
  return (
    <SysShell title={def.title} wide={wide} back="/systemscraft/challenges">
      {SYSTEMS_RENDERERS[def.id]({
        artefact,
        onChange: setArtefact,
        mode,
        feedback: mode === 'guided' ? 'full' : mode === 'independent' ? 'criteria' : 'score',
        onCheck: (r) => record(def.id, r),
        extra: (
          <label>
            Feedback{' '}
            <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              <option value="guided">Guided: feedback and hints</option>
              <option value="independent">Independent: feedback only</option>
              <option value="exam">Exam: score only</option>
            </select>
          </label>
        ),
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
