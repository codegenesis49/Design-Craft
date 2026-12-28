import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigationType } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  GraduationCap,
  Home,
  Layers,
  Moon,
  PenSquare,
  Sun,
  Type,
} from 'lucide-react';
import { usePreference } from '../../sqlcraft/preferences';
import { useLearning, home } from '../../learning/session';
import type { Settings, Store } from '../store';
import { qualifications } from '../bank';
import { ReadingRuler } from './Reading';
import { adoptTint, setTint, tints, useTint } from '../../reading/colour';

export function useTheme() {
  return usePreference(
    'itcraft.theme',
    'light',
    (v): v is 'light' | 'dark' => v === 'light' || v === 'dark',
  );
}

export function Shell({
  store,
  children,
  focus = false,
}: {
  store: Store;
  children: ReactNode;
  focus?: boolean;
}) {
  const [theme, setTheme] = useTheme();
  const { user, visitor } = useLearning();
  const s = store.state.settings;
  const q = qualifications.find((x) => x.id === store.state.qualification);
  const { pathname, search, hash } = useLocation();
  const moved = useNavigationType();
  // A new page starts at its top. Going back keeps the browser's place, and a
  // link to part of a page scrolls there itself.
  useEffect(() => {
    if (moved !== 'POP' && !hash) window.scrollTo?.(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  const cs =
    pathname.startsWith('/examprep/spec/j277') ||
    (!pathname.startsWith('/examprep/spec/') && q?.id === 'j277');
  // Background chosen here before the colour became a site-wide setting.
  useEffect(() => adoptTint(s.tint), [s.tint]);
  useEffect(() => {
    document.title = 'ExamPrep · ITCraft Lab';
  }, []);
  return (
    <div
      className={
        'ep-app' +
        ` font-${s.font}` +
        (s.readable ? ' readable' : '') +
        (s.reduceMotion ? ' still' : '')
      }
      data-theme={theme}
      style={{ '--ep-scale': s.textScale } as React.CSSProperties}
    >
      <a
        className="ep-skip"
        href="#ep-main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('ep-main')?.focus();
        }}
      >
        Skip to content
      </a>
      {!focus && (
        <header className="ep-top">
          <Link className="ep-brand" to="/examprep">
            <span className="ep-brand-mark">
              <GraduationCap size={20} aria-hidden="true" />
            </span>
            <span className="ep-brand-text">
              <strong>ExamPrep</strong>
              <small>ITCraft Lab</small>
            </span>
          </Link>
          <nav className="ep-tabs" aria-label="ExamPrep">
            <NavLink
              to="/examprep"
              end
              className={() =>
                pathname === '/examprep' ||
                (pathname.startsWith('/examprep/spec/') &&
                  !pathname.includes('/flashcards') &&
                  !search.includes('view=papers') &&
                  !search.includes('view=progress')) ||
                pathname.startsWith('/examprep/topics') ||
                pathname.startsWith('/examprep/quick') ||
                pathname.startsWith('/examprep/practice')
                  ? 'active'
                  : ''
              }
            >
              <Home size={18} aria-hidden="true" />
              <span>Specifications</span>
            </NavLink>
            {/* J277 and R050 share one tab layout; only the targets differ. */}
            <NavLink
              to={cs ? '/examprep/spec/j277/flashcards' : '/examprep/flashcards'}
              className={() => (pathname.includes('/flashcards') ? 'active' : '')}
            >
              <Layers size={18} aria-hidden="true" />
              <span>Flashcards</span>
            </NavLink>
            <NavLink
              to={cs ? '/examprep/spec/j277?view=papers' : q ? `/examprep/spec/${q.id}?view=papers` : '/examprep/mocks'}
              className={() =>
                search.includes('view=papers') ||
                pathname.startsWith('/examprep/mocks')
                  ? 'active'
                  : ''
              }
            >
              <PenSquare size={18} aria-hidden="true" />
              <span>Full papers</span>
            </NavLink>
            <NavLink
              to={cs ? '/examprep/spec/j277?view=progress' : '/examprep/progress'}
              className={() =>
                search.includes('view=progress') ||
                pathname.startsWith('/examprep/progress')
                  ? 'active'
                  : ''
              }
            >
              <BarChart3 size={18} aria-hidden="true" />
              <span>Progress</span>
            </NavLink>
          </nav>
          <div className="ep-top-tools">
            <SettingsMenu
              settings={s}
              dark={theme === 'dark'}
              toLight={() => setTheme('light')}
              onChange={(next) =>
                store.update((st) => ({
                  ...st,
                  settings: { ...st.settings, ...next },
                }))
              }
            />
            <button
              className="ep-icon big"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Link
              className="ep-exit"
              aria-label={user || visitor ? 'Dashboard' : 'ITCraft Lab'}
              to={user || visitor ? home(user, visitor) : '/'}
            >
              <ArrowLeft size={16} aria-hidden="true" />{' '}
              <span>{user || visitor ? 'Dashboard' : 'ITCraft Lab'}</span>
            </Link>
          </div>
        </header>
      )}
      {s.ruler && <ReadingRuler />}
      {store.problem && (
        <p className="ep-alert ep-banner" role="alert">
          {store.problem}
        </p>
      )}
      <div
        id="ep-main"
        tabIndex={-1}
        className={focus ? 'ep-focus' : 'ep-page'}
        key={focus ? 'focus' : pathname}
      >
        {children}
      </div>
    </div>
  );
}

function SettingsMenu({
  settings,
  dark,
  toLight,
  onChange,
}: {
  settings: Settings;
  dark: boolean;
  toLight: () => void;
  onChange: (s: Partial<Settings>) => void;
}) {
  const [open, setOpen] = useState(false);
  const tint = useTint();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) =>
      !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="ep-menu" ref={box}>
      <button
        className="ep-icon big"
        aria-expanded={open}
        aria-label="Reading and display settings"
        onClick={() => setOpen(!open)}
      >
        <Type size={18} />
      </button>
      {open && (
        <div className="ep-menu-pop" role="group" aria-label="Reading settings">
          <p className="ep-overline">Text size</p>
          <div className="ep-seg">
            {[1, 1.15, 1.3].map((n, i) => (
              <button
                key={n}
                aria-pressed={settings.textScale === n}
                onClick={() => onChange({ textScale: n })}
                style={{ fontSize: 14 + i * 3 }}
              >
                A
              </button>
            ))}
          </div>
          <p className="ep-overline">Page colour</p>
          <div className="ep-seg ep-tints">
            {tints.map(([t, label]) => (
              <button
                key={t}
                aria-pressed={!dark && tint === t}
                onClick={() => {
                  setTint(t);
                  toLight();
                }}
              >
                <span data-swatch={t} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
          <p className="ep-overline">Font</p>
          <div className="ep-seg">
            <button
              aria-pressed={settings.font === 'lexend'}
              onClick={() => onChange({ font: 'lexend' })}
              style={{ fontFamily: 'Lexend' }}
            >
              Lexend
            </button>
            <button
              aria-pressed={settings.font === 'standard'}
              onClick={() => onChange({ font: 'standard' })}
              style={{ fontFamily: 'Nunito, system-ui' }}
            >
              Standard
            </button>
          </div>
          <label className="ep-switch">
            <input
              type="checkbox"
              checked={settings.ruler}
              onChange={(e) => onChange({ ruler: e.target.checked })}
            />
            <span>
              Reading ruler{' '}
              <small>Shades all but the line you are reading</small>
            </span>
          </label>
          <label className="ep-switch">
            <input
              type="checkbox"
              checked={settings.readable}
              onChange={(e) => onChange({ readable: e.target.checked })}
            />
            <span>
              Extra spacing <small>More space between lines and words</small>
            </span>
          </label>
          <label className="ep-switch">
            <input
              type="checkbox"
              checked={settings.reduceMotion}
              onChange={(e) => onChange({ reduceMotion: e.target.checked })}
            />
            <span>Reduce motion</span>
          </label>
          <label className="ep-switch">
            <input
              type="checkbox"
              checked={settings.practiceTimer}
              onChange={(e) => onChange({ practiceTimer: e.target.checked })}
            />
            <span>Show a timer in practice</span>
          </label>
        </div>
      )}
    </div>
  );
}
