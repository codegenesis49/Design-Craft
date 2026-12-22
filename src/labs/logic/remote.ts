// LogicCraft challenges from the database (public.logiccraft_challenges).
// The built-in challenges are always available: a database row with a new
// number adds a challenge, one with a built-in number replaces it, and a
// 'hidden' row removes it. A row that does not fit the app's scenes is
// skipped, so a mistake in the database never breaks the page.
import { createContext, useContext, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parse, toText, variables, type Ast } from './expr';
import { ENVIRONMENTS, type EnvId } from './environments';
import { BUILT_IN, CHALLENGES, makeNumbered, reRegister, type Challenge, type Tier } from './challenges';

export type ChallengeRow = {
  n: number;
  status: 'draft' | 'published' | 'hidden' | 'archived';
  tier: Tier;
  kind: 'build' | 'debug';
  title: string;
  brief: string;
  env: string;
  vars: string[];
  output: string;
  expected: string;
  start_expression?: string | null;
  hints: string[];
  exit?: { prompt: string; options: string[]; answer: number; explain: string } | null;
  after?: number | null;
  minutes?: number | null;
  version?: number;
  updated_at?: string;
};

const TIERS: Tier[] = ['beginner', 'intermediate', 'advanced', 'mastery'];

const rename = (a: Ast, map: Record<string, string>): Ast =>
  a.kind === 'var' ? { ...a, name: map[a.name] ?? a.name } : a.kind === 'not' ? { ...a, arg: rename(a.arg, map) } : a.kind === 'bin' ? { ...a, left: rename(a.left, map), right: rename(a.right, map) } : a;

/**
 * Reads an expression written with the letters pupils see (A, B, C, D) or
 * with the input names, and gives it back written with the input names.
 */
export function toInputNames(src: string, vars: string[]): { ok: true; text: string } | { ok: false; error: string } {
  const p = parse(src);
  if (!p.ok) return { ok: false, error: p.error };
  const map = Object.fromEntries(vars.map((v, i) => [String.fromCharCode(65 + i), v]));
  const named = rename(p.ast, Object.fromEntries(Object.entries(map).filter(([letter]) => !vars.includes(letter))));
  const unknown = variables(named).filter((v) => !vars.includes(v));
  if (unknown.length) return { ok: false, error: `${unknown.join(', ')} ${unknown.length === 1 ? 'is not one of' : 'are not'} the inputs. Use ${vars.map((_, i) => String.fromCharCode(65 + i)).join(', ')}.` };
  return { ok: true, text: toText(named, 'words', Object.fromEntries(vars.map((v) => [v, v]))) };
}

/** Every reason a row cannot be used. An empty list means it is fine. */
export function rowProblems(r: ChallengeRow): string[] {
  const out: string[] = [];
  if (!Number.isInteger(r.n) || r.n < 1 || r.n > 999) out.push('The number must be between 1 and 999.');
  if (!TIERS.includes(r.tier)) out.push('Choose a level.');
  if (r.kind !== 'build' && r.kind !== 'debug') out.push('Choose build or debug.');
  if (!r.title?.trim() || r.title.trim().length < 3) out.push('Write a title.');
  if (!r.brief?.trim() || r.brief.trim().length < 10) out.push('Write the instruction for pupils.');
  const env = ENVIRONMENTS[r.env as EnvId];
  if (!env) {
    out.push(`There is no scene called "${r.env}".`);
    return out;
  }
  if (!r.vars?.length || r.vars.length > 4) out.push('Choose between one and four inputs.');
  if (new Set(r.vars).size !== r.vars.length) out.push('Each input can only be used once.');
  for (const v of r.vars ?? []) if (!env.vars.some((x) => x.id === v)) out.push(`The ${env.title} scene has no input "${v}".`);
  if (!env.outputs.some((o) => o.id === r.output)) out.push(`The ${env.title} scene has no output "${r.output}".`);
  const exp = toInputNames(r.expected ?? '', r.vars ?? []);
  if (!exp.ok) out.push(`Expected behaviour: ${exp.error}`);
  if (r.kind === 'debug') {
    const st = toInputNames(r.start_expression ?? '', r.vars ?? []);
    if (!st.ok) out.push(`Faulty starting circuit: ${st.error}`);
  }
  if (r.exit) {
    const e = r.exit;
    if (!e.prompt?.trim() || !e.explain?.trim() || !Array.isArray(e.options) || e.options.length < 2 || !(e.answer >= 0 && e.answer < e.options.length))
      out.push('The exit question needs a question, at least two options, the right answer and an explanation.');
  }
  return out;
}

