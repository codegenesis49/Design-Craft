// Email-free student accounts for ITCraft Lab.
//
//   POST /functions/v1/classroom   { "action": ..., ... }
//
//   register   { code, first_name, last_name, password }            -> session, login_id, status, class
//   sign_in    { login_id, password }                               -> session, login_id
//   sign_in    { code, first_name, last_name, password }            -> session, login_id
//   reset      { code, password }                                   -> session, login_id
//
// Supabase Auth keeps the passwords. An account needs an address there, so
// each student gets a random one on a domain that cannot receive mail. It says
// nothing about them, no message is ever sent to it, and the site never shows
// it. Email confirmation stays on for everybody else.
//
// Deployed with verify_jwt off, because students call it before signing in.
// Every rule about classes, limits and codes is in public.classroom_service.
// Nothing here writes a password, code or name to the log.

const env = (name: string) => Deno.env.get(name) ?? '';
/** The new named keys when the project has them, otherwise the older ones. */
function key(named: string, legacy: string) {
  try {
    const found = JSON.parse(env(named))?.default;
    if (typeof found === 'string' && found) return found;
  } catch {
    /* not set on this project */
  }
  return env(legacy);
}
const URL_BASE = env('SUPABASE_URL');
const SECRET = key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
const DOMAIN = env('CLASSROOM_ACCOUNT_DOMAIN') || 'students.itcraftlab.invalid';
// Addresses of the site that may call this, separated by commas.
const EXTRA = env('CLASSROOM_ORIGINS').split(',').map((o) => o.trim()).filter(Boolean);
const ORIGINS = [
  /^https:\/\/(www\.)?itcraftlab\.uk$/,
  /^https:\/\/[a-z0-9-]+--designcraft2\.netlify\.app$/,
  /^http:\/\/(localhost|127\.0\.0\.1):\d+$/,
];

const cors = (req: Request): Record<string, string> => {
  const origin = req.headers.get('origin') ?? '';
  return ORIGINS.some((o) => o.test(origin)) || EXTRA.includes(origin)
    ? {
        'access-control-allow-origin': origin,
        'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
        'access-control-allow-methods': 'POST, OPTIONS',
        vary: 'origin',
      }
    : { vary: 'origin' };
};

/** Something to tell the student. field: the box on the form it is about. */
class Problem extends Error {
  constructor(message: string, public status = 400, public field?: string) {
    super(message);
  }
}
const SLOW = 'Too many attempts. Wait a few minutes and try again.';
const WRONG = 'We could not sign you in. Check your details and your password, or use your login ID. Your teacher can help.';

type Json = Record<string, unknown>;

async function call(path: string, body: unknown, method = 'POST', address?: string) {
  const headers: Record<string, string> = { apikey: SECRET, 'content-type': 'application/json' };
  // The older service key is also a token. The new secret keys are not.
  if (SECRET.startsWith('ey')) headers.authorization = `Bearer ${SECRET}`;
  // Lets Supabase Auth count its own limits by student, not by this function.
  if (address) headers['sb-forwarded-for'] = address;
  const res = await fetch(URL_BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let data: Json = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    /* an error page */
  }
  return { ok: res.ok, status: res.status, data };
}

async function classroom(action: string, payload: Json) {
  const res = await call('/rest/v1/rpc/classroom_service', { action, payload });
  if (!res.ok) throw new Error(`classroom_service ${action}: ${res.status} ${res.data.code ?? ''}`);
  const out = res.data;
  if (out.limited) throw new Problem(SLOW, 429);
  if (typeof out.error === 'string') throw new Problem(out.error, Number(out.status ?? 400), out.field as string | undefined);
  return out;
}

async function session(email: string, password: string, address: string): Promise<Json | null> {
  let res = await call('/auth/v1/token?grant_type=password', { email, password }, 'POST', address);
  // A class signing in together can pass Supabase Auth's burst limit for a moment.
  for (const wait of [800, 1700, 3000]) {
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, wait + Math.random() * 700));
    res = await call('/auth/v1/token?grant_type=password', { email, password }, 'POST', address);
  }
  if (res.status === 429) throw new Problem(SLOW, 429);
  if (!res.ok && res.status >= 500) throw new Error(`token: ${res.status}`);
  return res.ok && res.data.access_token ? res.data : null;
}

const text = (v: unknown, max: number) =>
  // deno-lint-ignore no-control-regex
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';

function names(body: Json) {
  const first = text(body.first_name, 40);
  const last = text(body.last_name, 40);
  if (!/\p{L}/u.test(first)) throw new Problem('Enter your first name.', 400, 'first_name');
  if (!/\p{L}/u.test(last)) throw new Problem('Enter your last name.', 400, 'last_name');
  return { first, last };
}

