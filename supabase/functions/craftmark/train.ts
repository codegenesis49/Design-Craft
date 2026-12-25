// Training and honest testing for CraftMark.
//
// Each model is fitted toward its previous weights (a prior), so a handful of
// marked answers nudges it rather than throwing it about. Accuracy is always
// measured on answers the model did not see while it was being fitted:
// 5-fold cross-validation for marking points, leave-one-out for levels.

import {
  type Answer, type Example, type Params, type Question, type Scheme, type Suggestion,
  impliedLabels, levelFeatures, levelOf, modeOf, pointFeatures, predictLevels, predictPoints, predictShort, blank,
} from './model.ts';
import { hash, words } from './text.ts';

export type Sample = { id: number; qid: string; q: Question; scheme: Scheme; answer: Answer; marks: number;
  labels: Record<string, boolean> | null; scenario: unknown };

type Lin = { w: number[]; b: number; mean: number[]; std: number[] };

function stats(X: number[][]) {
  const k = X[0]?.length ?? 0;
  const mean = new Array(k).fill(0), std = new Array(k).fill(0);
  for (const r of X) r.forEach((v, i) => (mean[i] += v / X.length));
  for (const r of X) r.forEach((v, i) => (std[i] += (v - mean[i]) ** 2 / X.length));
  return { mean, std: std.map((s) => (Math.sqrt(s) > 1e-6 ? Math.sqrt(s) : 1)) };
}
/** The prior's weights expressed for standardised features. */
function toStd(prior: { w: number[]; b: number; mean?: number[]; std?: number[] }, mean: number[], std: number[]) {
  // Back to raw space first if the prior was itself standardised.
  let rw = prior.w, rb = prior.b;
  if (prior.mean && prior.std) {
    rw = prior.w.map((w, i) => w / (prior.std![i] || 1));
    rb = prior.b - prior.w.reduce((s, w, i) => s + (w * prior.mean![i]) / (prior.std![i] || 1), 0);
  }
  return { w: rw.map((w, i) => w * std[i]), b: rb + rw.reduce((s, w, i) => s + w * mean[i], 0) };
}

const sig = (z: number) => 1 / (1 + Math.exp(-z));

export function fitLogistic(X: number[][], y: number[], prior: { w: number[]; b: number; mean?: number[]; std?: number[] }): Lin {
  const { mean, std } = stats(X);
  const Z = X.map((r) => r.map((v, i) => (v - mean[i]) / std[i]));
  const p0 = toStd(prior, mean, std);
  const w = [...p0.w];
  let b = p0.b;
  const n = Z.length;
  const lambda = Math.min(2, 8 / Math.max(1, n));
  const lr = 0.4;
  for (let it = 0; it < 1500; it++) {
    const gw = new Array(w.length).fill(0);
    let gb = 0;
    for (let r = 0; r < n; r++) {
      let z = b;
      for (let i = 0; i < w.length; i++) z += w[i] * Z[r][i];
      const e = sig(z) - y[r];
      for (let i = 0; i < w.length; i++) gw[i] += (e * Z[r][i]) / n;
      gb += e / n;
    }
    for (let i = 0; i < w.length; i++) w[i] -= lr * (gw[i] + lambda * (w[i] - p0.w[i]));
    b -= lr * gb;
  }
  return { w, b, mean, std };
}

/** Ridge regression pulled toward the prior; the bias is not penalised. */
export function fitRidge(X: number[][], y: number[], prior: { w: number[]; b: number; mean?: number[]; std?: number[] }, lambda = 3): Lin {
  const { mean, std } = stats(X);
  const Z = X.map((r) => r.map((v, i) => (v - mean[i]) / std[i]));
  const p0 = toStd(prior, mean, std);
  const k = p0.w.length;
  const ybar = y.reduce((s, v) => s + v, 0) / y.length;
  const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? lambda : 0)));
  const c = p0.w.map((w) => lambda * w);
  Z.forEach((r, n) => {
    for (let i = 0; i < k; i++) {
      c[i] += r[i] * (y[n] - ybar);
      for (let j = 0; j < k; j++) A[i][j] += r[i] * r[j];
    }
  });
  const w = solve(A, c);
  return { w, b: ybar, mean, std };
}

