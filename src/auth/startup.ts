import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { recall } from './pending';

function configuredClient() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key?.startsWith('sb_publishable_')) return null;
  return createClient(url, key, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

export const verificationMessages = {
  expired:
    'This verification link has expired or has already been used. Try signing in. If your email is still unverified, enter your email and select Resend confirmation email.',
  browser:
    'This browser could not finish signing you in. Open the email in the browser you registered with, or sign in below with your password.',
  failed:
    'We could not complete email verification. Try signing in with your password or use the latest link in your inbox.',
  unavailable: 'Account access is unavailable. Please try again later.',
};

/** The same problems when the link was for choosing a new password. */
export const resetMessages = {
  expired:
    'That reset link has expired or has already been used. Enter your email to get a new one.',
  browser:
    'That reset link was opened in a different browser from the one that asked for it. Enter your email to get a new one, then open it here.',
  failed: 'That reset link did not work. Enter your email to get a new one.',
};

// Supabase can return errors in the fragment. An ordinary #/ route belongs to
// HashRouter, including any query parameters inside that route.
export async function startAuth(
  makeClient: () => SupabaseClient | null = configuredClient,
) {
  const url = new URL(window.location.href);
  const fragment = new URLSearchParams(
    url.hash.startsWith('#/') ? '' : url.hash.slice(1),
  );
  const params = url.searchParams;
  const code = params.get('code') ?? fragment.get('code');
  const errorCode = params.get('error_code') ?? fragment.get('error_code');
  const failed = [
    'error',
    'error_description',
    'error_code',
    'access_token',
  ].some((key) => params.has(key) || fragment.has(key));
  const callback = failed || code !== null;
  let problem: keyof typeof verificationMessages | undefined;
  let client: SupabaseClient | null = null;
  try {
    if (failed) {
      problem = errorCode === 'otp_expired' ? 'expired' : 'failed';
    } else if (code !== null && !params.has('code')) {
      // Normalise a bare #code= fragment to the query format the SDK consumes.
      params.set('code', code);
      if (fragment.has('sb_flow_id'))
        params.set('sb_flow_id', fragment.get('sb_flow_id')!);
      url.hash = '';
      history.replaceState(null, '', url);
    }
    client = makeClient();
    if (!client) problem = 'unavailable';
    else if (callback) {
      // initialize() shares the SDK constructor's promise. It is the sole
      // owner of the one-use code, even under React StrictMode.
      const { error } = await client.auth.initialize();
      if (!problem) {
        if (error) problem = 'failed';
        else if (new URL(window.location.href).searchParams.has('code')) {
          // With no matching verifier the SDK leaves the code untouched and
          // may restore an older session. That is not a successful callback.
          problem = 'browser';
        } else {
          const { data, error: sessionError } = await client.auth.getSession();
          if (sessionError || !data.session?.user.email_confirmed_at)
            problem = 'failed';
        }
      }
    }
  } catch {
    problem = 'failed';
  }
  if (callback) {
    const recovering = params.get('recover') === '1';
    const route = problem
      ? recovering && problem !== 'unavailable'
        ? '/forgot-password?problem=' + problem
        : '/login?verification=' + problem
      : recovering
        ? '/reset-password'
        : recall() ?? '/dashboard';
    history.replaceState(null, '', url.pathname + '#' + route);
  }
  return client;
}
