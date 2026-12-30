import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { lazyPage } from '../shared/updates';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { createWorkspace, WorkspaceContext } from '../data/workspace';
import { isPlatformPath, Platform } from '../platform';
import {
  Learning,
  classroom,
  classroomEnabled,
  teacher,
  browserGuest,
  guestPage,
  home,
  temporaryGuest,
  useLearning,
  type Visitor,
} from '../learning/session';
import { Join } from '../learning/Join';
import { LogOut, UserRound, BookOpen, GraduationCap } from 'lucide-react';
import { resetMessages, verificationMessages } from './startup';
import { destination, forget, recall, remember } from './pending';
import {
  clearPersonalLeftovers,
  forgetSession,
  guestHostExpired,
  noteAccount,
} from './leave';
import { useUsage } from '../shared/usage';
import { useTeacherPrint } from '../shared/teacherPrint';
import { ForgotPassword } from './ForgotPassword';
import { emailProblem, ResendEmail } from './ResendEmail';
import { PasswordField, AuthShell } from './AuthShell';
import { ResetPassword } from './ResetPassword';
import { TeacherAuth } from './TeacherAuth';
import { classAccount, noteWay, usedClassAccount, type Tokens } from '../classroom/api';
import { ClassSignIn, Joined, JoinClass, UseResetCode, type Enter } from './ClassAccount';
import './auth.css';