function solve(A: number[][], c: number[]): number[] {
  const n = c.length;
  const M = A.map((r, i) => [...r, c[i]]);
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
    [M[i], M[piv]] = [M[piv], M[i]];
    const d = M[i][i] || 1e-9;
    for (let j = i; j <= n; j++) M[i][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = M[r][i];
      for (let j = i; j <= n; j++) M[r][j] -= f * M[i][j];
    }
  }
  return M.map((r) => r[n]);
}

const asExample = (s: Sample): Example => ({ id: s.id, marks: s.marks, labels: impliedLabels(s.q, s.marks, s.labels), whole: s.answer.whole });
const fold = (id: number, k: number) => parseInt(hash(String(id)).slice(0, 6), 16) % k;

function predict(s: Sample, train: Sample[], params: Params): Suggestion {
  if (!words(s.answer.text).length) return blank(s.q, params);
  const ex = train.filter((t) => t.qid === s.qid && t.id !== s.id).map(asExample);
  const mode = modeOf(s.q);
  if (mode === 'points') return predictPoints(s.q, s.scheme, s.answer, ex, params, s.id);
  if (mode === 'levels') return predictLevels(s.q, s.scheme, s.answer, s.scenario, ex, params, s.id);
  return predictShort(s.q, s.scheme, s.answer, params);
}

function pointRows(samples: Sample[], pool: Sample[]) {
  const X: number[][] = [], y: number[] = [];
  for (const s of samples) {
    const labels = impliedLabels(s.q, s.marks, s.labels);
    if (!labels) continue;
    const ex = pool.filter((t) => t.qid === s.qid && t.id !== s.id).map(asExample);
    for (const r of pointFeatures(s.q, s.scheme, s.answer, ex, s.id)) {
      if (!(r.id in labels)) continue;
      X.push(r.f);
      y.push(labels[r.id] ? 1 : 0);
    }
  }
  return { X, y };
}

function levelRows(samples: Sample[], pool: Sample[], tau: number) {
  const X: number[][] = [], y: number[] = [];
  for (const s of samples) {
    const ex = pool.filter((t) => t.qid === s.qid && t.id !== s.id).map(asExample);
    X.push(levelFeatures(s.q, s.scheme, s.answer, s.scenario, ex, tau, s.id).f);
    y.push(s.marks / s.q.marks);
  }
  return { X, y };
}

const THRESHOLDS = [0.6, 0.7, 0.8, 0.9, 0.95];

function summarise(rows: { s: Sample; p: Suggestion }[]) {
  const n = rows.length;
  if (!n) return null;
  const exact = rows.filter((r) => r.p.marks === r.s.marks).length;
  const within1 = rows.filter((r) => Math.abs(r.p.marks - r.s.marks) <= 1).length;
  const mae = rows.reduce((t, r) => t + Math.abs(r.p.marks - r.s.marks), 0) / n;
  const release: Record<string, { rate: number; exact: number; n: number }> = {};
  for (const t of THRESHOLDS) {
    const kept = rows.filter((r) => r.p.confidence >= t);
    release[t.toFixed(2)] = {
      n: kept.length,
      rate: +(kept.length / n).toFixed(3),
      exact: kept.length ? +(kept.filter((r) => r.p.marks === r.s.marks).length / kept.length).toFixed(3) : 1,
    };
  }
  return { n, exact: +(exact / n).toFixed(3), within1: +(within1 / n).toFixed(3), mae: +mae.toFixed(3), release };
}

