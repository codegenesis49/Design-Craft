// The pupil's lessons on their dashboard: join the live one, finish a
// workbook, read feedback, and look back at earlier lessons.
import { useEffect, useMemo, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, MessageSquareText, Printer, Radio } from 'lucide-react';
import { teacher, useLearning } from '../learning/session';
import { lessonLive, useLoad, type Mine as MineRow, type PupilBlock } from './api';
import type { Design } from './canvas/doc';
import { Returned } from './Pupil';
import { TaskView } from './TaskView';
import { BlockContent } from './ui';
import '../homework/homework.css';
import './lessons.css';
import './present.css';

const EVERY = 20_000;
function useMine(live = false) {
  const { client } = useLearning();
  const state = useLoad<MineRow>(() => lessonLive<MineRow>(client, 'mine'), 'mine');
  const { load } = state;
  // A lesson can start while the dashboard is open.
  useEffect(() => {
    if (!live) return;
    const look = () => { if (!document.hidden) void load(); };
    const t = window.setInterval(look, EVERY);
    document.addEventListener('visibilitychange', look);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, [live, load]);
  // A set lesson is listed by its date until that date has passed.
  const { data } = state;
  return { ...state, data: data && { ...data, previous: data.previous.filter((s) => !data.set?.some((x) => x.id === s.id)) } };
}
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
type Earlier = MineRow['previous'][number];
const Row = ({ s }: { s: Earlier }) => (
  <li><Link className="hw-line" to={'/dashboard/lessons/' + s.id}><div><b>{s.title}</b><small>{[s.class, day(s.at), s.on_paper && 'On paper, marks ready', s.comments > 0 && `${s.comments} ${s.comments === 1 ? 'comment' : 'comments'}`].filter(Boolean).join(' · ')}</small></div>{s.returned > 0 && <span className="hw-tag off">Improve {s.returned}</span>}<ArrowRight size={17} aria-hidden="true" /></Link></li>
);
const Work = ({ s }: { s: Earlier }) => (
  <li><Link className="hw-line" to={'/lesson/' + s.id}><BookOpen size={18} aria-hidden="true" /><div><b>{s.title}</b><small>{s.work_until ? `Open until ${day(s.work_until)}` : 'Open now'}</small></div>{s.returned > 0 && <span className="hw-tag off">Improve {s.returned}</span>}<ArrowRight size={17} aria-hidden="true" /></Link></li>
);
function LiveNow({ live }: { live: MineRow['live'] }) {
  return <>{live.map((l) => <section key={l.id} className="ls-joinnow" role="status"><Radio size={24} aria-hidden="true" /><div><b>{l.title}</b><small>{l.class}</small></div><Link className="action primary" to={'/lesson/' + l.id}>Join live lesson</Link></section>)}</>;
}

const SetWork = ({ list }: { list?: MineRow['set'] }) => <>{list?.map((s) => (
  <li key={s.id}><Link className="hw-line" to={'/lesson/' + s.id}><BookOpen size={18} aria-hidden="true" /><div><b>{s.title}</b><small>{[s.class, !s.open && s.opens ? `Opens ${day(s.opens)}` : Date.parse(s.due) < Date.now() ? `Late: was due ${day(s.due)}` : `Finish by ${day(s.due)}`, s.limit && `${s.limit} minutes`, s.of !== 1 && s.n > 1 && `Attempt ${s.n}`, s.tasks > 0 && `${s.done} of ${s.tasks} done`].filter(Boolean).join(' · ')}</small></div>{s.tasks > 0 && s.done >= s.tasks && <span className="hw-tag on">Done</span>}<ArrowRight size={17} aria-hidden="true" /></Link></li>
))}</>;

/** Homework and assessments set by the teacher, for the homework page. */
export function SetForMe({ none }: { /** What to say when nothing is set. */ none?: string }) {
  const { data, error } = useMine();
  if (!data && !error) return null;
  return data?.set?.length ? <ul className="hw-list"><SetWork list={data.set} /></ul> : none ? <p>{none}</p> : null;
}

/** For the dashboard. Silent until lessons are set up on the server. */
export function ClassroomNow() {
  const { data } = useMine(true);
  if (!data) return null;
  const books = data.previous.filter((s) => s.workbook_open);
  const past = data.previous.filter((s) => s.status === 'ended').slice(0, 3);
  const later = data.today.filter((t) => t.status !== 'done');
  return (
    <div className="hw ls-now">
      <LiveNow live={data.live} />
      <div className="ls-two">
        <section className="panel"><h2>Lessons</h2>
          {later.length > 0 && <><h3>Today</h3><ul className="hw-list">{later.map((t, i) => <li key={i}><div><b>{t.title}</b><small>{t.class}</small></div></li>)}</ul></>}
          {past.length > 0 && <><h3>Previous lessons</h3><ul className="hw-list">{past.map((s) => <Row key={s.id} s={s} />)}</ul></>}
          {!later.length && !past.length && <p>Your lessons appear here after your teacher starts one.</p>}
          <p><Link to="/dashboard/lessons">See all lessons</Link> · <Link to="/lesson">Join with a code</Link></p></section>
        <section className="panel"><h2>Workbooks and feedback</h2>
          {books.length > 0 && <ul className="hw-list">{books.slice(0, 4).map((s) => <Work key={s.id} s={s} />)}</ul>}
          {data.feedback.slice(0, 3).map((f, i) => <Feedback key={i} f={f} />)}
          {!books.length && !data.feedback.length && <p>No workbooks to finish. Feedback from your teacher appears here.</p>}</section>
      </div>
    </div>
  );
}
const Feedback = ({ f }: { f: MineRow['feedback'][number] }) => (
  <Link className="ls-feedback" to={(f.returned ? '/lesson/' : '/dashboard/lessons/') + f.session}><MessageSquareText size={17} aria-hidden="true" /><span><small>{f.title}{f.returned ? ' · Please improve this' : ''}</small>{f.comment || f.task}</span></Link>
);

export default function MyLessons() {
  const { data, error } = useMine(true);
  useEffect(() => { document.title = 'My lessons · ITCraft Lab'; }, []);
  const books = data?.previous.filter((s) => s.workbook_open) ?? [];
  return (
    <div className="hw"><header className="hw-head"><h1>My lessons</h1><Link className="hw-btn" to="/lesson">Join with a code</Link></header>
      {error && <p role="status">{error}</p>}
      {!data && !error && <p role="status">Loading your lessons…</p>}
      {data && <>
        <LiveNow live={data.live} />
        {!!data.set?.length && <section className="panel"><h2>Set for you</h2><ul className="hw-list"><SetWork list={data.set} /></ul></section>}
        {books.length > 0 && <section className="panel"><h2>Workbooks to finish</h2><ul className="hw-list">{books.map((s) => <Work key={s.id} s={s} />)}</ul></section>}
        {data.feedback.length > 0 && <section className="panel"><h2>Teacher feedback</h2>{data.feedback.map((f, i) => <Feedback key={i} f={f} />)}</section>}
        <section className="panel"><h2>Previous lessons</h2>{data.previous.length ? <ul className="hw-list">{data.previous.map((s) => <Row key={s.id} s={s} />)}</ul> : <p>Lessons you take part in while signed in appear here.</p>}</section>
      </>}
    </div>
  );
}

type Past = { on_paper?: boolean; id: string; title: string; at: string; class: string | null; status: string; design?: Design; blocks: PupilBlock[] };
export function PastLesson() {
  const { id = '' } = useParams();
  const { client, user } = useLearning();
  const { data, error } = useLoad<Past>(() => lessonLive<Past>(client, 'review', { id }), id);
  useEffect(() => { if (data) document.title = `${data.title} · ITCraft Lab`; }, [data]);
  const blocks = useMemo(() => data?.blocks.filter((b) => b.items?.length || Object.keys(b.content).length) ?? [], [data]);
  const back = <Link to="/dashboard/lessons" className="hw-quiet no-print"><ArrowLeft size={15} /> My lessons</Link>;
  if (!data) return <div className="hw">{back}<p role={error ? 'alert' : 'status'}>{error || 'Opening your lesson…'}</p></div>;
  if (data.on_paper) return <PaperResult data={data} back={back} />;
  return (
    <div className="hw ls-past">
      <header className="hw-head"><div>{back}<h1>{data.title}</h1><p className="ls-soft">{[data.class, day(data.at)].filter(Boolean).join(' · ')}</p></div>
        {teacher(user) && <button type="button" className="hw-btn no-print" onClick={() => window.print()}><Printer size={16} /> Print</button>}</header>
      {!blocks.length && <p>There is nothing to look back at in this lesson.</p>}
      {blocks.map((b) => (
        <section className="panel" key={b.id}><h2>{b.title}</h2>
          <BlockContent block={{ ...b, instructions: '' }} design={data.design} />
          {b.items?.map((i, n) => {
            const last = i.answers[i.answers.length - 1];
            const tries = i.answers.length;
            return (
              <div className="ls-pasttask" key={i.id}>
                {i.kind === 'question' || i.kind === 'sql' || i.kind === 'file' || i.kind === 'craft'
                  ? <TaskView task={i} number={String(n + 1)} response={last?.response} support={b.support ?? 'none'} locked shown={i.shown} explained={i.explained} />
                  : <p><b>{n + 1}. {i.body.prompt || i.body.title}</b> <span className="ls-soft">{i.body.prompt ? i.body.title : ''}</span></p>}
                {!last && <p className="ls-soft">You did not answer this one.</p>}
                {tries > 1 && <p className="ls-soft">This is try {tries}. Your first answer is still counted as your first.</p>}
                <Returned answer={last} marks={i.marks} />
              </div>
            );
          })}</section>
      ))}
    </div>
  );
}

/** Work done on paper: the marks the teacher typed in, and nothing to open. */
function PaperResult({ data, back }: { data: Past; back: ReactNode }) {
  const rows = data.blocks.flatMap((b) => (b.items ?? []).map((i) => ({ i, section: b.title, got: i.answers[0]?.marks })));
  const marked = rows.filter((r) => typeof r.got === 'number'), got = marked.reduce((n, r) => n + (r.got ?? 0), 0), of = rows.reduce((n, r) => n + r.i.marks, 0);
  return (
    <div className="hw ls-past">
      <header className="hw-head"><div>{back}<h1>{data.title}</h1><p className="ls-soft">{[data.class, day(data.at), 'Done on paper'].filter(Boolean).join(' · ')}</p></div></header>
      {!marked.length ? <p>You have no marks for this paper. If you did it, tell your teacher.</p> : <section className="panel"><h2>{got} out of {of} ({Math.round((got / of) * 100)}%)</h2>
        <div className="hw-scroll"><table className="ls-paperwork"><thead><tr><th scope="col">Question</th><th scope="col">About</th><th scope="col">Your mark</th></tr></thead>
          <tbody>{rows.map(({ i, got: g }) => <tr key={i.id}><th scope="row">{(i.extra as { label?: string }).label}</th><td>{i.body.prompt}</td><td>{typeof g === 'number' ? `${g} of ${i.marks}` : 'Not marked'}</td></tr>)}</tbody></table></div>
        <p className="ls-soft">Your teacher marked this from your paper copy. Ask to see it to find out where marks were lost.</p></section>}
    </div>
  );
}
