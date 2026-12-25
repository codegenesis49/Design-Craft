// The teacher's screen while a lesson or Do Now is running, and its results
// afterwards: #/teacher/lessons/live/ID.
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, ClipboardList, Copy, EyeOff, Eye, Lock, LockOpen, MonitorUp, Pause, Play, Power, RotateCcw, SkipForward, Users, X } from 'lucide-react';
import { lazyPart } from '../shared/updates';
import { useLearning } from '../learning/session';
import { copyText, QrCode } from '../whiteboard/common';
import { lessonLive, type LiveBlock, type LiveState, type View } from './api';
import { mins, stageTotal, timerNow, totalMinutes } from './model';
import { mainItems, PupilTable, PupilWork, QuestionCards, Summary, WorkbookGrid, type SaveMark } from './Results';
import { Review } from './Review';
import { BlockContent, Clock, Dialog, Note, Screen, ThemeControls, useAction, useNow, useOffset, useStage } from './ui';
import { useLesson } from './useLesson';

const Whiteboard = lazyPart(() => import('../whiteboard/Host'));
const joinUrl = (code: string) => `${window.location.origin}${window.location.pathname}#/lesson?code=${code}`;
export const spaced = (code: string) => code.slice(0, 3) + ' ' + code.slice(3);
const isWork = (b?: LiveBlock) => b?.type === 'workbook';

