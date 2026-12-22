import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowLeft, Moon, Pause, Play, Sun } from 'lucide-react';
import { ColourMenu } from '../reading/colour';
import './labs.css';

type Prefs = { dark: boolean; reduced: boolean };
const PrefsContext = createContext<Prefs>({ dark: false, reduced: false });
export const usePrefs = () => useContext(PrefsContext);

const KEY = 'itcraft.labs.prefs.v1';
function load(): Prefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (v && typeof v.dark === 'boolean' && typeof v.reduced === 'boolean') return v;
  } catch {
    /* fall through */
  }
  return {
    dark: false,
    reduced: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
}

const NAV = [
  ['/systemscraft', 'SystemsCraft'],
  ['/systemscraft/logic', 'LogicCraft'],
  ['/codecraft', 'CodeCraft'],
  ['/systemscraft/embedded', 'Embedded'],
  ['/emerging/iot', 'IoTCraft'],
  ['/missions', 'Missions'],
  ['/studio', 'Teaching Studio'],
] as const;

export function LabShell({
  title,
  subtitle,
  accent,
  children,
  back = '/labs',
  nav,
}: {
  title: string;
  subtitle?: string;
  accent: string;
  children: ReactNode;
  back?: string;
  /** A lab's own navigation, replacing the cross-lab links (the main site keeps those). */
  nav?: readonly (readonly [string, string, ...string[]])[];
}) {
  const [prefs, setPrefs] = useState(load);
  const { pathname } = useLocation();
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      /* keep in memory */
    }
  }, [prefs]);
  useEffect(() => {
    document.title = `${title} · ITCraft Lab`;
  }, [title]);
  return (
    <PrefsContext.Provider value={prefs}>
      <div
        className="lx-app"
        data-theme={prefs.dark ? 'dark' : 'light'}
        data-reduced={prefs.reduced ? 'true' : 'false'}
        style={{ ['--lx-accent' as string]: accent }}
      >
        <header className="lx-top">
          <Link className="lx-back" to={back} aria-label="Back">
            <ArrowLeft size={16} />
          </Link>
          <div className="lx-title">
            <strong>{title}</strong>
            {subtitle && <span>{subtitle}</span>}
          </div>
          <nav className="lx-nav" aria-label={nav ? title : 'Labs'}>
            {(nav ?? NAV).map(([to, label, ...also]) => (
              <NavLink key={to} to={to} end={to === '/systemscraft'} className={({ isActive }) => (isActive || also.some((a) => pathname.startsWith(a)) ? 'active' : '')}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="lx-prefs">
            <ColourMenu
              className="lx-icon"
              size={16}
              dark={prefs.dark}
              onPick={() => setPrefs((p) => ({ ...p, dark: false }))}
            />
            <button
              className="lx-icon"
              aria-pressed={prefs.reduced}
              title={prefs.reduced ? 'Animations reduced' : 'Reduce motion'}
              aria-label="Reduce motion"
              onClick={() => setPrefs((p) => ({ ...p, reduced: !p.reduced }))}
            >
              {prefs.reduced ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button
              className="lx-icon"
              aria-pressed={prefs.dark}
              aria-label="Dark mode"
              onClick={() => setPrefs((p) => ({ ...p, dark: !p.dark }))}
            >
              {prefs.dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>
        <div className="lx-body">{children}</div>
      </div>
    </PrefsContext.Provider>
  );
}

export function Pill({ tone, children }: { tone: 'ok' | 'fail' | 'warn' | 'info' | 'muted'; children: ReactNode }) {
  return <span className={`lx-pill ${tone}`}>{children}</span>;
}
