// The lesson editor's page: #/teacher/lessons/edit/ID. A lesson that belongs to
// someone else opens for looking inside, teaching and copying.
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy, Printer } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, useLessons, type BlockType, type FullLesson, type LessonRow } from './api';
import { SlideView } from './canvas/SlideView';
import { mins, totalMinutes } from './model';
import { StartButton } from './StartButton';
import { Studio } from './studio/Studio';
import { describe, useBank } from './Tasks';
import { BlockContent, Note, Screen, useAction } from './ui';

export default function Builder() {
  const id = useLocation().pathname.split('/')[4] ?? '';
  const { client } = useLearning();
  const { data: loaded, error, load } = useLessons<FullLesson>(client, 'get', { id });
  const { data: types, error: failed } = useLessons<BlockType[]>(client, 'types');
  if (!loaded || !types) return <Screen title="Lesson"><main className="ls-join hw">{error || failed ? <Note note={{ text: error || failed, bad: true }} /> : <p role="status">Opening the lesson…</p>}{(error || failed) && <Link to="/teacher/lessons">Back to My lessons</Link>}</main></Screen>;
  return loaded.library || loaded.shared ? <Screen title={loaded.title}><LookInside lesson={loaded} types={types} /></Screen> : <Studio key={loaded.id + loaded.version + loaded.updated_at} loaded={loaded} types={types} reload={load} />;
}

/** Ready-made and shared lessons can be read and taught, and copied to change. */
function LookInside({ lesson, types }: { lesson: FullLesson; types: BlockType[] }) {
  const { client } = useLearning();
  const navigate = useNavigate();
  const { bank } = useBank();
  const { busy, note, run } = useAction();
  return (
    <main className="hw ls-inside st-inside">
      <header className="hw-head"><div><Link to={'/teacher/lessons?tab=' + (lesson.shared ? 'shared' : 'library')} className="hw-quiet"><ArrowLeft size={15} /> {lesson.shared ? 'Shared with me' : 'Ready-made lessons'}</Link><h1>{lesson.title}</h1><p>{lesson.summary}</p></div>
        <span className="hw-chips"><Link className="hw-btn" to={'/teacher/lessons/print/' + lesson.id}><Printer size={16} /> Print</Link>
          <button type="button" className="hw-btn" disabled={!!busy} onClick={async () => { const r = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: lesson.id, kind: 'lesson', title: lesson.title })); if (r) navigate('/teacher/lessons/edit/' + r.id); }}><Copy size={16} /> Use and edit</button><StartButton lesson={lesson.id} primary /></span></header>
      <Note note={note} />
      <p className="ls-soft">{[lesson.year_group, mins(totalMinutes(lesson.list)), `${lesson.list.length} activities`, lesson.specs.join(', ')].filter(Boolean).join(' · ')}</p>
      {lesson.list.map((b, i) => (
        <details key={b.id} className="panel"><summary>{i + 1}. {b.title} <span className="ls-soft">{types.find((t) => t.type === b.type)?.label} · {mins(b.minutes)}</span></summary>
          <div className="ls-fields">{b.content.canvas ? <SlideView className="st-inside-slide" canvas={b.content.canvas} design={lesson.design} number={i + 1} /> : <BlockContent block={{ ...b, timer: { stages: [], state: 'idle', hidden: false }, show: 'all' }} />}
            {b.tasks.length > 0 && <ol className="ls-plain">{b.tasks.map((t, n) => { const d = describe(t, lesson.bank, bank); return <li key={n}>{d.title} <span className="ls-soft">{d.note}</span></li>; })}</ol>}
            {(b.notes.teacher || b.notes.model) && <aside className="panel ls-private">{b.notes.teacher && <><h3>Teacher notes</h3><p>{b.notes.teacher}</p></>}{b.notes.model && <><h3>Model answer</h3><p>{b.notes.model}</p></>}</aside>}</div></details>
      ))}
    </main>
  );
}
