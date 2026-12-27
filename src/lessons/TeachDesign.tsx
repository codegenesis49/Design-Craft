// For teachers, beside a curriculum lesson that has a design tool to teach:
// model it, practise together, set it, watch the work arrive and show a model
// answer. It reads whichever prepared lesson belongs to the page, so another
// topic needs a lesson in the database and nothing here.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarClock, CheckCircle2, MonitorPlay, Pencil, PenTool, Users } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessonLive, lessons, useLessons, useLoad, type FullLesson, type LessonRow, type SessionRow } from './api';
import { ModelAnswer } from './design/DesignPicture';
import type { DesignSetup } from './design/doc';
import { ModelDesk } from './design/ModelDesk';
import type { Block, Task } from './model';
import { SetWork } from './SetWork';
import { StartButton } from './StartButton';
import { Dialog, Note, useAction } from './ui';

type DesignTask = Extract<Task, { kind: 'design' }>;
const designIn = (b?: Block) => b?.tasks.find((t): t is DesignTask => t.kind === 'design');
/** What the teacher models from: their own setup, or the task itself. */
export function setupOf(b: Block): DesignSetup | undefined {
  if (b.notes.design) return b.notes.design;
  const t = designIn(b);
  return t && { tool: t.tool, map_type: t.map_type, scenario: t.scenario ?? { title: t.title, text: t.prompt }, start: t.starter as DesignSetup['start'], example: t.key?.art };
}