export default function LiveLesson() {
  const id = useLocation().pathname.split('/')[4] ?? '';
  const { client } = useLearning();
  const lesson = useLesson(client, id);
  const { data, error, online, refresh, answers } = lesson;
  const offset = useOffset(data?.server_time);
  const { busy, note, setNote, run } = useAction();
  const [open, setOpen] = useState<string>(); // the question under review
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
  useEffect(() => { setOpen(undefined); setPupil(undefined); }, [block?.id]);

  if (!data || !block)
    return <Screen title="Lesson"><main className="ls-join hw"><p role="status">{error || 'Opening your lesson…'}</p>{error && <Link to="/teacher/lessons">Back to My lessons</Link>}</main></Screen>;
  const { session, blocks, people } = data;
  const absent = ended ? [] : data.absent.filter((name) => !people.some((p) => p.name === name));
  const items = mainItems(data.items, block.id);
  const at = blocks.indexOf(block);
  const next = blocks[at + 1];
  const go = (b?: LiveBlock) => b && void act('go', 'go', { block: b.id });
  const item = data.items.find((i) => i.id === open);
  const person = people.find((p) => p.id === pupil);
  const single = blocks.length === 1;
  const support = lesson.support(block.id);
  const shared = { people, answers, support };

  return (
    <Screen title={session.title} className="ls-live">
      <header className="ls-bar">
        <Link className="icon-btn" to="/teacher/lessons" aria-label="Back to My lessons"><ArrowLeft size={18} /></Link>
        <div className="ls-title"><strong>{session.title}</strong><small>{[session.class ?? 'No class', ended ? 'Finished' : `${people.length} joined`].join(' · ')}</small></div>
        {!ended && <button type="button" className="ls-codebtn" onClick={() => setDialog('join')} aria-label={`Join code ${session.code}. Show joining instructions`}><small>Code</small> <b>{spaced(session.code)}</b></button>}
        <span className="ls-space" />
        {!ended && !single && <Remaining data={data} block={block} offset={offset} />}
        {!online && <span className="ls-dot off">Reconnecting…</span>}
        {!ended && <button type="button" className="hw-btn primary" onClick={() => window.open('#/teacher/lessons/project/' + id, 'lesson-projector', 'popup,width=1280,height=760')}><MonitorUp size={16} /> Open board view</button>}
        <ThemeControls />
        {!ended && <button type="button" className="hw-btn danger" onClick={() => setDialog('end')}><Power size={16} /> End</button>}
      </header>
      <div className={'ls-layout' + (single ? ' single' : '')}>
        {!single && (
          <nav className="ls-sequence" aria-label="Lesson sequence">
            <ol>
              {blocks.map((b, n) => (
                <li key={b.id}><button type="button" aria-current={b.id === block.id ? 'step' : undefined} disabled={!!busy} className={b.done_at ? 'done' : ''} onClick={() => (ended ? setLooking(b.id) : go(b))}>
                  <i>{b.done_at ? <Check size={14} aria-label="Done" /> : n + 1}</i><span>{b.title}<small>{mins(b.minutes)}</small></span></button></li>
              ))}
            </ol>
          </nav>
        )}
        <main className="ls-stagearea">
          <div className="hw">
            <Note note={note} />
            {!ended && <TimerBar block={block} offset={offset} act={act} busy={busy} tasks={items.length > 0} />}
          </div>
          {session.board_open && session.board ? (
            <section className="ls-boardpanel">
              <header className="ls-row hw"><h2>Class whiteboard</h2><Terms view={session.view} project={project} />
                <button type="button" className="hw-btn primary" onClick={() => void act('board', 'board', { op: 'close' })}><X size={16} /> Close whiteboard</button></header>
              <p className="ls-soft">The board view shows only the responses you choose with Project, without names.</p>
              <Suspense fallback={<p role="status">Opening the whiteboard…</p>}><Whiteboard client={client} board={session.board} /></Suspense>
            </section>
          ) : person ? (
            <section className="hw">
              <header className="ls-review-head"><button type="button" className="hw-btn" onClick={() => setPupil(undefined)}><ArrowLeft size={16} /> Everyone</button><h2>{person.name}</h2>
                {!ended && <button type="button" className="hw-btn danger" onClick={() => { if (confirm(`Remove ${person.name} from this lesson? They cannot join again.`)) void act('remove', 'remove', { user: person.id }).then(() => setPupil(undefined)); }}>Remove from lesson</button>}</header>
              <PupilWork person={person} items={isWork(block) ? items : data.items.filter((i) => i.block === block.id)} answers={answers} support={support} save={save} corrections={isWork(block)} />
            </section>
          ) : item ? (
            <Review lesson={lesson} data={data} item={item} onBack={() => setOpen(undefined)} onItem={setOpen} act={act} project={project} save={save} ended={ended} busy={busy} />
          ) : (
            <div className="hw">
              <header className="ls-review-head"><h1>{block.title}</h1>
                {!ended && !single && <span className="ls-row"><button type="button" className="hw-btn" disabled={at === 0 || !!busy} onClick={() => go(blocks[at - 1])}><ArrowLeft size={16} /> Previous</button>
                  <button type="button" className="action primary" disabled={!next || !!busy} onClick={() => go(next)}>Next: {next?.title ?? 'end of lesson'} <ArrowRight size={16} /></button></span>}</header>
              <TeacherBlock block={block} act={act} ended={ended} busy={busy} />
              {block.type === 'homework' && <p><a className="hw-btn" target="_blank" rel="noopener" href={`#/teacher/assignments/new?class=${session.class_id ?? ''}&title=${encodeURIComponent(session.title.slice(0, 100) + ': homework')}`}><ClipboardList size={16} /> Set homework from this lesson</a></p>}
              {items.length > 0 && (
                <section className="ls-results" aria-label="Live results">
                  <Summary people={people} answers={answers} items={items} />
                  <p className="ls-row">
                    <span className="hw-chips"><button type="button" className="hw-btn" aria-pressed={tab === 'questions'} onClick={() => setTab('questions')}>{isWork(block) ? 'Workbooks' : 'Questions'}</button>
                      <button type="button" className="hw-btn" aria-pressed={tab === 'pupils'} onClick={() => setTab('pupils')}><Users size={16} /> Pupils</button></span>
                    <button type="button" className="hw-btn" aria-pressed={block.answers_out} disabled={!!busy} onClick={() => { if (block.answers_out || confirm('Show pupils the answers and explanations for every question in this activity?')) void act('answers', 'block', { op: 'answers', block: block.id, on: !block.answers_out }); }}>{block.answers_out ? <Eye size={16} /> : <EyeOff size={16} />} {block.answers_out ? 'All answers released' : 'Release all answers'}</button>
                  </p>
                  {tab === 'pupils' ? <PupilTable people={people} answers={answers} items={items} onOpen={setPupil} absent={absent} />
                    : isWork(block) ? <WorkbookGrid {...shared} items={items} onOpen={setPupil} />
                    : <QuestionCards {...shared} items={items} onOpen={setOpen} />}
                  {isWork(block) && tab === 'questions' && <details className="ls-help"><summary>Results by task</summary><QuestionCards {...shared} items={items} onOpen={setOpen} /></details>}
                </section>
              )}
              {!items.length && !ended && <p className="ls-soft">{people.length} {people.length === 1 ? 'pupil' : 'pupils'} joined.{absent.length > 0 && ` Not here yet: ${absent.join(', ')}.`}</p>}
              {ended && <WorkUntil data={data} act={act} />}
            </div>
          )}
        </main>
      </div>
      {dialog === 'join' && (
        <Dialog title="How pupils join" onClose={() => setDialog('')}>
          {session.class && <p>Pupils in <b>{session.class}</b> see <b>Join live lesson</b> on their dashboard.</p>}
          <p>Anyone else goes to <b>{window.location.host}{window.location.pathname}#/lesson</b> and types:</p>
          <p className="ls-bigcode">{spaced(session.code)}</p>
          <QrCode text={joinUrl(session.code)} size={220} />
          <p className="hw-chips">
            <button type="button" className="hw-btn" onClick={async () => setNote({ text: (await copyText(joinUrl(session.code))) ? 'Joining link copied.' : 'Copy failed. Read the code instead.' })}><Copy size={16} /> Copy joining link</button>
            <button type="button" className="hw-btn" aria-pressed={session.join_locked} onClick={() => void act('settings', 'settings', { join_locked: !session.join_locked })}>{session.join_locked ? <Lock size={16} /> : <LockOpen size={16} />} {session.join_locked ? 'Joining is locked' : 'Lock joining'}</button>
          </p>
          <label className="ls-tick"><input type="checkbox" checked={session.guests} onChange={(e) => void act('settings', 'settings', { guests: e.target.checked })} /> Pupils without an account can join with a name</label>
        </Dialog>
      )}
      {dialog === 'end' && (
        <Dialog title={session.kind === 'do_now' ? 'End this Do Now?' : 'End this lesson?'} onClose={() => setDialog('')}>
          <p>Answers are kept and you can still mark them. {blocks.some((b) => isWork(b) && b.opened_at) && 'Pupils can finish their workbooks for another week.'}</p>
          <p className="hw-chips"><button type="button" className="action primary" onClick={() => { setDialog(''); void act('end', 'end', {}, 'Finished. Here are the results.'); }}>End now</button><button type="button" className="hw-btn" onClick={() => setDialog('')}>Keep going</button></p>
        </Dialog>
      )}
    </Screen>
  );
}

