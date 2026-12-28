// Teaching from the slides. The slide stays in front of the teacher the whole
// time: questions, whiteboards, timers and answers open around it, and the
// class sees only what has been shown.
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, BarChart3, BookOpen, Check, Circle, Eraser, Eye, Highlighter, ListVideo, Lock, Maximize, Pause, Play, MessageCircleQuestion, Minus, MonitorUp, PenLine, Pencil, Power, Rocket, Snowflake, Square, StickyNote, Sun, Timer as TimerIcon, Trash2, Undo2, Users, X, EyeOff } from 'lucide-react';
import { lazyPart } from '../shared/updates';
import { useLearning } from '../learning/session';
import { lessonLive, message, type LiveBlock, type LiveState, type SlideSet, type Stroke, type View } from './api';
import { clicks, paraText, type Canvas } from './canvas/doc';
import { LazySlide, SlideView } from './canvas/SlideView';
import { InkPad, InkView, type InkTool } from './Ink';
import { EndDialog, isWork, JoinDialog, nextTo, NOTES, Remaining, spaced, StepMenu, Terms, TimerBar, ToolsMenu, usePause, type Act } from './LiveParts';
import { progressOf } from './marking';
import { clock, mins, timerNow, type Ask, type LessonDetails } from './model';
import { mainItems, Polls, PupilTable, PupilWork, QuestionCards, Summary, WorkbookGrid, type SaveMark } from './Results';
import { Review } from './Review';
import { Designs, StageParts } from './StageParts';
import { isDesign } from './design/DesignWall';
import { asksOn, questionsIn, toAsk } from './studio/activities';
import { Menu } from './studio/bits';
import { kindOf } from './studio/Navigator';
import { BlockContent, Clock, Note, Screen, ThemeControls, useNow, useOffset, useStage } from './ui';
import type { Lesson } from './useLesson';
import './studio/studio.css';
import './present.css';

const Whiteboard = lazyPart(() => import('../whiteboard/Host'));
type Pos = { n: number; step: number };
const INKS = ['#dc2626', '#1d4ed8', '#15803d', '#111827', '#f5b301'];
const PENS: [InkTool, string, typeof Pencil][] = [['pen', 'Pen', Pencil], ['mark', 'Highlighter', Highlighter], ['line', 'Line', Minus], ['arrow', 'Arrow', ArrowUpRight], ['box', 'Box', Square], ['ring', 'Ring', Circle], ['erase', 'Eraser', Eraser]];

/** What the next click will bring in, in words. Only the teacher sees it. */
export function comingNext(c: Canvas | undefined, step: number): string {
  if (!c) return '';
  const words = c.o.flatMap((o) => {
    if (o.k === 'shape') return (o.p ?? []).filter((p) => (o.st ?? 0) === step || p.st === step).map(paraText);
    if (o.k === 'table') return o.cells.flat().filter((x) => (o.st ?? 0) === step || x.st === step).flatMap((x) => x.p.map(paraText));
    return o.st === step ? [o.k === 'image' ? o.alt || 'A picture' : o.k === 'code' ? 'Code' : o.k === 'line' ? '' : 'A drawing'] : [];
  });
  return words.filter((w) => w.trim()).join(' · ');
}

