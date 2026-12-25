// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { lexVec, concepts, segments } from '../../supabase/functions/craftmark/text';
import { DEFAULT_PARAMS, answerSegments, predictPoints, predictShort, schemeTexts, totals, dot, type Question, type Scheme } from '../../supabase/functions/craftmark/model';
import { SuggestionPanel } from '../craftmark/SuggestionPanel';

const firewall: Question = {
  id: 'ta4hw-9c', kind: 'written', marks: 2,
  points: [
    { id: 'p1', tag: 'point', text: 'Monitors incoming and outgoing traffic against rules' },
    { id: 'd1', tag: 'development', text: 'Blocks suspicious traffic / requests, so the website stays available to members' },
  ],
};
const scheme = (q: Question): Scheme => new Map(schemeTexts(q).map((t) => [t.ref, lexVec(t.text)]));
const mark = (q: Question, text: string) => {
  const segs = answerSegments(q, text);
  const v = [text, ...segs].map(lexVec);
  return predictPoints(q, scheme(q), { text, segs, segVecs: v.slice(1), whole: v[0] }, [], DEFAULT_PARAMS);
};

describe('CraftMark model', () => {
  it('treats IT synonyms as the same idea', () => {
    expect(concepts('stops dodgy requests')).toContain('block');
    expect(dot(lexVec('blocks suspicious traffic'), lexVec('stops dodgy requests'))).toBeGreaterThan(0.3);
    expect(dot(lexVec('blocks suspicious traffic'), lexVec('I like cheese'))).toBeLessThan(0.1);
  });
  it('splits an answer into its point and its development', () => {
    expect(segments('It checks traffic against rules, so bad requests are blocked.')).toContain('so bad requests are blocked.');
  });
  it('only counts a development when its point is credited', () => {
    const t = totals(firewall, [0.1, 0.95]);
    expect(t.marks).toBe(0);
    expect(totals(firewall, [0.95, 0.95]).marks).toBe(2);
  });
  it('marks a full answer higher than an empty one', () => {
    const good = mark(firewall, 'The firewall checks incoming traffic against rules, so suspicious requests are blocked and the website stays up for members.');
    const weak = mark(firewall, 'It is a piece of software.');
    expect(good.marks).toBeGreaterThan(weak.marks);
    expect(weak.marks).toBe(0);
  });
  it('accepts a misspelt short answer and rejects a listed wrong one', () => {
    const q: Question = { id: 's', kind: 'short', marks: 2, accepted: [['phishing'], ['pretexting']], answer: { reject: ['virus'] } };
    const text = 'phising\nvirus';
    const segs = answerSegments(q, text);
    const v = [text, ...segs].map(lexVec);
    const s = predictShort(q, scheme(q), { text, segs, segVecs: v.slice(1), whole: v[0] }, DEFAULT_PARAMS);
    expect(s.marks).toBe(1);
    expect(s.answers?.map((a) => a.verdict)).toEqual(['right', 'wrong']);
  });
});

describe('SuggestionPanel', () => {
  it('shows the mark, the confidence and the evidence for each point', () => {
    render(<SuggestionPanel s={{ v: 1, model: 'm', mode: 'points', marks: 1, max: 2, expected: 1, confidence: 0.83, release: false, notes: [], feedback: '',
      points: [{ id: 'p1', tag: 'point', text: 'Monitors traffic', p: 0.9, credited: true, evidence: 'checks traffic' },
               { id: 'd1', tag: 'development', text: 'Blocks requests', p: 0.2, credited: false, evidence: '' }] }} />);
    expect(screen.getByText('Auto-mark: 1 / 2')).toBeTruthy();
    expect(screen.getByText(/83% sure · Waiting for you/)).toBeTruthy();
    expect(screen.getByText('From the answer: “checks traffic”')).toBeTruthy();
  });
});
