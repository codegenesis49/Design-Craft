// The CraftMark model.
//
// Point-based questions: each marking point is scored by a logistic
// regression classifier. Its features compare the pupil's sentences and
// clauses with the marking point, the model answer and answers teachers have
// already marked (all as gte-small meaning vectors), plus keyword overlap and
// whether a development is linked to its point. The chance of each total is
// worked out from the point probabilities, so the confidence is the chance
// the whole mark is right.
//
// Levels-based questions (6 and 9 marks): a ridge regression over how much of
// the indicative content is covered, use of the scenario, balance, a
// conclusion, length, and the marks of the most similar teacher-marked answers.
//
// Short answers: the accepted answers first, as the database marks them, then
// spelling slips, then meaning.

import {
  balanceScore, canon, close, hasConclusion, hasConnective, indicativeIdeas, scenarioStems, segments, spansFor,
  stems, variants, words, modelSpans,
} from './text.ts';

export type Vec = number[];
export type Point = { id: string; tag?: string; text: string };
export type Level = { label: string; marks: [number, number]; text: string };
export type Question = {
  id: string;
  kind: string;
  marks: number;
  prompt?: string;
  points?: Point[];
  model?: string;
  accepted?: string[][];
  answer?: { levels?: Level[]; indicative?: string[]; reject?: string[]; strict?: boolean };
  scenario?: string;
};
export type Mode = 'points' | 'levels' | 'short' | 'none';

export function modeOf(q: Question): Mode {
  if (q.kind === 'short') return 'short';
  if (q.kind !== 'written') return 'none';
  if (q.answer?.levels?.length) return 'levels';
  if (q.points?.length) return 'points';
  return 'none';
}

export const dot = (a: Vec, b: Vec) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** The mark-scheme texts the model compares answers with, each with a stable reference. */
export function schemeTexts(q: Question): { ref: string; text: string }[] {
  const out: { ref: string; text: string }[] = [];
  const mode = modeOf(q);
  if (mode === 'points') {
    const spans = spansFor(q.points!, q.model ?? '');
    for (const p of q.points!) {
      variants(p.text).forEach((t, k) => out.push({ ref: `pt:${p.id}:${k}`, text: t }));
      spans[p.id].forEach((t, k) => out.push({ ref: `ms:${p.id}:${k}`, text: t }));
    }
  } else if (mode === 'levels') {
    (q.answer!.indicative ?? []).forEach((line, i) =>
      indicativeIdeas(line).ideas.forEach((t, k) => out.push({ ref: `ind:${i}:${k}`, text: t })));
    modelSpans(q.model ?? '').forEach((s, k) => out.push({ ref: `ms:all:${k}`, text: s.text }));
  } else if (mode === 'short') {
    (q.accepted ?? []).forEach((g, gi) => g.forEach((t, k) => out.push({ ref: `acc:${gi}:${k}`, text: t })));
    (q.answer?.reject ?? []).forEach((t, k) => out.push({ ref: `rej:${k}`, text: t }));
  }
  return out.filter((x) => x.text.trim());
}

/** How an answer is cut up for this kind of question. */
export function answerSegments(q: Question, text: string): string[] {
  const mode = modeOf(q);
  if (mode === 'levels') return segments(text, 40);
  if (mode === 'short') return text.split(/\n+/).map((s) => s.trim()).filter(Boolean).slice(0, 12);
  return segments(text, 24);
}

export type Scheme = Map<string, Vec>; // ref -> vector
export type Answer = { text: string; segs: string[]; segVecs: Vec[]; whole: Vec };
/** A marked answer used as evidence: whole-answer vector, marks and point labels. */
export type Example = { id: number; marks: number; labels: Record<string, boolean> | null; whole: Vec };

// ------------------------------------------------------------------ points

export const POINT_FEATURES = ['sim_ref', 'sim_model', 'keywords', 'neighbours', 'has_neighbours', 'linked_development',
  'is_development', 'length', 'contrast'] as const;