export function rowToChallenge(r: ChallengeRow): Challenge | null {
  if (rowProblems(r).length) return null;
  const exp = toInputNames(r.expected, r.vars) as { text: string };
  const start = r.kind === 'debug' ? (toInputNames(r.start_expression!, r.vars) as { text: string }).text : undefined;
  return makeNumbered({
    n: r.n,
    tier: r.tier,
    kind: r.kind,
    title: r.title.trim(),
    brief: r.brief.trim(),
    env: r.env as EnvId,
    vars: r.vars,
    output: r.output,
    expected: exp.text,
    hints: r.hints?.filter((h) => h.trim()) ?? [],
    ...(start ? { start: { expression: start } } : {}),
    ...(r.exit ? { exit: r.exit } : {}),
    ...(r.minutes ? { minutes: r.minutes } : {}),
  });
}

/** The pupils' list: built-ins, replaced, added to or hidden by the rows. */
export function mergeChallenges(rows: ChallengeRow[], builtIn: readonly Challenge[] = BUILT_IN): Challenge[] {
  let list = [...builtIn];
  const placed: { c: Challenge; after?: number | null }[] = [];
  for (const r of rows) {
    if (r.status === 'hidden') {
      list = list.filter((c) => c.n !== r.n);
      continue;
    }
    if (r.status !== 'published') continue;
    const c = rowToChallenge(r);
    if (!c) continue;
    const at = list.findIndex((x) => x.n === r.n);
    if (at >= 0 && !r.after) list[at] = c;
    else {
      if (at >= 0) list.splice(at, 1);
      placed.push({ c, after: r.after });
    }
  }
  for (const { c, after } of placed) {
    let at = after ? list.findIndex((x) => x.n === after) : -1;
    if (at < 0) {
      // At the end of its level.
      const tier = TIERS.indexOf(c.tier);
      at = list.reduce((last, x, i) => (TIERS.indexOf(x.tier) <= tier ? i : last), -1);
    }
    list.splice(at + 1, 0, c);
  }
  return list;
}

/** Puts a list in place: every page reads CHALLENGES. */
export function applyList(list: Challenge[]) {
  CHALLENGES.splice(0, CHALLENGES.length, ...list);
  for (const c of list) reRegister(c);
}

// A draft opened with "Preview" in content management, for this tab only.
const PREVIEW = 'logiccraft.preview';
export const setPreview = (r: ChallengeRow) => sessionStorage.setItem(PREVIEW, JSON.stringify(r));
const preview = (): ChallengeRow | null => {
  try {
    const r = JSON.parse(sessionStorage.getItem(PREVIEW) ?? 'null');
    return r && typeof r.n === 'number' ? { ...r, status: 'published' } : null;
  } catch {
    return null;
  }
};

export type ChallengeSource = 'loading' | 'database' | 'built-in';
let last: { client: SupabaseClient; stamp: string; rows: ChallengeRow[]; at: number } | null = null;
// Before the migration is applied the function does not exist: ask again
// only after a while, not on every page.
let missing: { client: SupabaseClient; at: number } | null = null;
const FRESH_MS = 5 * 60_000;

export async function loadChallenges(client: SupabaseClient | null, timeout = 4000): Promise<ChallengeSource> {
  const extra = typeof sessionStorage === 'undefined' ? null : preview();
  const finish = (rows: ChallengeRow[]) => applyList(mergeChallenges(extra ? [...rows.filter((r) => r.n !== extra.n), extra] : rows));
  if (client && last?.client === client && Date.now() - last.at < FRESH_MS) {
    finish(last.rows);
    return 'database';
  }
  if (client && missing?.client === client && Date.now() - missing.at < FRESH_MS * 2) {
    finish([]);
    return 'built-in';
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    if (!client) throw new Error('No database');
    const { data, error } = await client.rpc('logiccraft_challenges', { known: last?.client === client ? last.stamp : null }).abortSignal(controller.signal);
    if (error && (error.code === 'PGRST202' || error.code === '42883')) missing = { client, at: Date.now() };
    if (error || !data) throw new Error('Challenges unavailable');
    const d = data as { stamp: string; unchanged?: boolean; challenges?: ChallengeRow[] };
    const rows = d.unchanged && last ? last.rows : Array.isArray(d.challenges) ? d.challenges : [];
    last = { client, stamp: d.stamp, rows, at: Date.now() };
    finish(rows);
    return 'database';
  } catch {
    finish(last?.client === client ? last.rows : []);
    return last?.client === client ? 'database' : 'built-in';
  } finally {
    clearTimeout(timer);
  }
}

/** Makes the next visit fetch again (after publishing). */
export const expireChallenges = () => {
  if (last) last = { ...last, at: 0 };
};

/**
 * Loads once when LogicCraft opens. The built-in list shows straight away;
 * pages re-render when the database list arrives.
 */
export function useChallengeCatalogue(client: SupabaseClient | null): ChallengeSource {
  const [status, setStatus] = useState<ChallengeSource>('loading');
  useEffect(() => {
    let active = true;
    void loadChallenges(client).then((s) => active && setStatus(s));
    return () => {
      active = false;
    };
  }, [client]);
  return status;
}

export const ChallengeSourceContext = createContext<ChallengeSource>('built-in');
export const useChallengeSource = () => useContext(ChallengeSourceContext);
