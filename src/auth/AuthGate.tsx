import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { createWorkspace, WorkspaceContext } from '../data/workspace';
import { isPlatformPath, Platform } from '../platform';
import { LogOut } from 'lucide-react';
import { verificationMessages } from './startup';
import './auth.css';

const protectedPath = /^\/(account|dashboard|workspace)(\/|$)/;
const verificationUrl = () => window.location.origin + window.location.pathname;

export function AuthGate({
  children,
  authClient,
}: {
  children: ReactNode;
  authClient: SupabaseClient | null;
}) {
  const [session, setSession] = useState<Session | null | undefined>(authClient ? undefined : null);
  const [restored, setRestored] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const returnHome = useRef<(() => void) | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const user = session?.user.email_confirmed_at ? session.user : null;
  const workspace = useMemo(() => createWorkspace(user?.id, authClient), [user?.id, authClient]);

  useEffect(() => {
    const cloud = workspace.cloud;
    if (!cloud) return;
    void cloud.sync();
    const resume = () => { if (document.visibilityState === 'visible') void cloud.sync(); };
    const online = () => void cloud.push();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', online);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', online);
    };
  }, [workspace]);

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

  if (session === undefined)
    return (
      <main className="auth-card">
        <p role="status">Checking your session…</p>
      </main>
    );

  const account = protectedPath.test(location.pathname);
  const registering = location.pathname === '/register';
  const authPage = registering || ['/login', '/sign-in'].includes(location.pathname);
  const issue = new URLSearchParams(location.search).get('verification');
  const verificationError =
    issue && Object.keys(verificationMessages).includes(issue)
      ? verificationMessages[issue as keyof typeof verificationMessages]
      : undefined;
  if (account && !user) return <Navigate to="/login" replace state={{ destination: location }} />;
  if (authPage && user && !(restored && verificationError)) {
    const destination = location.state?.destination;
    const pathname = destination?.pathname;
    return (
      <Navigate
        replace
        to={
          typeof pathname === 'string' && protectedPath.test(pathname)
            ? { pathname, search: destination.search, hash: destination.hash }
            : '/dashboard'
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
      // Upload pending work first, then remove the account's cached projects
      // from this browser so the next person on a shared computer cannot read them.
      const cloud = workspace.cloud;
      const databases = workspace.databaseCloud;
      const synced = (cloud ? await cloud.flush() : true) && (databases ? await databases.flush() : true);
      if (!synced && !window.confirm('Some project changes have not reached your account yet. Sign out anyway? They will stay on this browser and upload next time you sign in here.')) {
        returnHome.current = null;
        return;
      }
      const { error } = await authClient.auth.signOut({ scope: 'local' });
      if (error) setSignOutError(true);
      else {
        if (cloud && synced) cloud.clearCache();
        if (databases && synced) {
          databases.clearCache();
          try { indexedDB.deleteDatabase(workspace.database); } catch { /* Nothing cached. */ }
        }
        returnHome.current?.();
      }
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
    <WorkspaceContext.Provider key={user?.id ?? 'guest'} value={workspace}>
      {account || authPage || isPlatformPath(location.pathname) ? (
        <Platform user={user} logout={logout} personal={account}>
          {authPage && user ? (
            <section className="auth-card">
              <p role="alert">{verificationError}</p>
              <Link to="/dashboard">Continue to your dashboard</Link>
            </section>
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
          {children}
        </>
      )}
    </WorkspaceContext.Provider>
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
      if (result.error) setError('Could not send another confirmation. Wait a minute and try again.');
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
    setBusy(true);
    setError('');
    try {
      if (registering) {
        const result = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: verificationUrl(),
            data: { account_type: String(fields.get('account_type')) },
          },
        });
        if (result.error) setError(result.error.message);
        else setSentTo(email);
      } else {
        const result = await client.auth.signInWithPassword({ email, password });
        if (
          result.error?.code === 'email_not_confirmed' ||
          (result.data.user && !result.data.user.email_confirmed_at)
        ) {
          setCanResend(true);
          setError('Verify your email using the confirmation link before signing in.');
        } else if (result.error)
          setError(
            result.error.status === 429
              ? 'Too many attempts. Wait a few minutes before trying again.'
              : 'Could not sign in. Check your email and password.',
          );
        else if (result.data.session?.user.email_confirmed_at) onSession(result.data.session);
        else setError('No verified session was returned. Please try signing in again.');
      }
    } catch {
      setError('Could not reach Supabase. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card">
      <h1>
        {sentTo
          ? 'Check your inbox'
          : registering
            ? 'Create an ITCraft Lab account'
            : 'Sign in to ITCraft Lab'}
      </h1>
      {!client ? (
        <p role="alert">Account access is unavailable on this deployment.</p>
      ) : sentTo ? (
        <div role="status">
          <p>
            Look for an ITCraft Lab confirmation email at <strong>{sentTo}</strong>. Check your spam
            folder if it is missing.
          </p>
          <p>
            Open the latest link in this same browser and profile to verify your email and go straight to
            your dashboard.
          </p>
          <p>
            If you opened the link on another device or already have an account, sign in with your email
            and password.
          </p>
        </div>
      ) : (
        <form onSubmit={submit}>
          {registering && (
            <label>
              Account type
              <select name="account_type">
                <option value="independent_learner">Independent learner</option>
                <option value="teacher">Teacher</option>
              </select>
            </label>
          )}
          <label>
            Email
            <input required ref={emailField} name="email" type="email" autoComplete="username" />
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
          {registering && <small>Use at least eight characters.</small>}
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={busy}>
            {busy ? 'Please wait…' : registering ? 'Register' : 'Sign in'}
          </button>
          {canResend && !registering && (
            <button type="button" onClick={resend} disabled={busy}>
              Resend confirmation email
            </button>
          )}
        </form>
      )}
      <nav>
        <Link to={registering ? '/login' : '/register'} state={location.state}>
          {registering ? 'Sign in' : 'Register'}
        </Link>
        <Link to="/">Continue as guest</Link>
      </nav>
    </section>
  );
}