/** Before any training: a hand-set starting point in the raw feature space. */
export const DEFAULT_POINT = {
  w: [5, 3, 3, 4, 0, 0.8, -0.3, 0.4, 2],
  b: -(5 + 3) * 0.35 - 3 * 0.3,
};

function refsOf(scheme: Scheme, prefix: string): Vec[] {
  const out: Vec[] = [];
  for (const [ref, v] of scheme) if (ref.startsWith(prefix)) out.push(v);
  return out;
}

/** Labels the total mark settles on its own (none, all, or a point without its development). */
export function impliedLabels(q: Question, marks: number, given: Record<string, boolean> | null) {
  if (given && Object.keys(given).length) return given;
  const pts = q.points ?? [];
  if (!pts.length) return null;
  if (marks === 0) return Object.fromEntries(pts.map((p) => [p.id, false]));
  if (pts.length === q.marks && marks === pts.length) return Object.fromEntries(pts.map((p) => [p.id, true]));
  if (pts.length === 2 && marks === 1 && pts[0].tag === 'point' && pts[1].tag === 'development')
    return { [pts[0].id]: true, [pts[1].id]: false };
  return null;
}

export type PointRow = { id: string; f: number[]; evidence: string; sim: number };

// The parts of the features that depend only on the answer and the mark
// scheme are worked out once per answer; training reuses them many times.
const staticPoints = new WeakMap<Answer, PointRow[]>();
const staticLevels = new WeakMap<Answer, LevelRow>();

/** Fills in the neighbour features, which depend on which answers are in the training pool. */
export function pointFeatures(q: Question, scheme: Scheme, a: Answer, examples: Example[], exclude?: number): PointRow[] {
  let base = staticPoints.get(a);
  if (!base) {
    base = pointStatic(q, scheme, a);
    staticPoints.set(a, base);
  }
  const pts = q.points ?? [];
  return base.map((row, j) => {
    const p = pts[j];
    const near = examples
      .filter((e) => e.id !== exclude && e.labels && p.id in e.labels)
      .map((e) => ({ s: dot(a.whole, e.whole), y: e.labels![p.id] ? 1 : 0 }))
      .sort((x, y) => y.s - x.s)
      .slice(0, 5);
    let vote = 0, has = 0;
    if (near.length >= 2) {
      let sw = 0, sy = 0;
      for (const n of near) {
        const w = Math.exp((n.s - 1) / 0.03);
        sw += w;
        sy += w * n.y;
      }
      vote = sw > 0 ? sy / sw - 0.5 : 0;
      has = 1;
    }
    const f = [...row.f];
    f[3] = vote;
    f[4] = has;
    return { ...row, f };
  });
}

function pointStatic(q: Question, scheme: Scheme, a: Answer): PointRow[] {
  const pts = q.points ?? [];
  const ansStems = stems(a.text);
  const nWords = words(a.text).length;
  const linked = hasConnective(a.text);
  const spans = spansFor(pts, q.model ?? '');
  // Best segment per point, for the contrast feature.
  const rows: PointRow[] = [];
  const bestSeg: number[] = [];
  const refVecs = pts.map((p) => refsOf(scheme, `pt:${p.id}:`));
  const msVecs = pts.map((p) => refsOf(scheme, `ms:${p.id}:`));
  pts.forEach((p, j) => {
    let simRef = 0, simModel = 0, best = -1;
    a.segVecs.forEach((s, si) => {
      for (const r of refVecs[j]) {
        const d = dot(s, r);
        if (d > simRef) { simRef = d; best = si; }
      }
      for (const r of msVecs[j]) simModel = Math.max(simModel, dot(s, r));
    });
    if (!msVecs[j].length) simModel = simRef;
    bestSeg[j] = best;
    // Keyword overlap with the best-matching way of writing the point.
    let kw = 0;
    for (const t of [...variants(p.text), ...spans[p.id]]) {
      const st = stems(t);
      if (!st.size) continue;
      let hit = 0;
      for (const w of st) if (ansStems.has(w)) hit++;
      kw = Math.max(kw, hit / st.size);
    }
    const vote = 0, has = 0; // filled in by pointFeatures
    const isDev = p.tag === 'development' ? 1 : 0;
    rows.push({
      id: p.id,
      f: [simRef, simModel, kw, vote, has, isDev * (linked ? 1 : 0), isDev, Math.min(1, nWords / 40), 0],
      evidence: best >= 0 ? a.segs[best] : '',
      sim: simRef,
    });
  });
  // Contrast: does the best segment fit this point better than the others?
  pts.forEach((_, j) => {
    const si = bestSeg[j];
    if (si < 0 || pts.length < 2) return;
    let other = 0;
    pts.forEach((_, i) => {
      if (i === j) return;
      for (const r of refVecs[i]) other = Math.max(other, dot(a.segVecs[si], r));
    });
    rows[j].f[8] = rows[j].sim - other;
  });
  return rows;
}

