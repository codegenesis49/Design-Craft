// Joining a class and signing in without an email address, and the page a
// student sees while their teacher has not let them in yet.
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { account, classAccount, classroom, cleanCode, noteWay, Problem, type Entered, type Invite, type Me, type Tokens } from '../classroom/api';
import { teacher } from '../learning/session';
import { PasswordField } from './AuthShell';
import { recall } from './pending';

type Client = SupabaseClient | null;
/** Puts a new session in place and opens a page for it. */
export type Enter = (session: Tokens, to: string) => Promise<void>;

/** A form that sends its fields once and shows what was wrong. */
function useSend() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem>();
  const alert = useRef<HTMLParagraphElement>(null);
  async function send(run: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await run();
    } catch (e) {
      setError(e instanceof Problem ? e : new Problem('Could not reach the server. Please try again.'));
      // Read out and scrolled to on a small screen.
      setTimeout(() => alert.current?.focus());
    } finally {
      setBusy(false);
    }
  }
  const wrong = error && <p role="alert" ref={alert} tabIndex={-1}>{error.message}</p>;
  return { busy, setError, send, wrong, bad: (field: string) => (error?.field === field ? true : undefined) };
}

const Names = ({ bad }: { bad: (f: string) => true | undefined }) => (
  <>
    <label>First name<input required name="first_name" maxLength={40} pattern=".*\S.*" autoComplete="given-name" aria-invalid={bad('first_name')} /></label>
    <label>Last name<input required name="last_name" maxLength={40} pattern=".*\S.*" autoComplete="family-name" aria-invalid={bad('last_name')} /></label>
  </>
);
const fieldsOf = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Record<string, string>;

/** What the typed code is for, checked a moment after typing stops. */
function useInvite(client: Client, code: string) {
  const [found, setFound] = useState<{ code: string; class?: Invite; problem?: string }>();
  useEffect(() => {
    if (code.length < 4 || !client) return;
    let current = true;
    const t = setTimeout(() => void classroom<Invite>(client, 'peek', { code }).then(
      (c) => current && setFound({ code, class: c }),
      (e) => current && setFound({ code, problem: e.message }),
    ), 350);
    return () => { current = false; clearTimeout(t); };
  }, [client, code]);
  return found?.code === code ? found : undefined;
}

function CodeField({ code, onChange, found, bad }: { code: string; onChange: (c: string) => void; found?: { class?: Invite; problem?: string }; bad?: true }) {
  return (
    <div className="auth-field">
      <label htmlFor="class-code">Class code</label>
      <input required id="class-code" className="auth-code" name="code" value={code} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false}
        aria-describedby="class-code-about" aria-invalid={bad ?? (found?.problem ? true : undefined)} onChange={(e) => onChange(cleanCode(e.target.value))} />
      <small id="class-code-about" role="status" className={found?.problem ? 'auth-wrong' : ''}>
        {found?.class ? <>You are joining <b>{found.class.name}</b>.</> : found?.problem ?? 'Your teacher gives you this.'}
      </small>
    </div>
  );
}

