// CraftMark Edge Function: the endpoint ITCraft Lab calls to mark answers.
//
//   POST /functions/v1/craftmark   { "action": ..., ... }
//
//   predict       teacher   { question_id, answer }      -> suggestion (nothing saved)
//   mark_attempt  pupil/teacher { attempt, force? }      -> marks one handed-in homework
//   mark_set      teacher   { set, force? }              -> marks every handed-in attempt
//   train         admin     {}                           -> embeds examples, retrains, reports accuracy
//   sweep         scheduler (x-craftmark-key header)     -> marks anything still waiting
//
// Deployed with verify_jwt off: this file checks every caller itself.

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import postgres from 'npm:postgres@3.4.5';
import {
  type Answer, type Example, type Params, type Question, type Scheme, type Suggestion, DEFAULT_PARAMS,
  answerSegments, blank, impliedLabels, modeOf, predictLevels, predictPoints, predictShort, schemeTexts,
} from './model.ts';
import { hash, words } from './text.ts';
import { type Sample, train } from './train.ts';
import { keyDigest, userId } from './auth.ts';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3, idle_timeout: 20 });
const session = new Supabase.ai.Session('gte-small');

// ------------------------------------------------------------------- http

const ORIGINS = [/^https:\/\/(www\.)?itcraftlab\.uk$/, /^https:\/\/[a-z0-9-]+--[a-z0-9-]+\.netlify\.app$/, /^https:\/\/[a-z0-9-]+\.netlify\.app$/,
  /^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/];
function cors(req: Request): Record<string, string> {
  const o = req.headers.get('Origin') ?? '';
  return ORIGINS.some((r) => r.test(o))
    ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
        'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
    : { Vary: 'Origin' };
}
class Problem extends Error {
  constructor(msg: string, public status = 400) { super(msg); }
}

type Caller = { id: string | null; teacher: boolean; admin: boolean; service?: boolean };

/** The scheduler (and the database itself) send a key; only its sha256 is stored. */
async function serviceKey(req: Request): Promise<boolean> {
  const digest = await keyDigest(req);
  if (!digest) return false;
  const st = await settings();
  return !!st.sweep_key_hash && digest === st.sweep_key_hash;
}
async function caller(req: Request): Promise<Caller> {
  const id = await userId(req);
  if (!id) throw new Problem('Sign in first.', 401);
  const [row] = await sql`
    select coalesce(raw_app_meta_data ->> 'itcraft_role' = 'teacher', false) as teacher,
           coalesce(raw_app_meta_data ->> 'itcraft_admin' = 'true', false) as admin,
           email_confirmed_at is not null and not is_anonymous as real
      from auth.users where id = ${id}`;
  if (!row?.real) throw new Problem('Sign in with a verified account.', 403);
  return { id, teacher: row.teacher || row.admin, admin: row.admin };
}

// -------------------------------------------------------------- embedding
// Every meaning vector comes from this one function. Supabase has said its
// built-in gte-small may be retired; if so, only embed() needs to change (for
// example to the same model run with transformers.js), and the stored vectors
// are rebuilt by clearing craftmark.vectors and setting examples.embedded = false.

const vecCache = new Map<string, number[]>();
async function embed(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (const t of texts) {
    const key = t.slice(0, 4000);
    let v = vecCache.get(key);
    if (!v) {
      v = Array.from((await session.run(key, { mean_pool: true, normalize: true })) as ArrayLike<number>);
      if (vecCache.size > 5000) vecCache.clear();
      vecCache.set(key, v);
    }
    out.push(v);
  }
  return out;
}
const vecText = (v: number[]) => '[' + v.map((x) => +x.toFixed(6)).join(',') + ']';
const parseVec = (t: string): number[] => JSON.parse(t);

async function saveVectors(rows: { question_id: string; owner: string; ref: string; part: number; text: string; sig: string; v: number[] }[]) {
  if (!rows.length) return;
  const data = JSON.stringify(rows.map(({ v, ...r }) => ({ ...r, embedding: vecText(v) })));
  await sql`
    insert into craftmark.vectors (question_id, owner, ref, part, text, sig, embedding)
    select x.question_id, x.owner, x.ref, x.part, x.text, x.sig, x.embedding::extensions.vector
      from jsonb_to_recordset(${data}::text::jsonb) as x(question_id text, owner text, ref text, part int, text text, sig text, embedding text)
    on conflict (question_id, owner, ref, part) do update
      set text = excluded.text, sig = excluded.sig, embedding = excluded.embedding`;
}

// ---------------------------------------------------------------- loading

