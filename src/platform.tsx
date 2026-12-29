import { onBackdrop } from './shared/backdrop';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BookOpen,
  ChartColumn,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  FlaskConical,
  Folder,
  FolderKanban,
  Gamepad2,
  GraduationCap,
  House,
  Layers,
  LayoutDashboard,
  Library,
  Menu,
  Moon,
  PanelLeft,
  PenLine,
  Presentation,
  Settings,
  Sun,
  Trophy,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { usePreference } from './sqlcraft/preferences';
import { ColourMenu, useWhitePages } from './reading/colour';
import { CreateMenu } from './teacher/CreateMenu';
import { DashboardPages, displayName } from './platform/Dashboard';
import './platform.css';
import { useLearning, home, teacher } from './learning/session';
import { Teacher, Guest } from './learning/Dashboards';
import './learning/learning.css';
import './dashboard-scale.css';
import { classAccount } from './classroom/api';
import { useWaiting } from './classroom/waiting';
import { TEACHER_NOTICE } from './auth/TeacherAuth';

// Shown once to a learner account that tried the teacher sign-in. Learner
// accounts are never promoted automatically; the request is reviewed.
function TeacherAccessNotice({ user }: { user: User | null }) {
  const { client } = useLearning();
  const [open, setOpen] = useState(
    () => !!user && sessionStorage.getItem(TEACHER_NOTICE) === '1',
  );
  const [status, setStatus] = useState('');
  useEffect(() => {
    sessionStorage.removeItem(TEACHER_NOTICE);
  }, []);
  if (!open || !user || teacher(user) || classAccount(user)) return null;
  return (
    <div className="teacher-notice" role="status">
      <p>
        {status ||
          'This is a learner account, so the teacher workspace is not available. Learner accounts are not converted automatically.'}
      </p>
      {!status && (
        <button
          className="action outline"
          onClick={async () => {
            const { data, error } = (await client?.rpc(
              'request_teacher_access',
              { school: '', note: 'Requested from teacher sign in' },
            )) ?? { data: null, error: true };
            setStatus(
              error
                ? 'Could not send the request. Try again later.'
                : data === 'approved'
                  ? 'Teacher access is approved. Sign out and back in.'
                  : data === 'declined'
                    ? 'An earlier request was not approved. Please contact us if this is a mistake.'
                  : 'Request sent. An administrator will review it before teacher tools are enabled.',
            );
          }}
        >
          Request teacher access
        </button>
      )}
      <button
        className="icon-btn"
        aria-label="Dismiss"
        onClick={() => setOpen(false)}
      >
        <X size={16} />
      </button>
    </div>
  );
}

export function isPlatformPath(path: string) {
  // /projects/:id is still the original DesignCraft editor.
  return (
    path === '/' ||
    /^\/projects\/?$/.test(path) ||
    path === '/whiteboard' ||
    /^\/(curriculum|labs|project-library|games|classwork|homework|about|privacy|contact)(\/|$)/.test(
      path,
    )
  );
}

function Brand() {
  return (
    <Link className="brand" to="/" aria-label="ITCraft Lab">
      <span className="brand-mark">
        <Layers size={22} />
      </span>
      <span className="brand-name">ITCraft Lab</span>
    </Link>
  );
}

type ThemeProps = { dark: boolean; toggle: () => void };
function ThemeToggle({ dark, toggle }: ThemeProps) {
  return (
    <>
      <ColourMenu
        className="icon-btn colour-toggle"
        dark={dark}
        onPick={toggle}
      />
      <button
        className="icon-btn theme-toggle"
        onClick={toggle}
        aria-label={dark ? 'Use light mode' : 'Use dark mode'}
      >
        {dark ? <Sun size={20} /> : <Moon size={20} />}
      </button>
    </>
  );
}

function useMenu() {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { key } = useLocation();
  useEffect(() => setOpen(false), [key]);
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return { open, container, trigger, toggle: () => setOpen(!open) };
}