export function train(samples: Sample[], prior: Params, version: string) {
  const pts = samples.filter((s) => modeOf(s.q) === 'points');
  const lvl = samples.filter((s) => modeOf(s.q) === 'levels');
  const sho = samples.filter((s) => modeOf(s.q) === 'short');
  const params: Params = structuredClone(prior);
  params.version = version;
  const metrics: Record<string, unknown> = {};

  // ---- marking points: 5-fold cross-validation, then fit on everything.
  const K = 5;
  const cvPts: { s: Sample; p: Suggestion }[] = [];
  let pointHits = 0, pointN = 0;
  const allRows = pointRows(pts, pts);
  if (allRows.X.length >= 12) {
    for (let k = 0; k < K; k++) {
      const tr = pts.filter((s) => fold(s.id, K) !== k);
      const te = pts.filter((s) => fold(s.id, K) === k);
      if (!te.length) continue;
      const rows = pointRows(tr, tr);
      const lin = rows.X.length >= 8 ? fitLogistic(rows.X, rows.y, prior.point) : prior.point;
      const fp: Params = { ...params, point: lin as Params['point'] };
      for (const s of te) {
        const p = predict(s, tr, fp);
        cvPts.push({ s, p });
        const labels = impliedLabels(s.q, s.marks, s.labels);
        if (labels && p.points) for (const x of p.points) if (x.id in labels) { pointN++; if ((x.p >= 0.5) === labels[x.id]) pointHits++; }
      }
    }
    params.point = fitLogistic(allRows.X, allRows.y, prior.point) as Params['point'];
  } else {
    for (const s of pts) cvPts.push({ s, p: predict(s, pts, params) });
  }
  metrics.points = { ...summarise(cvPts), point_rows: allRows.X.length,
    point_accuracy: pointN ? +(pointHits / pointN).toFixed(3) : null, questions: new Set(pts.map((s) => s.qid)).size };

  // ---- levels: leave-one-out.
  const cvLvl: { s: Sample; p: Suggestion }[] = [];
  if (lvl.length >= 4) {
    for (const s of lvl) {
      const tr = lvl.filter((t) => t.id !== s.id);
      const rows = levelRows(tr, tr, prior.level.tau);
      const lin = fitRidge(rows.X, rows.y, prior.level);
      cvLvl.push({ s, p: predict(s, tr, { ...params, level: { ...params.level, ...lin } }) });
    }
    const rows = levelRows(lvl, lvl, prior.level.tau);
    const lin = fitRidge(rows.X, rows.y, prior.level);
    const rmse = Math.sqrt(cvLvl.reduce((t, r) => t + ((r.p.expected - r.s.marks) / r.s.q.marks) ** 2, 0) / cvLvl.length);
    params.level = { ...params.level, ...lin, sd: Math.max(0.06, +rmse.toFixed(3)) };
  } else {
    for (const s of lvl) cvLvl.push({ s, p: predict(s, lvl, params) });
  }
  const lvSum = summarise(cvLvl);
  metrics.levels = lvSum && {
    ...lvSum,
    level_agreement: +(cvLvl.filter((r) => levelOf(r.s.q, r.p.marks)?.label === levelOf(r.s.q, r.s.marks)?.label).length / cvLvl.length).toFixed(3),
    questions: new Set(lvl.map((s) => s.qid)).size,
  };

  // ---- short answers: fixed rules, measured only.
  metrics.short = summarise(sho.map((s) => ({ s, p: predict(s, sho, params) })));

  params.trained = allRows.X.length >= 12 || lvl.length >= 4;
  metrics.examples = samples.length;
  metrics.trained_at = new Date().toISOString();
  // Per-question agreement, so the admin page can show where the model struggles.
  const byQ: Record<string, { n: number; exact: number }> = {};
  for (const r of [...cvPts, ...cvLvl]) {
    const b = (byQ[r.s.qid] ??= { n: 0, exact: 0 });
    b.n++;
    if (r.p.marks === r.s.marks) b.exact++;
  }
  metrics.questions = byQ;
  return { params, metrics };
}
