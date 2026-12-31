// The builder's memory: every change can be undone, and saves itself a few
// seconds later as a draft in the assessment library.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLearning } from '../../learning/session';
import { lessons, message, type Bank, type FullLesson, type LessonRow } from '../../lessons/api';
import { ASSESS } from '../../lessons/assess';
import type { Block, LessonDetails } from '../../lessons/model';
import { covers, unitOf } from '../../lessons/questions';
import { paperExport } from '../api';
import type { Known } from '../generate';
import { blocksOf, linesOf, openSheet, refOf, type Bodies, type Sheet } from '../sheet';
import { loadBodies, wants } from '../saved';

type History = { past: Sheet[]; now?: Sheet; next: Sheet[]; tag?: string; at: number };
export function useHistory() {
  const [h, setH] = useState<History>({ past: [], next: [], at: 0 });
  /** Changes with the same tag close together, such as typing, undo as one. */
  const change = useCallback((f: (s: Sheet) => Sheet, tag = '') => setH((x) => {
    if (!x.now) return x;
    const now = f(x.now);
    if (now === x.now) return x;
    const join = !!tag && tag === x.tag && Date.now() - x.at < 1500;
    return { past: join ? x.past : [...x.past.slice(-79), x.now], now, next: [], tag, at: Date.now() };
  }), []);
  const start = useCallback((now: Sheet | undefined) => setH({ past: [], now, next: [], at: 0 }), []);
  /** For what the server says, such as the ID of a new draft: not something to undo. */
  const settle = useCallback((f: (s: Sheet) => Sheet) => setH((x) => ({ ...x, now: x.now && f(x.now), past: x.past.map(f), next: x.next.map(f) })), []);
  const undo = useCallback(() => setH((x) => (x.past.length && x.now ? { past: x.past.slice(0, -1), now: x.past[x.past.length - 1], next: [x.now, ...x.next], at: 0 } : x)), []);
  const redo = useCallback(() => setH((x) => (x.next.length && x.now ? { past: [...x.past, x.now], now: x.next[0], next: x.next.slice(1), at: 0 } : x)), []);
  return { sheet: h.now, change, start, settle, undo, redo, canUndo: h.past.length > 0, canRedo: h.next.length > 0 };
}

/** The questions behind the lines, fetched as they are added. */
export function useBodies(sheet: Sheet | undefined, settle: (f: (s: Sheet) => Sheet) => void) {
  const { client } = useLearning();
  const [bodies, setBodies] = useState<Bodies>(() => new Map()), [error, setError] = useState(''), [again, setAgain] = useState(0);
  const asked = useRef(new Set<string>());
  const list = sheet ? linesOf(sheet) : [];
  // A line without a version takes today's, and keeps it from then on.
  const want = wants(list);
  const need = want.filter((x) => !bodies.has(x.key) && !asked.current.has(x.key)), sign = need.map((x) => x.key).join();
  useEffect(() => {
    if (!need.length || !client) return;
    need.forEach((x) => asked.current.add(x.key));
    loadBodies(client, need).then(({ fresh, pins }) => {
      setBodies((b) => new Map([...b, ...fresh])); setError('');
      if (pins.size) settle((s) => ({ ...s, parts: s.parts.map((p) => ({ ...p, lines: p.lines.map((l) => (l.task.kind === 'bank' && !l.v && pins.has(l.task.question) ? { ...l, v: pins.get(l.task.question) } : l)) })) }));
    }, (e: Error) => { need.forEach((x) => asked.current.delete(x.key)); setError(e.message); });
  }, [sign, client, again]); // eslint-disable-line react-hooks/exhaustive-deps
  const waiting = want.some((x) => !bodies.has(x.key));
  return { bodies, error, waiting: waiting && !error, retry: () => { setError(''); setAgain((n) => n + 1); } };
}

