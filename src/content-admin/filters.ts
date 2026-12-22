import type { QuestionSummary } from './api';

export type Filters = {
  text: string;
  unit: string;
  spec: string;
  kind: string;
  status: string;
  show: string; // '', 'problems', 'unreviewed', 'quick', 'protected', 'unused'
};
export const NO_FILTERS: Filters = {
  text: '',
  unit: '',
  spec: '',
  kind: '',
  status: '',
  show: '',
};

/** "2.1" also finds 2.1.1 and 2.1.2, but not 2.10. */
export const inSpec = (spec: string, want: string) =>
  spec === want || spec.startsWith(want + '.');

export function filterQuestions(list: QuestionSummary[], f: Filters) {
  const words = f.text.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((q) => {
    if (f.unit && q.unit !== f.unit) return false;
    if (f.spec && !inSpec(q.spec, f.spec)) return false;
    if (f.kind && q.kind !== f.kind) return false;
    if (f.status && q.status !== f.status) return false;
    if (f.show === 'problems' && !q.problems) return false;
    if (f.show === 'unreviewed' && q.reviewed_at) return false;
    if (f.show === 'quick' && !q.tags.includes('quick-marks')) return false;
    if (f.show === 'protected' && q.visibility !== 'protected') return false;
    if (f.show === 'unused' && q.papers.length) return false;
    const text =
      `${q.id} ${q.prompt} ${q.spec} ${q.source} ${q.tags.join(' ')}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