/** Passwords are checked before anything is made or used up. */
function newPassword(value: unknown, about: string[] = []) {
  const password = typeof value === 'string' ? value : '';
  if ([...password].length < 8) throw new Problem('Use at least eight characters for your password.', 400, 'password');
  if (new TextEncoder().encode(password).length > 72) throw new Problem('That password is too long. Use up to 72 characters.', 400, 'password');
  const plain = password.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (/^(.)\1*$/.test(plain) || /^(password|qwertyui|letmein|12345678|abcdefgh)\w{0,4}$/.test(plain) ||
      about.some((a) => a && plain === a.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')))
    throw new Problem('That password is too easy to guess. Three random words work well.', 400, 'password');
  return password;
}
const refused = (data: Json) =>
  data.error_code === 'weak_password'
    ? new Problem('That password is too easy to guess. Three random words work well.', 400, 'password')
    : null;

const keep = (s: Json) => ({ access_token: s.access_token, refresh_token: s.refresh_token });

async function register(body: Json, address: string) {
  const { first, last } = names(body);
  const code = text(body.code, 20);
  if (!code) throw new Problem('Enter your class code.', 400, 'code');
  const password = newPassword(body.password, [first + last, code]);
  await classroom('can_register', { code, address });

  const email = `${crypto.randomUUID()}@${DOMAIN}`;
  const made = await call('/auth/v1/admin/users', {
    email,
    password,
    email_confirm: true, // marks the address as settled, so nothing is sent
    user_metadata: { first_name: first, last_name: last, display_name: `${first} ${last}`.slice(0, 60) },
    app_metadata: { classroom_account: true },
  });
  if (!made.ok || typeof made.data.id !== 'string') throw refused(made.data) ?? new Error(`create: ${made.status} ${made.data.error_code ?? ''}`);
  let placed: Json;
  try {
    placed = await classroom('register', { user: made.data.id, code, address });
  } catch (e) {
    // The class closed in between, or the database is away. The account was
    // made a moment ago by this request and nobody has it, so it goes again.
    await call(`/auth/v1/admin/users/${made.data.id}`, undefined, 'DELETE');
    throw e;
  }
  // The account is safe even if this step fails, so the login ID is sent anyway.
  const s = await session(email, password, address).catch(() => null);
  return { login_id: placed.login_id, status: placed.status, class: placed.class, session: s && keep(s) };
}

async function signIn(body: Json, address: string) {
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  const loginId = text(body.login_id, 80);
  if (!password) throw new Problem('Enter your password.', 400, 'password');
  let who: Json;
  if (loginId) who = { login_id: loginId };
  else {
    const { first, last } = names(body);
    const code = text(body.code, 20);
    if (!code) throw new Problem('Enter your class code.', 400, 'code');
    who = { code, first_name: first, last_name: last };
  }
  const found = await classroom('find', { ...who, address });
  const accounts = found.accounts as { id: string; email: string }[];
  // Someone unknown takes as long as someone with a wrong password.
  const tried = await Promise.all(
    (accounts.length ? accounts : [{ id: '', email: `${crypto.randomUUID()}@${DOMAIN}` }]).map(async (a) => ({ a, s: await session(a.email, password, address) })),
  );
  const right = tried.filter((t) => t.s);
  if (right.length !== 1) {
    // Two students with one name and one password: only a login ID can tell.
    await Promise.all(right.map((t) => signOut(t.s!)));
    throw new Problem(WRONG, 401);
  }
  const done = await classroom('signed_in', { user: right[0].a.id, tries: found.tries });
  return { login_id: done.login_id, session: keep(right[0].s!) };
}

async function signOut(s: Json) {
  await fetch(`${URL_BASE}/auth/v1/logout?scope=local`, {
    method: 'POST',
    headers: { apikey: SECRET, authorization: `Bearer ${s.access_token}` },
  }).then((r) => r.body?.cancel()).catch(() => {});
}

async function reset(body: Json, address: string) {
  const code = text(body.code, 20);
  if (!code) throw new Problem('Enter your reset code.', 400, 'code');
  const password = newPassword(body.password, [code]);
  const used = await classroom('redeem', { code, address });
  // Setting a password this way also ends every session the account had.
  const saved = await call(`/auth/v1/admin/users/${used.id}`, { password }, 'PUT');
  if (!saved.ok) {
    await classroom('unredeem', { reset: used.reset });
    throw refused(saved.data) ?? new Error(`password: ${saved.status} ${saved.data.error_code ?? ''}`);
  }
  const done = await classroom('redeemed', { reset: used.reset });
  const s = await session(String(used.email), password, address).catch(() => null);
  return { login_id: done.login_id, session: s && keep(s) };
}

const actions: Record<string, (body: Json, address: string) => Promise<Json>> = { register, sign_in: signIn, reset };

Deno.serve(async (req) => {
  const headers = { ...cors(req), 'content-type': 'application/json', 'cache-control': 'no-store' };
  const reply = (status: number, out: Json) => new Response(JSON.stringify(out), { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  let action = '';
  try {
    const raw = await req.text();
    if (raw.length > 4000) throw new Problem('That is too long.');
    let body: Json;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new Problem('The request was not understood.');
    }
    action = Object.hasOwn(actions, String(body?.action)) ? String(body.action) : '';
    if (!action) throw new Problem('Unknown action.');
    const address = (req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
    return reply(200, await actions[action](body, address));
  } catch (e) {
    if (e instanceof Problem) return reply(e.status, { error: e.message, ...(e.field ? { field: e.field } : {}) });
    console.error(`classroom ${action}:`, e instanceof Error ? e.message : 'failed');
    return reply(500, { error: 'Something went wrong on our side. Please try again.' });
  }
});
