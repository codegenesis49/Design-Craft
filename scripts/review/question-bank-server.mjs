// A stand-in for Supabase on localhost: the real migrations and functions on
// PGlite behind the few REST addresses the site calls. Test accounts only.
//   node scripts/review/question-bank-server.mjs [port]
// Sign-in tokens are the role names below. Used by question-bank.cjs.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const port = Number(process.argv[2] ?? 54399);
const db = await database();
const users = {
  admin: await signUp(db, 'admin@example.test', {}, true, { itcraft_admin: true, itcraft_role: 'teacher' }),
  teacher: await signUpTeacher(db, 'teacher@example.test'),
  pupil: await signUp(db, 'pupil@example.test'),
};
// A small class for lesson tests: named pupils who can all be signed in at once.
for (const [i, [first, last]] of [['Ada', 'Lovelace'], ['Alan', 'Turing'], ['Grace', 'Hopper'], ['Katherine', 'Johnson'], ['Tim', 'Lee']].entries())
  users['p' + (i + 1)] = await signUp(db, `p${i + 1}@example.test`, { first_name: first, last_name: last });
const files = new Map(); // private file storage, by path
const passwords = {};
let guests = 0;

async function profile(id) {
  const u = (await db.query('select * from auth.users where id = $1', [id])).rows[0];
  return {
    id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email ?? '',
    email_confirmed_at: u.email_confirmed_at,
    is_anonymous: u.is_anonymous,
    app_metadata: u.raw_app_meta_data,
    user_metadata: u.raw_user_meta_data,
    created_at: new Date().toISOString(),
  };
}
const session = async (token) => ({
  access_token: token,
  refresh_token: token,
  token_type: 'bearer',
  expires_in: 36000,
  expires_at: Math.floor(Date.now() / 1000) + 36000,
  user: await profile(users[token]),
});

// One database connection, so requests take turns.
let queue = Promise.resolve();
const inTurn = (fn) => (queue = queue.then(fn, fn));

