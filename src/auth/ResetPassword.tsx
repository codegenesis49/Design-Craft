import { useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Link } from 'react-router-dom';
import { AuthShell, PasswordField } from './AuthShell';
import type { EmailFailure } from './ResendEmail';

/** Plain words for the reasons a new password was not saved. */
function passwordProblem({ code, status, message }: EmailFailure) {
  if (code === 'same_password')
    return 'That is already your password. Choose a different one.';
  if (code === 'weak_password')
    return 'That password is too easy to guess. Choose a longer or less common one.';
  if (status === 429)
    return 'Too many attempts. Wait a few minutes before trying again.';
  if (code === 'session_not_found' || /session missing/i.test(message ?? ''))
    return 'Your reset link has run out. Ask for a new one from the sign in page.';
  return 'Could not save your new password. Please try again.';
}

/** Choosing a new password, reached from the link in the reset email. */
export function ResetPassword({
  client,
  email,
  next,
}: {
  client: SupabaseClient;
  email: string;
  next: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get('password'));
    if (password.length < 8)
      return setError('Use a password of at least eight characters.');
    if (password !== fields.get('confirm'))
      return setError('The passwords do not match.');
    setBusy(true);
    setError('');
    try {
      const { error: failure } = await client.auth.updateUser({ password });
      if (failure) setError(passwordProblem(failure));
      else setSaved(true);
    } catch {
      setError('Could not reach the account service. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <section className="auth-card">
        {saved ? (
          <>
            <header role="status">
              <h1>Password changed</h1>
              <p>You are signed in. Use your new password next time.</p>
            </header>
            <Link className="action primary" to={next} replace>
              Go to your dashboard
            </Link>
          </>
        ) : (
          <>
            <header>
              <h1>Choose a new password</h1>
              {email && (
                <p>
                  For <strong>{email}</strong>
                </p>
              )}
            </header>
            <form onSubmit={save}>
              {/* Tells password managers which account to update. */}
              <input
                hidden
                readOnly
                type="email"
                autoComplete="username"
                value={email}
              />
              <PasswordField
                autoFocus
                name="password"
                label="New password"
                minLength={8}
                hint="Use at least eight characters. Three random words work well."
                autoComplete="new-password"
              />
              <PasswordField
                name="confirm"
                label="Confirm new password"
                autoComplete="new-password"
              />
              {error && <p role="alert">{error}</p>}
              <button type="submit" className="primary" disabled={busy}>
                {busy ? 'Please wait…' : 'Save new password'}
              </button>
            </form>
          </>
        )}
      </section>
    </AuthShell>
  );
}