const schemes = new Map<string, { key: string; scheme: Scheme }>();
async function schemeFor(qid: string, q: Question): Promise<Scheme> {
  const texts = schemeTexts(q);
  const key = hash(JSON.stringify(texts));
  const hit = schemes.get(qid);
  if (hit?.key === key) return hit.scheme;
  const have = await sql`select ref, sig, embedding::text as e from craftmark.vectors
                          where question_id = ${qid} and owner = 'scheme'`;
  const byRef = new Map(have.map((r) => [r.ref as string, r]));
  const scheme: Scheme = new Map();
  const need = texts.filter((t) => byRef.get(t.ref)?.sig !== hash(t.text));
  const vecs = await embed(need.map((t) => t.text));
  await saveVectors(need.map((t, i) => ({ question_id: qid, owner: 'scheme', ref: t.ref, part: 0, text: t.text, sig: hash(t.text), v: vecs[i] })));
  need.forEach((t, i) => scheme.set(t.ref, vecs[i]));
  for (const t of texts) if (!scheme.has(t.ref)) scheme.set(t.ref, parseVec(byRef.get(t.ref)!.e));
  const stale = [...byRef.keys()].filter((r) => !texts.some((t) => t.ref === r));
  if (stale.length) await sql`delete from craftmark.vectors where question_id = ${qid} and owner = 'scheme' and ref in ${sql(stale)}`;
  schemes.set(qid, { key, scheme });
  return scheme;
}

const questions = new Map<string, { q: Question; scenario: unknown }>();
async function questionById(id: string) {
  if (questions.has(id)) return questions.get(id)!;
  const [r] = await sql`select qbank.question_json(q) as q,
                               (select qbank.scenario_json(y) from qbank.scenarios y where y.id = q.scenario_id) as sc
                          from qbank.questions q where q.id = ${id}`;
  if (!r) throw new Problem('Question not found.', 404);
  const out = { q: r.q as Question, scenario: r.sc };
  questions.set(id, out);
  return out;
}

async function examplesFor(qid: string, q: Question): Promise<Example[]> {
  const rows = await sql`
    select e.id, e.marks, e.points, v.embedding::text as e
      from craftmark.examples e
      join craftmark.vectors v on v.question_id = e.question_id and v.owner = 'example' and v.ref = e.id::text and v.part = -1
     where e.question_id = ${qid} and e.embedded`;
  return rows.map((r) => ({ id: Number(r.id), marks: r.marks, labels: impliedLabels(q, r.marks, r.points), whole: parseVec(r.e) }));
}

async function activeParams(): Promise<{ params: Params; id: number | null }> {
  const [m] = await sql`select id, params from craftmark.models where active`;
  return m ? { params: { ...DEFAULT_PARAMS, ...(m.params as Params) }, id: Number(m.id) } : { params: DEFAULT_PARAMS, id: null };
}
async function settings() {
  const [s] = await sql`select enabled, auto_release, release_levels, min_confidence::float8 as min_confidence, sweep_key_hash from craftmark.settings`;
  return s as { enabled: boolean; auto_release: boolean; release_levels: boolean; min_confidence: number; sweep_key_hash: string | null };
}

export function answerText(kind: string, response: unknown): string {
  const v = (response as { value?: unknown } | null)?.value as Record<string, unknown> | undefined;
  if (!v) return '';
  if (kind === 'short') return ((v.answers as string[]) ?? []).map((a) => String(a ?? '').trim()).filter(Boolean).join('\n');
  return String(v.text ?? '').trim();
}

// ---------------------------------------------------------------- marking

async function suggest(qid: string, q: Question, text: string, scenario: unknown, params: Params): Promise<Suggestion> {
  const mode = modeOf(q);
  if (!words(text).length) return blank(q, params);
  if (mode === 'none') {
    return { v: 1, model: params.version, mode, marks: 0, max: q.marks, expected: 0, confidence: 0,
      notes: ['This question has no marking points or levels to compare with.'], feedback: '' };
  }
  const scheme = await schemeFor(qid, q);
  const segs = answerSegments(q, text);
  const vecs = await embed([text, ...segs]);
  const answer: Answer = { text, segs, segVecs: vecs.slice(1), whole: vecs[0] };
  if (mode === 'short') return predictShort(q, scheme, answer, params);
  const examples = await examplesFor(qid, q);
  if (mode === 'levels') return predictLevels(q, scheme, answer, scenario, examples, params);
  return predictPoints(q, scheme, answer, examples, params);
}

type Job = { source: 'homework'; attempt: string; position: number; question_id: string; question: Question; response: unknown; scenario: unknown };

