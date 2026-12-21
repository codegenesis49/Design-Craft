// Shared pieces for SystemsCraft pages: shell with section navigation,
// learning level, recently opened activities and small UI helpers.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { LabShell } from '../shell';
import './systems.css';

export const ACCENT = '#7C3AED';

export type Level = 'ks3' | 'core' | 'challenge';
export const LEVELS: { id: Level; label: string; detail: string }[] = [
  { id: 'ks3', label: 'KS3 Explorer', detail: 'Plain words, fewer technical terms, guided activities.' },
  { id: 'core', label: 'GCSE Core', detail: 'Everything on the OCR J277 specification.' },
  { id: 'challenge', label: 'GCSE Challenge', detail: 'Exam-style tasks plus enrichment beyond the specification (buses, CIR, binary, overflow).' },
];

const LEVEL_KEY = 'itcraft.systems.level.v1';
const RECENT_KEY = 'itcraft.systems.recent.v1';

function read<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private mode */
  }
}

const LevelContext = createContext<{ level: Level; setLevel: (l: Level) => void }>({ level: 'core', setLevel: () => {} });
export const useLevel = () => useContext(LevelContext);

export function LevelProvider({ children }: { children: ReactNode }) {
  const [level, setLevelState] = useState<Level>(() => read<Level>(LEVEL_KEY, 'core'));
  const setLevel = (l: Level) => {
    setLevelState(l);
    write(LEVEL_KEY, l);
  };
  return <LevelContext.Provider value={{ level, setLevel }}>{children}</LevelContext.Provider>;
}

export type Recent = { path: string; title: string; at: string };
export function readRecent(): Recent[] {
  return read<Recent[]>(RECENT_KEY, []);
}
export function useRecordVisit(path: string, title: string) {
  useEffect(() => {
    const list = readRecent().filter((r) => r.path !== path);
    write(RECENT_KEY, [{ path, title, at: new Date().toISOString() }, ...list].slice(0, 6));
  }, [path, title]);
}

export const SECTIONS: { to: string; label: string; spec: string; blurb: string }[] = [
  { to: '/systemscraft/builder', label: 'Computer Builder', spec: 'KS3 · J277 1.1–1.2', blurb: 'Assemble a computer and switch it on.' },
  { to: '/systemscraft/cpu', label: 'CPU Lab', spec: 'J277 1.1.1', blurb: 'Inside the processor: CU, ALU, cache and registers.' },
  { to: '/systemscraft/fde', label: 'Fetch–Decode–Execute', spec: 'J277 1.1.1', blurb: 'Watch a program run one step at a time.' },
  { to: '/systemscraft/performance', label: 'Performance Lab', spec: 'J277 1.1.2', blurb: 'Clock speed, cores and cache.' },
  { to: '/systemscraft/memory', label: 'Memory Lab', spec: 'J277 1.2.1', blurb: 'RAM, ROM, cache and virtual memory.' },
  { to: '/systemscraft/storage', label: 'Storage Lab', spec: 'J277 1.2.2', blurb: 'Magnetic, solid state and optical.' },
  { to: '/systemscraft/embedded', label: 'Embedded Systems', spec: 'J277 1.1.3', blurb: 'Computers built for one job.' },
  { to: '/systemscraft/os', label: 'Operating Systems', spec: 'J277 1.5.1', blurb: 'What the OS does for you.' },
  { to: '/systemscraft/utility', label: 'Utility Software', spec: 'J277 1.5.2', blurb: 'Defragment, compress, encrypt.' },
  { to: '/systemscraft/troubleshoot', label: 'Troubleshooting', spec: 'KS3 · J277 1.2, 1.5', blurb: 'Diagnose faulty computers.' },
  { to: '/systemscraft/challenges', label: 'Challenges', spec: 'Assessment', blurb: 'Marked practical tasks.' },
  { to: '/systemscraft/sandbox', label: 'Sandbox', spec: 'Free play', blurb: 'Program the CPU or build freely.' },
];

export function SysShell({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  const { level, setLevel } = useLevel();
  return (
    <LabShell title="SystemsCraft" subtitle={title} accent={ACCENT} back="/systemscraft">
      <div className="sx-subnav" role="navigation" aria-label="SystemsCraft sections">
        <NavLink to="/systemscraft" end>
          Home
        </NavLink>
        {SECTIONS.map((s) => (
          <NavLink key={s.to} to={s.to}>
            {s.label}
          </NavLink>
        ))}
        <label className="sx-level">
          <span className="sr-only">Learning level</span>
          <select value={level} onChange={(e) => setLevel(e.target.value as Level)} aria-label="Learning level">
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={`sx-page${wide ? ' wide' : ''}`}>{children}</div>
    </LabShell>
  );
}

/** "Beyond GCSE" marker for enrichment content. */
export function Enrich({ children = 'Beyond GCSE' }: { children?: ReactNode }) {
  return <span className="sx-enrich" title="Optional enrichment: not examined in J277">{children}</span>;
}

export function Spec({ children }: { children: ReactNode }) {
  return <span className="sx-spec">{children}</span>;
}

export function Intro({ title, spec, children }: { title: string; spec?: string; children: ReactNode }) {
  return (
    <header className="sx-intro">
      <h1>
        {title} {spec && <Spec>{spec}</Spec>}
      </h1>
      <p>{children}</p>
    </header>
  );
}
