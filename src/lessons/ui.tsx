// Small shared pieces: the full-screen page, the clock everyone sees, private
// pictures, and the part of an activity that pupils and the projector share.
import { onBackdrop } from '../shared/backdrop';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Download, ExternalLink, Gamepad2, Moon, Pause, Play, Sun } from 'lucide-react';
import { ColourMenu, useWhitePages } from '../reading/colour';
import { useTheme } from '../examprep/ui/Shell';
import { useLearning } from '../learning/session';
import { fileUrl, type PublicBlock } from './api';
import { ART } from './art';
import { DemoView } from './design/DemoView';
import { textOf, type Canvas, type Design } from './canvas/doc';
import { SlideView } from './canvas/SlideView';
import { clock, duration, timerNow, type Timer } from './model';
import '../homework/homework.css';
import './lessons.css';

export function Screen({ children, className = '', title }: { children: ReactNode; className?: string; title?: string }) {
  const [theme] = useTheme();
  useWhitePages(location.hash.startsWith('#/teacher'));
  useEffect(() => {
    if (title) document.title = `${title} · ITCraft Lab`;
  }, [title]);
  return <div className={'platform ls-app ' + className} data-theme={theme}>{children}</div>;
}
export function ThemeControls() {
  const [theme, setTheme] = useTheme();
  const toggle = () => setTheme(theme === 'dark' ? 'light' : 'dark');
  return (
    <>
      <ColourMenu className="icon-btn" size={18} dark={theme === 'dark'} onPick={toggle} />
      <button type="button" className="icon-btn" onClick={toggle} aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'}>
        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      </button>
    </>
  );
}

// ------------------------------------------------------------------- clock
/** How far this device's clock is from the server's, in milliseconds. */
export function useOffset(serverTime?: string) {
  const offset = useRef(0);
  const last = useRef('');
  if (serverTime && serverTime !== last.current) {
    last.current = serverTime;
    offset.current = Date.parse(serverTime) - Date.now();
  }
  return offset;
}
export function useNow(offset: { current: number }, running = true) {
  const [now, setNow] = useState(() => Date.now() + offset.current);
  useEffect(() => {
    setNow(Date.now() + offset.current);
    if (!running) return;
    const t = window.setInterval(() => setNow(Date.now() + offset.current), 250);
    return () => window.clearInterval(t);
  }, [running, offset]);
  return now;
}
/** Counts down on every device from one end time, so nothing is sent each second. */
export function Clock({ timer, offset, size = 'small' }: { timer: Timer; offset: { current: number }; size?: 'small' | 'large' | 'huge' }) {
  const now = useNow(offset, timer.state === 'running');
  const t = timerNow(timer, now);
  if (!t) return null;
  const staged = timer.stages.length > 1;
  const left = staged ? Math.max(0, t.stageLeft) : Math.max(0, t.left);
  const whole = staged ? Number(t.stage.seconds) : t.total;
  const tone = t.over ? ' over' : left <= Math.min(30, whole / 5) && timer.state === 'running' ? ' soon' : '';
  return (
    <div className={`ls-clock ${size}${tone}`} role="timer" aria-label={t.over ? 'Time is up' : `${duration(left)} left${timer.state === 'paused' ? ', paused' : ''}`}>
      {timer.state === 'paused' ? <Pause size={16} aria-hidden="true" /> : timer.state === 'idle' ? <Play size={16} aria-hidden="true" /> : null}
      <span>{t.over ? (size === 'small' ? '0:00' : 'Time is up') : clock(left)}</span>
      {size !== 'small' && <i aria-hidden="true"><b style={{ width: `${whole ? Math.min(100, (left / whole) * 100) : 0}%` }} /></i>}
    </div>
  );
}
/** The stage of Think, Pair, Share that the clock has reached. */
export function useStage(timer: Timer | undefined, offset: { current: number }) {
  const now = useNow(offset, timer?.state === 'running');
  return timer && timer.stages.length > 1 ? timerNow(timer, now) : null;
}

// ------------------------------------------------------------------- files
export function useFile(path?: string) {
  const { client } = useLearning();
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stop = false;
    setUrl('');
    setFailed(false);
    if (path) fileUrl(client, path).then((u) => !stop && setUrl(u), () => !stop && setFailed(true));
    return () => { stop = true; };
  }, [client, path]);
  return { url, failed };
}
/** Pictures: `lesson:` ones are private, the rest are part of the site. */
export function Picture({ src, alt, className, width, height }: { src: string; alt: string; className?: string; width?: number; height?: number }) {
  const path = src.startsWith('lesson:') ? src.slice(7) : undefined;
  const { url, failed } = useFile(path);
  if (failed) return <p className="ls-missing">This picture could not be opened.</p>;
  if (path && !url) return <div className={'ls-loading ' + (className ?? '')} style={width ? { aspectRatio: `${width}/${height}` } : undefined} role="status">Loading…</div>;
  return <img className={className} src={path ? url : src} alt={alt} width={width} height={height} draggable={false} />;
}
export async function openFile(client: SupabaseClient | null, path: string, name?: string) {
  const url = await fileUrl(client, path);
  const a = document.createElement('a');
  a.href = url + (name ? `&download=${encodeURIComponent(name)}` : '');
  a.target = '_blank';
  a.rel = 'noopener';
  a.click();
}