async function markJob(job: Job, params: Params, st: Awaited<ReturnType<typeof settings>>) {
  const q = { ...job.question, id: job.question_id };
  const text = answerText(q.kind, job.response);
  const s = await suggest(job.question_id, q, text, job.scenario, params);
  const mode = modeOf(q);
  const release = st.enabled && st.auto_release && mode !== 'none' &&
    (mode === 'short' || params.trained || !words(text).length) &&
    (mode !== 'levels' || st.release_levels) &&
    s.confidence >= st.min_confidence;
  const saved = { ...s, release, at: new Date().toISOString() };
  await sql`select craftmark.save_homework(${job.attempt}::uuid, ${job.position}::int, ${JSON.stringify(saved)}::text::jsonb, ${release})`;
  return { position: job.position, marks: s.marks, confidence: s.confidence, release };
}

async function jobsFor(where: { attempt?: string; set?: string; pending: boolean }, limit = 200): Promise<Job[]> {
  const rows = await sql`
    select craftmark.homework_job(r.attempt_id, r.position) as job
      from homework.responses r
      join homework.attempts a on a.id = r.attempt_id and a.submitted_at is not null
      join homework.items i on i.set_id = a.set_id and i.position = r.position
     where i.kind = 'question' and i.body ->> 'kind' in ('written', 'short') and r.teacher_marks is null
       and (${where.attempt ?? null}::uuid is null or r.attempt_id = ${where.attempt ?? null}::uuid)
       and (${where.set ?? null}::uuid is null or a.set_id = ${where.set ?? null}::uuid)
       and (not ${where.pending} or (r.ai_suggestion is null and r.auto_marks is null))
     order by a.submitted_at, r.attempt_id, r.position
     limit ${limit}`;
  return rows.map((r) => r.job as Job);
}

async function runJobs(jobs: Job[], deadline: number) {
  const st = await settings();
  if (!st.enabled) return { marked: [], left: jobs.length, disabled: true };
  const { params } = await activeParams();
  const marked = [];
  let i = 0;
  for (; i < jobs.length && Date.now() < deadline; i++) marked.push(await markJob(jobs[i], params, st));
  return { marked, left: jobs.length - i };
}

// --------------------------------------------------------------- training

/** Works out meaning vectors for example answers that do not have them yet. */
async function embedExamples(deadline: number): Promise<number> {
  while (Date.now() < deadline) {
    const rows = await sql`select id, question_id, answer from craftmark.examples where not embedded order by id limit 8`;
    if (!rows.length) break;
    for (const r of rows) {
      if (Date.now() >= deadline) break;
      let q: Question;
      try { q = (await questionById(r.question_id)).q; } catch {
        await sql`update craftmark.examples set embedded = true where id = ${r.id}`; // question gone: nothing to embed
        continue;
      }
      const segs = answerSegments(q, r.answer);
      const vecs = await embed([r.answer, ...segs]);
      await sql`delete from craftmark.vectors where owner = 'example' and ref = ${String(r.id)}`;
      await saveVectors([
        { question_id: r.question_id, owner: 'example', ref: String(r.id), part: -1, text: r.answer.slice(0, 6000), sig: hash(r.answer), v: vecs[0] },
        ...segs.map((t, i) => ({ question_id: r.question_id, owner: 'example', ref: String(r.id), part: i, text: t, sig: hash(t), v: vecs[i + 1] })),
      ]);
      await sql`update craftmark.examples set embedded = true where id = ${r.id}`;
    }
  }
  const [{ n }] = await sql`select count(*)::int as n from craftmark.examples where not embedded`;
  return n;
}

async function loadSamples(deadline: number): Promise<Sample[] | null> {
  const rows = await sql`
    select e.id, e.question_id, e.answer, e.marks, e.points, v.part, v.text, v.embedding::text as e
      from craftmark.examples e
      join craftmark.vectors v on v.owner = 'example' and v.ref = e.id::text and v.question_id = e.question_id
     where e.embedded
     order by e.id, v.part`;
  type Loaded = { qid: string; answer: string; marks: number; points: Record<string, boolean> | null; whole?: number[]; segs: string[]; vecs: number[][] };
  const byId = new Map<number, Loaded>();
  for (const r of rows) {
    const id = Number(r.id);
    const b: Loaded = byId.get(id) ?? { qid: r.question_id, answer: r.answer, marks: r.marks, points: r.points, segs: [], vecs: [] };
    if (r.part === -1) b.whole = parseVec(r.e);
    else { b.segs.push(r.text); b.vecs.push(parseVec(r.e)); }
    byId.set(id, b);
  }
  const out: Sample[] = [];
  for (const [id, b] of byId) {
    if (!b.whole) continue;
    if (Date.now() >= deadline) return null;
    let qd;
    try { qd = await questionById(b.qid); } catch { continue; }
    const q = { ...qd.q, id: b.qid };
    if (modeOf(q) === 'none') continue;
    const scheme = await schemeFor(b.qid, q);
    out.push({ id, qid: b.qid, q, scheme, scenario: qd.scenario, marks: Math.min(b.marks, q.marks), labels: b.points,
      answer: { text: b.answer, segs: b.segs, segVecs: b.vecs, whole: b.whole } });
  }
  return out;
}