export type LinearParams = { w: number[]; b: number; mean?: number[]; std?: number[] };
export function linear(p: LinearParams, f: number[]): number {
  let z = p.b;
  for (let i = 0; i < f.length; i++) {
    const x = p.mean && p.std ? (f[i] - p.mean[i]) / (p.std[i] || 1) : f[i];
    z += (p.w[i] ?? 0) * x;
  }
  return z;
}

/** Index of the point a development builds on, or -1. */
export function parents(pts: Point[]): number[] {
  let last = -1;
  return pts.map((p, i) => {
    if (p.tag === 'development') return last;
    last = i;
    return -1;
  });
}

/** The chance of each total, from independent point probabilities and the development rule. */
export function totals(q: Question, probs: number[]) {
  const pts = q.points ?? [];
  const par = parents(pts);
  const n = pts.length;
  const dist = new Array(q.marks + 1).fill(0);
  const bestCfg: number[] = new Array(q.marks + 1).fill(-1);
  const bestP: number[] = new Array(q.marks + 1).fill(-1);
  const limit = Math.min(n, 14);
  for (let cfg = 0; cfg < 1 << limit; cfg++) {
    let pr = 1;
    let score = 0;
    for (let i = 0; i < limit; i++) {
      const on = (cfg >> i) & 1;
      pr *= on ? probs[i] : 1 - probs[i];
      if (on && (par[i] < 0 || (cfg >> par[i]) & 1)) score++;
    }
    const t = Math.min(q.marks, score);
    dist[t] += pr;
    if (pr > bestP[t]) { bestP[t] = pr; bestCfg[t] = cfg; }
  }
  let map = 0;
  for (let t = 1; t < dist.length; t++) if (dist[t] > dist[map]) map = t;
  const expected = dist.reduce((s, p, t) => s + p * t, 0);
  const cfg = bestCfg[map];
  const credited = pts.map((_, i) => i < limit && ((cfg >> i) & 1) === 1 && (par[i] < 0 || ((cfg >> par[i]) & 1) === 1));
  return { dist, marks: map, expected, confidence: dist[map], credited };
}

// ------------------------------------------------------------------ levels

export const LEVEL_FEATURES = ['areas_covered', 'ideas_covered', 'model_covered', 'scenario', 'balance', 'conclusion',
  'length', 'terminology', 'neighbours', 'has_neighbours'] as const;
export const DEFAULT_LEVEL = {
  w: [0.32, 0.14, 0.1, 0.12, 0.08, 0.08, 0.14, 0.06, 0.6, 0],
  b: -0.02,
  tau: 0.3,
  scale: 0.06,
  sd: 0.14,
};

export type LevelRow = { f: number[]; areas: { label: string; hit: number; evidence: string }[] };

