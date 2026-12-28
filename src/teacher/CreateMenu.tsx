// + Create: every new thing a teacher can make, on every page of the workspace.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookCopy, BookOpenCheck, ClipboardCheck, ClipboardList, Coffee, FileStack, Flag, Gamepad2, GraduationCap, House, Layers, ListChecks, MousePointerClick, PenLine, Plus, Presentation, Route, ScrollText, Users, type LucideIcon } from 'lucide-react';
import './create.css';

const GROUPS: [string, [string, LucideIcon, string][]][] = [
  ['Teaching', [
    ['Lesson', Presentation, '/teacher/lessons/new'], ['Lesson sequence', Route, '/teacher/lessons/sequence'], ['Scheme of work', BookCopy, '/teacher/planner?new'],
    ['Teaching resource', FileStack, '/teacher/activities/new?type=resource'], ['Class', Users, '/teacher/classes?new'],
  ]],
  ['Assessment', [
    ['Do Now', Coffee, '/teacher/assessments/new?type=do_now'], ['Classwork', ClipboardList, '/teacher/assessments/new?type=classwork'], ['Homework', House, '/teacher/assessments/new?type=homework'],
    ['Knowledge check', ListChecks, '/teacher/assessments/new?type=knowledge_check'], ['Quiz', BookOpenCheck, '/teacher/assessments/new?type=quiz'], ['Test', ClipboardCheck, '/teacher/assessments/new?type=test'],
    ['Mock examination', ScrollText, '/teacher/assessments/new?type=mock'], ['Plenary', Flag, '/teacher/assessments/new?type=plenary'],
  ]],
  ['Interactive', [
    ['Game', Gamepad2, '/teacher/games/new'], ['Whiteboard session', PenLine, '/teacher/whiteboard'], ['Flashcard set', Layers, '/teacher/activities/new?type=flashcards'],
    ['Interactive activity', MousePointerClick, '/teacher/activities/new'],
  ]],
];

export function CreateMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { key } = useLocation();
  useEffect(() => setOpen(false), [key]);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('nav a')?.focus();
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('focusin', away);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('focusin', away); };
  }, [open]);
  const keys = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); return; }
    const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const all = [...box.current!.querySelectorAll<HTMLElement>('nav a')];
    all[(all.indexOf(document.activeElement as HTMLElement) + d + all.length) % all.length]?.focus();
  };
  return (
    <div className="cm" ref={box} onKeyDown={keys}>
      <button type="button" ref={trigger} className="action primary" aria-expanded={open} aria-controls="create-menu" onClick={() => setOpen(!open)}><Plus size={18} aria-hidden="true" /> <span>Create</span></button>
      {open && (
        <nav id="create-menu" aria-label="Create">
          {GROUPS.map(([name, items]) => (
            <section key={name} aria-label={name}><h2>{name}</h2>
              <ul>{items.map(([label, Icon, to]) => <li key={label}><Link to={to} onClick={() => setOpen(false)}><Icon size={17} aria-hidden="true" /> {label}</Link></li>)}</ul></section>
          ))}
        </nav>
      )}
    </div>
  );
}
