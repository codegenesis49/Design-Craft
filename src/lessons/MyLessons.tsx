// Every lesson a teacher can use: their own, ready-made ones, templates, and
// the ones already taught.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArchiveRestore, Copy, FileUp, LayoutTemplate, Pencil, Plus, Trash2 } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessonLive, lessons, useLessons, useLoad, type LessonRow, type SessionRow } from './api';
import type { Block } from './model';
import { StartButton } from './StartButton';
import { SlidePicker } from './Uploads';
import { Note, useAction } from './ui';

type Tab = 'mine' | 'library' | 'template' | 'taught';
const TABS: [Tab, string][] = [['mine', 'My lessons'], ['library', 'Ready-made'], ['template', 'Templates'], ['taught', 'Taught']];
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default function MyLessons() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find(([k]) => k === params.get('tab'))?.[0] ?? 'mine') as Tab;
  const [find, setFind] = useState('');
  const [old, setOld] = useState(false);
  const [slides, setSlides] = useState(false);
  const { data, error, load } = useLessons<LessonRow[]>(client, 'list', { archived: old });
  const { busy, note, run } = useAction();
  useEffect(() => { document.title = 'My lessons · ITCraft Lab'; }, []);

  const create = async (title: string, list: Block[] = []) => {
    const row = await run('new', () => lessons<LessonRow>(client, 'save', { title, kind: 'lesson', minutes: 50, list }));
    if (row) navigate('/teacher/lessons/edit/' + row.id);
  };
  const copy = async (l: LessonRow, kind: 'lesson' | 'template', title?: string) => {
    const row = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: l.id, kind, title }), kind === 'template' ? 'Saved as a template.' : '');
    if (row && kind === 'lesson') navigate('/teacher/lessons/edit/' + row.id);
    else void load();
  };
  const act = (action: string, l: LessonRow, extra: object, done: string) => run(action, () => lessons(client, action, { id: l.id, ...extra }), done).then(load);
  const words = find.trim().toLowerCase();
  const rows = data?.filter((l) => (tab === 'library' ? l.library : !l.library && l.kind === (tab === 'template' ? 'template' : 'lesson'))
    && (!words || `${l.title} ${l.summary} ${l.year_group} ${l.specs.join(' ')}`.toLowerCase().includes(words)));

  return (
    <div className="hw">
      <header className="hw-head"><div><h1>My lessons</h1><p>Build a lesson once, then teach it to any class.</p></div>
        <span className="hw-chips"><button type="button" className="hw-btn" onClick={() => setSlides(true)}><FileUp size={16} /> From PowerPoint or PDF</button>
          <button type="button" className="action primary" disabled={!!busy} onClick={() => void create('Untitled lesson')}><Plus size={17} /> New lesson</button></span></header>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      <div className="hw-row ls-filter">
        <span className="hw-chips" role="group" aria-label="Which lessons">{TABS.map(([k, name]) => <button key={k} type="button" className="hw-btn" aria-pressed={tab === k} onClick={() => setParams(k === 'mine' ? {} : { tab: k })}>{name}</button>)}</span>
        {tab !== 'taught' && <label className="grow"><span className="sr-only">Find a lesson</span><input type="search" placeholder="Find a lesson" value={find} onChange={(e) => setFind(e.target.value)} /></label>}
      </div>
      {tab === 'taught' ? <Taught /> : !rows ? !error && <p role="status">Loading your lessons…</p> : (
        <>
          <ul className="ls-lessons">
            {rows.map((l) => (
              <li key={l.id} className="panel">
                <div><h2>{l.library ? l.title : <Link to={'/teacher/lessons/edit/' + l.id}>{l.title}</Link>}</h2>
                  <p className="ls-soft">{[l.year_group, `${l.minutes} min`, `${l.blocks} ${l.blocks === 1 ? 'activity' : 'activities'}`, l.specs.slice(0, 3).join(', '), l.library ? '' : `Changed ${day(l.updated_at)}`, l.taught && `Taught ${day(l.taught)}`].filter(Boolean).join(' · ')}</p>
                  {l.summary && <p>{l.summary}</p>}</div>
                <span className="hw-chips">
                  {old ? <><button type="button" className="hw-btn" disabled={!!busy} onClick={() => void act('archive', l, { on: false }, 'Lesson restored.')}><ArchiveRestore size={16} /> Restore</button>
                    <button type="button" className="hw-btn danger" disabled={!!busy} onClick={() => { if (confirm(`Delete “${l.title}” for good? Results from lessons already taught are kept.`)) void act('delete', l, {}, 'Lesson deleted.'); }}><Trash2 size={16} /> Delete</button></>
                    : <>
                      {tab !== 'template' && l.blocks > 0 && <StartButton lesson={l.id} />}
                      {l.library ? <><Link className="hw-btn" to={'/teacher/lessons/edit/' + l.id}>Look inside</Link><button type="button" className="hw-btn" disabled={!!busy} onClick={() => void copy(l, 'lesson', l.title)}><Pencil size={16} /> Use and edit</button></>
                        : tab === 'template' ? <><button type="button" className="hw-btn primary" disabled={!!busy} onClick={() => void copy(l, 'lesson', l.title.replace(/^Template: /, ''))}><Plus size={16} /> Use template</button><Link className="hw-btn" to={'/teacher/lessons/edit/' + l.id}><Pencil size={16} /> Edit</Link></>
                        : <><Link className="hw-btn" to={'/teacher/lessons/edit/' + l.id}><Pencil size={16} /> Edit</Link>
                          <button type="button" className="icon-btn" title="Duplicate" aria-label={`Duplicate ${l.title}`} disabled={!!busy} onClick={() => void copy(l, 'lesson')}><Copy size={17} /></button>
                          <button type="button" className="icon-btn" title="Save as a template" aria-label={`Save ${l.title} as a template`} disabled={!!busy} onClick={() => void copy(l, 'template', l.title)}><LayoutTemplate size={17} /></button></>}
                      {!l.library && <button type="button" className="icon-btn" title="Archive" aria-label={`Archive ${l.title}`} disabled={!!busy} onClick={() => void act('archive', l, { on: true }, 'Archived. Find it under Show archived.')}><Archive size={17} /></button>}
                    </>}
                </span>
              </li>
            ))}
          </ul>
          {!rows.length && <section className="panel ls-centre"><h2>{words ? 'No lesson matches' : old ? 'Nothing is archived' : tab === 'template' ? 'No templates yet' : tab === 'library' ? 'No ready-made lessons yet' : 'Make your first lesson'}</h2>
            <p>{words ? 'Try a shorter search.' : tab === 'template' ? 'Save any lesson as a template to reuse its structure.' : tab === 'mine' && !old ? 'Start from nothing, from your own slides, or from a ready-made lesson.' : ''}</p>
            {tab === 'mine' && !old && !words && <button type="button" className="hw-btn" onClick={() => setParams({ tab: 'library' })}>See ready-made lessons</button>}</section>}
          {tab !== 'library' && <button type="button" className="hw-quiet" onClick={() => setOld(!old)}>{old ? 'Back to current lessons' : 'Show archived'}</button>}
        </>
      )}
      {slides && <SlidePicker verb="Make a lesson" onClose={() => setSlides(false)} onAdd={(blocks, r) => { setSlides(false); void create(r.name.replace(/\.(pptx|pdf)$/i, '').slice(0, 120), blocks); }} />}
    </div>
  );
}

