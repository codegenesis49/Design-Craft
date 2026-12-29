// The question bank, laid out by the specification: places and filters on the
// left, questions on the right. The bank page, the assessment builder, games
// and every "add questions" window use this.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, message, VARIANTS, type Bank, type Body, type Brief } from './api';
import type { Task } from './model';
import { isIn, LEVELS, matches, minutesFor, NO_FILTERS, placeKey, placeName, type Filters } from './questions';
import { TaskPreview } from './Tasks';

const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
export const taskOf = (b: Brief): Task => (b.mine ? { kind: 'mine', question: b.id, v: b.version ?? 1 } : { kind: 'bank', question: b.id });
export const facts = (q: Brief) => [q.label, q.spec, q.command && q.command[0].toUpperCase() + q.command.slice(1), count(q.marks, 'mark'), LEVELS[q.difficulty - 1], `about ${minutesFor(q)} min`, q.variant && VARIANTS[q.variant]].filter(Boolean).join(' · ');

type Node = { key: string; code?: string; name: string; kind: 'unit' | 'topic' | 'spec' | 'teaching'; kids: Node[] };
/** Qualification, unit, topic, specification reference, then teaching topics where one reference holds several. */
export function treeOf(bank: Bank): { id: string; title: string; units: Node[] }[] {
  return bank.courses.map((c) => ({
    id: c.id, title: c.title,
    units: bank.units.filter((u) => u.course === c.id).map((u) => ({
      key: placeKey.unit(u.id), code: u.code, name: u.title, kind: 'unit' as const,
      kids: bank.topics.filter((t) => t.unit === u.id).map((t) => ({
        key: placeKey.topic(t.id), code: t.code, name: t.title, kind: 'topic' as const,
        kids: bank.specs.filter((s) => s.unit === u.id && s.topic === t.id).map((s) => {
          const subs = bank.subtopics.filter((b) => b.topic === t.id && b.code === s.code);
          return { key: placeKey.spec(u.id, s.code), code: s.code, name: s.title, kind: 'spec' as const, kids: subs.length > 1 ? subs.map((b) => ({ key: placeKey.subtopic(b.id), name: b.title, kind: 'teaching' as const, kids: [] })) : [] };
        }),
      })),
    })),
  }));
}
/** Ticking a place replaces the narrower ones inside it and the wider ones
 *  around it, so choosing a topic inside a chosen unit narrows the list. */
export function togglePlace(places: string[], node: { key: string; kids: { key: string; kids: any[] }[] }, around: string[] = []): string[] {
  if (places.includes(node.key)) return places.filter((p) => p !== node.key);
  const replaced = new Set<string>(around);
  const walk = (n: typeof node) => n.kids.forEach((k) => { replaced.add(k.key); walk(k); });
  walk(node);
  return [...places.filter((p) => !replaced.has(p)), node.key];
}

/** The places a place sits in, widest first. */
function around(nodes: Node[], key: string, path: string[] = []): string[] {
  for (const n of nodes) {
    if (n.key === key) return path;
    const found = around(n.kids, key, [...path, n.key]);
    if (found.length) return found;
  }
  return [];
}

function Branch({ node, places, counts, onPick }: { node: Node; places: string[]; counts: (key: string) => number; onPick: (n: Node) => void }) {
  const inside = (n: Node): boolean => n.kids.some((k) => places.includes(k.key) || inside(k));
  const [open, setOpen] = useState(() => inside(node));
  const held = inside(node);
  useEffect(() => { if (held) setOpen(true); }, [held]);
  const n = counts(node.key), on = places.includes(node.key);
  return (
    <li>
      <div className="bk-place">
        {node.kids.length ? <button type="button" className="bk-open" aria-expanded={open} aria-label={`${open ? 'Close' : 'Open'} ${node.name}`} onClick={() => setOpen(!open)}><ChevronRight size={15} /></button> : <i aria-hidden="true" />}
        <label className={on ? 'on' : ''}><input type="checkbox" checked={on} onChange={() => onPick(node)} /><span>{node.code && <b>{node.code}</b>} {node.name}</span><small>{n}</small></label>
      </div>
      {open && node.kids.length > 0 && <ul>{node.kids.map((k) => <Branch key={k.key} node={k} places={places} counts={counts} onPick={onPick} />)}</ul>}
    </li>
  );
}

