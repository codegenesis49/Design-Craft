// Shared pieces for SystemsCraft pages: shell and lab list,
// learning level, recently opened activities and small UI helpers.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, Cpu, Gauge, HardDrive, LifeBuoy, MemoryStick, Monitor, RefreshCw, ShieldCheck, Thermometer, Wrench, type LucideIcon } from 'lucide-react';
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

export type Section = { to: string; label: string; blurb: string; icon: LucideIcon };
/** The labs, grouped the way they are shown on the homepage. */
export const SECTION_GROUPS: { title: string; items: Section[] }[] = [
  {
    title: 'Inside the computer',
    items: [
      { to: '/systemscraft/builder', label: 'Computer Builder', blurb: 'Put a computer together and switch it on.', icon: Wrench },
      { to: '/systemscraft/cpu', label: 'CPU Lab', blurb: 'See what each part of the processor does.', icon: Cpu },
      { to: '/systemscraft/fde', label: 'Fetch–Decode–Execute', blurb: 'Run a program one step at a time.', icon: RefreshCw },
      { to: '/systemscraft/performance', label: 'Performance Lab', blurb: 'Race two processors.', icon: Gauge },
      { to: '/systemscraft/memory', label: 'Memory Lab', blurb: 'RAM, ROM, virtual memory and cache.', icon: MemoryStick },
      { to: '/systemscraft/storage', label: 'Storage Lab', blurb: 'Compare hard disks, SSDs and discs.', icon: HardDrive },
    ],
  },
  {
    title: 'Software and everyday systems',
    items: [
      { to: '/systemscraft/os', label: 'Operating Systems', blurb: 'See the jobs an OS does for you.', icon: Monitor },
      { to: '/systemscraft/utility', label: 'Utility Software', blurb: 'Defragment, compress and encrypt.', icon: ShieldCheck },
      { to: '/systemscraft/embedded', label: 'Embedded Systems', blurb: 'Computers built for one job.', icon: Thermometer },
      { to: '/systemscraft/troubleshoot', label: 'Troubleshooting', blurb: 'Find out why a computer is broken.', icon: LifeBuoy },
    ],
  },
];

const SYSTEMS_NAV = [
  ['/systemscraft', 'Labs', ...SECTION_GROUPS.flatMap((g) => g.items.map((s) => s.to))],
  ['/systemscraft/challenges', 'Challenges'],
  ['/systemscraft/sandbox', 'Sandbox'],
] as const satisfies readonly (readonly [string, string, ...string[]])[];

export function SysShell({ title, children, wide, back = '/systemscraft' }: { title: string; children: ReactNode; wide?: boolean; back?: string }) {
  return (
    <LabShell title="SystemsCraft" subtitle={title} accent={ACCENT} nav={SYSTEMS_NAV} back={back}>
      <div className={`sx-page${wide ? ' wide' : ''}`}>{children}</div>
    </LabShell>
  );
}

export function LevelPicker() {
  const { level, setLevel } = useLevel();
  return (
    <div className="sx-levels" role="radiogroup" aria-label="Learning level">
      {LEVELS.map((l) => (
        <button key={l.id} role="radio" aria-checked={level === l.id} className={level === l.id ? 'on' : ''} onClick={() => setLevel(l.id)} title={l.detail}>
          {l.label}
        </button>
      ))}
    </div>
  );
}

/** A button that opens a small panel, for controls that are not needed all the time. */
export function More({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      box.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="sx-more" ref={box}>
      <button className="lx-btn sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {label} <ChevronDown size={14} />
      </button>
      {open && <div className="sx-more-panel">{children}</div>}
    </div>
  );
}

/** "Beyond GCSE" marker for enrichment content. */
export function Enrich({ children = 'Beyond GCSE' }: { children?: ReactNode }) {
  return <span className="sx-enrich" title="Optional enrichment: not examined in J277">{children}</span>;
}

export function Spec({ children }: { children: ReactNode }) {
  return <span className="sx-spec">{children}</span>;
}

/** Lab heading: what to do in one or two lines, with the page's buttons on the right. */
export function Intro({ title, spec, children, actions }: { title: string; spec?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <header className="sx-intro">
      <div>
        <h1>
          {title} {spec && <Spec>{spec}</Spec>}
        </h1>
        <p>{children}</p>
      </div>
      {actions && <div className="sx-row">{actions}</div>}
    </header>
  );
}

export function ChallengeLink({ to }: { to: string }) {
  return (
    <Link className="lx-btn sm sx-go" to={to}>
      Try the challenge <ArrowRight size={14} />
    </Link>
  );
}