export function levelFeatures(q: Question, scheme: Scheme, a: Answer, scenario: unknown, examples: Example[],
  tau: number, exclude?: number): LevelRow {
  let base = staticLevels.get(a);
  if (!base) {
    base = levelStatic(q, scheme, a, scenario, tau);
    staticLevels.set(a, base);
  }
  const near = examples
    .filter((e) => e.id !== exclude)
    .map((e) => ({ s: dot(a.whole, e.whole), y: e.marks / q.marks }))
    .sort((x, y) => y.s - x.s)
    .slice(0, 3);
  let knn = 0, has = 0;
  if (near.length) {
    let sw = 0, sy = 0;
    for (const n of near) {
      const w = Math.exp((n.s - 1) / 0.03);
      sw += w;
      sy += w * n.y;
    }
    knn = sw > 0 ? sy / sw - 0.5 : 0;
    has = 1;
  }
  const f = [...base.f];
  f[8] = knn;
  f[9] = has;
  return { f, areas: base.areas };
}

function levelStatic(q: Question, scheme: Scheme, a: Answer, scenario: unknown, tau: number): LevelRow {
  const hit = (m: number) => 1 / (1 + Math.exp(-(m - tau) / DEFAULT_LEVEL.scale));
  const lines = q.answer?.indicative ?? [];
  const areas: LevelRow['areas'] = [];
  let ideaSum = 0, ideaN = 0;
  lines.forEach((line, i) => {
    const { label, ideas } = indicativeIdeas(line);
    let areaBest = 0, ev = '';
    ideas.forEach((_, k) => {
      const v = scheme.get(`ind:${i}:${k}`);
      if (!v) return;
      let m = 0, mi = -1;
      a.segVecs.forEach((s, si) => {
        const d = dot(s, v);
        if (d > m) { m = d; mi = si; }
      });
      const h = hit(m);
      ideaSum += h;
      ideaN++;
      if (h > areaBest) { areaBest = h; ev = mi >= 0 ? a.segs[mi] : ''; }
    });
    areas.push({ label: label || `Area ${i + 1}`, hit: areaBest, evidence: ev });
  });
  const ms = refsOf(scheme, 'ms:all:');
  const modelCov = ms.length
    ? ms.reduce((s, v) => s + hit(Math.max(0, ...a.segVecs.map((x) => dot(x, v)))), 0) / ms.length
    : 0;
  const sc = scenarioStems(scenario, q.prompt ?? '');
  const ansStems = stems(a.text);
  let ctx = 0;
  for (const w of sc) if (ansStems.has(w)) ctx++;
  const indStems = stems(lines.join(' '));
  let terms = 0;
  for (const w of indStems) if (ansStems.has(w)) terms++;
  const nWords = words(a.text).length;
  const knn = 0, has = 0; // filled in by levelFeatures
  const f = [
    areas.length ? areas.reduce((s, x) => s + x.hit, 0) / areas.length : 0,
    ideaN ? ideaSum / ideaN : 0,
    modelCov,
    Math.min(1, ctx / 5),
    Math.min(1, balanceScore(a.text) / 4),
    hasConclusion(a.text) ? 1 : 0,
    Math.min(1.2, nWords / 250),
    indStems.size ? Math.min(1, terms / Math.max(6, indStems.size * 0.35)) : 0,
    knn,
    has,
  ];
  return { f, areas };
}

const erf = (x: number) => {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
};
const phi = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));

export function levelOf(q: Question, marks: number): Level | null {
  return (q.answer?.levels ?? []).find((l) => marks >= l.marks[0] && marks <= l.marks[1]) ?? null;
}

// ------------------------------------------------------------------- short

export const DEFAULT_SHORT = { hi: 0.8, lo: 0.45 };

// ----------------------------------------------------------------- predict

export type Params = {
  version: string;
  point: LinearParams;
  level: LinearParams & { tau: number; sd: number };
  short: { hi: number; lo: number };
  trained: boolean;
};
export const DEFAULT_PARAMS: Params = {
  version: 'craftmark-lex-1 (untrained)',
  point: { w: DEFAULT_POINT.w, b: DEFAULT_POINT.b },
  level: { w: DEFAULT_LEVEL.w, b: DEFAULT_LEVEL.b, tau: DEFAULT_LEVEL.tau, sd: DEFAULT_LEVEL.sd },
  short: DEFAULT_SHORT,
  trained: false,
};