export type Saving = { state: 'new' | 'waiting' | 'saving' | 'saved' | 'failed' | 'clash'; text: string };
/** Saves as the teacher works. `save()` finishes any waiting change and gives the saved row. */
export function useSaved(sheet: Sheet | undefined, settle: (f: (s: Sheet) => Sheet) => void, bank: Bank | undefined, title: string, minutes: number) {
  const { client } = useLearning();
  const [state, setState] = useState<Saving['state']>('new'), [text, setText] = useState(''), [row, setRow] = useState<LessonRow>();
  const before = useRef<Block[]>([]), seen = useRef<FullLesson | LessonRow>(), last = useRef(''), job = useRef<Promise<LessonRow | undefined>>(), now = useRef({ sheet, title, minutes, bank });
  now.current = { sheet, title, minutes, bank };
  const key = useMemo(() => (sheet ? JSON.stringify([sheet.type, sheet.title, sheet.parts, sheet.paper, sheet.delivery, sheet.objectives, minutes, title]) : ''), [sheet, minutes, title]);
  const live = useRef(key); live.current = key;
  const opened = useCallback((l: FullLesson) => { before.current = l.list; seen.current = l; setRow(l); setState('saved'); last.current = 'open'; }, []);
  const save = useCallback((): Promise<LessonRow | undefined> => {
    const run = async (): Promise<LessonRow | undefined> => {
      const { sheet: s, title: name, minutes: mins, bank: b } = now.current, sign = live.current;
      if (!s || (!linesOf(s).length && !s.id)) return undefined;
      if (last.current === sign && seen.current) return seen.current as LessonRow;
      setState('saving'); setText('');
      try {
        const known = linesOf(s).flatMap((l) => { const id = refOf(l.task), q = id && (s.briefs[id] ?? b?.questions.find((x) => x.id === id)); return q ? [q] : []; }), about = covers(known), unit = about.unit ?? undefined, was = seen.current;
        const list = blocksOf(s, mins, before.current), details: LessonDetails = { topics: about.topics, subtopics: about.subtopics, objectives: s.objectives.split('\n').map((x) => x.trim()).filter(Boolean) };
        const body = { title: (s.title.trim() || name).slice(0, 120), kind: 'assessment', assess: s.type, minutes: Math.max(1, Math.min(300, Math.round(mins))), unit, course: b?.units.find((u) => u.id === unit)?.course, specs: about.specs, details, delivery: s.delivery, list };
        const r = await lessons<LessonRow & { conflict?: boolean }>(client, 'save', s.id && was ? { ...body, id: s.id, seen: was.updated_at, summary: was.summary, year_group: was.year_group, folder: was.folder, design: was.design } : body);
        if (r.conflict) { setState('clash'); setText('This paper was changed in another tab or on another device.'); return undefined; }
        const fresh = !s.id;
        seen.current = r; setRow(r); before.current = list; last.current = sign;
        if (fresh) {
          await paperExport(client, 'draft', { id: r.id, on: true }).catch(() => undefined);
          settle((x) => ({ ...x, id: r.id }));
        }
        setState(live.current === sign ? 'saved' : 'waiting');
        return r;
      } catch (e) { setState('failed'); setText(message(e)); return undefined; }
    };
    // One save at a time, so a slow one is never overtaken.
    const p = (job.current ?? Promise.resolve(undefined)).then(run, run);
    job.current = p;
    return p;
  }, [client, settle]);
  // One that is saved already is saved again when it is cleared, or the old questions would come back.
  const empty = !sheet || (!linesOf(sheet).length && !sheet.id);
  useEffect(() => {
    if (empty) return;
    if (last.current === 'open') { last.current = key; return; }
    if (last.current === key || state === 'clash') return;
    setState('waiting');
    const t = window.setTimeout(() => void save(), 2500);
    return () => window.clearTimeout(t);
  }, [key, empty, save]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ask = (e: BeforeUnloadEvent) => { if (!empty && last.current !== live.current) { e.preventDefault(); void save(); } };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [empty, save]);
  return { row, state, text, save, opened, openSheet };
}
export const typeName = (s: Sheet) => ASSESS[s.type].name;
export type { Known };
