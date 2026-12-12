import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { createWorkspace, WorkspaceContext } from '../data/workspace';
import { isPlatformPath, Platform, PersonalWorkspace } from '../platform';
import './auth.css';

function configuredClient() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key?.startsWith('sb_publishable_')) return null;
  try {
    // PKCE returns the verification code in the URL query, leaving HashRouter intact.
    return createClient(url, key, { auth: { flowType: 'pkce' } });
  } catch {
    return null;
  }
}

const client = configuredClient();
const verificationUrl = () => window.location.origin + window.location.pathname;

export function AuthGate({ children, authClient = client }: {
  children: ReactNode;
  authClient?: SupabaseClient | null;
}) {
  const [session, setSession] = useState<Session | null | undefined>(authClient ? undefined : null);
  const [signOutError, setSignOutError] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const location = useLocation();
  const user = session?.user.email_confirmed_at ? session.user : null;
  const workspace = useMemo(() => createWorkspace(user?.id), [user?.id]);

  useEffect(() => {
    if (!authClient) return;
    const { data } = authClient.auth.onAuthStateChange((_event, current) => setSession(current));
    return () => data.subscription.unsubscribe();
  }, [authClient]);

  if (session === undefined) return <main className="auth-card"><p role="status">Checking your session…</p></main>;

  const account = /^\/(account|dashboard|workspace)(\/|$)/.test(location.pathname);
  const registering = location.pathname === '/register';
  const authPage = registering || location.pathname === '/sign-in';
  if (account && !user) return <Navigate to="/sign-in" replace state={{ destination: location }} />;
  if (authPage && user) {
    const destination = location.state?.destination;
    const pathname = destination?.pathname;
    return <Navigate replace to={
      typeof pathname === 'string' && /^\/(account|dashboard|workspace)(\/|$)/.test(pathname)
        ? { pathname, search: destination.search, hash: destination.hash }
        : '/workspace'
    } />;
  }

  if (authPage) return <AccountForm key={location.pathname} client={authClient} registering={registering} />;

  async function signOut() {
    if (!authClient) return;
    setSigningOut(true);
    setSignOutError(false);
    try {
      const { error } = await authClient.auth.signOut({ scope: 'local' });
      if (error) setSignOutError(true);
    } catch {
      setSignOutError(true);
    } finally {
      setSigningOut(false);
    }
  }

  return <WorkspaceContext.Provider key={user?.id ?? 'guest'} value={workspace}>
    <aside className="auth-account" aria-label="Account">
      {!isPlatformPath(location.pathname) && <Link className="account-home" to="/">ITCraft Lab</Link>}
      {signOutError && <span role="alert">Could not sign out. Try again.</span>}
      {user ? <>
        {!isPlatformPath(location.pathname) && <Link to="/workspace">My Workspace</Link>}
        <button type="button" disabled={signingOut} onClick={() => void signOut()}>Sign out</button>
      </> : <>
        <Link to="/sign-in">Sign in</Link>
        <Link to="/register">Register</Link>
      </>}
    </aside>
    {account && user ? <Platform>
      <Routes>
        <Route path="/workspace/projects/:slug" element={<PersonalWorkspace email={user.email} teacher={user.user_metadata?.account_type === 'teacher'} />} />
        <Route path="/workspace" element={<PersonalWorkspace email={user.email} teacher={user.user_metadata?.account_type === 'teacher'} />} />
        <Route path="*" element={<Navigate replace to="/workspace" />} />
      </Routes>
    </Platform> : children}
  </WorkspaceContext.Provider>;
}

function AccountForm({ client, registering }: { client: SupabaseClient | null; registering: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const location = useLocation();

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
          email, password,
          options: {
            emailRedirectTo: verificationUrl(),
            data: { account_type: String(fields.get('account_type')) },
          },
        });
        if (result.error) setError(result.error.message);
        else setSent(true);
      } else {
        const result = await client.auth.signInWithPassword({ email, password });
        if (result.error?.code === 'email_not_confirmed' || result.data.user && !result.data.user.email_confirmed_at)
          setError('Verify your email using the confirmation link before signing in.');
        else if (result.error) setError('Could not sign in. Check your email and password.');
      }
    } catch {
      setError('Could not reach Supabase. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-card">
    <h1>{registering ? 'Create an ITCraft Lab account' : 'Sign in to ITCraft Lab'}</h1>
    {!client ? <p role="alert">Account access is unavailable on this deployment.</p> :
      sent ? <p role="status">Check your inbox. Follow the confirmation link to verify your email, then sign in.</p> :
      <form onSubmit={submit}>
        {registering && <label>Account type<select name="account_type">
          <option value="independent_learner">Independent learner</option>
          <option value="teacher">Teacher</option>
        </select></label>}
        <label>Email<input required name="email" type="email" autoComplete="username" /></label>
        <label>Password<input required name="password" type="password" minLength={registering ? 8 : undefined} autoComplete={registering ? 'new-password' : 'current-password'} /></label>
        {registering && <small>Use at least eight characters.</small>}
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Register' : 'Sign in'}</button>
      </form>}
    <nav>
      <Link to={registering ? '/sign-in' : '/register'} state={location.state}>{registering ? 'Sign in' : 'Register'}</Link>
      <Link to="/">Continue as guest</Link>
    </nav>
  </main>;
}