/** /join and /join/ABC123 */
export function JoinClass({ client, user, enter }: { client: Client; user: User | null; enter: Enter }) {
  const location = useLocation();
  const navigate = useNavigate();
  const linked = cleanCode(location.pathname.split('/')[2] ?? '');
  const [code, setCode] = useState(linked);
  const found = useInvite(client, code);
  const { busy, setError, send, wrong, bad } = useSend();
  const [made, setMade] = useState<Entered>();
  useEffect(() => { document.title = 'Join a class · ITCraft Lab'; }, []);
  useEffect(() => { if (linked) setCode(linked); }, [linked]);

  if (user && teacher(user))
    return (
      <section className="auth-card">
        <header><h1>Join a class</h1><p>You are signed in as a teacher. This page is for students.</p></header>
        <Link className="action primary" to="/teacher/classes">Go to My Classes</Link>
      </section>
    );

  // The account is there, but Supabase Auth was too busy to sign them in.
  if (made)
    return (
      <section className="auth-card">
        <header><h1>Your account is ready</h1><p>Write down your login ID, then sign in with it and your password.</p></header>
        <LoginId id={made.login_id} />
        <Link className="action primary" to="/login?with=class">Sign in</Link>
      </section>
    );

  if (user)
    return (
      <section className="auth-card">
        <header><h1>Join a class</h1><p>You are signed in{user.user_metadata?.first_name ? <> as <strong>{user.user_metadata.first_name} {user.user_metadata.last_name}</strong></> : null}. The class is added to this account.</p></header>
        <form onSubmit={(e) => {
          e.preventDefault();
          void send(async () => {
            const me = await classroom<Me>(client, 'me');
            // Older email accounts may have no name yet. My Class asks for it.
            if (!me.name.trim() || me.name === 'Pupil') return navigate('/dashboard/class?code=' + code);
            await classroom(client, 'join', { code });
            navigate('/joined', { replace: true });
          });
        }}>
          <CodeField code={code} onChange={setCode} found={found} bad={bad('code')} />
          {wrong}
          <button className="primary" disabled={busy || !!found?.problem}>{busy ? 'Please wait…' : 'Join class'}</button>
        </form>
        <nav aria-label="Other ways on"><p>Not you? Sign out first, then open the link again.</p><p><Link to="/dashboard">Go to your dashboard</Link></p></nav>
      </section>
    );

  return (
    <section className="auth-card">
      <header><h1>Join a class</h1><p>You do not need an email address.</p></header>
      <form onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const f = fieldsOf(e.currentTarget);
        if (f.password !== f.confirm) return setError(new Problem('The two passwords are not the same.', 'confirm'));
        void send(async () => {
          const r = await account(client, 'register', { code, first_name: f.first_name, last_name: f.last_name, password: f.password });
          noteWay('class');
          if (r.session) await enter(r.session, '/joined');
          else setMade(r);
        });
      }}>
        <CodeField code={code} onChange={setCode} found={found} bad={bad('code')} />
        <Names bad={bad} />
        <PasswordField name="password" label="Choose a password" minLength={8} hint="Use at least eight characters. Three random words work well." autoComplete="new-password" />
        <PasswordField name="confirm" label="Type the password again" autoComplete="new-password" />
        {wrong}
        <button className="primary" disabled={busy || !!found?.problem}>{busy ? 'Joining…' : 'Join class'}</button>
        <small>Use your real name, so your teacher knows it is you. Your teacher sees your name and your work, but never your password. <Link to="/privacy">Privacy</Link></small>
      </form>
      <nav aria-label="Other ways in">
        <p>Already joined a class here? <Link to="/login?with=class" state={location.state}>Sign in</Link></p>
        <p>No class code? <Link to="/register?role=student" state={location.state}>Create an account with an email</Link></p>
      </nav>
    </section>
  );
}

export function LoginId({ id }: { id: string }) {
  const [said, setSaid] = useState('');
  return (
    <div className="login-id">
      <span>Your login ID</span>
      <output>{id}</output>
      <button type="button" className="quiet" onClick={() => void navigator.clipboard.writeText(id).then(() => setSaid('Copied.'), () => setSaid('Could not copy. Write it down instead.'))}>Copy</button>
      <small role="status">{said}</small>
    </div>
  );
}

/** Signing in with a login ID, or with the class code and a name. */
export function ClassSignIn({ client, enter, to }: { client: Client; enter: Enter; to: string }) {
  const [byName, setByName] = useState(false);
  const { busy, setError, send, wrong, bad } = useSend();
  return (
    <form onSubmit={(e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const { password, ...who } = fieldsOf(e.currentTarget);
      void send(async () => {
        const r = await account(client, 'sign_in', { ...who, password });
        noteWay('class');
        await enter(r.session!, to);
      });
    }}>
      {byName ? (
        <>
          <label>Class code<input required className="auth-code" name="code" maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={bad('code')} /></label>
          <Names bad={bad} />
        </>
      ) : (
        <div className="auth-field">
          <label htmlFor="login-id">Login ID</label>
          <input required id="login-id" name="login_id" maxLength={80} autoComplete="username" autoCapitalize="none" spellCheck={false} aria-describedby="login-id-about" />
          <small id="login-id-about">It looks like james.smith.482.</small>
        </div>
      )}
      <PasswordField name="password" label="Password" autoComplete="current-password" />
      {wrong}
      <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <button type="button" className="plain" onClick={() => { setByName(!byName); setError(undefined); }}>{byName ? 'Use my login ID instead' : 'I do not know my login ID'}</button>
      <p>Forgotten your password? Ask your teacher for a reset code, then <Link to="/reset-code">use it here</Link>.</p>
    </form>
  );
}

