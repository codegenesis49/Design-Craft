// Parts of the teacher's live screen used with slides and without them: the
// clock, joining, ending, private notes and finishing workbooks.
import { useState } from 'react';
import { Copy, Eye, EyeOff, Gamepad2, Lock, LockOpen, MoreHorizontal, Pause, Play, RotateCcw, SkipForward, Wrench } from 'lucide-react';
import { copyText, QrCode } from '../whiteboard/common';
import type { LiveBlock, LiveState, Revisit, SessionInfo, View } from './api';
import type { Design } from './canvas/doc';
import { labs } from '../platform/Catalog';
import { SetWork } from './SetWork';
import { Menu } from './studio/bits';
import { stageTotal, timerNow, totalMinutes, type Notes } from './model';
import { BlockContent, Clock, Dialog, useNow, useStage } from './ui';
import './studio/studio.css';
import './present.css';

const joinUrl = (code: string) => `${window.location.origin}${window.location.pathname}#/lesson?code=${code}`;
export const spaced = (code: string) => code.slice(0, 3) + ' ' + code.slice(3);
export const isWork = (b?: Pick<LiveBlock, 'type'>) => b?.type === 'workbook';
export const NOTES: [keyof Notes, string][] = [['teacher', 'What to say and do'], ['ask', 'Questions to ask'], ['expect', 'Expected answers'], ['misconceptions', 'Common misconceptions'], ['vocab', 'Key vocabulary'], ['next', 'If they get it, or if they do not'], ['adapt', 'Support and adaptation'], ['extend', 'Extension'], ['marking', 'Marking guidance']];

export function JoinDialog({ session, act, setNote, onClose }: { session: SessionInfo; act: Act; setNote: (n: { text: string }) => void; onClose: () => void }) {
  return (
    <Dialog title="How pupils join" onClose={onClose}>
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
  );
}
export const REVISIT: [Revisit, string][] = [['seen', 'The slides as you showed them'], ['all', 'The slides with every answer showing'], ['off', 'Only their own work']];
export function EndDialog({ data, act, onClose }: { data: LiveState; act: Act; onClose: () => void }) {
  const { session, blocks } = data;
  const [revisit, setRevisit] = useState<Revisit>(session.revisit ?? 'seen');
  const [setting, setSetting] = useState(false);
  const home = blocks.some((b) => b.type === 'homework' && data.items.some((i) => i.block === b.id));
  return (
    <Dialog title={session.kind === 'do_now' ? 'End this Do Now?' : 'End this lesson?'} onClose={onClose}>
      <p>Answers are kept and you can still mark them. {blocks.some((b) => isWork(b) && b.opened_at) && 'Pupils can finish their workbooks for another week.'}</p>
      {blocks.some((b) => b.slide) && <fieldset className="pr-choice"><legend>What can pupils look back at?</legend>{REVISIT.map(([v, name]) => <label key={v} className="ls-tick"><input type="radio" name="revisit" checked={revisit === v} onChange={() => setRevisit(v)} /> {name}</label>)}</fieldset>}
      {home && session.lesson_id && <p className="hw-notice">This lesson has homework that is not set yet. <button type="button" className="hw-btn" onClick={() => setSetting(true)}>Set the homework</button></p>}
      {setting && <SetWork lesson={session.lesson_id!} only={(b) => b.type === 'homework'} assess="homework" classId={session.class_id} title={`${session.title}: homework`} onClose={() => setSetting(false)} />}
      <p className="hw-chips"><button type="button" className="action primary" onClick={() => { onClose(); void act('end', 'end', { revisit }, 'Finished. Here are the results.'); }}>End now</button><button type="button" className="hw-btn" onClick={onClose}>Keep going</button></p>
    </Dialog>
  );
}

export function Remaining({ data, block, offset }: { data: LiveState; block: LiveBlock; offset: { current: number } }) {
  const now = useNow(offset);
  const left = data.session.minutes - (now - Date.parse(data.session.started_at)) / 60_000;
  const t = timerNow(block.timer, now);
  const need = (t ? Math.max(0, t.left) / 60 : 0) + totalMinutes(data.blocks.slice(data.blocks.indexOf(block) + 1).filter((b) => !b.settings.skipped));
  const behind = need - left;
  return (
    <span className={'ls-remaining' + (behind > 2 ? ' behind' : '')} title={`${Math.round(need)} min of activities still to do`}>
      <b>{Math.max(0, Math.ceil(left))} min</b> of lesson left{behind > 2 && <small>{Math.round(behind)} min over</small>}
    </span>
  );
}

/** The next activity in either direction that has not been skipped. */
export function nextTo(blocks: LiveBlock[], at: number, by: 1 | -1): number {
  for (let n = at + by; blocks[n]; n += by) if (!blocks[n].settings.skipped) return n;
  return -1;
}

/** Skip an activity or move it while the lesson is running. */
export function StepMenu({ blocks, at, current, act, busy }: { blocks: LiveBlock[]; at: number; current: string | null; act: Act; busy: string }) {
  const b = blocks[at];
  const move = (by: number) => {
    const order = blocks.map((x) => x.id);
    [order[at], order[at + by]] = [order[at + by], order[at]];
    void act('reorder', 'reorder', { order });
  };
  return (
    <Menu name={`Change ${b.title}`} className="icon-btn ls-stepmenu" float disabled={!!busy} label={<MoreHorizontal size={16} />}>
      {(close) => <div className="hw"><div className="pr-list">
        {b.settings.skipped
          ? <button type="button" onClick={() => { close(); void act('skip', 'block', { op: 'unskip', block: b.id }); }}><b>Put back in the lesson</b></button>
          : <button type="button" disabled={b.id === current} onClick={() => { close(); void act('skip', 'block', { op: 'skip', block: b.id }); }}><b>Skip this activity</b><small>{b.id === current ? 'The class is on it now' : 'You can put it back at any time'}</small></button>}
        <button type="button" disabled={!at} onClick={() => { close(); move(-1); }}><b>Move earlier</b></button>
        <button type="button" disabled={at === blocks.length - 1} onClick={() => { close(); move(1); }}><b>Move later</b></button>
      </div></div>}
    </Menu>
  );
}

