// Something to use on its own or in many lessons: flashcards, a lab challenge,
// a file or a link. It opens in the same editor as a lesson.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Code2, FileUp, FlaskConical, Layers, Link2, PenTool, PenLine, Presentation, Video, type LucideIcon } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, type LessonRow } from '../lessons/api';
import type { Block } from '../lessons/model';
import { activity, FileStep, LinkStep } from '../lessons/studio/AddPanel';
import { SLIDES, blockFrom } from '../lessons/canvas/templates';
import { Dialog, Note, useAction } from '../lessons/ui';
import '../homework/homework.css';
import '../lessons/lessons.css';
import '../lessons/workspace.css';

type Kind = 'flashcards' | 'lab' | 'code' | 'design' | 'board' | 'file' | 'link' | 'video' | 'slide';
const KINDS: Record<Kind, { name: string; note: string; Icon: LucideIcon; title: string }> = {
  flashcards: { name: 'Flashcard set', note: 'Key terms pupils test themselves on', Icon: Layers, title: 'Flashcards' },
  lab: { name: 'Lab challenge', note: 'Circuits, computer systems and simulations', Icon: FlaskConical, title: 'Lab challenge' },
  code: { name: 'Coding or SQL task', note: 'Runs in the browser and checks itself', Icon: Code2, title: 'Coding task' },
  design: { name: 'Design task', note: 'A mind map, flowchart, wireframe or visualisation', Icon: PenTool, title: 'Design task' },
  board: { name: 'Whiteboard question', note: 'Every pupil answers on their own board', Icon: PenLine, title: 'Whiteboard question' },
  file: { name: 'File', note: 'A worksheet, document or picture', Icon: FileUp, title: '' },
  link: { name: 'Web page', note: 'Opens in a new tab', Icon: Link2, title: '' },
  video: { name: 'Video', note: 'A web address to a video', Icon: Video, title: '' },
  slide: { name: 'Slide', note: 'Your own explanation, with pictures', Icon: Presentation, title: 'Teaching slide' },
};
const SETS: [string, Kind[]][] = [['Interactive', ['flashcards', 'lab', 'code', 'design', 'board']], ['Teaching resource', ['slide', 'file', 'link', 'video']]];

export default function NewActivity() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const asked = params.get('type');
  const [kind, setKind] = useState<Kind | undefined>(asked === 'flashcards' ? 'flashcards' : undefined);
  const [title, setTitle] = useState('');
  const { busy, note, run } = useAction();
  useEffect(() => { document.title = 'New activity · ITCraft Lab'; }, []);
  useEffect(() => setKind(asked === 'flashcards' ? 'flashcards' : undefined), [asked]);
  const make = async (blocks: Block[], tasks = false) => {
    const name = title.trim() || blocks[0].title;
    const r = await run('make', () => lessons<LessonRow>(client, 'save', { title: name.slice(0, 120), kind: 'activity', minutes: Math.max(5, blocks[0].minutes), list: [{ ...blocks[0], title: name.slice(0, 120) }] }));
    if (r) navigate(`/teacher/lessons/edit/${r.id}${tasks ? '?open=tasks' : ''}`);
  };
  const go = () => {
    if (kind === 'flashcards') void make([activity('flashcards')]);
    else if (kind === 'lab' || kind === 'code') void make([activity('simulation', { title: KINDS[kind].title })], true);
    else if (kind === 'design') void make([activity('simulation', { title: 'Design task' })], true);
    else if (kind === 'board') void make([activity('whiteboard')]);
    else if (kind === 'slide') void make([blockFrom(SLIDES.find((s) => s.id === 'explain') ?? SLIDES[0])]);
  };
  const sets = asked === 'resource' ? [...SETS].reverse() : SETS;
  const at = kind && KINDS[kind];
  return (
    <div className="hw tw">
      <header className="hw-head"><div><h1>{asked === 'resource' ? 'New teaching resource' : 'New activity'}</h1><p>Use it on its own, or add it to any lesson. No lesson is needed.</p></div><Link className="hw-btn" to="/teacher/tools">My activities</Link></header>
      <Note note={note} />
      {sets.map(([name, list]) => <section key={name} className="panel"><h2>{name}</h2><ul className="tw-choices as-outcomes">{list.map((k) => { const { name: label, note: words, Icon } = KINDS[k]; return <li key={k}><button type="button" onClick={() => { setTitle(''); setKind(k); }}><Icon size={20} aria-hidden="true" /><span><b>{label}</b><small>{words}</small></span></button></li>; })}</ul></section>)}
      {at && <Dialog title={at.name} onClose={() => setKind(undefined)}>
        <Note note={note} />
        {kind === 'link' || kind === 'video' ? <LinkStep video={kind === 'video'} verb="Save" onAdd={(a) => void make(a.blocks)} />
          : kind === 'file' ? <FileStep onAdd={(a) => void make(a.blocks)} />
          : <form onSubmit={(e) => { e.preventDefault(); go(); }}><label>Name<input autoFocus value={title} maxLength={120} placeholder={at.title} onChange={(e) => setTitle(e.target.value)} /></label>
            <p className="ap-end"><button className="action primary" disabled={!!busy}>{busy ? 'Opening…' : 'Create and open'}</button></p></form>}
      </Dialog>}
    </div>
  );
}