export function TeachDesign({ name }: { name: string }) {
  const { client } = useLearning();
  const navigate = useNavigate();
  const { data: rows, load } = useLessons<LessonRow[]>(client, 'list', { kind: 'lesson' });
  const { data: drafts, load: loadDrafts } = useLessons<LessonRow[]>(client, 'library_drafts');
  const [open, setOpen] = useState<'' | 'set' | 'answer' | 'watch'>('');
  const { busy, note, run } = useAction();
  const ready = useMemo(() => [...(rows ?? []), ...(drafts ?? [])].find((l) => l.library && l.slug?.endsWith('-' + name)), [rows, drafts, name]);
  const own = rows?.find((l) => !l.library && !l.shared && l.from === ready?.id);
  const use = own ?? ready;
  const { data: full } = useLoad<FullLesson | undefined>(() => (use ? lessons<FullLesson>(client, 'get', { id: use.id }) : Promise.resolve(undefined)), use?.id ?? '');
  if (!ready || !use || !full) return null;
  const model = full.list.find((b) => b.type === 'modelling' && setupOf(b)) ?? full.list.find((b) => !!b.notes.design);
  const guided = full.list.find((b) => b.type === 'guided' && designIn(b));
  const work = full.list.find((b) => b.type === 'workbook' && b.tasks.length);
  const key = designIn(work)?.key;
  if (!model && !work) return null;
  const desk = (b: Block) => `/teacher/model?lesson=${use.id}&block=${b.id}`;
  const customise = async () => {
    if (own) return navigate('/teacher/lessons/edit/' + own.id);
    const r = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: ready.id, kind: 'lesson', title: ready.title }));
    if (r) navigate('/teacher/lessons/edit/' + r.id);
  };
  const draft = ready.status !== 'published';
  return (
    <section className="panel ls-private no-print tw-teach" aria-label="Teach this lesson">
      <header className="hw-head"><div><h2>Teach this lesson</h2><p className="ls-soft">{own ? `Using your copy, “${own.title}”.` : `The prepared lesson, “${ready.title}”.`} {full.list.length} activities, {full.minutes} minutes. Pupils do not see this box.</p></div>
        <span className="hw-chips"><button type="button" className="hw-btn" disabled={!!busy} onClick={() => void customise()}><Pencil size={16} /> {own ? 'Edit my copy' : 'Customise lesson'}</button><StartButton lesson={use.id} label="Teach lesson" primary /></span></header>
      <Note note={note} />
      {draft && <div className="hw-notice ls-row"><span>This lesson is a draft. Only you can see it until you publish it.</span><button type="button" className="hw-btn" disabled={!!busy} onClick={() => { if (confirm('Publish this lesson for every teacher?')) void run('publish', () => lessons(client, 'library_status', { id: ready.id, status: 'published' }), 'Published.').then(() => Promise.all([load(), loadDrafts()])); }}>Publish</button></div>}
      <ul className="tw-journey">
        {model && <li><Link to={desk(model)}><PenTool size={22} aria-hidden="true" /><b>Model in DesignCraft</b><small>Think aloud with the scenario beside the canvas.</small></Link></li>}
        {guided && <li><Link to={desk(guided)}><Users size={22} aria-hidden="true" /><b>Guided practice</b><small>Finish a part-made design together.</small></Link></li>}
        {work && <li><button type="button" onClick={() => setOpen('set')}><CalendarClock size={22} aria-hidden="true" /><b>Set classwork</b><small>Give the whole class a canvas each, with a date.</small></button></li>}
        {key && <li><button type="button" onClick={() => setOpen('answer')}><CheckCircle2 size={22} aria-hidden="true" /><b>View model answer</b><small>Pupils see it only when you release it.</small></button></li>}
        {work && <li><button type="button" onClick={() => setOpen('watch')}><MonitorPlay size={22} aria-hidden="true" /><b>Live monitor</b><small>Watch each pupil’s canvas as they work.</small></button></li>}
      </ul>
      {open === 'set' && <SetWork lesson={use.id} only={(b) => b.id === work!.id} onClose={() => setOpen('')} />}
      {open === 'answer' && <Dialog title="Model answer" onClose={() => setOpen('')} wide><h3>{designIn(work)!.title}</h3><ModelAnswer answer={key!} type={designIn(work)!.map_type} /></Dialog>}
      {open === 'watch' && <Watch ids={[ready.id, use.id]} onSet={() => setOpen('set')} onClose={() => setOpen('')} />}
    </section>
  );
}
function Watch({ ids, onSet, onClose }: { ids: string[]; onSet: () => void; onClose: () => void }) {
  const { client } = useLearning();
  const { data, error } = useLoad<SessionRow[]>(() => lessonLive<SessionRow[]>(client, 'sessions'), 'watch');
  const list = data?.filter((s) => s.lesson_id && ids.includes(s.lesson_id)) ?? [];
  return (
    <Dialog title="Live monitor" onClose={onClose}>
      <p>See a small picture of every pupil’s canvas. Open one to enlarge it, mark it or leave feedback. You see their design only, never the rest of their screen.</p>
      <Note note={error ? { text: error, bad: true } : undefined} />
      {!data ? !error && <p role="status">Loading…</p> : list.length ? <ul className="tw-rows">{list.slice(0, 8).map((s) => <li key={s.id}><Link to={'/teacher/lessons/live/' + s.id}><span><b>{s.title}</b><small>{[s.class ?? 'No class', s.mode === 'set' && s.work_until ? `due ${new Date(s.work_until).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : 'taught live'].join(' · ')}</small></span><span className={s.status === 'active' ? 'hub-live' : ''}>{s.status === 'active' ? 'Open' : 'Finished'}</span></Link></li>)}</ul>
        : <><p>Nothing is running yet. Set the classwork, or teach the lesson, and the canvases appear.</p><p><button type="button" className="action primary" onClick={onSet}>Set classwork</button></p></>}
    </Dialog>
  );
}

/** Modelling without a class: #/teacher/model?lesson=ID&block=ID. */
export default function ModelPage() {
  const { client } = useLearning();
  const [params] = useSearchParams();
  const id = params.get('lesson') ?? '', at = params.get('block');
  const { data: l, error } = useLessons<FullLesson>(client, 'get', { id });
  const block = l?.list.find((b) => b.id === at);
  const setup = block && setupOf(block);
  useEffect(() => { document.title = `${block?.title ?? 'Model'} · ITCraft Lab`; }, [block]);
  return (
    <div className="hw tw">
      <header className="hw-head"><div><button type="button" className="hw-quiet" onClick={() => history.back()}><ArrowLeft size={15} /> Back</button><h1>{block?.title ?? 'Model in DesignCraft'}</h1>{block?.instructions && <p>{block.instructions}</p>}</div>{l && <StartButton lesson={l.id} label="Teach with a class" />}</header>
      {error && <Note note={{ text: error, bad: true }} />}
      {l && !setup && <Note note={{ text: 'This activity has nothing to model.', bad: true }} />}
      {setup ? <><p className="ls-soft">Share this window with your class, or choose Teach with a class to send the diagram to the board and pupils’ screens.</p><ModelDesk key={block!.id} setup={setup} title={block!.title} /></> : !error && !l && <p role="status">Opening…</p>}
      {block?.notes.teacher && <details className="panel ls-private"><summary>Teacher notes</summary><p>{block.notes.teacher}</p>{block.notes.ask && <p><b>Ask:</b> {block.notes.ask}</p>}</details>}
    </div>
  );
}
