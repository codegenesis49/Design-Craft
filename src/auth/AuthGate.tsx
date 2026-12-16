import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { createWorkspace, WorkspaceContext } from '../data/workspace';
import { isPlatformPath, Platform } from '../platform';
import {
  Learning,
  classroom,
  teacher,
  home,
  useLearning,
  type Visitor,
} from '../learning/session';
import { Join } from '../learning/Join';
import {
  LogOut,
  Layers,
  UserRound,
  BookOpen,
  GraduationCap,
} from 'lucide-react';
import { verificationMessages } from './startup';
import { ForgotPassword } from './ForgotPassword';
import { TeacherAuth } from './TeacherAuth';
import './auth.css';

const JoinGame = lazy(() => import('../live/JoinGame'));
const JoinWhiteboard = lazy(() => import('../whiteboard/Join'));
const WhiteboardHost = lazy(() => import('../whiteboard/Host'));
const WhiteboardProjector = lazy(() => import('../whiteboard/Projector'));

const protectedPath = /^\/(account|dashboard|workspace|teacher)(\/|$)/;
const verificationUrl = () => window.location.origin + window.location.pathname;

export function AuthGate({
  children,
  authClient,
}: {
  children: ReactNode;
  authClient: SupabaseClient | null;
}) {
  const [session, setSession] = useState<Session | null | undefined>(
    authClient ? undefined : null,
  );
  const [restored, setRestored] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const returnHome = useRef<(() => void) | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const verified = session?.user.email_confirmed_at ? session.user : null;
  // The account role comes from the server-owned profiles table. It is used
  // here only to choose routes: every privileged request is re-checked by
  // public.is_teacher() in the database.
  const [profile, setProfile] = useState<{
    id: string;
    type: string | null;
  } | null>(null);
  useEffect(() => {
    if (!verified || !authClient) return;
    let live = true;
    let settled = false;
    const done = (type: string | null) => {
      if (!live || settled) return;
      settled = true;
      setProfile({ id: verified.id, type });
    };
    let query;
    try {
      query = authClient
        .from('profiles')
        .select('account_type')
        .eq('id', verified.id)
        .maybeSingle();
    } catch {
      done(null);
      return;
    }
    // Never hold the app on the session screen: fall back to the token's
    // role if the profile request is slow or retried after network errors.
    const timer = window.setTimeout(() => done(null), 4000);
    Promise.resolve(query).then(
      ({ data }) => done(data?.account_type ?? null),
      () => done(null),
    );
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [verified?.id, authClient]);
  const profileReady = !verified || profile?.id === verified.id;
  const user = useMemo(
    () =>
      verified && profile?.type === 'teacher'
        ? {
            ...verified,
            app_metadata: { ...verified.app_metadata, itcraft_role: 'teacher' },
          }
        : verified,
    [verified, profile],
  );
  const [guest, setGuest] = useState<Visitor | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem('itcraft.visitor') || 'null');
    } catch {
      return null;
    }
  });
  const visitor = user ? null : guest;
  function start(v: Visitor | null) {
    sessionStorage.removeItem('itcraft.assignment');
    sessionStorage.removeItem('class.error');
    sessionStorage.removeItem('itcraft.tasks');
    if (!v && guest?.ticket)
      void classroom(authClient, 'end', { ticket: guest.ticket }).catch(
        () => {},
      );
    if (v) sessionStorage.setItem('itcraft.visitor', JSON.stringify(v));
    else sessionStorage.removeItem('itcraft.visitor');
    setGuest(v);
  }
  useEffect(() => {
    if (user && guest) start(null);
  }, [user, guest]);
  const workspace = useMemo(
    () =>
      createWorkspace(
        user?.id ?? (visitor ? 'visitor-' + visitor.id : undefined),
        !!visitor && !visitor.ticket,
      ),
    [user?.id, visitor?.id],
  );

  useEffect(() => {
    if (!authClient) return;
    const { data } = authClient.auth.onAuthStateChange((event, current) => {
      setRestored(event === 'INITIAL_SESSION' && !!current);
      setSession(current);
      // Local logout fires before the server finishes revoking the session.
      // Navigate only on this transition so a later response cannot interrupt
      // a new page the user has already opened.
      if (!current && returnHome.current) {
        returnHome.current();
        returnHome.current = null;
      }
    });
    return () => data.subscription.unsubscribe();
  }, [authClient]);

  useEffect(() => {
    if (!visitor?.ticket) return;
    const activity = JSON.parse(
      sessionStorage.getItem('itcraft.tasks') || 'null',
    )?.activity;
    const prefix =
      activity === 'sql'
        ? '/sqlcraft/challenges/'
        : activity === 'j277'
          ? '/sqlcraft/j277/'
          : activity === 'form'
            ? '/formcraft/challenges/'
            : '/project/' + activity + '/';
    if (!location.pathname.startsWith(prefix)) {
      sessionStorage.removeItem('itcraft.assignment');
      sessionStorage.removeItem('itcraft.tasks');
    }
  }, [location.pathname, visitor?.ticket]);
  // Students join live games with a PIN and nickname only, signed in or not.
  if (location.pathname === '/join-game')
    return (
      <Suspense fallback={<p role="status">Loading…</p>}>
        <JoinGame client={authClient} />
      </Suspense>
    );
  if (session === undefined || !profileReady)
    return (
      <main className="auth-card">
        <p role="status">Checking your session…</p>
      </main>
    );

  const account = protectedPath.test(location.pathname);
  const joining = location.pathname === '/join-class';
  const teacherAccess = ['/teacher-access', '/teacher-sign-in'].includes(
    location.pathname,
  );
  const registering = location.pathname === '/register' || joining;
  const guestRoute = location.pathname.startsWith('/guest/');
  const teacherRoute = location.pathname.startsWith('/teacher/');
  if (location.pathname === '/reset-password' && !user)
    return <Navigate replace to="/login?verification=expired" />;
  if (guestRoute && user) return <Navigate replace to={home(user, null)} />;
  if (teacherRoute && user && !teacher(user))
    return <Navigate replace to="/dashboard" />;
  if (location.pathname === '/dashboard' && teacher(user))
    return <Navigate replace to="/teacher/dashboard" />;
  if (location.pathname === '/reset-password' && user && authClient)
    return (
      <Platform personal={false} user={user} logout={null}>
        <Reset client={authClient} />
      </Platform>
    );
  const authPage =
    registering ||
    teacherAccess ||
    ['/login', '/sign-in'].includes(location.pathname);
  const issue = new URLSearchParams(location.search).get('verification');
  const verificationError =
    issue && Object.keys(verificationMessages).includes(issue)
      ? verificationMessages[issue as keyof typeof verificationMessages]
      : undefined;
  if (
    account &&
    !user &&
    (!visitor?.ticket || !location.pathname.startsWith('/dashboard'))
  )
    return <Navigate to="/login" replace state={{ destination: location }} />;
  // Digital Whiteboard: pupils join with a code and a name, signed in or not.
  if (location.pathname === '/whiteboard/join')
    return (
      <Suspense fallback={<p role="status">Loading…</p>}>
        <JoinWhiteboard
          client={authClient}
          displayName={
            user && !teacher(user)
              ? String(user.user_metadata?.display_name ?? '').slice(0, 24)
              : ''
          }
        />
      </Suspense>
    );
  // The live teacher dashboard and classroom display use the full screen.
  // Only teachers reach them (checked above); the server checks again.
  const whiteboardScreen =
    /^\/teacher\/whiteboard\/(host|project)\/[\w-]+$/.exec(location.pathname);
  if (whiteboardScreen && teacher(user))
    return (
      <Suspense fallback={<p role="status">Loading Digital Whiteboard…</p>}>
        {whiteboardScreen[1] === 'host' ? (
          <WhiteboardHost client={authClient} />
        ) : (
          <WhiteboardProjector client={authClient} />
        )}
      </Suspense>
    );
  if (authPage && user && !(restored && verificationError)) {
    const destination = location.state?.destination;
    const pathname = destination?.pathname;
    return (
      <Navigate
        replace
        to={
          typeof pathname === 'string' && protectedPath.test(pathname)
            ? { pathname, search: destination.search, hash: destination.hash }
            : home(user, null)
        }
      />
    );
  }

  async function signOut() {
    if (!authClient) return;
    returnHome.current = () => navigate('/', { replace: true });
    setSigningOut(true);
    setSignOutError(false);
    try {
      const { error } = await authClient.auth.signOut({ scope: 'local' });
      if (error) setSignOutError(true);
      else returnHome.current?.();
    } catch {
      setSignOutError(true);
    } finally {
      returnHome.current = null;
      setSigningOut(false);
    }
  }

  const logout = (
    <>
      {signOutError && <span role="alert">Could not sign out. Try again.</span>}
      <button
        type="button"
        title="Sign out"
        aria-label="Sign out"
        disabled={signingOut}
        onClick={() => void signOut()}
      >
        <LogOut size={18} />
        <span>Sign out</span>
      </button>
    </>
  );
  return (
    <Learning.Provider value={{ user, client: authClient, visitor, start }}>
      <WorkspaceContext.Provider
        key={user?.id ?? visitor?.id ?? 'guest'}
        value={workspace}
      >
        {guestRoute ||
        account ||
        authPage ||
        isPlatformPath(location.pathname) ? (
          <Platform
            user={user}
            logout={
              user ? (
                logout
              ) : (
                <button
                  onClick={() => {
                    if (visitor && !visitor.ticket) {
                      if (
                        !confirm(
                          'End this temporary workspace? Export any databases you need first.',
                        )
                      )
                        return;

                      workspace.clearTemporary();
                    }
                    start(null);
                    navigate('/');
                  }}
                >
                  <LogOut size={18} /> <span>End session</span>
                </button>
              )
            }
            personal={account || guestRoute}
          >
            {authPage && user ? (
              <section className="auth-card">
                <p role="alert">{verificationError}</p>
                <Link to="/dashboard">Continue to your dashboard</Link>
              </section>
            ) : teacherAccess ? (
              <TeacherAuth
                key={location.pathname}
                client={authClient}
                initialMode={
                  location.pathname === '/teacher-sign-in'
                    ? 'signin'
                    : 'register'
                }
                onSession={setSession}
              />
            ) : authPage ? (
              <AccountForm
                key={location.key}
                client={authClient}
                registering={registering}
                initialError={verificationError}
                onSession={setSession}
              />
            ) : (
              children
            )}
          </Platform>
        ) : (
          <>
            {!/^\/(sqlcraft|formcraft|project)(\/|$)/.test(
              location.pathname,
            ) && (
              <aside className="auth-account" aria-label="Account">
                <Link className="account-home" to="/">
                  ITCraft Lab
                </Link>
                {user ? (
                  <>
                    <Link to="/dashboard">My Workspace</Link>
                    {logout}
                  </>
                ) : (
                  <>
                    <Link to="/login">Sign in</Link>
                    <Link to="/register">Register</Link>
                  </>
                )}
              </aside>
            )}
            {visitor?.ticket && <SyncNotice />}
            {children}
          </>
        )}
      </WorkspaceContext.Provider>
    </Learning.Provider>
  );
}