// ------------------------------------------------------------------ serve

Deno.serve(async (req) => {
  const headers = { ...cors(req), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'POST only.' }), { status: 405, headers });
  const started = Date.now();
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');
    let result: unknown;

    const service = await serviceKey(req);
    if (action === 'sweep') {
      if (!service) throw new Problem('Not allowed.', 403);
      const jobs = await jobsFor({ pending: true }, 60);
      const run = await runJobs(jobs, started + 40_000);
      const left = await embedExamples(started + 50_000);
      result = { marked: run.marked.length, left: run.left, examples_waiting: left };
    } else {
      const me: Caller = service ? { id: null, teacher: true, admin: true, service: true } : await caller(req);
      switch (action) {
        case 'predict': {
          if (!me.teacher) throw new Problem('Teacher access is required.', 403);
          const qid = String(body.question_id ?? '');
          const text = String(body.answer ?? '').slice(0, 6000);
          const { q, scenario } = await questionById(qid);
          const { params, id } = await activeParams();
          result = { suggestion: await suggest(qid, { ...q, id: qid }, text, scenario, params), model_id: id, ms: Date.now() - started };
          break;
        }
        case 'mark_attempt': {
          const [a] = await sql`select a.user_id, a.submitted_at, s.teacher_id from homework.attempts a
                                  join homework.sets s on s.id = a.set_id where a.id = ${String(body.attempt)}::uuid`;
          if (!a) throw new Problem('Homework not found.', 404);
          const isTeacher = me.service || a.teacher_id === me.id;
          if (!isTeacher && a.user_id !== me.id) throw new Problem('Homework not found.', 404);
          if (!a.submitted_at) throw new Problem('Hand the homework in first.');
          const jobs = await jobsFor({ attempt: String(body.attempt), pending: !(isTeacher && body.force) }, 100);
          result = await runJobs(jobs, started + 45_000);
          break;
        }
        case 'mark_set': {
          const [s] = await sql`select teacher_id from homework.sets where id = ${String(body.set)}::uuid`;
          if (!s || (!me.service && s.teacher_id !== me.id)) throw new Problem('Homework not found.', 404);
          const jobs = await jobsFor({ set: String(body.set), pending: !body.force }, 400);
          result = await runJobs(jobs, started + 45_000);
          break;
        }
        case 'train': {
          if (!me.admin) throw new Problem('Administrator access is required.', 403);
          const left = await embedExamples(started + 35_000);
          if (left > 0) { result = { status: 'embedding', remaining: left }; break; }
          const samples = await loadSamples(started + 60_000);
          if (!samples) { result = { status: 'embedding', remaining: 0 }; break; }
          if (samples.length < 5) throw new Problem('Add at least 5 marked example answers before training.');
          const { params: prior } = await activeParams();
          const [{ n }] = await sql`select count(*)::int as n from craftmark.models`;
          const version = `craftmark-1.${n + 1}`;
          const fresh = !prior.trained ? DEFAULT_PARAMS : prior;
          const { params, metrics } = train(samples, fresh, version);
          (metrics as Record<string, unknown>).ms = Date.now() - started;
          const [m] = await sql.begin(async (tx) => {
            await tx`update craftmark.models set active = false where active`;
            return await tx`insert into craftmark.models (params, metrics, examples, active, trained_by)
                            values (${JSON.stringify(params)}::text::jsonb, ${JSON.stringify(metrics)}::text::jsonb, ${samples.length}, true, ${me.id}::uuid)
                            returning id`;
          });
          result = { status: 'trained', id: Number(m.id), version, metrics };
          break;
        }
        case 'embed': {
          if (!me.admin) throw new Problem('Administrator access is required.', 403);
          result = { remaining: await embedExamples(started + 40_000) };
          break;
        }
        default:
          throw new Problem('Unknown action.');
      }
    }
    return new Response(JSON.stringify(result), { headers });
  } catch (e) {
    const status = e instanceof Problem ? e.status : 500;
    const msg = e instanceof Problem ? e.message : 'CraftMark could not finish. Try again.';
    if (!(e instanceof Problem)) console.error(e);
    return new Response(JSON.stringify({ error: msg }), { status, headers });
  }
});