export type Suggestion = {
  v: 1;
  model: string;
  mode: Mode;
  marks: number;
  max: number;
  expected: number;
  confidence: number;
  points?: { id: string; tag?: string; text: string; p: number; credited: boolean; evidence: string }[];
  level?: { label: string; marks: [number, number]; text: string } | null;
  areas?: { label: string; covered: boolean; strength: number; evidence: string }[];
  answers?: { text: string; verdict: 'right' | 'wrong' | 'unsure'; how: string; group?: number }[];
  notes: string[];
  feedback: string;
};

const short = (t: string, n = 90) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);

export function predictPoints(q: Question, scheme: Scheme, a: Answer, examples: Example[], params: Params, exclude?: number): Suggestion {
  const rows = pointFeatures(q, scheme, a, examples, exclude);
  const probs = rows.map((r) => sigmoid(linear(params.point, r.f)));
  const t = totals(q, probs);
  const pts = q.points ?? [];
  const missing = pts.filter((_, i) => !t.credited[i]).map((p) => variants(p.text)[0]);
  const notes: string[] = [];
  if (words(a.text).length < 4) notes.push('Very short answer.');
  if (pts.some((p) => p.tag === 'development') && !hasConnective(a.text)) notes.push('No linking word (so, because, which means).');
  return {
    v: 1,
    model: params.version,
    mode: 'points',
    marks: t.marks,
    max: q.marks,
    expected: +t.expected.toFixed(2),
    confidence: +t.confidence.toFixed(3),
    points: pts.map((p, i) => ({ id: p.id, tag: p.tag, text: p.text, p: +probs[i].toFixed(3), credited: t.credited[i], evidence: rows[i].evidence })),
    notes,
    feedback: t.marks >= q.marks
      ? 'Full marks: every marking point is covered.'
      : `${t.marks} of ${q.marks}. Still needed: ${missing.slice(0, 2).map((m) => short(m, 70)).join('; ')}.`,
  };
}

export function predictLevels(q: Question, scheme: Scheme, a: Answer, scenario: unknown, examples: Example[], params: Params, exclude?: number): Suggestion {
  const lp = params.level;
  const { f, areas } = levelFeatures(q, scheme, a, scenario, examples, lp.tau, exclude);
  const y = clamp(linear(lp, f), 0, 1);
  const est = y * q.marks;
  const marks = words(a.text).length < 3 ? 0 : Math.round(est);
  const lvl = levelOf(q, marks);
  const sd = Math.max(0.5, lp.sd * q.marks);
  const lo = lvl ? lvl.marks[0] : 0, hi = lvl ? lvl.marks[1] : 0;
  const confidence = phi((hi + 0.5 - est) / sd) - phi((lo - 0.5 - est) / sd);
  const notes: string[] = [];
  if (f[4] < 0.5) notes.push('Little balance: few points on the other side.');
  if (!f[5]) notes.push('No clear conclusion or judgement.');
  if (f[3] < 0.4 && q.scenario) notes.push('Little reference to the scenario.');
  const gaps = areas.filter((x) => x.hit < 0.5).map((x) => x.label);
  return {
    v: 1,
    model: params.version,
    mode: 'levels',
    marks,
    max: q.marks,
    expected: +est.toFixed(2),
    confidence: +confidence.toFixed(3),
    level: lvl ? { label: lvl.label, marks: lvl.marks, text: lvl.text } : null,
    areas: areas.map((x) => ({ label: x.label, covered: x.hit >= 0.5, strength: +x.hit.toFixed(2), evidence: x.evidence })),
    notes,
    feedback: `${lvl ? lvl.label : 'No level'} (${marks} of ${q.marks}).` +
      (gaps.length ? ` Not yet discussed: ${gaps.join(', ')}.` : '') +
      (!f[5] ? ' Finish with a judgement.' : ''),
  };
}