const RPC = new RegExp('^/rest/v1/rpc/([a-z_]+)$');
async function answer(req, url, body, raw) {
  const token = (req.headers.authorization ?? '').replace('Bearer ', '');
  const uid = users[token] ?? null;
  if (url.pathname === '/session') return session(url.searchParams.get('as'));
  if (url.pathname === '/auth/v1/user') return profile(uid);
  if (url.pathname === '/auth/v1/signup' && JSON.parse(body || '{}').email) {
    // As with email confirmation on: no session until the address is confirmed.
    const { email, password, data } = JSON.parse(body);
    const id = await inTurn(() => signUp(db, email, data, false));
    users[email] = id;
    passwords[email] = password;
    return { ...(await profile(id)), identities: [{ id }] };
  }
  if (url.pathname === '/confirm') {
    const id = users[url.searchParams.get('email')];
    await inTurn(() => db.query('update auth.users set email_confirmed_at = now() where id = $1', [id]));
    return { confirmed: true };
  }
  if (url.pathname === '/auth/v1/token') {
    const { email, password } = JSON.parse(body);
    if (!users[email] || passwords[email] !== password) throw Object.assign(new Error('Invalid login'), { code: 'invalid_credentials' });
    if (!(await profile(users[email])).email_confirmed_at) throw Object.assign(new Error('Email not confirmed'), { code: 'email_not_confirmed' });
    return session(email);
  }
  if (url.pathname === '/auth/v1/logout') return null;
  // For tests that need a link to have expired.
  if (url.pathname === '/sql') return inTurn(async () => (await db.query(body)).rows);
  if (url.pathname === '/auth/v1/signup') {
    guests += 1;
    const name = 'guest' + guests;
    users[name] = await inTurn(() => signInAnonymously(db));
    return session(name);
  }
  const file = /^\/storage\/v1\/object\/(sign\/)?lesson-files\/(.+)$/.exec(url.pathname);
  if (file) {
    const path = decodeURIComponent(file[2]);
    const ask = (fn) => inTurn(() => as(db, uid, async () => (await db.query(`select public.${fn}($1) as ok`, [path])).rows[0].ok));
    if (req.method === 'GET') return files.get(path) ?? Promise.reject(new Error('Not found'));
    const own = path.startsWith(uid + '/') && token === 'teacher';
    if (file[1]) {
      if (!files.has(path) || !(own || path.split('/')[3] === uid || (await ask('lesson_file_visible')))) throw new Error('Object not found');
      return { signedURL: `/object/sign/lesson-files/${file[2]}?token=t` };
    }
    if (!(own || (await ask('lesson_file_accepted')))) throw new Error('new row violates row-level security policy');
    const form = await new Response(raw, { headers: { 'content-type': req.headers['content-type'] } }).formData();
    const blob = [...form.values()].find((v) => typeof v !== 'string');
    files.set(path, { type: blob.type, bytes: Buffer.from(await blob.arrayBuffer()) });
    return { Key: 'lesson-files/' + path, path };
  }
  // Public pictures: only what this session uploaded, so the lessons' own
  // pictures are tested with the copies that ship with the site.
  const picture = /^\/storage\/v1\/object\/(public\/)?question-assets\/([A-Za-z0-9/._-]+)$/.exec(url.pathname);
  if (picture) {
    if (req.method === 'POST') {
      if (token !== 'admin') throw new Error('new row violates row-level security policy');
      const form = await new Response(raw, { headers: { 'content-type': req.headers['content-type'] } }).formData();
      const blob = [...form.values()].find((v) => typeof v !== 'string');
      files.set('question-assets/' + picture[2], { type: blob.type, bytes: Buffer.from(await blob.arrayBuffer()) });
      return { Key: 'question-assets/' + picture[2] };
    }
    if (!files.has('question-assets/' + picture[2])) throw new Error('No such picture');
    return files.get('question-assets/' + picture[2]);
  }
  const rpc = RPC.exec(url.pathname);
  if (rpc) {
    const args = JSON.parse(body || '{}');
    const names = Object.keys(args).filter((n) => /^[a-z_]+$/.test(n));
    const list = names.map((n, i) => n + ' => $' + (i + 1)).join(', ');
    const values = names.map((n) =>
      args[n] !== null && typeof args[n] === 'object' && !Array.isArray(args[n]) ? JSON.stringify(args[n]) : args[n],
    );
    const run = async () =>
      (await db.query('select public.' + rpc[1] + '(' + list + ') as out', values)).rows[0].out;
    return inTurn(() => as(db, uid, run));
  }
  if (url.pathname === '/rest/v1/examprep_flashcards') {
    const q = url.searchParams;
    const values = [
      (q.get('qualification') ?? '').replace('eq.', ''),
      Number(q.get('limit') ?? 1000),
      Number(q.get('offset') ?? 0),
    ];
    const run = async () =>
      (await db.query(
        'select * from public.examprep_flashcards where qualification = $1 and published order by sort_order, id limit $2 offset $3',
        values,
      )).rows;
    return inTurn(() => as(db, uid, run));
  }
  throw Object.assign(new Error('Not part of this test server'), { code: '404' });
}

http
  .createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', req.headers['access-control-request-headers'] ?? '*');
    res.setHeader('access-control-allow-methods', 'GET, POST, PATCH, HEAD');
    res.setHeader('content-type', 'application/json');
    if (req.method === 'OPTIONS') {
      res.end();
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    try {
      const out = await answer(req, new URL(req.url, 'http://localhost'), raw.toString(), raw);
      if (Buffer.isBuffer(out?.bytes)) {
        res.setHeader('content-type', out.type);
        res.end(out.bytes);
        return;
      }
      res.end(JSON.stringify(out ?? null));
    } catch (e) {
      res.statusCode = 400;
      res.end(JSON.stringify({ code: e.code, message: e.message }));
    }
  })
  .listen(port, () => console.log('ready'));
