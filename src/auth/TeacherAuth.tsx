import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { GraduationCap } from 'lucide-react';
import { ForgotPassword } from './ForgotPassword';
import { emailProblem, ResendEmail } from './ResendEmail';

export const TEACHER_NOTICE = 'itcraft.teacherSignIn';

const verificationUrl = () => window.location.origin + window.location.pathname;

/**
 * Teacher registration and sign-in. The account type chosen here is only a
 * registration request: the server turns it into a profile once, when the
 * account is created, and enforces teacher access with public.is_teacher().
 */
export function TeacherAuth({
  client,
  initialMode = 'register',
  onSession,
  onBack,
}: {
  client: SupabaseClient | null;
  initialMode?: 'register' | 'signin';
  onSession: (session: Session) => void;
  onBack?: () => void;
}) {
  const [mode, setMode] = useState(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [forgotting, setForgotting] = useState(false);
  const email = useRef<HTMLInputElement>(null);

  function switchMode(next: 'register' | 'signin') {
    setMode(next);
    setError('');
    setUnconfirmed(false);
    setForgotting(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const fields = new FormData(event.currentTarget);
    const address = String(fields.get('email')).trim();
    const password = String(fields.get('password'));
    setError('');
    if (mode === 'register') {
      const name = String(fields.get('display_name')).trim();
      if (!name) return setError('Enter a display name.');
      if (password.length < 8)
        return setError('Use a password of at least eight characters.');
      if (password !== fields.get('confirm'))
        return setError('The passwords do not match.');
    }
    setBusy(true);
    try {
      if (mode === 'register') {
        const { data: created, error: failure } = await client.auth.signUp({
          email: address,
          password,
          options: {
            emailRedirectTo: verificationUrl(),
            data: {
              account_type: 'teacher',
              display_name: String(fields.get('display_name')).trim(),
            },
          },
        });
        if (failure)
          setError(emailProblem(failure) ?? failure.message);
        // Supabase answers a repeated sign-up for a confirmed address with a
        // placeholder user that has no identities, and sends no email.
        else if (created.user && created.user.identities?.length === 0)
          setError(
            'An account already exists for this email. Sign in instead, or use Forgot password if you need a new one. No new confirmation email was sent.',
          );
        else setSentTo(address);
      } else {
        sessionStorage.setItem(TEACHER_NOTICE, '1');
        const result = await client.auth.signInWithPassword({
          email: address,
          password,
        });
        if (
          result.error?.code === 'email_not_confirmed' ||
          (result.data.user && !result.data.user.email_confirmed_at)
        ) {
          setUnconfirmed(true);
          setError(
            'Verify your email using the confirmation link before signing in.',
          );
        } else if (result.error)
          setError(
            result.error.status === 429
              ? 'Too many attempts. Wait a few minutes before trying again.'
              : 'Could not sign in. Check your email and password.',
          );
        else if (result.data.session) onSession(result.data.session);
        if (result.error || !result.data.session)
          sessionStorage.removeItem(TEACHER_NOTICE);
      }
    } catch {
      sessionStorage.removeItem(TEACHER_NOTICE);
      setError('Could not reach the account service. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const sendAgain = (address: string) =>
    client!.auth.resend({
      type: 'signup',
      email: address,
      options: { emailRedirectTo: verificationUrl() },
    });

  async function resend() {
    if (!client || busy || !email.current?.reportValidity()) return;
    const address = email.current.value.trim();
    setBusy(true);
    setError('');
    try {
      const { error: failure } = await sendAgain(address);
      if (failure)
        setError(
          emailProblem(failure) ??
            'Could not send another confirmation. Wait a minute and try again.',
        );
      else setSentTo(address);
    } catch {
      setError('Could not reach the account service. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card teacher-auth" aria-labelledby="teacher-auth">
      <header>
        <span className="teacher-mark" aria-hidden="true">
          <GraduationCap size={24} />
        </span>
        <h1 id="teacher-auth">
          {sentTo ? 'Check your inbox' : 'Teacher workspace'}
        </h1>
        <p>Create classes, assign work and monitor learning.</p>
      </header>
      {sentTo ? (
        <>
          <div role="status" className="teacher-sent">
            <p>
              We sent a confirmation link to <strong>{sentTo}</strong>.
            </p>
            <ol>
              <li>
                Open the email from ITCraft Lab. Check spam if it is missing.
              </li>
              <li>
                Select the link in this same browser to verify your email address.
              </li>
              <li>You will be taken straight to your teacher dashboard.</li>
            </ol>
            <p>
              If this email address already has an ITCraft Lab account, no new
              account is created. Sign in instead. Learner accounts are not
              converted automatically.
            </p>
          </div>
          <ResendEmail send={() => sendAgain(sentTo)} />
          <button
            type="button"
            className="plain"
            onClick={() => (setSentTo(''), switchMode('signin'))}
          >
            Go to teacher sign in
          </button>
        </>
      ) : (
        <>
          <div className="segments" role="group" aria-label="Teacher access">
            <button
              type="button"
              aria-pressed={mode === 'register'}
              onClick={() => switchMode('register')}
            >
              Register
            </button>
            <button
              type="button"
              aria-pressed={mode === 'signin'}
              onClick={() => switchMode('signin')}
            >
              Sign in
            </button>
          </div>
          {!client ? (
            <p role="alert">
              Account access is unavailable on this deployment.
            </p>
          ) : forgotting ? (
            <ForgotPassword
              client={client}
              initialEmail={email.current?.value ?? ''}
              onBack={() => switchMode('signin')}
            />
          ) : (
            <form onSubmit={submit} key={mode} noValidate={false}>
              {mode === 'register' && (
                <label>
                  Display name
                  <input
                    required
                    name="display_name"
                    maxLength={60}
                    autoComplete="name"
                  />
                </label>
              )}
              <label>
                Email address
                <input
                  required
                  ref={email}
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
                  minLength={mode === 'register' ? 8 : undefined}
                  autoComplete={
                    mode === 'register' ? 'new-password' : 'current-password'
                  }
                />
              </label>
              {mode === 'register' && (
                <label>
                  Confirm password
                  <input
                    required
                    name="confirm"
                    type="password"
                    autoComplete="new-password"
                  />
                </label>
              )}
              {error && <p role="alert">{error}</p>}
              <button type="submit" className="primary" disabled={busy}>
                {busy
                  ? 'Please wait…'
                  : mode === 'register'
                    ? 'Create teacher account'
                    : 'Sign in'}
              </button>
              {mode === 'signin' && (
                <button
                  type="button"
                  className="plain"
                  onClick={() => setForgotting(true)}
                >
                  Forgot password?
                </button>
              )}
              {unconfirmed && (
                <button type="button" className="plain" onClick={resend}>
                  Resend confirmation email
                </button>
              )}
            </form>
          )}
        </>
      )}
      <nav>
        {onBack ? (
          <button type="button" className="plain" onClick={onBack}>
            Not a teacher? Choose another account type
          </button>
        ) : (
          <Link to="/register">Not a teacher? Create a learner account</Link>
        )}
      </nav>
    </section>
  );
}