export function predictShort(q: Question, scheme: Scheme, a: Answer, params: Params): Suggestion {
  const groups = q.accepted ?? [];
  const canonGroups = groups.map((g) => g.map(canon));
  const rejects = (q.answer?.reject ?? []).map(canon);
  const strict = !!q.answer?.strict;
  const used = new Set<number>();
  const seen = new Set<string>();
  const out: NonNullable<Suggestion['answers']> = [];
  let conf = 1;
  let unsure = 0;
  a.segs.forEach((text, si) => {
    const c = canon(text);
    if (!c || seen.has(c)) return;
    seen.add(c);
    if (rejects.includes(c)) { out.push({ text, verdict: 'wrong', how: 'On the reject list' }); return; }
    let g = canonGroups.findIndex((syn) => syn.includes(c));
    let how = 'Matches the mark scheme';
    let p = 1;
    if (g < 0 && !strict && c.length >= 5) {
      const max = c.length >= 9 ? 2 : 1;
      g = canonGroups.findIndex((syn) => syn.some((s) => s.length >= 4 && close(c, s, max)));
      if (g >= 0) { how = 'Spelling slip'; p = 0.95; }
    }
    if (g < 0 && !strict) {
      let best = 0, bg = -1, rej = 0;
      groups.forEach((syn, gi) => syn.forEach((_, k) => {
        const v = scheme.get(`acc:${gi}:${k}`);
        if (v) { const d = dot(a.segVecs[si], v); if (d > best) { best = d; bg = gi; } }
      }));
      (q.answer?.reject ?? []).forEach((_, k) => {
        const v = scheme.get(`rej:${k}`);
        if (v) rej = Math.max(rej, dot(a.segVecs[si], v));
      });
      if (rej >= Math.max(best, 0.85)) { out.push({ text, verdict: 'wrong', how: 'Closest to a rejected answer' }); conf *= 0.9; return; }
      if (best >= params.short.hi) { g = bg; how = `Same meaning (${best.toFixed(2)})`; p = 0.9; }
      else if (best < params.short.lo) { out.push({ text, verdict: 'wrong', how: 'Not on the mark scheme' }); conf *= 0.85; return; }
      else { out.push({ text, verdict: 'unsure', how: `Close to “${groups[bg]?.[0] ?? ''}” (${best.toFixed(2)})`, group: bg }); unsure++; conf *= 0.5; return; }
    }
    if (g < 0) { out.push({ text, verdict: 'wrong', how: 'Not on the mark scheme' }); return; }
    if (used.has(g)) { out.push({ text, verdict: 'wrong', how: 'Repeats an earlier answer' }); return; }
    used.add(g);
    conf *= p;
    out.push({ text, verdict: 'right', how, group: g });
  });
  const marks = Math.min(q.marks, used.size);
  // Once full marks are reached, uncertain extra answers cannot change the total.
  if (marks >= q.marks) conf = out.filter((x) => x.verdict === 'right').reduce((s, x) => s * (x.how.startsWith('Same') ? 0.9 : x.how === 'Spelling slip' ? 0.95 : 1), 1);
  return {
    v: 1,
    model: params.version,
    mode: 'short',
    marks,
    max: q.marks,
    expected: marks + unsure * 0.5,
    confidence: +conf.toFixed(3),
    answers: out,
    notes: unsure ? [`${unsure} answer${unsure > 1 ? 's' : ''} need a teacher's judgement.`] : [],
    feedback: `${marks} of ${q.marks}.`,
  };
}

export function blank(q: Question, params: Params): Suggestion {
  return {
    v: 1, model: params.version, mode: modeOf(q), marks: 0, max: q.marks, expected: 0, confidence: 1,
    notes: ['No answer was written.'], feedback: 'No answer was written.',
  };
}