function PublicLayout({
  user,
  logout,
  children,
  ...theme
}: ThemeProps & {
  user: User | null;
  logout: ReactNode;
  children: ReactNode;
}) {
  const { visitor } = useLearning();
  const { pathname, state } = useLocation();
  useEffect(() => {
    document.documentElement.scrollTop = 0;
  }, [pathname]);
  return (
    <div className="public-layout">
      <header className="site-header">
        <div className="site-width">
          <Brand />
          <nav aria-label="Main navigation">
            <ThemeToggle {...theme} />
            <Link
              className="join-game"
              to="/whiteboard"
              aria-label="Whiteboards"
            >
              <PenLine size={16} /> <span>Whiteboards</span>
            </Link>
            <Link className="join-game" to="/games" aria-label="Games">
              <Gamepad2 size={16} /> <span>Games</span>
            </Link>
            {user || visitor ? (
              <>
                <Link className="action primary" to={home(user, visitor)}>
                  Dashboard
                </Link>
                {logout && <div className="header-sign-out">{logout}</div>}
              </>
            ) : (
              <>
                {/* A page never links to itself: its own form is right there. */}
                {!['/login', '/sign-in'].includes(pathname) && (
                  <Link to="/login" state={state}>
                    Sign in
                  </Link>
                )}
                {pathname !== '/register' && (
                  <Link className="action primary" to="/register" state={state}>
                    Create account
                  </Link>
                )}
              </>
            )}
          </nav>
        </div>
      </header>
      <main className={pathname === '/' ? '' : 'site-width inner-page'}>
        {children}
      </main>
      <footer>
        <div className="site-width">
          <span>© {new Date().getFullYear()} ITCraft Lab</span>
          <nav aria-label="Footer">
            <Link to="/about">About</Link>
            <Link to="/privacy">Privacy</Link>
            {/* The start page has its own Contact us section just above. */}
            {pathname !== '/' && <Link to="/contact">Contact us</Link>}
          </nav>
        </div>
      </footer>
    </div>
  );
}

const navigation = [
  [
    'Workspace',
    [
      ['', 'Dashboard', LayoutDashboard],
      ['/class', 'My Classes', Users],
      ['/games', 'Games', Gamepad2],
      ['/challenges', 'Challenges', Trophy],
      ['/curriculum', 'Curriculum', BookOpen],
      ['/labs', 'Labs', FlaskConical],
      ['/projects', 'Projects', FolderKanban],
      ['/exam-prep', 'ExamPrep', GraduationCap],
    ],
  ],
  [
    'My Learning',
    [
      ['/lessons', 'My Lessons', Presentation],
      ['/homework', 'Homework', House],
      ['/classwork', 'Assignments', ClipboardList],
      ['/whiteboards', 'My Whiteboards', PenLine],
      ['/my-projects', 'My Projects', Folder],
      ['/progress', 'My Progress', ChartColumn],
    ],
  ],
] as const;