export default function Present({ id, lesson, data, slides, act, save, project, busy, note, setNote }: {
  id: string; lesson: Lesson; data: LiveState; slides: SlideSet; act: Act; save: SaveMark; project: (v: View) => Promise<unknown>;
  busy: string; note?: { text: string; bad?: boolean }; setNote: (n?: { text: string; bad?: boolean }) => void;
}) {
  const { client } = useLearning();
  const { online, refresh, answers } = lesson;
  const { session, blocks, people } = data;
  const offset = useOffset(data.server_time);
  const [dialog, setDialog] = useState<'' | 'join' | 'end'>('');
  const [centre, setCentre] = useState<{ item?: string; person?: string; results?: true }>();
  const [tab, setTab] = useState<'notes' | 'responses' | 'pupils'>('notes');
  const [strip, setStrip] = useState(() => window.innerWidth > 900);
  const [side, setSide] = useState(() => window.innerWidth > 1100);
  const [asked, setAsked] = useState<Ask>();
  const [used, setUsed] = useState<string[]>([]); // questions already asked this lesson
  const [full, setFull] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  // -------------------------------------------------------- where the class is
  const total = useCallback((b?: LiveBlock) => (b ? (slides.canvas[b.id] ? clicks(slides.canvas[b.id]) : b.content.steps?.length ?? 0) : 0), [slides]);
  const server: Pos = { n: Math.max(0, blocks.findIndex((b) => b.id === session.current)), step: blocks.find((b) => b.id === session.current)?.steps ?? 0 };
  const [want, setWant] = useState<Pos>(); // shown at once, while the server catches up
  const [ahead, setAhead] = useState<Pos>(); // the teacher looks on; the class stays put
  const steps = useRef(new Map<string, number>());
  const sent = useRef(server);
  const goal = useRef<Pos>();
  const line = useRef({ busy: Promise.resolve(), waiting: 0 });
  if (!line.current.waiting) { sent.current = server; for (const b of blocks) steps.current.set(b.id, b.steps); }
  const cur = ahead ?? want ?? server;
  const block = blocks[cur.n];
  const canvas = slides.canvas[block.id];
  const most = total(block);
  const after = nextTo(blocks, cur.n, 1), before = nextTo(blocks, cur.n, -1);
  const next = blocks[after];
  const live = !ahead;

  function show(to: Pos) {
    steps.current.set(blocks[to.n].id, to.step);
    if (ahead) return setAhead(to);
    send(to);
  }
  function send(to: Pos) {
    setWant(to);
    goal.current = to;
    const q = line.current;
    q.waiting++;
    q.busy = q.busy.then(async () => {
      const g = goal.current!;
      const b = blocks[g.n];
      if (g.n !== sent.current.n) await lessonLive(client, 'go', { id, block: b.id });
      else if (session.view.item) await lessonLive(client, 'project', { id });
      if (g.n !== sent.current.n || g.step !== sent.current.step) await lessonLive(client, 'block', { id, op: 'step', block: b.id, to: g.step });
      sent.current = g;
      setNote(undefined);
    }).catch((e) => setNote({ text: message(e), bad: true })).then(async () => {
      if (q.waiting === 1) await refresh();
      q.waiting--;
      if (!q.waiting) setWant(undefined);
    });
  }
  const jump = (n: number, step?: number) => { if (blocks[n]) { setCentre(undefined); show({ n, step: step ?? steps.current.get(blocks[n].id) ?? 0 }); } };
  const board = live && session.board_open && !!session.board;
  const closeBoard = () => act('board', 'board', { op: 'close' });
  function forward() {
    if (board) return void closeBoard();
    if (centre) return setCentre(undefined);
    if (cur.step < most) show({ n: cur.n, step: cur.step + 1 });
    else if (next) jump(after);
  }
  function back() {
    if (board) return void closeBoard();
    if (centre) return setCentre(undefined);
    if (cur.step > 0) show({ n: cur.n, step: cur.step - 1 });
    else if (before >= 0) jump(before);
  }
  const keys = useRef<(key: string) => boolean>(() => false);
  keys.current = (key) => {
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(key)) forward();
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(key)) back();
    else if (key === 'f' || key === 'F') freeze();
    else if (key === 'b' || key === 'B' || key === '.') void project({ ...session.view, blank: !session.view.blank });
    else if (key === 'Escape' && tool) setTool(undefined);
    else return false;
    return true;
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || at.isContentEditable || document.querySelector('dialog[open]')) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) || at.closest('.st-pop, .pr-board, .ds-desk, [role=application]')) return;
      if ((e.key === ' ' || e.key === 'Enter') && at.closest('button, a, summary')) return;
      if (keys.current(e.key)) e.preventDefault();
    };
    window.addEventListener('keydown', key);
    // A clicker talks to whichever window was used last. That is often the board.
    const wire = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('lesson-' + id);
    if (wire) wire.onmessage = (e) => { if (typeof e.data === 'string') keys.current(e.data); };
    const screen = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', screen);
    return () => { window.removeEventListener('keydown', key); wire?.close(); document.removeEventListener('fullscreenchange', screen); };
  }, [id]);
  const { paused, hold, carryOn } = usePause(data, blocks[server.n], act, project);
  const freeze = () => { if (ahead) { setAhead(undefined); send(ahead); } else setAhead({ ...cur }); };

  // Moves on when the time is up, only where the teacher asked for it.
  const now = useNow(offset, !!block.settings.advance && block.timer.state === 'running');
  const up = live && !board && !!block.settings.advance && block.id === session.current && !!timerNow(block.timer, now)?.over;
  useEffect(() => {
    if (up && next) jump(after);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [up, block.id]);

  // ------------------------------------------------------------- annotations
  const [tool, setTool] = useState<InkTool>();
  const [colour, setColour] = useState(INKS[0]);
  const [ink, setInk] = useState<Record<string, Stroke[]>>({});
  const saving = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!slides.canvas[block.id] || ink[block.id]) return;
    let stop = false;
    lessonLive<Stroke[]>(client, 'ink', { id, block: block.id }).then((s) => !stop && setInk((all) => (all[block.id] ? all : { ...all, [block.id]: s })), () => undefined);
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, id, block.id]);
  const draw = (strokes: Stroke[]) => {
    const b = block.id;
    setInk((all) => ({ ...all, [b]: strokes }));
    window.clearTimeout(saving.current[b]);
    saving.current[b] = window.setTimeout(() => void lessonLive(client, 'ink', { id, block: b, strokes }).catch((e) => setNote({ text: message(e), bad: true })), 350);
  };
  const marks = ink[block.id] ?? [];

  // --------------------------------------------------------------- the class
  const items = mainItems(data.items, block.id);
  const held = block.held && items.length > 0;
  const support = lesson.support(block.id);
  const shared = { people, answers, support };
  useEffect(() => { setCentre(undefined); setTab((t) => (t === 'pupils' ? t : items.length && !held ? 'responses' : 'notes')); }, [block.id, held]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!board) setAsked(undefined); }, [board]);
  const asks = asksOn({ ...block, content: { ...block.content, canvas } });
  const found = asks.length || items.length || !canvas ? asks : questionsIn({ content: { canvas }, notes: block.notes }).map(toAsk);
  const ask = (a: Ask) => { setAsked(a); setUsed((u) => [...u, block.id + a.q]); if (document.fullscreenElement) void document.exitFullscreen(); return act('board', 'board', { text: a.q, model: a.a }); };
  const reveal = (a: Ask) => { void closeBoard(); if (a.st && a.st > cur.step) show({ n: cur.n, step: a.st }); };
  const isUsed = (a: Ask) => used.includes(block.id + a.q);
  const waiting = live && !board && asks.some((a) => !isUsed(a));
  const item = data.items.find((i) => i.id === centre?.item);
  const person = people.find((p) => p.id === centre?.person);
  const absent = data.absent.filter((name) => !people.some((p) => p.name === name));
  const sentCount = items.length ? people.filter((p) => progressOf(p.id, items, answers).state === 'finished').length : 0;
  const elsewhere = blocks.filter((b) => isWork(b) && b.id !== block.id && b.opened_at && !b.held);
  const spare = blocks.filter((b) => b.held && b.id !== block.id && isWork(b));
  const release = () => { if (block.answers_out || confirm('Show pupils the marks and answers for every question in this activity?')) void act('answers', 'block', { op: 'answers', block: block.id, on: !block.answers_out }, block.answers_out ? 'Answers hidden again.' : 'Pupils can see their marks and the answers.'); };
  const results = items.length === 0 ? null : (
    <section className="ls-results hw" aria-label="Responses">
      <Summary people={people} answers={answers} items={items} />
      {(centre?.results || !isWork(block)) && <Designs lesson={lesson} data={data} block={block} act={act} project={project} save={save} busy={busy} ended={false} />}
      {block.type === 'poll' ? <Polls items={items} people={people} answers={answers} showing={session.view.item} onShow={(i) => void project(i ? { item: i } : {})} />
        : items.every(isDesign) ? null : isWork(block) && centre?.results ? <WorkbookGrid {...shared} items={items} onOpen={(p) => setCentre({ person: p })} />
        : <QuestionCards {...shared} items={items} onOpen={(i) => setCentre({ item: i })} />}
      {block.type !== 'poll' && <button type="button" className="hw-btn" aria-pressed={block.answers_out} disabled={!!busy} onClick={release}>{block.answers_out ? <Eye size={16} /> : <EyeOff size={16} />} {block.answers_out ? 'Answers released' : 'Release all answers'}</button>}
    </section>
  );

  return (
    <Screen title={session.title} className="ls-live pr">
      <header className="ls-bar pr-bar">
        <Link className="icon-btn" to="/teacher/lessons" aria-label="Back to My lessons"><ArrowLeft size={18} /></Link>
        <div className="ls-title"><strong>{session.title}</strong><small>{[session.class ?? 'No class', `${people.length} joined`].join(' · ')}</small></div>
        <button type="button" className="ls-codebtn" onClick={() => setDialog('join')} aria-label={`Join code ${session.code}. Show joining instructions`}><small>Code</small> <b>{spaced(session.code)}</b></button>
        <span className="ls-space" />
        <Remaining data={data} block={block} offset={offset} />
        {!online && <span className="ls-dot off">Reconnecting…</span>}
        <span className="hw hw-chips"><button type="button" className="hw-btn primary" onClick={() => window.open('#/teacher/lessons/project/' + id, 'lesson-projector', 'popup,width=1280,height=760')}><MonitorUp size={16} /> Open board view</button></span>
        <button type="button" className="icon-btn" aria-pressed={strip} title={strip ? 'Hide the slide list' : 'Show the slide list'} aria-label={strip ? 'Hide the slide list' : 'Show the slide list'} onClick={() => setStrip(!strip)}><ListVideo size={18} /></button>
        <button type="button" className="icon-btn" aria-pressed={side} title={side ? 'Hide notes' : 'Show notes'} aria-label={side ? 'Hide notes and responses' : 'Show notes and responses'} onClick={() => setSide(!side)}><StickyNote size={18} /></button>
        <ThemeControls />
        <ToolsMenu />
        <span className="hw"><button type="button" className="hw-btn" disabled={!!busy || !live} onClick={() => void (session.view.blank ? carryOn() : hold())}>{session.view.blank ? <><Play size={16} /> Resume</> : <><Pause size={16} /> Pause</>}</button></span>
        <span className="hw"><button type="button" className="hw-btn danger" onClick={() => setDialog('end')}><Power size={16} /> End lesson</button></span>
      </header>
      <div className={'pr-body' + (strip && !board ? '' : ' nostrip') + (side ? '' : ' noside')}>
        {strip && !board && <Strip has={new Set(data.items.map((i) => i.block))} blocks={blocks} slides={slides} at={cur.n} seen={ahead ? (want ?? server).n : undefined} onGo={(n) => jump(n)} act={act} busy={ahead || want ? 'moving' : busy} current={session.current} />}
        <main className="pr-main">
          {note?.text && <div className="hw pr-note"><Note note={note} /><button type="button" className="icon-btn" aria-label="Close message" onClick={() => setNote(undefined)}><X size={15} /></button></div>}
          {ahead && <div className="pr-frozen hw" role="status"><Snowflake size={17} aria-hidden="true" /><span>Screens are frozen on <b>slide {(want ?? server).n + 1}</b>. Only you see this.</span>
            <button type="button" className="hw-btn primary" onClick={freeze}>Resume from here</button>{(ahead.n !== server.n || ahead.step !== server.step) && <button type="button" className="hw-btn" onClick={() => { steps.current.set(blocks[server.n].id, server.step); setAhead(undefined); }}>Back to slide {server.n + 1}</button>}</div>}
          {live && session.view.blank && <div className="pr-frozen hw" role="status"><Sun size={17} aria-hidden="true" /><span>{paused ? 'The lesson is paused. The timer has stopped and the board is blank.' : 'The board is blank.'}</span><button type="button" className="hw-btn primary" onClick={() => void carryOn()}>{paused ? 'Resume the lesson' : 'Show it again'}</button></div>}
          <div className="pr-stage" ref={stage}>
            {board ? (
              <section className="pr-board">
                <header className="ls-row hw"><h2>Class whiteboard</h2><Terms view={session.view} project={project} />
                  <span className="hw-chips">{asked?.st && asked.st > cur.step ? <button type="button" className="hw-btn" onClick={() => reveal(asked)}><Eye size={16} /> Show the answer on the slide</button> : null}<button type="button" className="hw-btn primary" onClick={() => void closeBoard()}><X size={16} /> Back to the slide</button></span></header>
                <Suspense fallback={<p role="status">Opening the whiteboard…</p>}><Whiteboard client={client} board={session.board!} /></Suspense>
              </section>
            ) : item ? <div className="pr-scroll"><Review lesson={lesson} data={data} item={item} onBack={() => setCentre(undefined)} onItem={(i) => setCentre({ item: i })} act={act} project={project} save={save} ended={false} busy={busy} /></div>
              : person ? (
                <div className="pr-scroll hw"><header className="ls-review-head"><button type="button" className="hw-btn" onClick={() => setCentre(undefined)}><ArrowLeft size={16} /> Back to the slide</button><h2>{person.name}</h2>
                  <button type="button" className="hw-btn danger" onClick={() => { if (confirm(`Remove ${person.name} from this lesson? They cannot join again.`)) void act('remove', 'remove', { user: person.id }).then(() => setCentre(undefined)); }}>Remove from lesson</button></header>
                  <PupilWork person={person} items={data.items.filter((i) => (items.length ? i.block === block.id : true))} answers={answers} support={support} save={save} corrections={isWork(block)} /></div>
              ) : centre?.results ? <div className="pr-scroll"><p className="hw"><button type="button" className="hw-btn" onClick={() => setCentre(undefined)}><ArrowLeft size={16} /> Back to the slide</button></p>{results}
                {items.length > 0 && <PupilTable people={people} answers={answers} items={items} onOpen={(p) => setCentre({ person: p })} absent={absent} />}</div>
              : canvas ? (<>
                <div className="pr-fit"><div className="pr-slide" style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }}>
                  <SlideView canvas={canvas} design={slides.design} steps={cur.step} number={cur.n + 1} label={block.title} links={!tool} />
                  {tool ? <InkPad strokes={marks} onChange={draw} tool={tool} colour={colour} w={canvas.w} h={canvas.h} /> : <InkView strokes={marks} w={canvas.w} h={canvas.h} />}
                </div></div>
                {(block.type === 'game' || block.type === 'homework') && <div className="hw pr-extra"><StageParts lesson={lesson} data={data} block={block} act={act} project={project} save={save} busy={busy} ended={false} onItem={(i) => setCentre({ item: i })} /></div>}
              </>) : <div className="pr-scroll"><section className="panel ls-board-main"><h1>{block.title}</h1><BlockContent big design={slides.design} block={{ ...block, content: { ...block.content, ...(block.content.steps ? { steps: block.content.steps.slice(0, cur.step) } : {}) }, show: 'all', model: null, demo: null }} /></section>
                <div className="hw"><StageParts lesson={lesson} data={data} block={block} act={act} project={project} save={save} busy={busy} ended={false} onItem={(i) => setCentre({ item: i })} /></div></div>}
            {tool && canvas && !board && !centre && (
              <div className="pr-pens hw" role="toolbar" aria-label="Drawing tools">
                {PENS.map(([t, name, Icon]) => <button key={t} type="button" className="icon-btn" title={name} aria-label={name} aria-pressed={tool === t} onClick={() => setTool(t)}><Icon size={18} /></button>)}
                <i />{INKS.map((c) => <button key={c} type="button" className="pr-ink" aria-label={`Colour ${c}`} aria-pressed={colour === c} style={{ background: c }} onClick={() => { setColour(c); if (tool === 'erase') setTool('pen'); }} />)}
                <i /><button type="button" className="icon-btn" title="Undo" aria-label="Undo" disabled={!marks.length} onClick={() => draw(marks.slice(0, -1))}><Undo2 size={18} /></button>
                <button type="button" className="icon-btn" title="Clear all drawing" aria-label="Clear all drawing" disabled={!marks.length} onClick={() => draw([])}><Trash2 size={18} /></button>
                <button type="button" className="hw-btn" onClick={() => setTool(undefined)}>Done</button>
              </div>
            )}
            <div className="pr-tools hw" role="toolbar" aria-label="Teaching controls">
              <Btn name="Previous" onClick={back} off={before < 0 && !cur.step && !board && !centre}><ArrowLeft size={20} /></Btn>
              <button type="button" className="pr-next" onClick={forward} disabled={!next && cur.step >= most && !board && !centre} title={next?.title}>
                {board || centre ? <>Back to the slide</> : cur.step < most ? <>Reveal <small>{cur.step} of {most}</small></> : next ? <>Next <small>{next.title}</small></> : <>Last slide</>}{!(board || centre) && <ArrowRight size={20} />}</button>
              <i />
              <Menu side="up" name="Timer" className={'pr-btn' + (block.timer.state === 'running' ? ' on' : '')} label={block.timer.state === 'idle' ? <><TimerIcon size={20} /><span>Timer</span></> : <><Clock timer={block.timer} offset={offset} /><StageName block={block} offset={offset} /></>}>
                {() => <TimerBar block={block} offset={offset} act={act} busy={busy} tasks={items.length > 0} />}</Menu>
              <Menu side="up" name="Ask question" disabled={!live || !!busy} className={'pr-btn' + (waiting ? ' on' : '')} label={<><MessageCircleQuestion size={20} /><span>Ask question</span></>}>
                {(close) => <AskList used={isUsed} asks={found} chosen={asks.length > 0} secret={full} onAsk={(a) => { close(); void ask(a); }} />}</Menu>
              <Btn name="Whiteboard" on={board} off={!live || !!busy} title="Blank whiteboards for a question you ask out loud" onClick={() => { if (board) return void closeBoard(); if (document.fullscreenElement) void document.exitFullscreen(); void act('board', 'board', { op: 'blank' }); }}><PenLine size={20} /></Btn>
              <Btn name="Annotate" on={!!tool} off={!canvas || board || !!centre} onClick={() => setTool(tool ? undefined : 'pen')}><Highlighter size={20} /></Btn>
              <Menu side="up" name="Reveal answer" className="pr-btn" disabled={!live || (!most && !items.length && !block.notes.model)} label={<><Eye size={20} /><span>Reveal answer</span></>}>
                {(close) => <div className="pr-list">
                  {most > 0 && <button type="button" disabled={cur.step >= most} onClick={() => { close(); setCentre(undefined); show({ n: cur.n, step: most }); }}><b>Show everything on this slide</b><small>{cur.step >= most ? 'It is all showing' : `${most - cur.step} still hidden`}</small></button>}
                  {most > 0 && cur.step > 0 && <button type="button" onClick={() => { close(); show({ n: cur.n, step: 0 }); }}><b>Hide them again</b><small>Back to how the slide started</small></button>}
                  {items.length > 0 && block.type !== 'poll' && <button type="button" onClick={() => { close(); release(); }}><b>{block.answers_out ? 'Hide pupils’ marks and answers' : 'Give pupils their marks and answers'}</b><small>On their own devices</small></button>}
                  {block.notes.model && <button type="button" onClick={() => { close(); void act('model', 'block', { op: 'model', block: block.id, on: !block.model_out }); }}><b>{block.model_out ? 'Hide the model answer' : 'Show the model answer'}</b><small>On the board and on devices</small></button>}
                </div>}</Menu>
              <Btn name="Responses" on={!!centre?.results} off={!items.length || board} badge={items.length && !held ? `${sentCount}/${people.length}` : undefined} title="See what the class has sent" onClick={() => setCentre(centre?.results ? undefined : { results: true })}><BarChart3 size={20} /></Btn>
              {(items.length > 0 || spare.length > 0) && (items.length > 0 && (held || !spare.length)
                ? <Btn name={held ? 'Launch activity' : 'Launched'} on={!held} hot={held} off={!live || !!busy} title={held ? `Send ${items.length} ${items.length === 1 ? 'task' : 'tasks'} to pupils` : 'Take the tasks back'} onClick={() => { if (held || confirm('Take these tasks off pupils’ screens? Their work is kept.')) void act('launch', 'block', { op: held ? 'launch' : 'hold', block: block.id }, held ? 'Pupils have the tasks now.' : ''); }}><Rocket size={20} /></Btn>
                : <Menu side="up" name="Launch activity" className="pr-btn" disabled={!live || !!busy} label={<><Rocket size={20} /><span>Launch activity</span></>}>{(close) => <div className="pr-list">{spare.map((b) => <button key={b.id} type="button" onClick={() => { close(); void act('launch', 'block', { op: 'launch', block: b.id }, `Pupils have ${b.title} in their workbooks.`); }}><b>{b.title}</b><small>Slide {blocks.indexOf(b) + 1} · {mainItems(data.items, b.id).length} tasks</small></button>)}</div>}</Menu>)}
              <Btn name={ahead ? 'Resume' : 'Freeze screens'} on={!!ahead} off={board} title="Keep the class on this slide while you look ahead (F)" onClick={freeze}><Snowflake size={20} /></Btn>
              <Btn name={full ? 'Exit full screen' : 'Full screen'} title="Teach from this screen" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen?.())}><Maximize size={20} /></Btn>
            </div>
          </div>
        </main>
        {side && (
          <aside className="pr-side hw" aria-label="Only you can see this">
            <div className="pr-tabs" role="group" aria-label="Panel">
              <button type="button" aria-pressed={tab === 'notes'} onClick={() => setTab('notes')}><StickyNote size={15} /> Notes</button>
              <button type="button" aria-pressed={tab === 'responses'} onClick={() => setTab('responses')}><BarChart3 size={15} /> Responses</button>
              <button type="button" aria-pressed={tab === 'pupils'} onClick={() => setTab('pupils')}><Users size={15} /> Pupils</button>
            </div>
            <div className="pr-panel">
              {tab === 'notes' && <Notes details={data.details} block={block} coming={cur.step < most ? comingNext(canvas, cur.step + 1) : ''} session={session} offset={offset} here={live && block.id === session.current} used={isUsed} asks={asks} onAsk={live && !busy ? (a) => void ask(a) : undefined} />}
              {tab === 'responses' && (held ? <p>{items.length} {items.length === 1 ? 'task is' : 'tasks are'} ready. Pupils get {items.length === 1 ? 'it' : 'them'} when you press <b>Launch activity</b>.</p> : results ?? <p className="ls-soft">This slide has nothing for pupils to send. Press <b>Ask question</b> to check the class on their whiteboards.</p>)}
              {tab === 'responses' && elsewhere.length > 0 && <section className="pr-books"><h3><BookOpen size={15} /> Workbooks still open</h3>{elsewhere.map((b) => { const list = mainItems(data.items, b.id); return <button key={b.id} type="button" className="hw-line" onClick={() => jump(blocks.indexOf(b))}>{b.title}<small>{people.filter((p) => progressOf(p.id, list, answers).state === 'finished').length} of {people.length} finished</small></button>; })}</section>}
              {tab === 'pupils' && <PupilList data={data} absent={absent} items={items} answers={answers} onOpen={(p) => setCentre({ person: p })} />}
            </div>
          </aside>
        )}
      </div>
      {dialog === 'join' && <JoinDialog session={session} act={act} setNote={setNote} onClose={() => setDialog('')} />}
      {dialog === 'end' && <EndDialog data={data} act={act} onClose={() => setDialog('')} />}
    </Screen>
  );
}

