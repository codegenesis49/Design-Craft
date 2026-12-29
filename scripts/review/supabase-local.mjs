// A real local copy of the parts of Supabase the class registration work uses:
// PostgreSQL, Supabase Auth (the actual server) and the Edge Function on Deno,
// behind one address. Test accounts only; everything is deleted afterwards.
//   node scripts/review/supabase-local.mjs [port]        then use the address it prints
// Needs three programs (paths can be set with the variables below):
//   PG_BIN   the PostgreSQL bin folder       /usr/lib/postgresql/16/bin
//   GOTRUE   github.com/supabase/auth, built with `go build`
//   DENO     from `npm install deno`
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(import.meta.dirname, '../..');
const PG_BIN = process.env.PG_BIN ?? '/usr/lib/postgresql/16/bin';
const GOTRUE = process.env.GOTRUE ?? '/tmp/gt/auth2';
const DENO = process.env.DENO ?? 'deno';
const PUBLISHABLE = 'sb_publishable_x';
const SECRET = 'sb_secret_' + crypto.randomBytes(12).toString('hex');
const JWT_SECRET = crypto.randomBytes(32).toString('hex');

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const sign = (claims) => {
  const head = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 86400, ...claims });
  return head + '.' + crypto.createHmac('sha256', JWT_SECRET).update(head).digest('base64url');
};
function verified(token) {
  const [h, c, s] = (token ?? '').split('.');
  if (!s || crypto.createHmac('sha256', JWT_SECRET).update(h + '.' + c).digest('base64url') !== s) return null;
  const claims = JSON.parse(Buffer.from(c, 'base64url'));
  return claims.exp > Date.now() / 1000 ? claims : null;
}
// Arguments that are text[] and not jsonb. PostgREST looks this up in the database.
const ARRAYS = { ids: 1, names: 1 };
const until = async (what, fn) => {
  for (let i = 0; i < 100; i++) {
    if (await fn().catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(what + ' did not start');
};

export async function start(port = 54390, { asShipped = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'itcraft-db-'));
  const asRoot = process.getuid() === 0;
  const db = { host: '127.0.0.1', port: port + 1, user: 'postgres', database: 'postgres' };
  if (asRoot) execFileSync('chown', ['postgres', dir]);
  const run = (cmd, args) => (asRoot ? ['setpriv', ['--reuid=postgres', '--regid=postgres', '--clear-groups', cmd, ...args]] : [cmd, args]);
  execFileSync(...run(PG_BIN + '/initdb', ['-D', dir + '/d', '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C.UTF-8']), { stdio: 'ignore' });
  const children = [];
  const child = (cmd, args, opts = {}) => {
    const c = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts });
    c.log = '';
    for (const s of [c.stdout, c.stderr]) s.on('data', (d) => (c.log = (c.log + d).slice(-400000)));
    children.push(c);
    return c;
  };
  child(...run(PG_BIN + '/postgres', ['-D', dir + '/d', '-p', String(db.port), '-k', dir, '-c', 'fsync=off', '-c', 'max_connections=60']), { cwd: '/' });
  await until('PostgreSQL', async () => { const c = new pg.Client(db); await c.connect(); await c.end(); return true; });
  const pool = new pg.Pool({ ...db, max: 12 });
  // Its own connection, so a check never runs with a visitor's rights.
  const owner = new pg.Pool({ ...db, max: 1 });
  owner.on('error', () => {});
  pool.on('error', () => {}); // connections closing as it stops
  await pool.query(`create role anon; create role authenticated; create role service_role bypassrls;
    create role supabase_auth_admin login createrole noinherit; create schema auth authorization supabase_auth_admin; create schema extensions;
    create extension pgcrypto schema extensions; alter role supabase_auth_admin set search_path = auth;
    grant create on database postgres to supabase_auth_admin; grant usage on schema auth, public to anon, authenticated, service_role`);

  const authPort = port + 2;
  const fnPort = port + 3;
  const env = {
    PATH: process.env.PATH, HOME: dir,
    GOTRUE_DB_DRIVER: 'postgres', DATABASE_URL: `postgres://supabase_auth_admin@127.0.0.1:${db.port}/postgres?sslmode=disable`, DB_NAMESPACE: 'auth',
    GOTRUE_API_HOST: '127.0.0.1', PORT: String(authPort), API_EXTERNAL_URL: `http://127.0.0.1:${port}/auth/v1`, GOTRUE_SITE_URL: 'http://localhost:4260/',
    GOTRUE_URI_ALLOW_LIST: 'http://localhost:*/**', GOTRUE_JWT_SECRET: JWT_SECRET, GOTRUE_JWT_EXP: '3600', GOTRUE_JWT_AUD: 'authenticated',
    GOTRUE_JWT_ADMIN_ROLES: 'service_role', GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated', GOTRUE_LOG_LEVEL: 'info',
    // As on the live project: addresses must be confirmed, guests are allowed.
    GOTRUE_MAILER_AUTOCONFIRM: 'false', GOTRUE_EXTERNAL_EMAIL_ENABLED: 'true', GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED: 'true',
    GOTRUE_PASSWORD_MIN_LENGTH: '8', GOTRUE_SMTP_HOST: '127.0.0.1', GOTRUE_SMTP_PORT: String(port + 4), GOTRUE_SMTP_ADMIN_EMAIL: 'test@example.test', GOTRUE_SMTP_MAX_FREQUENCY: '1s',
    GOTRUE_SECURITY_SB_FORWARDED_FOR_ENABLED: 'true', GOTRUE_RATE_LIMIT_HEADER: 'X-Forwarded-For',
  };
  execFileSync(GOTRUE, ['migrate'], { env, cwd: dir, stdio: 'pipe' });
  const dirM = path.join(root, 'supabase/migrations');
  for (const file of fs.readdirSync(dirM).filter((f) => f.endsWith('.sql')).sort())
    await pool.query(fs.readFileSync(path.join(dirM, file), 'utf8')).catch((e) => { throw new Error(file + ': ' + e.message); });
  if (!asShipped) await pool.query(`alter table labs.classes alter column approval set default 'automatic'`);

  // Mail goes nowhere. mail.length says whether anything tried to send.
  const mail = [];
  const net = await import('node:net');
  const smtp = net.createServer((s) => {
    let data = false; let text = '';
    s.write('220 test\r\n');
    s.on('error', () => {});
    s.on('data', (d) => {
      for (const line of d.toString().split('\r\n')) {
        if (data) { if (line === '.') { data = false; mail.push(text); text = ''; s.write('250 ok\r\n'); } else text += line + '\n'; continue; }
        const cmd = line.slice(0, 4).toUpperCase();
        if (cmd === 'DATA') { data = true; s.write('354 go\r\n'); } else if (cmd === 'QUIT') s.end('221 bye\r\n'); else if (cmd === 'RCPT') { text += line + '\n'; s.write('250 ok\r\n'); } else if (cmd.trim()) s.write('250 ok\r\n');
      }
    });
  }).listen(port + 4, '127.0.0.1');

  const auth = child(GOTRUE, ['serve'], { env, cwd: dir });
  const fn = child(DENO, ['run', '--no-config', '--allow-net', '--allow-env', path.join(root, 'supabase/functions/classroom/index.ts')], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, DENO_NO_UPDATE_CHECK: '1', DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${fnPort}`, SUPABASE_URL: `http://127.0.0.1:${port}`, SUPABASE_SECRET_KEYS: JSON.stringify({ default: SECRET }) },
  });

  async function rest(req, url, body) {
    const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
    const claims = req.headers.apikey === SECRET ? { role: 'service_role' } : token === PUBLISHABLE || !token ? { role: 'anon' } : verified(token);
    if (!claims) return { status: 401, body: { code: 'PGRST301', message: 'JWT expired' } };
    const c = await pool.connect();
    try {
      await c.query('begin');
      await c.query(`select set_config('role', $1, true), set_config('request.jwt.claims', $2, true), set_config('request.headers', $3, true)`,
        [['anon', 'authenticated', 'service_role'].includes(claims.role) ? claims.role : 'anon', JSON.stringify(claims), JSON.stringify({ 'x-forwarded-for': req.headers['x-forwarded-for'] ?? '127.0.0.1' })]);
      let out;
      const rpc = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname);
      if (rpc) {
        const args = JSON.parse(body || '{}');
        const names = Object.keys(args).filter((n) => /^[a-z_]+$/.test(n));
        out = (await c.query(`select public.${rpc[1]}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as out`,
          names.map((n) => (args[n] !== null && typeof args[n] === 'object' && !(n in ARRAYS) ? JSON.stringify(args[n]) : args[n])))).rows[0].out;
      } else if (url.pathname === '/rest/v1/examprep_flashcards') {
        out = (await c.query('select * from public.examprep_flashcards where qualification = $1 and published order by sort_order, id', [(url.searchParams.get('qualification') ?? '').replace('eq.', '')])).rows;
      } else return { status: 404, body: { message: 'Not part of this test server' } };
      await c.query('commit');
      return { status: 200, body: out };
    } catch (e) {
      await c.query('rollback').catch(() => {});
      return { status: e.code === '42501' ? 403 : 400, body: { code: e.code, message: e.message } };
    } finally {
      c.release();
    }
  }
  const pass = (req, res, target, body, headers) => {
    const out = http.request(target, { method: req.method, headers: { ...headers, host: 'localhost', 'content-length': body.length } }, (r) => {
      const h = { ...r.headers };
      if (target.port === String(authPort)) h['access-control-allow-origin'] = '*';
      res.writeHead(r.statusCode, h);
      r.pipe(res);
    });
    out.on('error', () => { res.statusCode = 502; res.end('{}'); });
    out.end(body);
  };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    if (url.pathname.startsWith('/functions/v1/')) return pass(req, res, new URL(`http://127.0.0.1:${fnPort}/`), body, { ...req.headers, 'x-forwarded-for': req.headers['x-forwarded-for'] ?? '127.0.0.1' });
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', req.headers['access-control-request-headers'] ?? '*');
    res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE, HEAD');
    if (req.method === 'OPTIONS') return res.end();
    if (url.pathname.startsWith('/auth/v1/')) {
      const headers = { ...req.headers };
      if (headers.apikey === SECRET && !headers.authorization) headers.authorization = 'Bearer ' + sign({ role: 'service_role' });
      return pass(req, res, new URL(`http://127.0.0.1:${authPort}${url.pathname.slice(8)}${url.search}`), body, headers);
    }
    res.setHeader('content-type', 'application/json');
    if (url.pathname === '/sql') {
      try { res.end(JSON.stringify((await owner.query(body.toString())).rows)); } catch (e) { res.statusCode = 400; res.end(JSON.stringify({ message: e.message })); }
      return;
    }
    const out = await rest(req, url, body.toString());
    res.statusCode = out.status;
    res.end(JSON.stringify(out.body ?? null));
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  await until('Supabase Auth', async () => (await fetch(`http://127.0.0.1:${authPort}/health`)).ok).catch((e) => { throw new Error(e.message + '\n' + auth.log.slice(-2000)); });
  await until('The function', async () => (await fetch(`http://127.0.0.1:${fnPort}/`, { method: 'OPTIONS' })).status === 204).catch((e) => { throw new Error(e.message + '\n' + fn.log.slice(-2000)); });

  const base = `http://127.0.0.1:${port}`;
  const admin = (p, method, payload) => fetch(base + '/auth/v1' + p, { method, headers: { apikey: SECRET, 'content-type': 'application/json' }, body: payload && JSON.stringify(payload) }).then((r) => r.json());
  return {
    url: base, key: PUBLISHABLE, secret: SECRET, mail, pool, auth, fn, databaseLogDir: dir,
    /** A confirmed account with an email address, as after the usual sign-up. */
    person: (email, password, user_metadata = {}, app_metadata = {}) => admin('/admin/users', 'POST', { email, password, email_confirm: true, user_metadata, app_metadata }),
    async stop() {
      server.close(); server.closeAllConnections(); smtp.close();
      await owner.end().catch(() => {}); await pool.end().catch(() => {});
      for (const c of children.reverse()) c.kill('SIGINT');
      await new Promise((r) => setTimeout(r, 600));
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await start(Number(process.argv[2] ?? 54390));
  await s.person('teacher@example.test', 'correct horse battery', { first_name: 'Tess', last_name: 'Teacher' }, { itcraft_role: 'teacher' });
  await s.person('independent@example.test', 'correct horse battery', { first_name: 'Indy', last_name: 'Learner' });
  console.log('ready ' + s.url);
  const end = () => void s.stop().then(() => process.exit());
  process.on('SIGINT', end);
  process.on('SIGTERM', end);
}
