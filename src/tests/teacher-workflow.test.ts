import { describe, expect, it } from 'vitest';
import type { Bank, Brief, Desk, Report, Slot } from '../lessons/api';
import { reading, spotKey, type Spot } from '../lessons/CurriculumTools';
import { placesIn } from '../lessons/assessments/QuestionBank';
import { aboutPlaces, placesFrom } from '../lessons/questions';
import { inSpan, nextUp, slotState } from '../lessons/Timetable';
import { todos } from '../overview/TeacherOverview';
import { reportSheets } from '../teacher/Reports';

const brief = (id: string, topic: string, spec: string, subtopic: string) => ({ id, unit: 'r050', topic, spec, subtopic, kind: 'choice', marks: 1, difficulty: 1, prompt: id, label: '', mine: false }) as unknown as Brief;
const bank = {
  units: [{ id: 'r050', course: 'c', code: 'R050', title: 'IT' }],
  topics: [{ id: 'ta1', unit: 'r050', code: 'TA1', title: 'Design tools' }, { id: 'ta2', unit: 'r050', code: 'TA2', title: 'HCI' }],
  specs: [{ unit: 'r050', topic: 'ta1', code: '1.1', title: 'Design tools' }, { unit: 'r050', topic: 'ta2', code: '2.1', title: 'Purpose' }, { unit: 'r050', topic: 'ta2', code: '2.2', title: 'Hardware' }],
  subtopics: [{ id: 'ta1-mind', topic: 'ta1', code: '1.1', title: 'Mind maps' }, { id: 'ta1-flow', topic: 'ta1', code: '1.1', title: 'Flowcharts' }],
  questions: [brief('a', 'ta1', '1.1', 'ta1-mind'), brief('b', 'ta2', '2.1', '')],
} as unknown as Bank;

describe('subtopics chosen in the curriculum', () => {
  it('keeps a subtopic and a point of another topic together', () => {
    const asked = placesIn(new URLSearchParams({ places: 'b|ta1-mind,s|r050|2.1,nonsense' }));
    expect(asked).toEqual(['b|ta1-mind', 's|r050|2.1']);
    const kept = aboutPlaces(asked, bank);
    expect(kept).toMatchObject({ unit: 'r050', specs: ['1.1', '2.1'], topics: ['ta1', 'ta2'], subtopics: ['ta1-mind'] });
    // Reading a saved lesson gives the same choice back, not the whole of 1.1.
    expect(placesFrom(kept, bank)).toEqual(asked);
  });
  it('finds the subtopic of a group by its name, or uses the point', () => {
    expect(spotKey(bank, { unit: 'r050', topic: 'ta1', code: '1.1' }, 'Mind Maps')).toBe('b|ta1-mind');
    expect(spotKey(bank, { unit: 'r050', topic: 'ta1', code: '1.1' }, 'Something else')).toBe('s|r050|1.1');
  });
  it('gives students the public page, not the teacher’s', () => {
    const spot = (url: string): Spot => ({ key: 's|r050|1.1', title: 'Mind maps', unit: 'r050', topic: 'ta1', code: '1.1', url, page: true });
    for (const root of ['/teacher', '/dashboard', '']) expect(reading([spot(root + '/curriculum/r050/1.1/mind-maps')]).content.links).toEqual([{ title: 'Mind maps', url: '#/curriculum/r050/1.1/mind-maps' }]);
  });
});

const slot = (id: string, date: string, more: Partial<Slot> = {}): Slot => ({ id, source: 'plan', date, period: '', class_id: 'k', class: '10A', lesson_id: 'l', title: id, note: '', status: 'planned', ready: true, minutes: 50, unit: null, specs: [], session: null, live: false, ...more });
describe('the timetable', () => {
  const today = '2026-12-30'; // a Wednesday
  const all = [slot('mon', '2026-12-28'), slot('done', today, { status: 'done' }), slot('draft', today, { ready: false }), slot('next', today), slot('later', today), slot('thu', '2026-12-31'), slot('week', '2027-01-04')];
  it('puts lessons in the right days and weeks, over a new year', () => {
    expect(inSpan(all, 'today', today).map((s) => s.id)).toEqual(['done', 'draft', 'next', 'later']);
    expect(inSpan(all, 'tomorrow', today).map((s) => s.id)).toEqual(['thu']);
    expect(inSpan(all, 'week', today)).toHaveLength(6);
    expect(inSpan(all, 'next', today).map((s) => s.id)).toEqual(['week']);
  });
  it('calls one lesson next, and never one that is not ready', () => {
    const next = nextUp(all, today);
    expect(inSpan(all, 'today', today).map((s) => slotState(s, next))).toEqual(['done', 'draft', 'next', 'ready']);
    expect(slotState(slot('x', today, { live: true, ready: false }), next)).toBe('live');
  });
});

describe('what needs attention', () => {
  const quiet = { to_mark: 0, classes: [], sets: [], live: [], schedule: [], missing: [], reteach: [] } as unknown as Desk;
  it('is empty when nothing is waiting', () => expect(todos(quiet)).toEqual([]));
  it('lists real work only, marking first', () => {
    const list = todos({ ...quiet, to_mark: 1, schedule: [slot('Wireframes', '2026-12-30', { ready: false }), slot('Ready', '2026-12-30'), slot('Past', '2026-12-01', { ready: false })] } as Desk, '2026-12-30');
    expect(list.map((t) => t.title)).toEqual(['1 answer to mark', 'Wireframes']);
  });
});

describe('a report to export', () => {
  const empty: Report = { topics: [], weeks: [], questions: [], misconceptions: [], work: [], marking: [], pupils: [] };
  it('has no sheet without results', () => expect(reportSheets(empty)).toEqual([]));
  it('leaves a missing mark blank instead of writing zero', () => {
    const [sheet] = reportSheets({ ...empty, pupils: [{ id: 'p', name: 'Ana', class_id: 'k', class: '10A', rate: null, answers: 0, support: false, weakest: null, set: 1, handed_in: 0 }] });
    expect(sheet.name).toBe('Students');
    expect(sheet.rows[1][2]).toBeNull();
  });
});