const teaching = [
  ['Overview', [['/dashboard', 'Dashboard', LayoutDashboard]]],
  [
    'Teaching',
    [
      ['/curriculum', 'Curriculum', BookOpen],
      ['/lessons', 'My Lessons', Presentation],
      ['/classes', 'My Classes', Users],
    ],
  ],
  [
    'Assessment',
    [
      ['/assessments', 'Assessments', ClipboardCheck],
      ['/reports', 'Reports', ChartColumn],
    ],
  ],
  [
    'Interactive tools',
    [
      ['/games', 'Games', Gamepad2],
      ['/whiteboard', 'Digital Whiteboard', PenLine],
      ['/tools', 'Tools', Wrench],
    ],
  ],
  ['Account', [['/settings', 'Settings', Settings]]],
] as const;
/** Pages that live inside another one. Their old addresses still open them. */
const inside: Record<string, string> = {
  '/planner': '/lessons',
  '/model': '/curriculum',
  '/do-now': '/assessments',
  '/assignments': '/assessments',
  '/exam-prep': '/reports',
  '/itcraft-live': '/games',
  '/activities': '/tools',
  '/projects': '/tools',
  '/challenges': '/tools',
  '/resources': '/tools',
  '/live': '/tools',
};
const guestMenu = [
  [
    'Workspace',
    [
      ['/dashboard', 'Dashboard', LayoutDashboard],
      ['/curriculum', 'Curriculum', BookOpen],
      ['/labs', 'Labs', FlaskConical],
      ['/projects', 'Projects', FolderKanban],
      ['/games', 'Games', Gamepad2],
      ['/challenges', 'Challenges', Trophy],
      ['/exam-prep', 'ExamPrep', GraduationCap],
    ],
  ],
  [
    'My work',
    [
      ['/my-projects', 'My Projects', Folder],
      ['/progress', 'Session Progress', ChartColumn],
    ],
  ],
] as const;
// Sidebar icon colours, shared with the dashboard cards (see platform.css).
const tones: Record<string, string> = {
  '': 'indigo',
  '/dashboard': 'indigo',
  '/class': 'violet',
  '/classes': 'violet',
  '/assignments': 'sky',
  '/classwork': 'sky',
  '/homework': 'orange',
  '/do-now': 'orange',
  '/lessons': 'violet',
  '/planner': 'emerald',
  '/projects': 'emerald',
  '/my-projects': 'emerald',
  '/games': 'violet',
  '/challenges': 'gold',
  '/curriculum': 'blue',
  '/labs': 'teal',
  '/exam-prep': 'pink',
  '/whiteboard': 'teal',
  '/whiteboards': 'teal',
  '/itcraft-live': 'orange',
  '/live': 'rose',
  '/reports': 'blue',
  '/progress': 'blue',
  '/assessments': 'sky',
  '/tools': 'emerald',
  '/settings': 'indigo',
  '/resources': 'pink',
};
function useRoot() {
  const { pathname } = useLocation();
  return pathname.startsWith('/teacher/')
    ? '/teacher'
    : pathname.startsWith('/guest/')
      ? '/guest'
      : '/dashboard';
}
function DashboardSidebar({ logout }: { logout: ReactNode }) {
  const root = useRoot();
  const { pathname } = useLocation();
  const { user, client } = useLearning();
  const waiting = Object.values(useWaiting(client, root === '/teacher' && teacher(user))).reduce((n, x) => n + x, 0);
  const home = root === '/teacher' && inside['/' + pathname.split('/')[2]];
  return (
    <aside className={'dash-sidebar' + (root === '/teacher' ? ' grouped' : '')}>
      {(root === '/teacher'
        ? teaching
        : root === '/guest'
          ? guestMenu
          : navigation
      ).map(([title, items]) => (
        <nav aria-label={title} key={title}>
          <div className="overline">{title}</div>
          {items.map(([path, label, Icon]) => (
            <NavLink
              key={path}
              aria-label={
                path === '/classes' && waiting
                  ? `${label}, ${waiting} waiting to join`
                  : label
              }
              title={label}
              data-tone={tones[path]}
              to={root + path}
              end={!path}
              className={({ isActive }) =>
                isActive || home === path ? 'active' : ''
              }
            >
              <Icon size={26} />
              <span>{label}</span>
              {path === '/classes' && waiting > 0 && (
                <b className="nav-count">{waiting}</b>
              )}
            </NavLink>
          ))}
        </nav>
      ))}
      <div className="sidebar-bottom">
        {root === '/guest' && (
          <>
            <Link to="/register">
              <Users size={26} />
              <span>Create free account</span>
            </Link>
            <Link to="/">
              <House size={26} />
              <span>Return to homepage</span>
            </Link>
          </>
        )}
        {root !== '/guest' && user?.app_metadata?.itcraft_admin === true && (
          <Link to="/content-admin" title="Content management">
            <Library size={26} />
            <span>Content management</span>
          </Link>
        )}
        {root !== '/teacher' && (
          <NavLink aria-label="Settings" title="Settings" to={root + '/settings'}>
            <Settings size={26} />
            <span>Settings</span>
          </NavLink>
        )}
        {logout}
      </div>
    </aside>
  );
}