const MORE = {
  section: ['Exam section', [['A', 'Section A'], ['B', 'Section B']]], scene: ['Scenario', [['yes', 'With a scenario'], ['no', 'Without a scenario']]],
  figure: ['Diagram', [['yes', 'With a diagram'], ['no', 'Without a diagram']]], use: ['Used before', [['new', 'Not used by me'], ['used', 'Used by me before'], ['class', 'Not set to this class']]],
} as const;
export function BankBrowser({ bank, pool, f, set, picked, flip, tools, children, waiting, empty, more, classes, look }: {
  bank: Bank; pool: Brief[]; f: Filters; set: (f: Filters) => void; picked: Brief[]; flip: (q: Brief) => void;
  /** More buttons for each question. */
  tools?: (q: Brief) => ReactNode;
  /** Shown instead of the list, such as a set built automatically. */
  children?: (list: Brief[]) => ReactNode; waiting?: boolean; empty?: ReactNode;
  /** Shows the filters for section, scenario, diagram and past use. */
  /** Another way to show one question and its marks. */ look?: (q: Brief) => ReactNode;
  more?: boolean; /** A class is chosen, so what it has had can be left out. */ classes?: boolean;
}) {
  const [show, setShow] = useState(30);
  const [side, setSide] = useState(false); // on a small screen the filters open over the list
  const tree = useMemo(() => treeOf(bank), [bank]);
  const put = (p: Partial<Filters>) => { set({ ...f, ...p }); setShow(30); };
  // Counts and choices ignore the place, so other topics can still be seen.
  const rest = useMemo(() => pool.filter((q) => matches(q, { ...f, places: [] })), [pool, f]);
  const total = useMemo(() => { const seen = new Map<string, number>(); return (key: string) => { if (!seen.has(key)) seen.set(key, rest.filter((q) => isIn(q, key)).length); return seen.get(key)!; }; }, [rest]);
  const list = useMemo(() => rest.filter((q) => !f.places.length || f.places.some((p) => isIn(q, p))), [rest, f.places]);
  const here = useMemo(() => pool.filter((q) => !f.places.length || f.places.some((p) => isIn(q, p))), [pool, f.places]);
  const commands = [...new Set(here.flatMap((q) => (q.command ? [q.command] : [])))].sort();
  const goals = bank.families.filter((x) => here.some((q) => q.family === x.id));
  const flick = (k: 'kinds' | 'difficulty', v: string) => put({ [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const word = (c: string) => c[0].toUpperCase() + c.slice(1);
  const chips: [string, () => void][] = [
    ...f.places.map((p): [string, () => void] => [placeName(p, bank), () => put({ places: f.places.filter((x) => x !== p) })]),
    ...f.kinds.map((k): [string, () => void] => [bank.types.find((t) => t.kind === k)?.label ?? k, () => flick('kinds', k)]),
    ...f.difficulty.map((d): [string, () => void] => [LEVELS[Number(d) - 1], () => flick('difficulty', d)]),
    ...(f.command ? [[word(f.command), () => put({ command: '' })] as [string, () => void]] : []),
    ...(f.objective ? [[goals.find((g) => g.id === f.objective)?.title ?? 'Learning objective', () => put({ objective: '' })] as [string, () => void]] : []),
    ...(f.marks ? [[f.marks === '3' ? '3 to 5 marks' : f.marks === '6' ? '6 or more marks' : count(Number(f.marks), 'mark'), () => put({ marks: '' })] as [string, () => void]] : []),
    ...(['section', 'scene', 'figure', 'use'] as const).flatMap((k): [string, () => void][] => (f.more?.[k] ? [[MORE[k][1].find(([v]) => v === f.more![k])![1], () => put({ more: { ...f.more, [k]: '' } })]] : [])),
    ...(f.minutes ? [[f.minutes === '1' ? 'Up to 1 minute' : f.minutes === '3' ? '1 to 3 minutes' : 'Over 3 minutes', () => put({ minutes: '' })] as [string, () => void]] : []),
  ];
  return (
    <div className={'bk' + (side ? ' side' : '')}>
      <aside className="bk-filters" aria-label="Filters">
        <h3>Specification</h3>
        {tree.map((c) => <div key={c.id} className="bk-course"><h4>{c.title}</h4><ul>{c.units.map((u) => <Branch key={u.key} node={u} places={f.places} counts={total} onPick={(n) => put({ places: togglePlace(f.places, n, around(c.units, n.key)), objective: '' })} />)}</ul></div>)}
        <p className="ls-soft">Numbered references for J277 and J836 follow the OCR specification, with shortened titles. Entries without a number are ITCraft Lab teaching topics.</p>
        <fieldset><legend>Type</legend>{bank.types.filter((t) => here.some((q) => q.kind === t.kind)).map((t) => <label key={t.kind} className="ls-tick"><input type="checkbox" checked={f.kinds.includes(t.kind)} onChange={() => flick('kinds', t.kind)} /> {t.label}</label>)}</fieldset>
        <fieldset><legend>Difficulty</legend>{LEVELS.map((l, i) => <label key={l} className="ls-tick"><input type="checkbox" checked={f.difficulty.includes(String(i + 1))} onChange={() => flick('difficulty', String(i + 1))} /> {l}</label>)}</fieldset>
        <label>Learning objective<select value={f.objective} disabled={!goals.length} onChange={(e) => put({ objective: e.target.value })}><option value="">All</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.objective || g.title}</option>)}</select></label>
        <label>Command word<select value={f.command} disabled={!commands.length} onChange={(e) => put({ command: e.target.value })}><option value="">All</option>{commands.map((c) => <option key={c} value={c}>{word(c)}</option>)}</select></label>
        <label>Marks<select value={f.marks} onChange={(e) => put({ marks: e.target.value })}><option value="">Any</option><option value="1">1</option><option value="2">2</option><option value="3">3 to 5</option><option value="6">6 or more</option></select></label>
        <label>Time<select value={f.minutes} onChange={(e) => put({ minutes: e.target.value })}><option value="">Any</option><option value="1">Up to 1 minute</option><option value="3">1 to 3 minutes</option><option value="4">Over 3 minutes</option></select></label>
        {more && (['section', 'scene', 'figure', 'use'] as const).map((k) => <label key={k}>{MORE[k][0]}<select value={f.more?.[k] ?? ''} onChange={(e) => put({ more: { ...f.more, [k]: e.target.value } })}><option value="">Any</option>{MORE[k][1].filter(([v]) => v !== 'class' || classes).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>)}
      </aside>
      <div className="bk-main">
        <div className="bk-find"><button type="button" className="hw-btn bk-toggle" aria-expanded={side} onClick={() => setSide(!side)}><SlidersHorizontal size={16} /> Filters</button>
          <input type="search" aria-label="Search questions" value={f.find} onChange={(e) => put({ find: e.target.value })} placeholder="Search the questions" /></div>
        {chips.length > 0 && <p className="bk-chips">{chips.map(([name, off], i) => <button key={i + name} type="button" onClick={off} aria-label={`Remove ${name}`}>{name} <X size={13} /></button>)}<button type="button" className="hw-quiet" onClick={() => set({ ...NO_FILTERS, find: f.find })}>Clear filters</button></p>}
        {children ? children(list) : <>
          <p className="ls-soft" role="status">{waiting ? 'Loading…' : count(list.length, 'question')}</p>
          <ul className="bk-list">{list.slice(0, show).map((q) => <BankRow key={q.id} q={q} bank={bank} on={picked.some((x) => x.id === q.id)} flip={() => flip(q)} look={look?.(q)}>{tools?.(q)}</BankRow>)}</ul>
          {!list.length && !waiting && <p>{!pool.length && empty ? empty : 'No questions match. Remove a filter.'}</p>}
          {list.length > show && <p><button type="button" className="hw-btn" onClick={() => setShow(show + 60)}>Show more ({list.length - show})</button></p>}
        </>}
      </div>
    </div>
  );
}

/** What is asked, after the situation it is about. */
export function Ask({ text }: { text: string }) {
  const parts = text.trim().split(/\n{2,}/), ask = parts.pop();
  return <span className="bk-ask">{parts.length > 0 && <small>{parts.join(' ')}</small>}<b>{ask}</b></span>;
}
export function BankRow({ q, bank, on, flip, children, look }: { look?: ReactNode; q: Brief; bank: Bank; on?: boolean; flip?: () => void; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const topic = bank.topics.find((t) => t.id === q.topic)?.title, sub = bank.subtopics.find((t) => t.id === q.subtopic)?.title, short = q.prompt.slice(0, 60);
  return (
    <li className={on ? 'on' : ''}>
      <div className="bk-row">
        {flip ? <label><input type="checkbox" checked={!!on} onChange={flip} /><Ask text={q.prompt} /></label> : <Ask text={q.prompt} />}
        <p className="bk-facts"><span>{q.label}</span><span>{count(q.marks, 'mark')}</span><span>{LEVELS[q.difficulty - 1]}</span>{q.spec && <span>{q.spec}</span>}<small>{[topic, sub !== topic && sub, q.mine && 'My Question Bank', q.mine && q.version! > 1 && `version ${q.version}`].filter(Boolean).join(' · ')}</small></p>
        <span className="bk-tools"><button type="button" className="hw-quiet" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} the question and mark scheme: ${short}`} onClick={() => setOpen(!open)}>{open ? 'Hide mark scheme' : 'Mark scheme'}</button>{children}</span>
      </div>
      {open && (look || <MarkScheme q={q} bank={bank} />)}
    </li>
  );
}
/** The question with its answer, and the points a marker gives marks for. */
function MarkScheme({ q, bank }: { q: Brief; bank: Bank }) {
  const { client } = useLearning();
  const [points, setPoints] = useState<string[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let stop = false;
    (q.mine ? lessons<{ q: Body }>(client, 'my_question', { id: q.id, v: q.version }).then((x) => x.q) : lessons<Body>(client, 'question', { id: q.id }))
      .then((b) => { if (!stop) setPoints((b.points ?? []).map((p) => p.text)); }, (e) => !stop && setError(message(e)));
    return () => { stop = true; };
  }, [client, q.id, q.version, q.mine]);
  return (
    <div className="bk-scheme own-scale">{error ? <p role="alert">{error}</p> : <TaskPreview task={taskOf(q)} bank={bank} shown />}
      {points.length > 0 && <><h4>Mark points</h4><ul>{points.map((p, i) => <li key={i}>{p}</li>)}</ul></>}</div>
  );
}