function Taught() {
  const { client } = useLearning();
  const { data, error, load } = useLoad<SessionRow[]>(() => lessonLive<SessionRow[]>(client, 'sessions'), 'sessions');
  const { busy, note, run } = useAction();
  if (!data) return error ? <Note note={{ text: error, bad: true }} /> : <p role="status">Loading…</p>;
  return (
    <>
      <Note note={note} />
      {!data.length ? <section className="panel ls-centre"><h2>Nothing taught yet</h2><p>Lessons and Do Nows appear here with their results.</p></section> : (
        <div className="panel hw-scroll ls-pupils"><table>
          <thead><tr><th scope="col">Lesson</th><th scope="col">Class</th><th scope="col">Date</th><th scope="col">Pupils</th><th scope="col">To mark</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{data.map((s) => (
            <tr key={s.id}><th scope="row"><Link to={'/teacher/lessons/live/' + s.id}>{s.title}</Link>{s.status === 'active' && <span className="hw-tag on">Live now</span>}</th><td>{s.class ?? 'No class'}</td><td>{day(s.started_at)}</td><td>{s.people}</td><td>{s.to_mark || ''}</td>
              <td>{s.status === 'ended' && <button type="button" className="icon-btn" aria-label={`Delete results of ${s.title}`} disabled={!!busy} onClick={() => { if (confirm(`Delete “${s.title}” and every pupil’s answers from it? This cannot be undone.`)) void run('delete', () => lessonLive(client, 'delete_session', { id: s.id }), 'Results deleted.').then(load); }}><Trash2 size={17} /></button>}</td></tr>
          ))}</tbody></table></div>
      )}
    </>
  );
}