/** Practical tools and saved games, opened beside the lesson. */
export function ToolsMenu() {
  return (
    <Menu name="Tools" side="left" className="icon-btn" title="Tools and games" label={<Wrench size={18} />}>
      {(close) => <div className="hw"><div className="pr-list">
        {Object.entries(labs).filter(([, l]) => l.url).map(([k, l]) => <a key={k} href={l.url!.startsWith('/') ? '#' + l.url : l.url} target="_blank" rel="noopener" onClick={close}><b><l.icon size={15} aria-hidden="true" /> {l.name}</b></a>)}
        <a href="#/teacher/games" target="_blank" rel="noopener" onClick={close}><b><Gamepad2 size={15} aria-hidden="true" /> Your games</b></a>
        <small>Each opens in a new tab. The lesson keeps running here.</small>
      </div></div>}
    </Menu>
  );
}

/** Pausing stops the clock and clears the board, so the class looks up. */
export function usePause(data: LiveState, block: LiveBlock, act: Act, project: (v: View) => Promise<unknown>) {
  const { view } = data.session;
  const blank = !!view.blank;
  const paused = blank && block.timer.state === 'paused';
  const hold = async () => {
    if (block.timer.state === 'running') await act('timer', 'timer', { op: 'pause', block: block.id });
    await project({ ...view, blank: true });
  };
  const carryOn = async () => {
    await project({ ...view, blank: undefined });
    if (paused) await act('timer', 'timer', { op: 'resume', block: block.id });
  };
  return { blank, paused, hold, carryOn };
}

export type Act = (name: string, action: string, payload?: object, done?: string) => Promise<any>;
export function TimerBar({ block, offset, act, busy, tasks }: { block: LiveBlock; offset: { current: number }; act: Act; busy: string; tasks: boolean }) {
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

export function TeacherBlock({ block, act, ended, busy, design }: { block: LiveBlock; act: Act; ended: boolean; busy: string; design?: Design }) {
  const steps = block.content.steps ?? [];
  const own = NOTES.filter(([k]) => block.notes[k]);
  const has = block.instructions || Object.keys(block.content).length > 0;
  // The diagram being modelled is on the desk below, so it is not shown twice.
  const seen = steps.length ? { ...block, content: { ...block.content, steps: steps.slice(0, block.steps) }, show: 'all' as const, model: null, demo: null } : { ...block, show: 'all' as const, model: null, demo: null };
  return (
    <div className={own.length || block.notes.model ? 'ls-two notes' : ''}>
      {has && (
        <section className="panel">
          <BlockContent block={seen} design={design} />
          {steps.length > 0 && !ended && <p className="ls-row"><span className="ls-soft">Step {block.steps} of {steps.length} shown</span>
            <span className="hw-chips"><button type="button" className="hw-btn" disabled={!block.steps || !!busy} onClick={() => void act('step', 'block', { op: 'step', block: block.id, to: block.steps - 1 })}>Hide last</button>
              <button type="button" className="hw-btn primary" disabled={block.steps >= steps.length || !!busy} onClick={() => void act('step', 'block', { op: 'step', block: block.id, to: block.steps + 1 })}>Show next step</button></span></p>}
          {steps.length > block.steps && <details className="ls-help"><summary>Steps still to come (only you can see these)</summary><ol>{steps.slice(block.steps).map((s, i) => <li key={i}>{s.text}{s.code && <pre className="ls-code">{s.code}</pre>}</li>)}</ol></details>}
        </section>
      )}
      {(own.length > 0 || block.notes.model) && (
        <aside className="panel ls-private">
          <p className="ls-soft"><Lock size={14} aria-hidden="true" /> Only you can see this</p>
          {own.map(([k, name]) => <div key={k}><h3>{name}</h3><p>{String(block.notes[k])}</p></div>)}
          {block.notes.model && <><h3>Model answer</h3><p>{block.notes.model}</p>
            {!ended && <button type="button" className="hw-btn" aria-pressed={block.model_out} disabled={!!busy} onClick={() => void act('model', 'block', { op: 'model', block: block.id, on: !block.model_out }, block.model_out ? 'Model answer hidden.' : 'Model answer shown to the class.')}><Eye size={16} /> {block.model_out ? 'Shown to the class' : 'Reveal to the class'}</button>}</>}
        </aside>
      )}
    </div>
  );
}

export function Terms({ view, project }: { view: View; project: (v: View) => Promise<unknown> }) {
  const [text, setText] = useState((view.terms ?? []).join(', '));
  return (
    <form className="ls-inline" onSubmit={(e) => { e.preventDefault(); void project({ ...view, terms: text.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12) }); }}>
      <label className="ls-inline">Highlight key words <input value={text} onChange={(e) => setText(e.target.value)} placeholder="RAM, virtual memory" /></label>
      <button className="hw-btn">Highlight</button>
    </form>
  );
}

export function WorkUntil({ data, act }: { data: LiveState; act: Act }) {
  const books = data.blocks.filter((b) => b.type === 'workbook' && b.opened_at);
  const until = data.session.work_until;
  const [date, setDate] = useState(until?.slice(0, 10) ?? '');
  const total = data.items.length;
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
