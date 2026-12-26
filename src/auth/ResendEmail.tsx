import { useEffect, useRef, useState } from 'react';

/** Seconds between emails. Supabase refuses a second email sooner than this. */
export const RESEND_SECONDS = 60;

export type EmailFailure = { status?: number; code?: string; message?: string };

/** Seconds left when the server says "you can only request this after N seconds". */
function secondsToWait(failure: EmailFailure) {
  const found = /after (\d+) seconds?/i.exec(failure.message ?? '');
  return found ? Math.max(1, Number(found[1])) : null;
}

/** Plain words for the reasons an account email was not sent, or null. */
export function emailProblem(failure: EmailFailure): string | null {
  if (secondsToWait(failure) !== null)
    return 'An email was sent a moment ago. Check your inbox and spam folder before asking for another.';
  if (
    failure.code === 'over_email_send_rate_limit' ||
    /email rate limit/i.test(failure.message ?? '')
  )
    return 'ITCraft Lab has reached its limit for sending emails, so no email was sent. Please try again in about an hour.';
  if (failure.code === 'email_address_not_authorized')
    return 'ITCraft Lab cannot send email to this address yet. Please contact support@itcraftlab.uk.';
  if (failure.status === 429)
    return 'Too many attempts. Wait a few minutes before trying again.';
  return null;
}

const clock = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');

/**
 * "Resend email" with a countdown. Show it once an email has been sent: the
 * wait starts straight away. Keep it outside any role="status" area, or a
 * screen reader reads out every second.
 */
export function ResendEmail({
  send,
}: {
  send: () => Promise<{ error: EmailFailure | null }>;
}) {
  // Counts to a clock time, so a tab left in the background stays correct.
  const [until, setUntil] = useState(() => Date.now() + RESEND_SECONDS * 1000);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const sending = useRef(false);
  const left = Math.max(0, Math.ceil((until - now) / 1000));

  useEffect(() => {
    if (!left) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [until, !left]);

  function wait(seconds: number) {
    setNow(Date.now());
    setUntil(Date.now() + seconds * 1000);
  }

  async function press() {
    if (sending.current || left) return;
    sending.current = true;
    setBusy(true);
    setSent(false);
    setError('');
    try {
      const { error: failure } = await send();
      if (!failure) {
        setSent(true);
        wait(RESEND_SECONDS);
      } else {
        setError(
          emailProblem(failure) ?? 'Could not send another email. Please try again.',
        );
        wait(
          secondsToWait(failure) ??
            (failure.status === 429 ? RESEND_SECONDS : 0),
        );
      }
    } catch {
      setError('Could not reach the account service. Please try again.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="resend">
      <p>Email not arrived?</p>
      <button type="button" onClick={press} disabled={busy || left > 0}>
        {busy
          ? 'Sending…'
          : left
            ? 'Resend email in ' + clock(left)
            : 'Resend email'}
      </button>
      <p aria-live="polite">
        {sent && 'A new email is on its way. Use the newest one.'}
      </p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