function Remaining({ data, block, offset }: { data: LiveState; block: LiveBlock; offset: { current: number } }) {
  const now = useNow(offset);
  const left = data.session.minutes - (now - Date.parse(data.session.started_at)) / 60_000;
  const t = timerNow(block.timer, now);
  const need = (t ? Math.max(0, t.left) / 60 : 0) + totalMinutes(data.blocks.slice(data.blocks.indexOf(block) + 1));
  const behind = need - left;
  return (
    <span className={'ls-remaining' + (behind > 2 ? ' behind' : '')} title={`${Math.round(need)} min of activities still to do`}>
      <b>{Math.max(0, Math.ceil(left))} min</b> of lesson left{behind > 2 && <small>{Math.round(behind)} min over</small>}
    </span>
  );
}

type Act = (name: string, action: string, payload?: object, done?: string) => Promise<any>;
function TimerBar({ block, offset, act, busy, tasks }: { block: LiveBlock; offset: { current: number }; act: Act; busy: string; tasks: boolean }) {
  const { timer: t } = block;
  const [length, setLength] = useState('');
  const stage = useStage(t, offset);
  const op = (o: string, extra: object = {}) => void act('timer', 'timer', { op: o, block: block.id, ...extra });
  const off = !!busy;
  return (
    <section className="ls-timerbar panel" aria-label="Timer">
      <Clock timer={t} offset={offset} size="large" />
      {stage && <span className="ls-stagename"><b>{stage.stage.title}</b> {stage.index + 1} of {t.stages.length}</span>}
      <div role="group" aria-label="Timer controls">
        {t.state === 'idle' && <button type="button" className="hw-btn primary" disabled={off} onClick={() => op('start', length ? { seconds: Math.round(Number(length) * 60) } : {})}><Play size={16} /> Start</button>}
        {t.state === 'running' && <button type="button" className="hw-btn primary" disabled={off} onClick={() => op('pause')}><Pause size={16} /> Pause</button>}
        {t.state === 'paused' && <button type="button" className="hw-btn primary" disabled={off} onClick={() => op('resume')}><Play size={16} /> Resume</button>}
        {t.state === 'idle' && t.stages.length === 1 && <label className="ls-inline">Minutes <input type="number" min={0.5} max={120} step={0.5} placeholder={String(stageTotal(t) / 60)} value={length} onChange={(e) => setLength(e.target.value)} /></label>}
        <button type="button" className="hw-btn" disabled={off} onClick={() => op('add', { seconds: 30 })}>+30 s</button>
        <button type="button" className="hw-btn" disabled={off} onClick={() => op('add', { seconds: 60 })}>+1 min</button>
        {t.state !== 'idle' && <button type="button" className="hw-btn" disabled={off} onClick={() => op('skip')}><SkipForward size={16} /> {t.stages.length > 1 ? 'Next stage' : 'Skip'}</button>}
        <button type="button" className="hw-btn" disabled={off} onClick={() => op('reset')}><RotateCcw size={16} /> Reset</button>
        <button type="button" className="hw-btn" aria-pressed={t.hidden} disabled={off} onClick={() => op(t.hidden ? 'show' : 'hide')}>{t.hidden ? <Eye size={16} /> : <EyeOff size={16} />} {t.hidden ? 'Show to pupils' : 'Hide'}</button>
        {tasks && <button type="button" className="hw-btn" aria-pressed={block.locked} disabled={off} onClick={() => void act('lock', 'block', { op: block.locked ? 'reopen' : 'lock', block: block.id }, block.locked ? 'Pupils can answer again.' : 'Answers are locked.')}>{block.locked ? <LockOpen size={16} /> : <Lock size={16} />} {block.locked ? 'Reopen answers' : 'Lock answers'}</button>}
      </div>
    </section>
  );
}

