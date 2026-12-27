// The board view: #/teacher/lessons/project/ID, on the classroom screen. The
// server sends only what the class may see, so there is nothing private here
// to hide: no notes, no names, no answers that have not been revealed.
import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Maximize, PenLine } from 'lucide-react';
import { useLearning } from '../learning/session';
import { DisplayView } from '../whiteboard/Display';
import { useLiveState, wb, type Projection as BoardProjection } from '../whiteboard/api';
import { QrCode } from '../whiteboard/common';
import { ClockTimer } from '../whiteboard/Timer';
import '../whiteboard/whiteboard.css';
import { lessonLive, type Projection } from './api';
import type { Canvas } from './canvas/doc';
import { SlideView } from './canvas/SlideView';
import { InkView } from './Ink';
import { WorkPicture } from './design/DesignWall';
import { answerText } from './marking';
import { duration } from './model';
import { TaskView } from './TaskView';
import { BlockContent, Clock, Marked, Screen, ThemeControls, useOffset, useStage } from './ui';
import './present.css';

const spaced = (code: string) => code.slice(0, 3) + ' ' + code.slice(3);
export default function LessonProjector() {
  const id = useLocation().pathname.split('/')[4] ?? '';
  const { client } = useLearning();
  const [topic, setTopic] = useState<string | null>(null);
  const load = useCallback(() => lessonLive<Projection>(client, 'projector', { id }), [client, id]);
  const { data, error } = useLiveState(client, load, { ms: 3000, topic });
  const offset = useOffset(data?.server_time);
  useEffect(() => { if (data?.topic) setTopic(data.topic); }, [data?.topic]);
  // Clicker keys pressed here reach the teacher's own screen.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const wire = new BroadcastChannel('lesson-' + id);
    const key = (e: KeyboardEvent) => {
      if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' '].includes(e.key) || (e.target as HTMLElement).closest('button, a, input')) return;
      e.preventDefault();
      wire.postMessage(e.key);
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); wire.close(); };
  }, [id]);
  if (!data) return <Screen title="Board view"><main className="ls-join"><p role="status">{error || 'Opening…'}</p></main></Screen>;
  const { block, item } = data;
  const url = `${window.location.origin}${window.location.pathname}#/lesson?code=${data.code}`;
  const canvas = data.status === 'active' && !data.blank && !item && !data.responses.length && !block.demo && block.show !== 'teacher' ? block.content.canvas : undefined;
  if (canvas && data.board) return <Asking data={data} board={data.board} canvas={canvas} offset={offset} url={url} />;
  if (canvas) return <SlideBoard data={data} canvas={canvas} offset={offset} url={url} />;
  return (
    <Screen title={data.title} className="ls-projector">
      <header className="ls-bar">
        <div className="ls-title"><strong>{data.title}</strong><small>{data.class}</small></div>
        {data.code && data.status === 'active' && <span className="ls-joinline">Join at <b>{window.location.host}{window.location.pathname}#/lesson</b> with code <b>{spaced(data.code)}</b></span>}
        <span className="ls-space" />
        <span className="ls-soft">{data.people} joined</span>
        <ThemeControls />
        <button type="button" className="icon-btn" aria-label="Full screen" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}><Maximize size={18} /></button>
      </header>
      <main>
        {data.status === 'ended' ? <section className="ls-centre"><h1>Well done. That is the end of the lesson.</h1></section>
          : data.blank ? null
          : data.board ? <BoardDisplay board={data.board} terms={data.terms} />
          : block.show === 'teacher' ? <section className="ls-centre"><h1>{data.title}</h1></section>
          : (
            <div className={'ls-board' + (item ? ' asking' : '')}>
              <section className="ls-board-main">
                {!item && <h1>{block.title}</h1>}
                <StageBanner data={data} offset={offset} />
                {item ? (
                  <>
                    <TaskView task={item} number={item.role === 'variant' ? undefined : data.items > 1 ? String(item.number) : undefined} response={undefined} locked shown={item.shown} explained={false} terms={data.terms} support={block.content && 'support' in block ? 'full' : 'none'} />
                    {item.choices && <Choices data={data} />}
                    {item.explained && <Reason body={item.body} terms={data.terms} />}
                    <p className="ls-soft ls-count">{item.submitted} of {data.people} answered</p>
                  </>
                ) : (
                  <>
                    <BlockContent block={block} design={data.design} big />
                    {data.items > 0 && <section className="ls-todo"><p><b>{data.items}</b> {data.items === 1 ? 'question' : block.type === 'workbook' ? 'tasks' : 'questions'} on your device</p><p>{data.finished} of {data.people} finished</p></section>}
                  </>
                )}
                {data.responses.length > 0 && (
                  <ul className={'ls-anon' + (data.responses[0].item.kind === 'design' ? ' ds-shown' : '')}>{data.responses.map((r) => <li key={r.label}><b>{r.label}</b>{r.item.kind === 'design' ? <WorkPicture item={r.item} response={r.response} title={r.label} /> : <p className={r.item.kind === 'sql' ? 'ls-code' : ''}><Marked text={answerText(r.item, r.response, 'full') || 'Blank'} terms={data.terms} /></p>}</li>)}</ul>
                )}
              </section>
              <aside>
                {!block.timer.hidden && <Clock timer={block.timer} offset={offset} size="huge" />}
                {data.code && data.people === 0 && <div className="ls-joinbox"><QrCode text={url} size={230} /><b>{spaced(data.code)}</b></div>}
              </aside>
            </div>
          )}
      </main>
    </Screen>
  );
}
/** A slide fills the screen. Joining, the clock and progress sit in one thin line under it. */
function SlideBoard({ data, canvas, offset, url, ask }: SlideBoardProps & { ask?: { question: string; done: number; of: number } }) {
  const { block } = data;
  const stage = useStage(block.timer, offset);
  const [quiet, setQuiet] = useState(false);
  const clock = !block.timer.hidden && block.timer.state !== 'idle';
  return (
    <Screen title={data.title} className="ls-projector pj">
      <div className="pj-fit"><div className="pr-slide pj-slide" style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }}>
        <SlideView canvas={canvas} design={data.design} number={data.step} label={block.title} />
        {data.ink && data.ink.length > 0 && <InkView strokes={data.ink} w={canvas.w} h={canvas.h} />}
        {block.model && <section className="ls-model pj-model"><h3>Model answer</h3><p>{block.model}</p></section>}
      </div></div>
      {data.people === 0 && data.code && !quiet && <div className="pj-join"><QrCode text={url} size={170} /><span>Join at <b>{window.location.host}</b><b className="pj-code">{spaced(data.code)}</b></span><button type="button" className="icon-btn" aria-label="Hide joining instructions" onClick={() => setQuiet(true)}>✕</button></div>}
      {ask && <section className="pj-ask" aria-live="polite"><PenLine size={30} aria-hidden="true" /><b><Marked text={ask.question} terms={data.terms} /></b><span>{ask.done} of {ask.of} boards in</span></section>}
      <footer className="pj-foot">
        {data.code && <span>Join: <b>{window.location.host}{window.location.pathname}#/lesson</b> <b className="pj-code">{spaced(data.code)}</b></span>}
        <span className="ls-space" />
        {data.items > 0 && !ask && <span className="pj-chip"><b>{data.items} {block.type === 'workbook' ? (data.items === 1 ? 'task' : 'tasks') : data.items === 1 ? 'question' : 'questions'}</b> on your device · {data.finished} of {data.people} finished</span>}
        {(block.content.cards?.length ?? 0) > 0 && <span className="pj-chip">{block.content.cards!.length} cards on your device</span>}
        {stage && clock && <b className="pj-stage">{stage.stage.title}</b>}
        {clock && <Clock timer={block.timer} offset={offset} />}
        <ThemeControls />
        <button type="button" className="icon-btn" aria-label="Full screen" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}><Maximize size={18} /></button>
      </footer>
    </Screen>
  );
}
function StageBanner({ data, offset }: { data: Projection; offset: { current: number } }) {
  const stage = useStage(data.block.timer, offset);
  if (!stage || data.item) return null;
  return (
    <section className="ls-stage big" aria-live="polite">
      <ol>{data.block.timer.stages.map((s, i) => <li key={i} aria-current={i === stage.index ? 'step' : undefined}>{s.title}<small>{duration(Number(s.seconds))}</small></li>)}</ol>
      <h2>{stage.stage.title}</h2><p>{stage.stage.text}</p>
    </section>
  );
}
function Choices({ data }: { data: Projection }) {
  const item = data.item!;
  const options: string[] = item.body.content?.options ?? [];
  const max = Math.max(1, ...Object.values(item.choices ?? {}));
  return (
    <ul className="ls-choices" aria-label="How the class answered">
      {options.map((o, i) => { const n = Number(item.choices?.[i] ?? 0); return <li key={i} className={item.body.answer?.answer === i ? 'right' : ''}><span>{o}</span><i style={{ width: `${(n / max) * 100}%` }} /><b>{n}</b></li>; })}
    </ul>
  );
}
function Reason({ body, terms }: { body: any; terms: string[] }) {
  const why = body.answer?.why || String(body.model ?? '').replace(/\[\[([^|\]]*)\|[^\]]*\]\]/g, '$1');
  return why ? <section className="ls-model"><h3>Explanation</h3><p><Marked text={why} terms={terms} /></p></section> : null;
}
function useBoard(board: string) {
  const { client } = useLearning();
  const load = useCallback(() => wb<BoardProjection>(client, 'projection', { id: board }), [client, board]);
  const [topic, setTopic] = useState<string | null>(null);
  const { data } = useLiveState(client, load, { ms: 2500, topic });
  useEffect(() => { if (data?.teacher_topic) setTopic(data.teacher_topic); }, [data?.teacher_topic]);
  return data;
}
type SlideBoardProps = { data: Projection; canvas: Canvas; offset: { current: number }; url: string };
/** The class often needs the slide to answer, so it stays up with the question under it until there are boards or an answer to show. */
function Asking(p: SlideBoardProps & { board: string }) {
  const board = useBoard(p.board);
  const r = board?.round;
  if (board && (board.responses.length > 0 || r?.answer)) return <Screen title={p.data.title} className="ls-projector"><main><BoardShown board={board} terms={p.data.terms} /></main></Screen>;
  return <SlideBoard {...p} ask={r ? { question: r.question || 'Write your answer on your whiteboard.', done: r.submitted, of: r.participants } : undefined} />;
}
function BoardDisplay({ board, terms }: { board: string; terms: string[] }) {
  const data = useBoard(board);
  return data ? <BoardShown board={data} terms={terms} /> : null;
}
function BoardShown({ board, terms }: { board: BoardProjection; terms: string[] }) {
  return (
    <div className="wb-app wb-projector embedded">
      {board.round?.timer && <ClockTimer timer={board.round.timer} big />}
      <DisplayView data={board} mark={(t) => <Marked text={t} terms={terms} />} />
    </div>
  );
}
