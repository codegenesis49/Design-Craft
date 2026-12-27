// Results as clear pictures: one card per question, one row per pupil, and
// each pupil's own work with marks and feedback.
import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, Circle, Clock3, Minus, Pencil, Undo2, X } from 'lucide-react';
import type { Answer, LiveBlock, LiveItem, LiveState, Person } from './api';
import { answerText, given, isAnswered, itemStats, keyOf, markOf, percent, progressOf, type Index, type Mark, type Support } from './marking';
import { TaskView } from './TaskView';

export const nameOf = (i: LiveItem) => String((i.kind === 'design' && i.body.title) || i.body.prompt || i.body.title || 'Task');
const MARKS: Record<Mark, [string, typeof Check]> = {
  right: ['Correct', Check], part: ['Partly correct', Minus], wrong: ['Incorrect', X], waiting: ['Waiting for a mark', Clock3], working: ['Working', Pencil], none: ['Not answered', Circle],
};
export function MarkDot({ mark, label }: { mark: Mark; label?: string }) {
  const [text, Icon] = MARKS[mark];
  return <span className={'ls-mark ' + mark} title={label ?? text}><Icon size={14} aria-hidden="true" /><span className="sr-only">{label ?? text}</span></span>;
}
export const mainItems = (items: LiveItem[], block?: string) => items.filter((i) => i.role === 'main' && (!block || i.block === block));

const PARTS = [['right', 'correct'], ['part', 'partly correct'], ['wrong', 'incorrect'], ['waiting', 'to mark'], ['unanswered', 'not answered']] as const;
export function Bar({ stats, total }: { stats: ReturnType<typeof itemStats>; total: number }) {
  return (
    <div className="ls-bars">
      <div className="ls-stack" aria-hidden="true">
        {PARTS.map(([k]) => stats[k] > 0 && <i key={k} className={k} style={{ flexGrow: stats[k] }} />)}
        {!total && <i className="unanswered" style={{ flexGrow: 1 }} />}
      </div>
      <ul>{PARTS.filter(([k]) => stats[k] > 0).map(([k, t]) => <li key={k} className={k}><b>{stats[k]}</b> {t}</li>)}</ul>
    </div>
  );
}

/** A poll has no right answer, so it shows only how many chose each one. */
export function Polls({ items, people, answers, onShow, showing }: { items: LiveItem[]; people: Person[]; answers: Index; onShow?: (id?: string) => void; showing?: string }) {
  return <ol className="ls-cards">{items.map((i) => {
    const options: string[] = i.body.content?.options ?? [];
    const got = people.map((p) => answers.get(keyOf(i.id, p.id, i.round))).filter((a) => a?.status === 'submitted' || a?.response);
    const count = options.map((_, n) => got.filter((a) => a!.response?.value === n).length);
    const most = Math.max(1, ...count);
    return <li key={i.id} className="panel ls-poll"><b>{nameOf(i)}</b>
      {options.length ? <ul className="ls-choices">{options.map((o, n) => <li key={n}><span>{o}</span><i style={{ width: `${(count[n] / most) * 100}%` }} /><b>{count[n]}</b></li>)}</ul> : <ul>{got.slice(0, 30).map((a, n) => <li key={n}>{answerText(i, a!.response, 'none')}</li>)}</ul>}
      <p className="ls-row"><span className="ls-soft">{got.length} of {people.length} voted</span>{onShow && <button type="button" className="hw-btn" aria-pressed={showing === i.id} onClick={() => onShow(showing === i.id ? undefined : i.id)}>{showing === i.id ? 'On the board' : 'Show on the board'}</button>}</p></li>;
  })}</ol>;
}