function TeacherBlock({ block, act, ended, busy }: { block: LiveBlock; act: Act; ended: boolean; busy: string }) {
  const steps = block.content.steps ?? [];
  const has = block.instructions || Object.keys(block.content).length > 0;
  const seen = steps.length ? { ...block, content: { ...block.content, steps: steps.slice(0, block.steps) }, show: 'all' as const, model: null } : { ...block, show: 'all' as const, model: null };
  return (
    <div className={block.notes.teacher || block.notes.model ? 'ls-two notes' : ''}>
      {has && (
        <section className="panel">
          <BlockContent block={seen} />
          {steps.length > 0 && !ended && <p className="ls-row"><span className="ls-soft">Step {block.steps} of {steps.length} shown</span>
            <span className="hw-chips"><button type="button" className="hw-btn" disabled={!block.steps || !!busy} onClick={() => void act('step', 'block', { op: 'step', block: block.id, to: block.steps - 1 })}>Hide last</button>
              <button type="button" className="hw-btn primary" disabled={block.steps >= steps.length || !!busy} onClick={() => void act('step', 'block', { op: 'step', block: block.id, to: block.steps + 1 })}>Show next step</button></span></p>}
          {steps.length > block.steps && <details className="ls-help"><summary>Steps still to come (only you can see these)</summary><ol>{steps.slice(block.steps).map((s, i) => <li key={i}>{s.text}{s.code && <pre className="ls-code">{s.code}</pre>}</li>)}</ol></details>}
        </section>
      )}
      {(block.notes.teacher || block.notes.model) && (
        <aside className="panel ls-private">
          <p className="ls-soft"><Lock size={14} aria-hidden="true" /> Only you can see this</p>
          {block.notes.teacher && <><h3>Teacher notes</h3><p>{block.notes.teacher}</p></>}
          {block.notes.model && <><h3>Model answer</h3><p>{block.notes.model}</p>
            {!ended && <button type="button" className="hw-btn" aria-pressed={block.model_out} disabled={!!busy} onClick={() => void act('model', 'block', { op: 'model', block: block.id, on: !block.model_out }, block.model_out ? 'Model answer hidden.' : 'Model answer shown to the class.')}><Eye size={16} /> {block.model_out ? 'Shown to the class' : 'Reveal to the class'}</button>}</>}
        </aside>
      )}
    </div>
  );
}

function Terms({ view, project }: { view: View; project: (v: View) => Promise<unknown> }) {
  const [text, setText] = useState((view.terms ?? []).join(', '));
  return (
    <form className="ls-inline" onSubmit={(e) => { e.preventDefault(); void project({ ...view, terms: text.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12) }); }}>
      <label className="ls-inline">Highlight key words <input value={text} onChange={(e) => setText(e.target.value)} placeholder="RAM, virtual memory" /></label>
      <button className="hw-btn">Highlight</button>
    </form>
  );
}

function WorkUntil({ data, act }: { data: LiveState; act: Act }) {
  const books = data.blocks.filter((b) => b.type === 'workbook' && b.opened_at);
  const until = data.session.work_until;
  const [date, setDate] = useState(until?.slice(0, 10) ?? '');
  const total = useMemo(() => data.items.length, [data.items]);
  if (!books.length || !total) return null;
  return (
    <section className="panel"><h3>Finishing workbooks</h3>
      <p>Pupils can keep working until {until ? new Date(until).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : 'you set a date'}.</p>
      <p className="hw-row"><label>New date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <button type="button" className="hw-btn" disabled={!date} onClick={() => void act('settings', 'settings', { work_until: new Date(date + 'T23:59:00').toISOString() }, 'Date changed.')}>Change date</button>
        <button type="button" className="hw-btn" onClick={() => void act('settings', 'settings', { work_until: new Date().toISOString() }, 'Workbooks are closed.')}>Close workbooks now</button></p>
    </section>
  );
}