const JoinGame = lazyPage(() => import('../live/JoinGame'));
const JoinWhiteboard = lazyPage(() => import('../whiteboard/Join'));
const WhiteboardHost = lazyPage(() => import('../whiteboard/Host'));
const WhiteboardProjector = lazyPage(() => import('../whiteboard/Projector'));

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
  const [arriving, setArriving] = useState(false);
  const returnHome = useRef<(() => void) | null>(null);
  // Carried between sign in and password reset in memory only, so no address
  // is left in the history of a shared computer.
  const typedEmail = useRef('');
  const location = useLocation();
  const navigate = useNavigate();
  useUsage(location.pathname);
  const verified = session?.user.email_confirmed_at ? session.user : null;
  const profileReady = true;
  const user = verified && !verified.is_anonymous ? verified : null;
  useTeacherPrint(user, location.pathname);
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
    if (user) typedEmail.current = '';
    if (user && guest) start(null);
  }, [user, guest]);
  // Opening the guest dashboard starts a guest session, so every other page
  // knows the person is a guest and does not ask them to sign in. `guest` is
  // left out of the list: ending the session must not start another one.
  const ready = session !== undefined;
  const onGuestPage = location.pathname.startsWith('/guest/');
  useEffect(() => {
    if (ready && onGuestPage && !user && !guest) start(browserGuest);
  }, [ready, onGuestPage, !user]);
  // The page kept for after sign-up has been reached.
  useEffect(() => {
    if (user && recall()?.split('?')[0] === location.pathname) forget();
  }, [user, location.pathname]);
  const workspace = useMemo(
    () =>
      createWorkspace(
        user?.id ??
          (visitor && !visitor.browser ? 'visitor-' + visitor.id : undefined),
        temporaryGuest(visitor),
      ),
    [user?.id, visitor?.id],
  );

  useEffect(() => {
    if (!authClient) return;
    const { data } = authClient.auth.onAuthStateChange((event, current) => {
      setRestored(event === 'INITIAL_SESSION' && !!current);
      if (current && !current.user.is_anonymous) noteAccount(current.user.id);
      // Supabase asks for no other auth call inside this callback.
      if (event === 'INITIAL_SESSION' && guestHostExpired(current?.user))
        setTimeout(() => void authClient.auth.signOut({ scope: 'local' }), 0);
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
  if (session === undefined || !profileReady || arriving)
    return (
      <main className="auth-card">
        <p role="status">{arriving ? 'Opening your account…' : 'Checking your session…'}</p>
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
  // Accounts made by joining a class have no email to reset by.
  if (location.pathname === '/reset-password' && classAccount(user))
    return <Navigate replace to="/reset-code" />;
  if (location.pathname === '/reset-password' && !user)
    return <Navigate replace to="/forgot-password?problem=expired" />;
  if (guestRoute && user) return <Navigate replace to={home(user, null)} />;
  if (teacherRoute && user && !teacher(user))
    return <Navigate replace to="/dashboard" />;
  if (location.pathname === '/dashboard' && teacher(user))
    return <Navigate replace to="/teacher/dashboard" />;
  if (location.pathname === '/reset-password' && user && authClient)
    return (
      <Platform personal={false} user={user} logout={null}>
        <ResetPassword
          client={authClient}
          email={user.email ?? ''}
          next={home(user, null)}
        />
      </Platform>
    );
  const forgotting = location.pathname === '/forgot-password';
  const joinPage = /^\/join(\/[\w-]*)?$/.test(location.pathname);
  const joined = location.pathname === '/joined';
  if (joined && !user) return <Navigate replace to="/login?with=class" />;
  if (joined && teacher(user))
    return <Navigate replace to="/teacher/classes" />;
  const classPage =
    joinPage || joined || location.pathname === '/reset-code';
  const authPage =
    classPage ||
    registering ||
    forgotting ||
    teacherAccess ||
    ['/login', '/sign-in'].includes(location.pathname);
  const issue = new URLSearchParams(location.search).get('verification');
  const verificationError =
    issue && Object.keys(verificationMessages).includes(issue)
      ? verificationMessages[issue as keyof typeof verificationMessages]
      : undefined;
  const forGuest =
    visitor && !visitor.ticket ? guestPage(location.pathname) : null;
  if (forGuest) return <Navigate replace to={forGuest + location.search} />;
  if (
    account &&
    !user &&
    (!visitor?.ticket || !location.pathname.startsWith('/dashboard'))
  )
    return (
      <Navigate
        // Class links from before /join: most pupils opening one are new.
        to={
          location.pathname === '/dashboard/class' &&
          new URLSearchParams(location.search).get('code')
            ? '/join/' +
              encodeURIComponent(
                new URLSearchParams(location.search).get('code')!,
              )
            : '/login'
        }
        replace
        state={{ destination: location }}
      />
    );
  // Digital Whiteboard: pupils join with a code and a name, signed in or not.
  if (location.pathname === '/whiteboard/join')
    return (
      <Suspense fallback={<p role="status">Loading…</p>}>
        <JoinWhiteboard
          client={authClient}
          account={!user ? 'none' : teacher(user) ? 'teacher' : 'pupil'}
          displayName={
            user && !teacher(user)
              ? String(user.user_metadata?.display_name ?? '')
                  .slice(0, 24)
                  .trim()
              : ''
          }
        />
      </Suspense>
    );
  // The live teacher dashboard and classroom display use the full screen.
  // Only teachers reach them (checked above); the server checks again.
  const whiteboardScreen =
    /^\/(?:teacher|host)\/whiteboard\/(host|project)\/[\w-]+$/.exec(
      location.pathname,
    );
  if (
    whiteboardScreen &&
    (teacher(user) ||
      (location.pathname.startsWith('/host/') &&
        (user || session?.user.is_anonymous)))
  )
    return (
      <Suspense fallback={<p role="status">Loading Digital Whiteboard…</p>}>
        {whiteboardScreen[1] === 'host' ? (
          <WhiteboardHost client={authClient} />
        ) : (
          <WhiteboardProjector client={authClient} />
        )}
      </Suspense>
    );
  // Lessons in progress also use the full screen, with the pupil's or
  // teacher's own workspace around them.
  const lessonScreen =
    /^\/lesson(\/|$)/.test(location.pathname) ||
    /^\/teacher\/(lessons\/(live|project|print|edit)|papers)\/[\w-]+$|^\/teacher\/assessments\/new$/.test(
      location.pathname,
    );
  // Someone whose reset link ran out may still be signed in here.
  if (authPage && !classPage && !forgotting && user && !(restored && verificationError)) {
    const kept = teacher(user) ? null : recall();
    return (
      <Navigate
        replace
        to={
          destination(location.state?.destination) ?? kept ?? home(user, null)
        }
      />
    );
  }

  function openReset(email: string) {
    typedEmail.current = email.trim();
    navigate('/forgot-password', {
      state: {
        destination: location.state?.destination,
        teacher: teacherAccess || location.state?.teacher,
      },
    });
  }

  /** A session made by the account function, for the page it leads to. */
  const enter: Enter = async (tokens: Tokens, to: string) => {
    if (!authClient) return;
    setArriving(true);
    try {
      const { error } = await authClient.auth.setSession(tokens);
      navigate(error ? '/login?with=class' : to, { replace: true });
    } catch {
      navigate('/login?with=class', { replace: true });
    } finally {
      setArriving(false);
    }
  };

  async function signOut() {
    if (!authClient) return;
    returnHome.current = () => navigate('/', { replace: true });
    setSigningOut(true);
    setSignOutError(false);
    try {
      const { error } = await authClient.auth.signOut({ scope: 'local' });
      if (error) throw error;
      clearPersonalLeftovers();
      returnHome.current?.();
    } catch {
      // Offline: end the session on this computer without the server.
      forgetSession();
      clearPersonalLeftovers();
      if (Object.keys(localStorage).some((k) => /^sb-.+-auth-token/.test(k)))
        setSignOutError(true);
      else {
        window.location.hash = '#/';
        window.location.reload();
      }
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
        <LogOut size={26} />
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
        {!lessonScreen &&
        (guestRoute ||
          account ||
          authPage ||
          isPlatformPath(location.pathname)) ? (
          <Platform
            user={user}
            logout={
              user ? (
                logout
              ) : (
                <button
                  onClick={() => {
                    if (temporaryGuest(visitor)) {
                      if (
                        !confirm(
                          'End this temporary workspace? Export any databases you need first.',
                        )
                      )
                        return;

                      workspace.clearTemporary();
                    }
                    start(null);
                    // A guest whiteboard host also has a temporary sign-in.
                    if (session?.user.is_anonymous)
                      void authClient?.auth.signOut({ scope: 'local' });
                    clearPersonalLeftovers();
                    navigate('/');
                  }}
                >
                  <LogOut size={18} /> <span>Sign out</span>
                </button>
              )
            }
            personal={account || guestRoute}
          >
            {classPage ? (
              <AuthShell>
                {joined && user ? (
                  <Joined client={authClient} user={user} logout={logout} />
                ) : joinPage ? (
                  <JoinClass client={authClient} user={user} enter={enter} />
                ) : (
                  <UseResetCode client={authClient} enter={enter} />
                )}
              </AuthShell>
            ) : forgotting ? (
              <AuthShell>
                <ForgotPassword
                  key={location.search}
                  client={authClient}
                  initialEmail={typedEmail.current}
                  problem={
                    resetMessages[
                      new URLSearchParams(location.search).get(
                        'problem',
                      ) as keyof typeof resetMessages
                    ]
                  }
                  onBack={(email) => {
                    typedEmail.current = email;
                    navigate(
                      location.state?.teacher ? '/teacher-sign-in' : '/login',
                      { state: { destination: location.state?.destination } },
                    );
                  }}
                />
              </AuthShell>
            ) : authPage && user ? (
              <AuthShell>
                <section className="auth-card">
                  <header>
                    <h1>You are already signed in</h1>
                  </header>
                  <p role="alert">{verificationError}</p>
                  <Link className="action primary" to="/dashboard">
                    Continue to your dashboard
                  </Link>
                </section>
              </AuthShell>
            ) : teacherAccess ? (
              <AuthShell>
                <TeacherAuth
                  key={location.pathname}
                  client={authClient}
                  initialEmail={typedEmail.current}
                  onForgot={openReset}
                  initialMode={
                    location.pathname === '/teacher-sign-in'
                      ? 'signin'
                      : 'register'
                  }
                  onSession={setSession}
                />
              </AuthShell>
            ) : authPage ? (
              <AuthShell>
                <AccountForm
                  initialEmail={typedEmail.current}
                  onForgot={openReset}
                  enter={enter}
                  key={location.key}
                  client={authClient}
                  registering={registering}
                  initialError={verificationError}
                  onSession={setSession}
                />
              </AuthShell>
            ) : (
              children
            )}
          </Platform>
        ) : (
          <>
            {!lessonScreen &&
              !/^\/(sqlcraft|formcraft|project)(\/|$)/.test(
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
                  ) : visitor ? (
                    <Link to={home(null, visitor)}>Dashboard</Link>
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
  initialEmail,
  onForgot,
  enter,
  onSession,
}: {
  enter: Enter;
  client: SupabaseClient | null;
  registering: boolean;
  initialError?: string;
  initialEmail: string;
  onForgot: (email: string) => void;
  onSession: (session: Session) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError ?? '');
  const [canResend, setCanResend] = useState(!!initialError);
  const [sentTo, setSentTo] = useState('');
  const location = useLocation();

  const { start } = useLearning();
  const navigate = useNavigate();
  // Pupils sent here by a homework, class or whiteboard link return to it.
  const next = destination(location.state?.destination);
  const query = new URLSearchParams(location.search);
  const forHomework = !!next?.pathname.startsWith('/h/');
  const classCode =
    (next?.pathname === '/dashboard/class' &&
      new URLSearchParams(next.search).get('code')) ||
    query.get('code') ||
    '';
  const [role, setRole] = useState(
    location.pathname === '/join-class' ||
      query.get('role') === 'student' ||
      forHomework ||
      classCode
      ? 'student'
      : 'guest',
  );
  const [independent, setIndependent] = useState(false);
  const [byClass, setByClass] = useState(
    () => !initialError && (query.get('with') === 'class' || usedClassAccount()),
  );
  const emailField = useRef<HTMLInputElement>(null);

  const sendAgain = (email: string) =>
    client!.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: verificationUrl() },
    });

  async function resend() {
    if (!client || busy || !emailField.current?.reportValidity()) return;
    const email = emailField.current.value.trim();
    setBusy(true);
    setError('');
    try {
      const result = await sendAgain(email);
      if (result.error)
        setError(
          emailProblem(result.error) ??
            'Could not send another confirmation. Wait a minute and try again.',
        );
      else setSentTo(email);
    } catch {
      setError('Could not reach the server. Please try again.');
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
    const first = String(fields.get('first_name') ?? '').trim();
    const last = String(fields.get('last_name') ?? '').trim();
    const code = String(fields.get('class_code') ?? '').replace(/\s/g, '');
    setBusy(true);
    setError('');
    try {
      if (registering) {
        // Kept until the confirmation email has been opened.
        if (/^[\w-]+$/.test(code))
          remember({ pathname: '/dashboard/class', search: '?code=' + code });
        else if (next) remember(next);
        const result = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: verificationUrl(),
            data: {
              account_type: 'independent_learner',
              first_name: first,
              last_name: last,
              display_name: (first + ' ' + last).slice(0, 60).trim(),
            },
          },
        });
        if (result.error)
          setError(emailProblem(result.error) ?? result.error.message);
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
        else if (result.data.session?.user.email_confirmed_at) {
          noteWay('email');
          onSession(result.data.session);
        }
        else
          setError(
            'No verified session was returned. Please try signing in again.',
          );
      }
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (registering && role === 'teacher' && !sentTo)
    return (
      <TeacherAuth
        client={client}
        onSession={onSession}
        onForgot={onForgot}
        onBack={() => setRole('guest')}
      />
    );
  return (
    <section className="auth-card">
      <header>
        <h1>
          {sentTo
            ? 'Check your inbox'
            : registering
              ? 'Welcome to ITCraft Lab'
              : 'Welcome back'}
        </h1>
        {!sentTo && (
          <p>
            {registering
              ? 'Choose how you would like to get started.'
              : 'Sign in to your ITCraft Lab account.'}
          </p>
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
          {role === 'student' && !classroomEnabled && (
            <div className="auth-join">
              <p>
                <strong>Has your teacher given you a class code?</strong> You do
                not need an email address.
              </p>
              <Link className="action primary" to={'/join' + (classCode ? '/' + encodeURIComponent(classCode) : '')}>
                Join a class
              </Link>
            </div>
          )}
          {role === 'student' && classroomEnabled && (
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
          <button className="primary">Start exploring</button>
          <small>
            Your temporary workspace will be created automatically. Closing this
            tab ends access. Export work you want to keep.
          </small>
        </form>
      ) : registering &&
        role === 'student' &&
        classroomEnabled &&
        !independent ? (
        <Join />
      ) : !client ? (
        <p role="alert">Account access is unavailable on this deployment.</p>
      ) : sentTo ? (
        <>
          <div role="status">
            <p>
              Look for an ITCraft Lab confirmation email at{' '}
              <strong>{sentTo}</strong>. Check your spam folder if it is
              missing.
            </p>
            <p>
              Open the latest link in this same browser and profile to verify
              your email and go straight to{' '}
              {forHomework ? 'your homework' : 'your dashboard'}.
            </p>
            <p>
              If you opened the link on another device or already have an
              account, sign in with your email and password.
            </p>
          </div>
          <ResendEmail send={() => sendAgain(sentTo)} />
        </>
      ) : (
        <>
        {!registering && (
          <div className="segments" role="group" aria-label="How you sign in">
            <button type="button" aria-pressed={!byClass} onClick={() => setByClass(false)}>
              Email address
            </button>
            <button type="button" aria-pressed={byClass} onClick={() => setByClass(true)}>
              Student login ID
            </button>
          </div>
        )}
        {!registering && byClass ? (
          <ClassSignIn
            client={client}
            enter={enter}
            to={
              next
                ? next.pathname + (next.search ?? '')
                : recall() ?? '/dashboard'
            }
          />
        ) : (
        <form onSubmit={submit}>
          {registering && (
            <>
              <h2>Create an account with an email</h2>
              <small>
                Use your real name. Your teacher sees it next to your work.
              </small>
              <label>
                First name
                <input
                  required
                  name="first_name"
                  maxLength={40}
                  pattern=".*\S.*"
                  autoComplete="given-name"
                />
              </label>
              <label>
                Last name
                <input
                  required
                  name="last_name"
                  maxLength={40}
                  pattern=".*\S.*"
                  autoComplete="family-name"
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
              defaultValue={initialEmail}
            />
          </label>
          <PasswordField
            name="password"
            label="Password"
            minLength={registering ? 8 : undefined}
            hint={registering ? 'Use at least eight characters.' : undefined}
            autoComplete={registering ? 'new-password' : 'current-password'}
          />
          {!registering && (
            <button
              type="button"
              className="plain forgot"
              disabled={busy}
              onClick={() => onForgot(emailField.current?.value ?? '')}
            >
              Forgot password?
            </button>
          )}
          {registering && (
            <>
              <PasswordField
                name="confirm"
                label="Confirm password"
                autoComplete="new-password"
              />
              {!forHomework && !classroomEnabled && (
                <label>
                  Class code (optional)
                  <input
                    name="class_code"
                    maxLength={20}
                    autoComplete="off"
                    defaultValue={classCode}
                  />
                </label>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'}
          </button>
          {canResend && !registering && (
            <button
              type="button"
              className="quiet"
              onClick={resend}
              disabled={busy}
            >
              Resend confirmation email
            </button>
          )}
        </form>
        )}
        </>
      )}
      <nav aria-label="Other ways in">
        <p>
          {registering ? 'Already have an account?' : 'New to ITCraft Lab?'}{' '}
          <Link
            to={registering ? '/login' : '/register'}
            state={location.state}
          >
            {registering ? 'Sign in' : 'Create account'}
          </Link>
        </p>
        {!registering && (
          <>
            {!classroomEnabled && (
              <p>
                Have a class code? <Link to="/join">Join a class</Link>
              </p>
            )}
            <p>
              Teaching a class?{' '}
              <Link to="/teacher-sign-in">Teacher sign in</Link>
            </p>
            {classroomEnabled && (
              <p>
                Have a class code?{' '}
                <Link to="/join-class">Join or resume class session</Link>
              </p>
            )}
            <Link className="action outline" to="/guest/dashboard">
              Continue as guest
            </Link>
          </>
        )}
      </nav>
    </section>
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