/** /reset-code: a code from the teacher and a new password. */
export function UseResetCode({ client, enter }: { client: Client; enter: Enter }) {
  const { busy, setError, send, wrong, bad } = useSend();
  const [done, setDone] = useState<Entered>();
  useEffect(() => { document.title = 'Choose a new password · ITCraft Lab'; }, []);
  if (done)
    return (
      <section className="auth-card">
        <header role="status"><h1>Password changed</h1><p>Use your new password from now on.</p></header>
        <LoginId id={done.login_id} />
        {done.session
          ? <button className="primary" disabled={busy} onClick={() => void send(() => enter(done.session!, '/dashboard'))}>Go to your dashboard</button>
          : <Link className="action primary" to="/login?with=class">Sign in</Link>}
        {wrong}
      </section>
    );
  return (
    <section className="auth-card">
      <header><h1>Use a reset code</h1><p>Your teacher can give you a code. It works once, for 30 minutes.</p></header>
      <form onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const f = fieldsOf(e.currentTarget);
        if (f.password !== f.confirm) return setError(new Problem('The two passwords are not the same.', 'confirm'));
        void send(async () => { const r = await account(client, 'reset', { code: cleanCode(f.code), password: f.password }); noteWay('class'); setDone(r); });
      }}>
        <label>Reset code<input required autoFocus className="auth-code" name="code" maxLength={20} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} aria-invalid={bad('code')} /></label>
        <PasswordField name="password" label="New password" minLength={8} hint="Use at least eight characters. Three random words work well." autoComplete="new-password" />
        <PasswordField name="confirm" label="Type the new password again" autoComplete="new-password" />
        {wrong}
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
      </form>
      <nav aria-label="Other ways in">
        <p>Remembered it? <Link to="/login?with=class">Sign in</Link></p>
        <p>Do you sign in with an email address? <Link to="/forgot-password">Reset by email</Link></p>
      </nav>
    </section>
  );
}

// ---------------------------------------------------------------- waiting
/** The student's own places, looked at again while any request is waiting. */
export function usePlaces(client: Client, user: User | null) {
  const [me, setMe] = useState<Me>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      setMe(await classroom<Me>(client, 'me'));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '');
    } finally {
      setBusy(false);
    }
  }, [client]);
  useEffect(() => { if (user) void refresh(); }, [refresh, user?.id]);
  const waiting = !!me?.classes.some((c) => c.status === 'pending');
  useEffect(() => {
    if (!waiting) return;
    // Often at first, while the class is in the room, then less often.
    let t = 0;
    const since = Date.now();
    const again = () => {
      t = window.setTimeout(() => { if (!document.hidden) void refresh(); again(); }, Date.now() - since < 10 * 60_000 ? 8000 : 45_000);
    };
    again();
    const back = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', back); };
  }, [waiting, refresh]);
  return { me, error, busy, refresh };
}

const STATUS = { pending: 'Waiting for approval', approved: 'Approved', rejected: 'Not approved', suspended: 'Paused', removed: 'Removed', blocked: 'Not approved' } as const;
export const PlaceList = ({ me }: { me: Me }) => (
  <dl className="places" aria-live="polite">
    {me.classes.map((c) => <div key={c.id}><dt>{c.name}</dt><dd data-status={c.status}>{STATUS[c.status]}</dd></div>)}
  </dl>
);
export const WaitingText = () => (
  <>
    <p>Your registration has been submitted.</p>
    <p>You are waiting for your teacher to approve your request to join this class.</p>
  </>
);

/** /joined: what happened, the login ID to keep, and the way on. */
export function Joined({ client, user, logout }: { client: Client; user: User; logout: ReactNode }) {
  const { me, error, busy, refresh } = usePlaces(client, user);
  const [kept] = useState(recall);
  useEffect(() => { document.title = 'Your class · ITCraft Lab'; }, []);
  // The last class asked for decides what this page says.
  const latest = [...(me?.classes ?? [])].sort((a, b) => b.requested_at.localeCompare(a.requested_at))[0];
  const wait = latest?.status === 'pending';
  return (
    <section className="auth-card">
      <header role="status">
        <h1>{!latest ? 'Your class' : wait ? 'Waiting for your teacher' : latest.status === 'approved' ? `You are in ${latest.name}` : 'Your request was not approved'}</h1>
        {wait && <WaitingText />}
        {latest?.status === 'approved' && <p>Your lessons and work are on your dashboard.</p>}
        {latest && !wait && latest.status !== 'approved' && <p>Speak to your teacher if you think this is a mistake.</p>}
      </header>
      {!me && (error ? <p role="alert">{error}</p> : <p>Loading…</p>)}
      {me && me.classes.length > 0 && <PlaceList me={me} />}
      {me?.login_id && <><LoginId id={me.login_id} /><p>Write this down or take a photo. You need it, and your password, to sign in on another computer.</p></>}
      {wait
        ? <><button type="button" className="primary" disabled={busy} onClick={() => void refresh()}>{busy ? 'Checking…' : 'Refresh status'}</button>
            <div className="auth-sign-out">{logout}</div>
            <nav aria-label="While you wait"><p>While you wait you can <Link to="/dashboard">revise and practise on your own</Link>.</p></nav></>
        : me && <Link className="action primary" to={kept ?? '/dashboard'}>{kept?.startsWith('/h/') ? 'Open your homework' : 'Go to your dashboard'}</Link>}
      {me && error && <p role="alert">{error}</p>}
    </section>
  );
}
export { classAccount };
