import { useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { emailProblem, ResendEmail } from './ResendEmail';

const resetUrl = () =>
  window.location.origin + window.location.pathname + '?recover=1';

/**
 * Password reset request, shown in place of the sign-in form. Supabase sends
 * a one-use link; opening it in the same browser leads to /reset-password.
 */
export function ForgotPassword({
  client,
  initialEmail = '',
  onBack,
}: {
  client: SupabaseClient;
  initialEmail?: string;
  onBack: () => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');

  const request = (address: string) =>
    client.auth.resetPasswordForEmail(address, { redirectTo: resetUrl() });

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (busy || !address) return;
    setBusy(true);
    setError('');
    try {
      const { error: failure } = await request(address);
      if (!failure) setSentTo(address);
      else
        setError(
          emailProblem(failure) ??
            'Could not send a reset email. Try again shortly.',
        );
    } catch {
      setError('Could not reach the account service. Try again shortly.');
    } finally {
      setBusy(false);
    }
  }

  if (sentTo)
    return (
      <div className="reset-sent">
        <div role="status">
          <h2>Check your inbox</h2>
          <p>
            If <strong>{sentTo}</strong> has an ITCraft Lab account, we have sent
            it a password reset link.
          </p>
          <ol>
            <li>Open the email from ITCraft Lab. Check spam if it is missing.</li>
            <li>Select the link in this same browser.</li>
            <li>Choose a new password.</li>
          </ol>
        </div>
        <ResendEmail send={() => request(sentTo)} />
        <button type="button" className="plain" onClick={onBack}>
          Back to sign in
        </button>
      </div>
    );

  return (
    <form onSubmit={send} className="reset-request">
      <h2>Reset your password</h2>
      <p>Enter your account email and we will send you a reset link.</p>
      <label>
        Email address
        <input
          required
          autoFocus
          type="email"
          name="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={busy}>
        {busy ? 'Please wait…' : 'Send reset link'}
      </button>
      <button type="button" className="plain" onClick={onBack}>
        Back to sign in
      </button>
    </form>
  );
}