function AccountForm({
  client,
  registering,
  initialError,
  onSession,
}: {
  client: SupabaseClient | null;
  registering: boolean;
  initialError?: string;
  onSession: (session: Session) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError ?? '');
  const [canResend, setCanResend] = useState(!!initialError);
  const [sentTo, setSentTo] = useState('');
  const location = useLocation();

  const { start } = useLearning();
  const navigate = useNavigate();
  const [role, setRole] = useState(
    location.pathname === '/join-class' ? 'student' : 'guest',
  );
  const [independent, setIndependent] = useState(false);
  const [forgotting, setForgotting] = useState(false);
  const emailField = useRef<HTMLInputElement>(null);

  async function resend() {
    if (!client || busy || !emailField.current?.reportValidity()) return;
    const email = emailField.current.value.trim();
    setBusy(true);
    setError('');
    try {
      const result = await client.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: verificationUrl() },
      });
      if (result.error)
        setError(
          'Could not send another confirmation. Wait a minute and try again.',
        );
      else setSentTo(email);
    } catch {
      setError('Could not reach Supabase. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get('email')).trim();
    const password = String(fields.get('password'));
    if (registering && password !== fields.get('confirm')) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (registering) {
        const result = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: verificationUrl(),
            data: {
              account_type:
                role === 'teacher' ? 'teacher' : 'independent_learner',
              display_name: String(fields.get('display_name')).trim(),
            },
          },
        });
        if (result.error) setError(result.error.message);
        // Supabase answers a repeated sign-up for a confirmed address with a
        // placeholder user that has no identities, and sends no email.
        else if (result.data.user && result.data.user.identities?.length === 0)
          setError(
            'An account already exists for this email. Sign in instead, or use Forgot password if you need a new one. No new confirmation email was sent.',
          );
        else setSentTo(email);
      } else {
        const result = await client.auth.signInWithPassword({
          email,
          password,
        });
        if (
          result.error?.code === 'email_not_confirmed' ||
          (result.data.user && !result.data.user.email_confirmed_at)
        ) {
          setCanResend(true);
          setError(
            'Verify your email using the confirmation link before signing in.',
          );
        } else if (result.error)
          setError(
            result.error.status === 429
              ? 'Too many attempts. Wait a few minutes before trying again.'
              : 'Could not sign in. Check your email and password.',
          );
        else if (result.data.session?.user.email_confirmed_at)
          onSession(result.data.session);
        else
          setError(
            'No verified session was returned. Please try signing in again.',
          );
      }
    } catch {
      setError('Could not reach Supabase. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (registering && role === 'teacher' && !sentTo)
    return (
      <TeacherAuth
        client={client}
        onSession={onSession}
        onBack={() => setRole('guest')}
      />
    );
  return (
    <section className="auth-card">
      <header>
        <Layers size={48} />
        <h1>
          {sentTo
            ? 'Check your inbox'
            : registering
              ? 'Welcome to ITCraft Lab'
              : 'Welcome back'}
        </h1>
        {registering && !sentTo && (
          <p>Choose how you would like to get started.</p>
        )}
      </header>
      {registering && !sentTo && (
        <>
          <div className="role-picker" role="group" aria-label="Account type">
            {(
              [
                ['guest', UserRound],
                ['student', BookOpen],
                ['teacher', GraduationCap],
              ] as const
            ).map(([key, Icon]) => (
              <button
                key={key}
                aria-pressed={role === key}
                onClick={() => {
                  setRole(key);
                  setError('');
                }}
              >
                <Icon size={26} />
                {key[0].toUpperCase() + key.slice(1)}
              </button>
            ))}
          </div>
          {role === 'student' && (
            <div className="segments">
              <button
                aria-pressed={!independent}
                onClick={() => setIndependent(false)}
              >
                Join a class
              </button>
              <button
                aria-pressed={independent}
                onClick={() => setIndependent(true)}
              >
                Independent learner
              </button>
            </div>
          )}
        </>
      )}
      {registering && !sentTo && role === 'guest' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start({
              id: crypto.randomUUID(),
              nickname: String(
                new FormData(e.currentTarget).get('nickname'),
              ).trim(),
            });
            navigate('/guest/dashboard');
          }}
        >
          <h2>Explore as a guest</h2>
          <p>No email address or password required.</p>
          <label>
            Fictional nickname (optional)
            <input name="nickname" maxLength={32} />
          </label>
          <button>Start exploring</button>
          <small>
            Your temporary workspace will be created automatically. Closing this
            tab ends access. Export work you want to keep.
          </small>
        </form>
      ) : registering && role === 'student' && !independent ? (
        <Join />
      ) : !client ? (
        <p role="alert">Account access is unavailable on this deployment.</p>
      ) : forgotting && !registering ? (
        <ForgotPassword
          client={client}
          initialEmail={emailField.current?.value ?? ''}
          onBack={() => setForgotting(false)}
        />
      ) : sentTo ? (
        <div role="status">
          <p>
            Look for an ITCraft Lab confirmation email at{' '}
            <strong>{sentTo}</strong>. Check your spam folder if it is missing.
          </p>
          <p>
            Open the latest link in this same browser and profile to verify your
            email and go straight to your dashboard.
          </p>
          <p>
            If you opened the link on another device or already have an account,
            sign in with your email and password.
          </p>
        </div>
      ) : (
        <form onSubmit={submit}>
          {registering && (
            <>
              <h2>
                {role === 'teacher'
                  ? 'Create a teacher account'
                  : 'Create your learner account'}
              </h2>
              {role === 'teacher' && (
                <small>
                  Teacher tools require separate approval after email
                  verification.
                </small>
              )}
              <label>
                Display name
                <input
                  required
                  name="display_name"
                  maxLength={60}
                  pattern=".*\S.*"
                />
              </label>
            </>
          )}
          <label>
            Email
            <input
              required
              ref={emailField}
              name="email"
              type="email"
              autoComplete="username"
            />
          </label>
          <label>
            Password
            <input
              required
              name="password"
              type="password"
              minLength={registering ? 8 : undefined}
              autoComplete={registering ? 'new-password' : 'current-password'}
            />
          </label>
          {registering && (
            <>
              <small>Use at least eight characters.</small>
              <label>
                Confirm password
                <input
                  type="password"
                  required
                  name="confirm"
                  autoComplete="new-password"
                />
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={busy}>
            {busy
              ? 'Please wait…'
              : registering
                ? role === 'teacher'
                  ? 'Create teacher account'
                  : 'Create account'
                : 'Sign in'}
          </button>
          {!registering && (
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => setForgotting(true)}
            >
              Forgot password?
            </button>
          )}
          {canResend && !registering && (
            <button type="button" onClick={resend} disabled={busy}>
              Resend confirmation email
            </button>
          )}
        </form>
      )}
      <nav>
        <Link to={registering ? '/login' : '/register'} state={location.state}>
          {registering ? 'Sign in' : 'Create account'}
        </Link>
        <Link to="/guest/dashboard">Continue as guest</Link>
        {!registering && (
          <Link to="/join-class">Join or resume class session</Link>
        )}
        {!registering && <Link to="/teacher-sign-in">Teacher sign in</Link>}
      </nav>
    </section>
  );
}

function Reset({ client }: { client: SupabaseClient }) {
  const [error, setError] = useState(''),
    navigate = useNavigate();
  return (
    <form
      className="auth-card"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        if (data.get('pass') !== data.get('repeat'))
          return setError('Passwords must match.');
        const { error } = await client.auth.updateUser({
          password: String(data.get('pass')),
        });
        if (error) setError(error.message);
        else navigate('/dashboard', { replace: true });
      }}
    >
      <h1>Reset password</h1>
      <label>
        New password
        <input name="pass" type="password" required minLength={8} />
      </label>
      <label>
        Confirm password
        <input type="password" name="repeat" required />
      </label>
      <button>Save password</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function SyncNotice() {
  const [status, set] = useState(sessionStorage.getItem('class.error'));
  useEffect(() => {
    const refresh = () => set(sessionStorage.getItem('class.error'));
    window.addEventListener('class-sync', refresh);
    return () => window.removeEventListener('class-sync', refresh);
  }, []);
  return status ? (
    <div className="sync-notice" role="alert">
      {status}
    </div>
  ) : null;
}