// ----------------------------------------------------------- the activity
/** Words the teacher has chosen are marked wherever they appear. */
export function Marked({ text, terms = [] }: { text: string; terms?: string[] }) {
  const list = terms.map((t) => t.trim()).filter(Boolean);
  if (!list.length) return <>{text}</>;
  const safe = list.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
  const parts = text.split(new RegExp(`(${safe.join('|')})`, 'gi'));
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>;
}

/** Pupils test themselves, then turn the card over. */
function Flashcards({ cards }: { cards: { front: string; back: string }[] }) {
  const list = cards.filter((x) => x.front || x.back);
  const [at, setAt] = useState(0);
  const [turned, setTurned] = useState(false);
  const x = list[at];
  if (!x) return null;
  const go = (n: number) => { setAt((n + list.length) % list.length); setTurned(false); };
  return (
    <section className="ls-flash" aria-label="Flashcards">
      <button type="button" className={turned ? 'turned' : ''} onClick={() => setTurned(!turned)}><small>{turned ? 'Answer' : 'Think first, then turn it over'}</small><b aria-live="polite">{turned ? x.back : x.front}</b></button>
      <p className="ls-row"><button type="button" className="hw-btn" onClick={() => go(at - 1)}>Back</button><span className="ls-soft">Card {at + 1} of {list.length}</span><button type="button" className="hw-btn primary" onClick={() => go(at + 1)}>Next card</button></p>
    </section>
  );
}
/** A slide on a pupil's own screen: it can be made bigger, or read as plain words. */
function PupilSlide({ canvas, design, label }: { canvas: Canvas; design?: Design; label: string }) {
  const [look, setLook] = useState<'fit' | 'big' | 'words'>('fit');
  return (
    <figure className={'ls-slideview ' + look}>
      {look === 'words' ? <SlideWords canvas={canvas} /> : <div className="ls-slidebox"><SlideView canvas={canvas} design={design} label={label} /></div>}
      <figcaption className="no-print"><button type="button" className="hw-quiet" aria-pressed={look === 'big'} onClick={() => setLook(look === 'big' ? 'fit' : 'big')}>{look === 'big' ? 'Fit to screen' : 'Make bigger'}</button>
        <button type="button" className="hw-quiet" aria-pressed={look === 'words'} onClick={() => setLook(look === 'words' ? 'fit' : 'words')}>{look === 'words' ? 'Show the slide' : 'Read as text'}</button></figcaption>
    </figure>
  );
}
function SlideWords({ canvas }: { canvas: Canvas }) {
  const list = [...canvas.o].sort((a, b) => Math.round(a.y / 24) - Math.round(b.y / 24) || a.x - b.x);
  return (
    <div className="ls-text ls-words">
      {list.map((o) => o.k === 'table' ? <div key={o.id} className="hw-scroll ls-table"><table><tbody>{o.cells.map((r, i) => <tr key={i}>{r.map((c, n) => (c.off ? null : i ? <td key={n} colSpan={c.cs} rowSpan={c.rs}>{textOf(c.p)}</td> : <th key={n} colSpan={c.cs} rowSpan={c.rs}>{textOf(c.p)}</th>))}</tr>)}</tbody></table></div>
        : o.k === 'shape' && textOf(o.p).trim() ? <p key={o.id} className={o.role === 'title' ? 'ls-big' : ''}>{textOf(o.p)}</p> : o.k === 'code' ? <pre key={o.id} className="ls-code">{o.code}</pre> : o.k === 'math' ? <p key={o.id}>{o.m}</p> : o.k === 'image' && o.alt ? <p key={o.id} className="ls-soft">Picture: {o.alt}</p> : null)}
    </div>
  );
}