type Shared = { people: Person[]; answers: Index; support: Support };
export function Summary({ people, answers, items }: { people: Person[]; answers: Index; items: LiveItem[] }) {
  const all = people.map((p) => progressOf(p.id, items, answers));
  const finished = all.filter((p) => p.state === 'finished').length;
  const working = all.filter((p) => p.state === 'working').length;
  const marks = all.reduce((s, p) => s + p.marks, 0);
  const marked = all.reduce((s, p) => s + p.marked, 0);
  const scored = items.filter((i) => i.marks > 0);
  const waiting = scored.reduce((s, i) => s + itemStats(i, people, answers).waiting, 0);
  const stats: [string, string][] = [[String(people.length), 'taking part'], [String(finished), 'finished'], [String(working), 'still working']];
  if (scored.length) stats.push([marked ? percent(marks / marked) : '–', 'accuracy']);
  if (waiting) stats.push([String(waiting), 'to mark']);
  return <dl className="ls-stats">{stats.map(([n, t]) => <div key={t}><dd>{n}</dd><dt>{t}</dt></div>)}</dl>;
}

export function QuestionCards({ items, onOpen, people, answers, support, numbers }: Shared & { items: LiveItem[]; onOpen: (id: string) => void; /** When they are not in their own order. */ numbers?: number[] }) {
  return (
    <ol className="ls-cards">
      {items.map((i, n) => {
        const s = itemStats(i, people, answers, i.round, support);
        return (
          <li key={i.id}>
            <button type="button" className="panel" onClick={() => onOpen(i.id)}>
              <span className="ls-card-head"><b>{numbers?.[n] ?? n + 1}</b><span>{nameOf(i)}</span>{s.accuracy !== null && <strong>{percent(s.accuracy)}</strong>}</span>
              <Bar stats={s} total={people.length} />
              {s.common[0] && <span className="ls-common">Most common wrong answer: <b>{s.common[0].text.slice(0, 90)}</b> ({s.common[0].count})</span>}
              <span className="ls-card-foot">Review <ChevronRight size={15} /></span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function PupilTable({ people, answers, items, onOpen, absent = [] }: { people: Person[]; answers: Index; items: LiveItem[]; onOpen: (id: string) => void; absent?: string[] }) {
  return (
    <>
      <div className="hw-scroll ls-pupils">
        <table>
          <thead><tr><th>Pupil</th>{items.map((i, n) => <th key={i.id} title={nameOf(i)}>{n + 1}</th>)}<th>Done</th><th>Marks</th></tr></thead>
          <tbody>
            {people.map((p) => {
              const g = progressOf(p.id, items, answers);
              return (
                <tr key={p.id}>
                  <th scope="row"><button type="button" className="hw-quiet" onClick={() => onOpen(p.id)}>{p.name}</button><i className={'ls-online ' + (p.online ? 'on' : '')} title={p.online ? 'Online' : 'Not connected'} /></th>
                  {items.map((i) => <td key={i.id}><MarkDot mark={markOf(i, answers.get(keyOf(i.id, p.id, i.round)))} /></td>)}
                  <td>{g.done}/{items.length}</td>
                  <td>{g.marked ? `${g.marks}/${g.marked}` : '–'}</td>
                </tr>
              );
            })}
            {!people.length && <tr><td colSpan={items.length + 3}>Nobody has joined yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {absent.length > 0 && <p className="ls-soft">Not here yet: {absent.join(', ')}.</p>}
    </>
  );
}

export type SaveMark = (m: { item: string; user: string; attempt: number; marks?: number | null; comment?: string; returned?: boolean }) => Promise<unknown>;
export function MarkForm({ item, user, answer, save, corrections = false }: { item: LiveItem; user: string; answer?: Answer; save: SaveMark; corrections?: boolean }) {
  const now = given(answer);
  const [marks, setMarks] = useState(now === null ? '' : String(now));
  const [comment, setComment] = useState(answer?.comment ?? '');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  useEffect(() => setMarks(now === null ? '' : String(now)), [now]);
  if (!answer) return null;
  const go = async (returned?: boolean) => {
    setBusy(true);
    const m = marks === '' ? null : Number(marks);
    // Only the teacher's own when it differs from the automatic mark.
    const own = answer.teacher !== null || m !== answer.auto;
    const ok = await save({ item: item.id, user, attempt: answer.attempt, comment, ...(own && !returned ? { marks: m } : {}), ...(returned !== undefined ? { returned } : {}) });
    setBusy(false);
    if (ok) setDone(returned ? 'Sent back to the pupil.' : 'Saved.');
  };
  return (
    <form className="ls-markform" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      {item.marks > 0 && <label>Marks out of {item.marks}<input type="number" min={0} max={item.marks} step={1} value={marks} onChange={(e) => setMarks(e.target.value)} /></label>}
      <label className="grow">Feedback for the pupil<input value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} /></label>
      <button className="hw-btn primary" disabled={busy}>Save</button>
      {corrections && answer.status === 'submitted' && <button type="button" className="hw-btn" disabled={busy} onClick={() => void go(true)}><Undo2 size={15} /> Ask for corrections</button>}
      {done && <span role="status" className="ls-soft">{done}</span>}
    </form>
  );
}

/** Everything one pupil has done in one activity. */
export function PupilWork({ person, items, answers, support, save, corrections }: { person: Person; items: LiveItem[]; answers: Index; support: Support; save: SaveMark; corrections?: boolean }) {
  return (
    <div className="ls-pupilwork">
      {items.map((i, n) => {
        const tries = [];
        for (let t = i.round; t >= 1; t--) {
          const a = answers.get(keyOf(i.id, person.id, t));
          if (a) tries.push(a);
        }
        const a = tries[0];
        return (
          <section key={i.id} className="panel">
            <TaskView task={i} number={i.role === 'variant' ? 'New' : String(n + 1)} response={a?.response} locked shown explained={false} support={support} />
            {!a && <p className="ls-soft">Not started.</p>}
            {a?.status === 'draft' && <p className="ls-soft">Still working on this{a.returned ? ' (sent back for corrections)' : ''}.</p>}
            {tries.length > 1 && <p className="ls-soft">First try: {answerText(i, tries[tries.length - 1].response, support) || 'no answer'} ({given(tries[tries.length - 1]) ?? '–'} marks).</p>}
            <MarkForm item={i} user={person.id} answer={a} save={save} corrections={corrections} />
          </section>
        );
      })}
    </div>
  );
}

/** A live wall of workbooks: what each pupil is writing, task by task. */
export function WorkbookGrid({ items, people, answers, support, onOpen }: Shared & { items: LiveItem[]; onOpen: (user: string) => void }) {
  const [task, setTask] = useState('all');
  const chosen = items.find((i) => i.id === task);
  return (
    <section className="ls-wall">
      <p className="hw-chips"><label className="ls-inline">Show <select value={task} onChange={(e) => setTask(e.target.value)}><option value="all">Whole workbook</option>{items.map((i, n) => <option key={i.id} value={i.id}>{n + 1}. {nameOf(i).slice(0, 60)}</option>)}</select></label></p>
      <ul>
        {people.map((p) => {
          const g = progressOf(p.id, items, answers);
          const last = [...items].reverse().find((i) => { const a = answers.get(keyOf(i.id, p.id, i.round)); return a && isAnswered(i, a.response, support); });
          const show = chosen ?? last;
          const a = show && answers.get(keyOf(show.id, p.id, show.round));
          const text = show ? answerText(show, a?.response, support) : '';
          return (
            <li key={p.id}><button type="button" className="panel" onClick={() => onOpen(p.id)}>
              <span className="ls-card-head"><b className="ls-pname">{p.name}</b><i className={'ls-online ' + (p.online ? 'on' : '')} /></span>
              <span className="ls-dots">{items.map((i) => <MarkDot key={i.id} mark={markOf(i, answers.get(keyOf(i.id, p.id, i.round)))} />)}</span>
              <span className={'ls-preview' + (show?.kind === 'sql' ? ' code' : '')}>{text.slice(0, 220) || <em>Nothing written yet</em>}</span>
              <span className="ls-soft">{g.done} of {items.length} handed in</span>
            </button></li>
          );
        })}
        {!people.length && <li>Nobody has joined yet.</li>}
      </ul>
    </section>
  );
}
export function useBlockItems(data: LiveState | undefined, block?: Pick<LiveBlock, 'id'>) {
  return useMemo(() => mainItems(data?.items ?? [], block?.id), [data?.items, block?.id]);
}
