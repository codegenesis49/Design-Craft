// The teacher's screen while a lesson or Do Now is running, and its results
// afterwards: #/teacher/lessons/live/ID.
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, EyeOff, Eye, MonitorUp, Pause, Play, Power, Users, X } from 'lucide-react';
import { lazyPart } from '../shared/updates';
import { useLearning } from '../learning/session';
import { lessonLive, type LiveBlock, type SlideSet, type View } from './api';
import { EndDialog, isWork, JoinDialog, nextTo, Remaining, spaced, StepMenu, TeacherBlock, Terms, TimerBar, ToolsMenu, usePause, WorkUntil, type Act } from './LiveParts';
import { mins } from './model';
import Present from './Present';
import { mainItems, Polls, PupilTable, PupilWork, QuestionCards, Summary, WorkbookGrid, type SaveMark } from './Results';
import { Review } from './Review';
import { Designs, StageParts } from './StageParts';
import { isDesign } from './design/DesignWall';
import { Note, Screen, ThemeControls, useAction, useOffset } from './ui';
import { useLesson } from './useLesson';

const Whiteboard = lazyPart(() => import('../whiteboard/Host'));

export default function LiveLesson() {
  const id = useLocation().pathname.split('/')[4] ?? '';
  const { client } = useLearning();
  const lesson = useLesson(client, id);
  const { data, error, online, refresh, answers } = lesson;
  const offset = useOffset(data?.server_time);
  const { busy, note, setNote, run } = useAction();
  const [params] = useSearchParams();
  const marking = params.has('item'); // opened from the Marking page
  const [open, setOpen] = useState<string | undefined>(params.get('item') ?? undefined); // the question under review
  const [pupil, setPupil] = useState<string>();
  const [tab, setTab] = useState<'questions' | 'pupils'>('questions');
  const [looking, setLooking] = useState<string>(); // block shown in results
  const [dialog, setDialog] = useState<'' | 'join' | 'end'>('');

  const act = useCallback((name: string, action: string, payload: object = {}, done = '') =>
    run(name, async () => {
      const r = await lessonLive<any>(client, action, { id, ...payload });
      if (!['variants', 'followups'].includes(action)) await refresh();
      return r ?? true;
    }, done), [client, id, refresh, run]);
  const save: SaveMark = useCallback((m) => act('mark', 'mark', { marks: [m] }), [act]);
  const project = useCallback((v: View) => act('project', 'project', v), [act]);
  const ended = data?.session.status === 'ended';
  const current = data?.blocks.find((b) => b.id === data.session.current);
  const block = ended ? data?.blocks.find((b) => b.id === looking) ?? data?.blocks.find((b) => mainItems(data.items, b.id).length) ?? current : current;
  const shownBlock = useRef<string>();
  useEffect(() => { // the first activity to load keeps the question a marking link asked for
    if (shownBlock.current && shownBlock.current !== block?.id) { setOpen(undefined); setPupil(undefined); }
    shownBlock.current = block?.id;
  }, [block?.id]);

  // The slides are fetched once: they do not change while the lesson runs.
  const [slides, setSlides] = useState<SlideSet>();
  const drawn = data?.blocks.some((b) => b.slide) ?? false;
  useEffect(() => {
    if (!drawn || slides) return;
    let stop = false, wait = 0;
    const get = () => lessonLive<SlideSet>(client, 'slides', { id }).then((s) => !stop && setSlides(s), () => { if (!stop) wait = window.setTimeout(get, 3000); });
    void get();
    return () => { stop = true; window.clearTimeout(wait); };
  }, [client, id, drawn, slides]);

  if (!data || !block || (drawn && !slides))
    return <Screen title="Lesson"><main className="ls-join hw"><p role="status">{error || 'Opening your lesson…'}</p>{error && <Link to="/teacher/lessons">Back to My lessons</Link>}</main></Screen>;
  if (drawn && slides && !ended) return <Present id={id} lesson={lesson} data={data} slides={slides} act={act} save={save} project={project} busy={busy} note={note} setNote={setNote} />;
  const { session, blocks, people } = data;
  const absent = ended ? [] : data.absent.filter((name) => !people.some((p) => p.name === name));
  const items = mainItems(data.items, block.id);
  const at = blocks.indexOf(block);
  const next = blocks[nextTo(blocks, at, 1)];
  const before = blocks[nextTo(blocks, at, -1)];
  const go = (b?: LiveBlock) => b && void act('go', 'go', { block: b.id });
  const item = data.items.find((i) => i.id === open);
  const person = people.find((p) => p.id === pupil);
  const single = blocks.length === 1;
  const support = lesson.support(block.id);
  const shared = { people, answers, support };

  return (
    <Screen title={session.title} className="ls-live">
      <header className="ls-bar">
        <Link className="icon-btn" to={marking ? '/teacher/assessments/marking' : '/teacher/lessons'} aria-label={marking ? 'Back to Marking' : 'Back to My lessons'}><ArrowLeft size={18} /></Link>
        <div className="ls-title"><strong>{session.title}</strong><small>{[session.class ?? 'No class', session.mode === 'set' && session.work_until ? `Finish by ${new Date(session.work_until).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}` : ended ? 'Finished' : `${people.length} joined`].join(' · ')}</small></div>
        {!ended && <button type="button" className="ls-codebtn" onClick={() => setDialog('join')} aria-label={`Join code ${session.code}. Show joining instructions`}><small>Code</small> <b>{spaced(session.code)}</b></button>}
        <span className="ls-space" />
        {!ended && !single && <Remaining data={data} block={block} offset={offset} />}
        {!online && <span className="ls-dot off">Reconnecting…</span>}
        {!ended && <button type="button" className="hw-btn primary" onClick={() => window.open('#/teacher/lessons/project/' + id, 'lesson-projector', 'popup,width=1280,height=760')}><MonitorUp size={16} /> Open board view</button>}
        {!ended && <ToolsMenu />}
        <ThemeControls />
        {!ended && !single && <PauseButton data={data} block={block} act={act} project={project} busy={busy} />}
        {!ended && <button type="button" className="hw-btn danger" onClick={() => setDialog('end')}><Power size={16} /> End</button>}
      </header>
      <div className={'ls-layout' + (single ? ' single' : '')}>
        {!single && (
          <nav className="ls-sequence" aria-label="Lesson sequence">
            <ol>
              {blocks.map((b, n) => (
                <li key={b.id} className={b.settings.skipped ? 'skipped' : undefined}><button type="button" aria-current={b.id === block.id ? 'step' : undefined} disabled={!!busy} className={b.done_at ? 'done' : ''} onClick={() => (ended ? setLooking(b.id) : go(b))}>
                  <i>{b.done_at ? <Check size={14} aria-label="Done" /> : n + 1}</i><span>{b.title}<small>{b.settings.skipped ? 'Skipped' : mins(b.minutes)}</small></span></button>
                  {!ended && <StepMenu blocks={blocks} at={n} current={session.current} act={act} busy={busy} />}</li>
              ))}
            </ol>
            {!!data.details?.objectives?.length && <section className="ls-aims"><h2>Objectives</h2><ul className="pr-aims">{data.details.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul></section>}
          </nav>
        )}
        <main className="ls-stagearea">
          <div className="hw">
            <Note note={note} />
            {!ended && session.view.blank && <p className="hw-notice" role="status">The board is blank{block.timer.state === 'paused' ? ' and the timer has stopped' : ''}. Press Resume to carry on.</p>}
            {!ended && <TimerBar block={block} offset={offset} act={act} busy={busy} tasks={items.length > 0} />}
          </div>
          {session.board_open && session.board ? (
            <section className="ls-boardpanel">
              <header className="ls-row hw"><h2>Class whiteboard</h2><Terms view={session.view} project={project} />
                <button type="button" className="hw-btn primary" onClick={() => void act('board', 'board', { op: 'close' })}><X size={16} /> Close whiteboard</button></header>
              <p className="ls-soft">The board view shows only the answers you add to the class screen.</p>
              <Suspense fallback={<p role="status">Opening the whiteboard…</p>}><Whiteboard client={client} board={session.board} /></Suspense>
            </section>
          ) : person ? (
            <section className="hw">
              <header className="ls-review-head"><button type="button" className="hw-btn" onClick={() => setPupil(undefined)}><ArrowLeft size={16} /> Everyone</button><h2>{person.name}</h2>
                {!ended && <button type="button" className="hw-btn danger" onClick={() => { if (confirm(`Remove ${person.name} from this lesson? They cannot join again.`)) void act('remove', 'remove', { user: person.id }).then(() => setPupil(undefined)); }}>Remove from lesson</button>}</header>
              <PupilWork person={person} items={isWork(block) ? items : data.items.filter((i) => i.block === block.id)} answers={answers} support={support} save={save} corrections={isWork(block)} />
            </section>
          ) : item ? (
            <Review lesson={lesson} data={data} item={item} onBack={() => setOpen(undefined)} onItem={setOpen} act={act} project={project} save={save} ended={ended} busy={busy} onReturn={!ended && item.block !== block.id ? () => go(blocks.find((b) => b.id === item.block)) : undefined} />
          ) : (
            <div className="hw">
              <header className="ls-review-head"><h1>{block.title}</h1>
                {!ended && !single && <span className="ls-row"><button type="button" className="hw-btn" disabled={!before || !!busy} onClick={() => go(before)}><ArrowLeft size={16} /> Previous</button>
                  <button type="button" className="action primary" disabled={!next || !!busy} onClick={() => go(next)}>Next: {next?.title ?? 'end of lesson'} <ArrowRight size={16} /></button></span>}</header>
              <TeacherBlock design={slides?.design} block={block.type === 'game' ? { ...block, content: { ...block.content, game: undefined } } : slides?.canvas[block.id] ? { ...block, content: { ...block.content, canvas: slides.canvas[block.id] } } : block} act={act} ended={ended} busy={busy} />
              <StageParts lesson={lesson} data={data} block={block} act={act} project={project} save={save} busy={busy} ended={ended} onItem={setOpen} />
              {!person && <Designs lesson={lesson} data={data} block={block} act={act} project={project} save={save} busy={busy} ended={ended} />}
              {items.length > 0 && !(block.type === 'homework' && !ended && block.held) && (
                <section className="ls-results" aria-label="Live results">
                  <Summary people={people} answers={answers} items={items} />
                  <p className="ls-row">
                    <span className="hw-chips"><button type="button" className="hw-btn" aria-pressed={tab === 'questions'} onClick={() => setTab('questions')}>{isWork(block) ? 'Workbooks' : 'Questions'}</button>
                      <button type="button" className="hw-btn" aria-pressed={tab === 'pupils'} onClick={() => setTab('pupils')}><Users size={16} /> Pupils</button></span>
                    <button type="button" className="hw-btn" aria-pressed={block.answers_out} disabled={!!busy} onClick={() => { if (block.answers_out || confirm('Show pupils the answers and explanations for every question in this activity?')) void act('answers', 'block', { op: 'answers', block: block.id, on: !block.answers_out }); }}>{block.answers_out ? <Eye size={16} /> : <EyeOff size={16} />} {block.answers_out ? 'All answers released' : 'Release all answers'}</button>
                  </p>
                  {tab === 'pupils' ? <PupilTable people={people} answers={answers} items={items} onOpen={setPupil} absent={absent} />
                    : isWork(block) ? (items.every(isDesign) ? null : <WorkbookGrid {...shared} items={items} onOpen={setPupil} />)
                    : block.type === 'poll' ? <Polls items={items} people={people} answers={answers} /> : <QuestionCards {...shared} items={items.filter((i) => !isDesign(i))} numbers={items.flatMap((i, n) => (isDesign(i) ? [] : [n + 1]))} onOpen={setOpen} />}
                  {isWork(block) && !items.every(isDesign) && tab === 'questions' && <details className="ls-help"><summary>Results by task</summary><QuestionCards {...shared} items={items} onOpen={setOpen} /></details>}
                </section>
              )}
              {!items.length && !ended && <p className="ls-soft">{people.length} {people.length === 1 ? 'pupil' : 'pupils'} joined.{absent.length > 0 && ` Not here yet: ${absent.join(', ')}.`}</p>}
              {ended && <WorkUntil data={data} act={act} />}
            </div>
          )}
        </main>
      </div>
      {dialog === 'join' && <JoinDialog session={session} act={act} setNote={setNote} onClose={() => setDialog('')} />}
      {dialog === 'end' && <EndDialog data={data} act={act} onClose={() => setDialog('')} />}
    </Screen>
  );
}


function PauseButton({ data, block, act, project, busy }: { data: NonNullable<ReturnType<typeof useLesson>['data']>; block: LiveBlock; act: Act; project: (v: View) => Promise<unknown>; busy: string }) {
  const { blank, hold, carryOn } = usePause(data, block, act, project);
  return <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void (blank ? carryOn() : hold())}>{blank ? <><Play size={16} /> Resume</> : <><Pause size={16} /> Pause</>}</button>;
}
