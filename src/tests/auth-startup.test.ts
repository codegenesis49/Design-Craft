// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { startAuth } from '../auth/startup';

afterEach(() => {
  history.replaceState(null, '', '/');
  localStorage.clear();
});

it.each(['?code=one-use', '#code=one-use'])(
  'lets the real SDK consume %s once before routing',
  async (callback) => {
    history.replaceState(null, '', '/' + callback);
    const storageKey = crypto.randomUUID();
    localStorage.setItem(storageKey + '-code-verifier', JSON.stringify('test-verifier'));
    const request = vi.fn(async () =>
      Response.json({
        access_token: 'test-access',
        refresh_token: 'test-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        user: { id: 'student', email_confirmed_at: '2026-01-01' },
      }),
    );
    const client = await startAuth(() =>
      createClient('https://auth.example.test', 'test', {
        global: { fetch: request },
        auth: { storageKey, flowType: 'pkce', autoRefreshToken: false },
      }),
    );
    expect(location.search + location.hash).toBe('#/dashboard');
    expect(request).toHaveBeenCalledOnce();
    expect((await client?.auth.getSession())?.data.session?.user.id).toBe('student');
    expect(localStorage.getItem(storageKey + '-code-verifier')).toBeNull();
    expect(JSON.parse(localStorage.getItem(storageKey)!).user.id).toBe('student');
  },
);

it.each([
  '?error_code=otp_expired',
  '#error=access_denied&error_code=otp_expired&error_description=private',
])('removes expired link details before HashRouter starts', async (callback) => {
  history.replaceState(null, '', '/' + callback);
  await startAuth(() =>
    createClient('https://auth.example.test', 'test', {
      auth: { storageKey: crypto.randomUUID(), flowType: 'pkce', autoRefreshToken: false },
    }),
  );
  expect(location.search + location.hash).toBe('#/login?verification=expired');
});

it('handles a callback opened in another browser without sending a token request', async () => {
  history.replaceState(null, '', '/?code=other-browser');
  const request = vi.fn();
  await startAuth(() =>
    createClient('https://auth.example.test', 'test', {
      global: { fetch: request },
      auth: { storageKey: crypto.randomUUID(), flowType: 'pkce', autoRefreshToken: false },
    }),
  );
  expect(request).not.toHaveBeenCalled();
  expect(location.search + location.hash).toBe('#/login?verification=browser');
});

it('does not intercept query parameters inside a bookmarked route', async () => {
  history.replaceState(null, '', '/#/dashboard/projects?code=class');
  await startAuth(() => null);
  expect(location.hash).toBe('#/dashboard/projects?code=class');
});