function AccountMenu({ user, logout }: { user: User; logout: ReactNode }) {
  const menu = useMenu();
  const root = useRoot();
  const initials = (displayName(user) || (classAccount(user) ? 'Student' : user.email?.split('@')[0]) || '')
    .split(/[\s._+-]+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  return (
    <div className="account-menu" ref={menu.container}>
      <button
        aria-label="Account menu"
        ref={menu.trigger}
        aria-expanded={menu.open}
        onClick={menu.toggle}
      >
        <span>{initials}</span>
        <ChevronDown size={16} />
      </button>
      {menu.open && (
        <div className="account-options">
          <Link to={root + '/settings'}>Account settings</Link>
          {user.app_metadata?.itcraft_admin === true && (
            <Link to="/content-admin">Content management</Link>
          )}
          <Link to="/">Back to public website</Link>
          {logout}
        </div>
      )}
    </div>
  );
}

function DashboardLayout({
  user,
  logout,
  ...theme
}: ThemeProps & { user: User | null; logout: ReactNode }) {
  const root = useRoot(),
    { visitor } = useLearning();
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 1024);
  const drawer = useRef<HTMLDialogElement>(null);
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  useWhitePages(root === '/teacher');
  useEffect(() => {
    if (drawer.current?.open) drawer.current.close();
    if (main.current) main.current.scrollTop = 0;
  }, [pathname]);
  useEffect(() => {
    function resize() {
      if (window.innerWidth >= 768 && drawer.current?.open)
        drawer.current.close();
    }
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  return (
    <div className="dash-layout" data-collapsed={collapsed}>
      <header className="dash-header">
        <Brand />
        <button
          className="icon-btn desktop-toggle"
          aria-expanded={!collapsed}
          aria-label="Toggle sidebar"
          onClick={() => setCollapsed(!collapsed)}
        >
          <PanelLeft size={20} />
        </button>
        <button
          className="icon-btn mobile-menu"
          aria-label="Open sidebar"
          onClick={() => drawer.current?.showModal()}
        >
          <Menu />
        </button>
        <ThemeToggle {...theme} />
        {root === '/teacher' && <CreateMenu />}
        {user ? (
          <AccountMenu user={user} logout={logout} />
        ) : (
          <span>{visitor?.nickname || 'Guest'}</span>
        )}
      </header>
      <div className="desktop-sidebar">
        <DashboardSidebar logout={logout} />
      </div>
      <dialog
        ref={drawer}
        className="side-drawer"
        aria-label="Dashboard navigation"
        onClick={(e) => {
          if (
            onBackdrop(e) ||
            (e.target as Element).closest('a')
          )
            drawer.current?.close();
        }}
      >
        <button
          className="icon-btn"
          aria-label="Close sidebar"
          onClick={() => drawer.current?.close()}
        >
          <X />
        </button>
        <DashboardSidebar logout={logout} />
      </dialog>
      <main ref={main}>
        <div className="dash-content">
          <TeacherAccessNotice user={user} />
          {root === '/teacher' ? (
            <Teacher />
          ) : root === '/guest' || !user ? (
            <Guest toggle={theme.toggle} />
          ) : (
            <DashboardPages user={user} {...theme} />
          )}
        </div>
      </main>
    </div>
  );
}

export function Platform({
  children,
  user,
  logout,
  personal,
}: {
  children: ReactNode;
  user: User | null;
  logout: ReactNode;
  personal: boolean;
}) {
  const [theme, setTheme] = usePreference(
    'itcraft.theme',
    'light',
    (v): v is 'light' | 'dark' => v === 'light' || v === 'dark',
  );
  const controls = {
    dark: theme === 'dark',
    toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
  };
  return (
    <div className="platform" data-theme={theme}>
      {personal ? (
        <DashboardLayout user={user} logout={logout} {...controls} />
      ) : (
        <PublicLayout user={user} logout={logout} {...controls}>
          {children}
        </PublicLayout>
      )}
    </div>
  );
}