function Btn({ name, on, off, hot, badge, title, onClick, children }: { name: string; on?: boolean; off?: boolean; hot?: boolean; badge?: string; title?: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" className={'pr-btn' + (on ? ' on' : '') + (hot ? ' hot' : '')} aria-pressed={on} disabled={off} title={title ?? name} onClick={onClick}>{children}<span>{name}</span>{badge && <em>{badge}</em>}</button>;
}
function StageName({ block, offset }: { block: LiveBlock; offset: { current: number } }) {
  const s = useStage(block.timer, offset);
  return <span>{s ? s.stage.title : block.timer.state === 'paused' ? 'Paused' : 'Timer'}</span>;
}
function AskList({ used, asks, chosen, secret, onAsk }: { used: (a: Ask) => boolean; asks: Ask[]; chosen: boolean; secret: boolean; onAsk: (a: Ask) => void }) {
  const [text, setText] = useState('');
  return (
    <div className="pr-ask">
      {asks.length > 0 && <p>{chosen ? 'Your questions for this slide' : 'Questions found on this slide'}</p>}
      {asks.map((a, i) => <button key={i} type="button" onClick={() => onAsk(a)}><b>{used(a) && <Check size={14} aria-label="Asked" />} {a.q}</b>{a.a && !secret && <small>Expected: {a.a}</small>}</button>)}
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) onAsk({ q: text.trim(), a: '' }); }}><label>Type a question<textarea rows={2} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} /></label><button className="hw-btn primary" disabled={!text.trim()}><PenLine size={15} /> Ask on whiteboards</button></form>
    </div>
  );
}
function Strip({ has, blocks, slides, at, seen, onGo, act, busy, current }: { act: Act; busy: string; current: string | null; has: Set<string>; blocks: LiveBlock[]; slides: SlideSet; at: number; seen?: number; onGo: (n: number) => void }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }); }, [at]);
  return (
    <nav className="pr-strip" aria-label="Slides"><ol ref={list}>
      {blocks.map((b, n) => {
        const kind = kindOf({ ...b, tasks: has.has(b.id) ? [undefined as never] : [] }, []);
        return (
          <li key={b.id} className={b.settings.skipped ? 'skipped' : undefined}>{b.settings.section && <h3>{b.settings.section}</h3>}
            <button type="button" aria-current={n === at ? 'step' : undefined} aria-label={`Slide ${n + 1}: ${b.title}`} onClick={() => onGo(n)}>
              <span className="pr-n">{n + 1}{b.done_at && <Check size={12} aria-label="Taught" />}</span>
              <span className="pr-thumb">{slides.canvas[b.id] ? <LazySlide canvas={slides.canvas[b.id]} design={slides.design} number={n + 1} /> : <em>{b.title}</em>}{seen === n && <b className="pr-seen">Class is here</b>}</span>
              <small>{kind && <><kind.Icon size={12} aria-label={kind.name} /> </>}{b.settings.skipped ? 'Skipped' : b.minutes > 0 ? mins(b.minutes) : ''}{b.done_at && b.spent > 20 ? ` · took ${mins(Math.round(b.spent / 60))}` : ''}</small></button>
            <StepMenu blocks={blocks} at={n} current={current} act={act} busy={busy} /></li>
        );
      })}
    </ol></nav>
  );
}
function Notes({ details, block, coming, session, offset, here, asks, onAsk, used }: { details?: LessonDetails | null; used: (a: Ask) => boolean; block: LiveBlock; coming: string; session: LiveState['session']; offset: { current: number }; here: boolean; asks: Ask[]; onAsk?: (a: Ask) => void }) {
  const now = useNow(offset);
  const spent = block.spent + (here ? Math.max(0, now - Date.parse(session.here_since ?? session.started_at)) / 1000 : 0);
  const own = NOTES.filter(([k]) => block.notes[k]);
  return (
    <>
      <p className="pr-time"><b className={block.minutes > 0 && spent > block.minutes * 60 + 30 ? 'late' : ''}>{clock(spent)}</b> on this slide{block.minutes > 0 && <> · planned {mins(block.minutes)}</>}</p>
      {coming && <section className="pr-coming"><h3>Next click shows</h3><p>{coming}</p></section>}
      {asks.length > 0 && <section><h3>Ask on whiteboards</h3>{asks.map((a, i) => <button key={i} type="button" className="pr-askbtn" disabled={!onAsk} onClick={() => onAsk?.(a)}><b>{used(a) && <Check size={14} aria-label="Asked" />} {a.q}</b>{a.a && <small>Expected: {a.a}</small>}</button>)}</section>}
      {own.map(([k, name]) => <section key={k}><h3>{name}</h3><p>{String(block.notes[k])}</p></section>)}
      {block.notes.model && <section><h3>Model answer</h3><p>{block.notes.model}</p></section>}
      {!!details?.objectives?.length && <section><h3>Lesson objectives</h3><ul className="pr-aims">{details.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul></section>}
      {!!details?.criteria?.length && <section><h3>Success criteria</h3><ul className="pr-aims">{details.criteria.map((o, i) => <li key={i}>{o}</li>)}</ul></section>}
      {!!details?.key_questions?.length && <section><h3>Key questions</h3><ul className="pr-aims">{details.key_questions.map((o, i) => <li key={i}>{o}</li>)}</ul></section>}
      {!own.length && !block.notes.model && !asks.length && <p className="ls-soft">No notes for this slide.</p>}
      <p className="ls-soft pr-lock"><Lock size={13} aria-hidden="true" /> Only you can see this</p>
    </>
  );
}
function PupilList({ data, absent, items, answers, onOpen }: { data: LiveState; absent: string[]; items: LiveState['items']; answers: Lesson['answers']; onOpen: (id: string) => void }) {
  if (!data.people.length && !absent.length) return <p className="ls-soft">Nobody has joined yet.</p>;
  return (
    <>
      <ul className="pr-people">{data.people.map((p) => { const r = items.length ? progressOf(p.id, items, answers) : undefined; return <li key={p.id}><button type="button" onClick={() => onOpen(p.id)}><i className={'ls-online' + (p.online ? ' on' : '')} title={p.online ? 'Connected' : 'Away'} /> {p.name}{r && <small>{r.state === 'finished' ? 'Finished' : r.state === 'working' ? 'Working' : 'Not started'}</small>}</button></li>; })}</ul>
      {absent.length > 0 && <><h3>Not here yet</h3><p className="ls-soft">{absent.join(', ')}</p></>}
    </>
  );
}