export function BlockContent({ block, big = false, design }: { block: PublicBlock; big?: boolean; design?: Design }) {
  const { client } = useLearning();
  const c = block.content;
  const Art = c.art ? ART[c.art] : undefined;
  return (
    <div className={'ls-content' + (big ? ' big' : '')}>
      {c.canvas && (big ? <SlideView canvas={c.canvas} design={design} label={block.title} /> : <PupilSlide canvas={c.canvas} design={design} label={block.title} />)}
      {(c.cards?.length ?? 0) > 0 && (big ? <p className="ls-instructions">{c.cards!.length} cards on your device. Test yourself.</p> : <Flashcards cards={c.cards!} />)}
      {block.instructions && <p className="ls-instructions">{block.instructions}</p>}
      {block.demo && block.demo.on !== false && <DemoView demo={block.demo} big={big} />}
      {c.slide && <Picture className="ls-slide" src={'lesson:' + c.slide.path} alt={`Slide ${c.slide.index + 1}`} width={c.slide.width} height={c.slide.height} />}
      {c.question && <p className="ls-question">{c.question}</p>}
      {c.text && <div className="ls-text">{c.text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>}
      {c.items && c.items.length > 0 && <ul className="ls-points">{c.items.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      {Art && <figure className="ls-art"><Art /></figure>}
      {c.image && <Picture className="ls-image" src={/^(https?:|\/|\.)/.test(c.image) ? c.image : 'lesson:' + c.image} alt={c.alt || block.title} />}
      {c.table && (
        <div className="hw-scroll ls-table">
          <table>
            {c.table.head.some(Boolean) && <thead><tr>{c.table.head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>}
            <tbody>{c.table.rows.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
      {c.code && <pre className="ls-code"><code>{c.code}</code></pre>}
      {(c.steps?.length ?? 0) > 0 && (
        <ol className="ls-steps">
          {c.steps!.map((s, i) => <li key={i}><span>{s.text}</span>{s.code && <pre className="ls-code"><code>{s.code}</code></pre>}</li>)}
        </ol>
      )}
      {c.step_count !== undefined && c.step_count > (c.steps?.length ?? 0) && <p className="ls-soft">Watch your teacher for the next step.</p>}
      {(c.criteria?.length ?? 0) > 0 && (
        <section className="ls-criteria"><h3>Success criteria</h3><ul>{c.criteria!.map((x, i) => <li key={i}>{x}</li>)}</ul></section>
      )}
      {(c.links?.length ?? 0) > 0 && (
        <p className="hw-chips">
          {c.links!.map((l, i) =>
            l.path ? (
              <button key={i} type="button" className="hw-btn" onClick={() => void openFile(client, l.path!, l.title)}><Download size={16} /> {l.title}</button>
            ) : /^(https?:\/\/|#\/)/i.test(l.url ?? '') && (
              <a key={i} className="hw-btn" href={l.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> {l.title}</a>
            ),
          )}
        </p>
      )}
      {c.game && (c.game.pin ? (
        <section className="ls-game"><h3>{c.game.title}</h3>{big ? <p>Go to <b>Join game</b> and type <b className="ls-bigcode">{c.game.pin.slice(0, 3)} {c.game.pin.slice(3)}</b></p>
          : <a className="action primary" href={'#/join-game?pin=' + c.game.pin} target="_blank" rel="noopener"><Gamepad2 size={17} /> Join the game</a>}</section>
      ) : <p className="ls-soft">Your teacher will open the game in a moment.</p>)}
      {block.model && <section className="ls-model"><h3>Model answer</h3><p>{block.model}</p></section>}
    </div>
  );
}

/** Runs one server action at a time and keeps its message. */
export function useAction() {
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<{ text: string; bad?: boolean }>();
  const run = useCallback(async <T,>(name: string, go: () => Promise<T>, done = ''): Promise<T | undefined> => {
    setBusy(name);
    try {
      const r = await go();
      setNote(done ? { text: done } : undefined);
      return r;
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : 'Something went wrong. Try again.', bad: true });
      return undefined;
    } finally {
      setBusy('');
    }
  }, []);
  return { busy, note, setNote, run };
}
export const Note = ({ note }: { note?: { text: string; bad?: boolean } }) =>
  note?.text ? <p className={note.bad ? 'hw-alert' : 'hw-notice'} role={note.bad ? 'alert' : 'status'}>{note.text}</p> : null;

export function Dialog({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean | 'full' }) {
  const box = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const d = box.current;
    if (d && !d.open) {
      if (d.showModal) d.showModal();
      else d.setAttribute('open', '');
    }
  }, []);
  return (
    <dialog ref={box} className={'ls-dialog hw' + (wide === 'full' ? ' wide full' : wide ? ' wide' : '')} aria-label={title} onCancel={(e) => { e.preventDefault(); close.current(); }}
      onMouseDown={(e) => { if (onBackdrop(e)) close.current(); }}>
      <div>
        <header><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>✕</button></header>
        {children}
      </div>
    </dialog>
  );
}
