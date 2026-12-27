// The slides on the left: order, sections, timings and what kind of slide
// each one is.
import { useState, type DragEvent } from 'react';
import { BookOpen, ChevronDown, ChevronRight, ClipboardCheck, EyeOff, Hand, Home, Layers, ListChecks, MessagesSquare, MoreVertical, PenLine, Presentation, Timer, Vote, Wrench, type LucideIcon } from 'lucide-react';
import type { Design } from '../canvas/doc';
import { LazySlide } from '../canvas/SlideView';
import type { BlockType } from '../api';
import { mins, totalMinutes, type Block } from '../model';
import { activityOf, isPlain } from './activities';
import { Menu } from './bits';

const ICONS: Record<string, LucideIcon> = { do_now: ListChecks, whiteboard: PenLine, diagnostic: ClipboardCheck, think_pair_share: MessagesSquare, discussion: MessagesSquare, poll: Vote, quiz: ListChecks, workbook: BookOpen, independent: Timer, simulation: Wrench, exam: ClipboardCheck, flashcards: Layers, exit: Hand, homework: Home };
/** What pupils do here. Slides that are only shown have none. */
export function kindOf(b: Block, types: BlockType[]): { Icon: LucideIcon; name: string } | undefined {
  if (isPlain(b)) return b.notes.asks?.length ? { Icon: PenLine, name: 'Whiteboard questions' } : undefined;
  const a = activityOf(b.type);
  return { Icon: (a && ICONS[a.id]) ?? Presentation, name: types.find((t) => t.type === b.type)?.label ?? a?.name ?? 'Activity' };
}

export type Move = { duplicate: (i: number) => void; remove: (i: number) => void; hide: (i: number) => void; after: (i: number) => void; keep: (i: number) => void; section: (i: number) => void };
export function Navigator({ list, types, design, at, onPick, onMove, act, minutes, onLength, assess }: { list: Block[]; types: BlockType[]; design: Design; at?: string; onPick: (id: string) => void; onMove: (from: number, to: number) => void; act: Move; minutes: number; onLength: () => void; /** An assessment has no lesson to fill. */ assess?: boolean }) {
  const [from, setFrom] = useState<number>();
  const [over, setOver] = useState<number>();
  const [shut, setShut] = useState<string[]>([]);
  const [said, setSaid] = useState('');
  const place = (e: DragEvent, i: number) => { if (from === undefined) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setOver(e.clientY > r.top + r.height / 2 ? i + 1 : i); };
  const drop = (e: DragEvent) => { e.preventDefault(); if (from !== undefined && over !== undefined) onMove(from, over > from ? over - 1 : over); setFrom(undefined); setOver(undefined); };
  const total = totalMinutes(list), spare = Math.round((minutes - total) * 10) / 10;
  let head = '';
  let shown = 0;
  return (
    <nav className="st-nav hw" aria-label="Slides">
      <ol onDrop={drop} onDragOver={(e) => from !== undefined && e.preventDefault()}>
        {list.map((b, i) => {
          const starts = b.settings.section;
          if (starts) head = b.id;
          const closed = shut.includes(head);
          const kind = kindOf(b, types);
          if (!b.settings.hidden) shown += 1;
          const last = (() => { let n = i; while (list[n + 1] && !list[n + 1].settings.section) n += 1; return n; })();
          return (
            <li key={b.id} className={[b.id === at ? 'on' : '', b.settings.hidden ? 'hid' : '', from === i ? 'moving' : '', over === i ? 'before' : '', over === i + 1 && i === list.length - 1 ? 'after' : ''].join(' ')} draggable={!closed}
              onDragStart={(e) => { setFrom(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.title); }} onDragOver={(e) => place(e, i)} onDragEnd={() => { setFrom(undefined); setOver(undefined); }}>
              {starts && <button type="button" className="st-section" aria-expanded={!closed} onClick={() => setShut(closed ? shut.filter((x) => x !== b.id) : [...shut, b.id])}>{closed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}<b>{starts}</b><small>{mins(totalMinutes(list.slice(i, last + 1)))}</small></button>}
              {!closed && <div className="st-thumb">
                <span className="st-no">{b.settings.hidden ? <EyeOff size={13} aria-label="Hidden" /> : shown}</span>
                <button type="button" aria-current={b.id === at ? 'true' : undefined} aria-label={`Slide ${i + 1}: ${b.title || 'Untitled'}${kind ? `, ${kind.name}` : ''}, ${mins(b.minutes)}`} onClick={() => onPick(b.id)}
                  onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (!d || !list[i + d]) return; e.preventDefault(); if (e.altKey) { onMove(i, i + d); setSaid(`${b.title} is now number ${i + d + 1} of ${list.length}.`); } else { onPick(list[i + d].id); (e.currentTarget.closest('ol')?.querySelectorAll<HTMLElement>('.st-thumb > button')[i + d])?.focus(); } }}>
                  {b.content.canvas ? <LazySlide canvas={b.content.canvas} design={design} number={shown} hints /> : <span className="st-plain"><b>{b.title || kind?.name}</b></span>}</button>
                <Menu name={`Options for slide ${i + 1}`} className="st-more" label={<MoreVertical size={16} />}>{(close) => <>{([['Add a slide after', () => act.after(i)], ['Duplicate', () => act.duplicate(i)], [b.settings.hidden ? 'Show again' : 'Hide from the lesson', () => act.hide(i)], ['Move up', () => onMove(i, i - 1)], ['Move down', () => onMove(i, i + 1)], [starts ? 'Rename section' : 'Start a section here', () => act.section(i)], ['Save as a slide template', () => act.keep(i)], ['Delete', () => act.remove(i)]] as [string, () => void][]).map(([name, go]) => <button key={name} type="button" className="st-item" disabled={(name === 'Move up' && !i) || (name === 'Move down' && i === list.length - 1)} onClick={() => { close(); go(); }}>{name}</button>)}</>}</Menu>
              </div>}
              {!closed && <small className="st-info">{kind && <span title={kind.name}><kind.Icon size={12} aria-hidden="true" /> {kind.name}</span>}<span>{b.minutes ? mins(b.minutes) : 'No timer'}</span></small>}
            </li>
          );
        })}
      </ol>
      <p className="sr-only" role="status">{said}</p>
      {assess ? <p className="st-total"><span><b>{mins(total)}</b> in total</span></p> : <button type="button" className={'st-total' + (spare < 0 ? ' over' : '')} onClick={onLength} title="Change the lesson length"><span><b>{mins(total)}</b> of {minutes} planned</span><i aria-hidden="true"><b style={{ width: `${Math.min(100, (total / minutes) * 100)}%` }} /></i><small>{spare < 0 ? `${mins(-spare)} over` : spare ? `${mins(spare)} left to plan` : 'Exactly right'}</small></button>}
    </nav>
  );
}
