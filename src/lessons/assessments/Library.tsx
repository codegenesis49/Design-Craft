// Assessments that can be used again, whether or not they have been set.
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, CalendarClock, Copy, CopyPlus, Eye, FileText, FileType, LayoutTemplate, ListChecks, MoreHorizontal, Pencil, PencilLine, Plus, Printer, RotateCcw, Star, Trash2 } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { paperExport } from '../../paper/api';
import { lazyPart } from '../../shared/updates';
import { lessons, useLessons, type LessonRow } from '../api';
import { ASSESS, ASSESS_TYPES } from '../assess';
import { mins, type Assess } from '../model';
import { SetWork } from '../SetWork';
import { StartButton } from '../StartButton';
import { Menu } from '../studio/bits';
import { unitName, useBank } from '../Tasks';
import { Dialog, Note, useAction } from '../ui';
import { AddTo } from './AddTo';
import { count } from './QuestionBank';

const StartMarks = lazyPart(() => import('../../paper/ui/Marks').then((m) => ({ default: m.StartMarks })));
type View = 'all' | 'draft' | 'assigned' | 'template' | 'recent' | 'starred' | 'shared' | 'archived';
const VIEWS: [View, string][] = [['all', 'My assessments'], ['draft', 'Drafts'], ['assigned', 'Assigned'], ['template', 'Saved templates'], ['recent', 'Recently used'], ['starred', 'Favourites'], ['shared', 'Shared with me'], ['archived', 'Archived']];
const NONE: Record<View, [string, string]> = {
  all: ['Your library is empty', 'Create an assessment and save it here to use with any class, as often as you like.'], draft: ['No drafts', 'A paper you are still building stays here until you save, export or assign it.'], assigned: ['Nothing is assigned', 'Assessments appear here once a class has them.'],
  template: ['No templates yet', 'Open the menu on any assessment and choose Save as a template.'], recent: ['Nothing used recently', 'Assessments appear here after you assign or launch them.'],
  starred: ['No favourites yet', 'Press the star beside an assessment to keep it here.'], shared: ['Nothing has been shared with you', ''], archived: ['Nothing is archived', ''],
};
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const typeOf = (l: LessonRow): Assess => l.assess ?? 'do_now';

export function Library() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find(([k]) => k === params.get('view'))?.[0] ?? 'all';
  const { data, error, load } = useLessons<LessonRow[]>(client, 'list');
  const old = useLessons<LessonRow[]>(client, 'list', { archived: true });
  const [paper, setPaper] = useState<Record<string, { draft?: boolean; assigned?: number; marks?: number }>>({}), [making, setMaking] = useState('');
  useEffect(() => { paperExport<typeof paper>(client, 'library').then(setPaper, () => undefined); }, [client, data]);
  const { bank } = useBank();
  const { busy, note, setNote, run } = useAction();
  const [by, setBy] = useState({ type: '', unit: '', topic: '', find: '' });
  const [pop, setPop] = useState<{ kind: 'set' | 'lesson' | 'marks' | 'delete'; l: LessonRow }>();
  const codes = useMemo(() => new Set(bank?.specs.filter((s) => s.topic === by.topic).map((s) => s.code)), [bank, by.topic]);
  const all = (view === 'archived' ? old.data : data)?.filter((l) => l.kind === 'assessment' || l.kind === 'starter' || (l.kind === 'template' && !!l.assess));
  const shares = data?.some((l) => l.shared && l.kind === 'assessment');
  // Not finished yet: still being built, or it has no questions.
  const isDraft = (l: LessonRow) => l.kind !== 'template' && !l.shared && !l.library && (!((l.questions ?? l.blocks) > 0) || !!paper[l.id]?.draft);
  const shown = all?.filter((l) => {
    const made = l.kind !== 'template' && !l.shared && !l.library, full = !isDraft(l);
    return view === 'archived' || (view === 'all' ? made && full : view === 'draft' ? made && !full : view === 'assigned' ? made && !!paper[l.id]?.assigned : view === 'template' ? l.kind === 'template' && !l.shared : view === 'recent' ? made && !!l.taught : view === 'starred' ? !!l.starred : l.shared);
  }).filter((l) => (!by.type || typeOf(l) === by.type) && (!by.unit || l.unit === by.unit) && (!by.topic || l.details?.topics?.includes(by.topic) || l.specs.some((s) => codes.has(s))) && l.title.toLowerCase().includes(by.find.trim().toLowerCase()));
  const rows = view === 'recent' ? shown?.sort((a, b) => (b.taught ?? '').localeCompare(a.taught ?? '')) : shown;
  const again = () => Promise.all([load(), old.load()]);
  const act = (action: string, l: LessonRow, extra: object, done = '') => run(action, () => lessons(client, action, { id: l.id, ...extra }), done).then(again);
  const copy = async (l: LessonRow, to: 'assessment' | 'template') => {
    const r = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: l.id, kind: to, title: to === 'template' || l.kind === 'template' ? l.title : undefined }), to === 'template' ? 'Saved under Saved templates.' : '');
    if (r && to === 'assessment') navigate('/teacher/assessments/new?edit=' + r.id); else await again();
  };
  const file = (l: LessonRow, how: 'word' | 'pdf' | 'print', which: 'student' | 'scheme' = 'student') => run('file', async () => { const { exportNow } = await import('../../paper/saved'); try { await exportNow(client!, l.id, how, which, setMaking); } finally { setMaking(''); } });
  const pick = (k: keyof typeof by, name: string, list: [string, string][]) => <label>{name}<select value={by[k]} onChange={(e) => setBy({ ...by, [k]: e.target.value, ...(k === 'unit' ? { topic: '' } : {}) })}><option value="">All</option>{list.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  const filtered = Object.values(by).some(Boolean);
  return (
    <>
      <nav className="as-views" aria-label="Library">{VIEWS.filter(([k]) => k !== 'shared' || shares).map(([k, name]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setParams(k === 'all' ? {} : { view: k }, { replace: true })}>{name}</button>)}</nav>
      {making && <p className="hw-notice" role="status">{making}…</p>}
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      <div className="hw-row tw-filter"><label className="grow">Search<input type="search" value={by.find} onChange={(e) => setBy({ ...by, find: e.target.value })} /></label>{pick('type', 'Type', ASSESS_TYPES.map((k) => [k, ASSESS[k].name]))}{pick('unit', 'Specification', bank?.units.map((u) => [u.id, unitName(bank, u.id)]) ?? [])}
        {by.unit && pick('topic', 'Topic', bank?.topics.filter((t) => t.unit === by.unit).map((t) => [t.id, t.title]) ?? [])}</div>
      {!rows ? !error && <p role="status">Loading…</p> : rows.length ? <div className="hw-scroll as-scroll"><table className="as-table"><thead><tr><th scope="col">Assessment</th><th scope="col">Type</th><th scope="col">Content</th><th scope="col">Last used</th><th scope="col">Actions</th></tr></thead><tbody>{rows.map((l) => {
        const to = l.kind === 'starter' ? '/teacher/do-now?source=previous&from=' + l.id : '/teacher/assessments/new?edit=' + l.id, full = l.blocks > 0, own = !l.shared && !l.library;
        const item = (Icon: typeof Copy, text: string, go: () => void, close: () => void) => <button key={text} type="button" className="st-item" onClick={() => { close(); go(); }}><Icon size={16} /> {text}</button>;
        return (
          <tr key={l.id}><th scope="row"><span className="as-name"><button type="button" className="as-star" aria-pressed={!!l.starred} aria-label={l.starred ? `Remove ${l.title} from favourites` : `Add ${l.title} to favourites`} onClick={() => void act('tidy', l, { starred: !l.starred })}><Star size={16} /></button><Link to={to}>{l.title}</Link></span></th>
            <td>{ASSESS[typeOf(l)].name}</td><td>{[l.questions !== undefined && count(l.questions, 'task'), paper[l.id]?.marks ? count(paper[l.id].marks!, 'mark') : '', mins(l.planned || l.minutes)].filter(Boolean).join(', ')}<small> {l.specs.slice(0, 3).join(', ')}</small></td><td>{l.taught ? day(l.taught) : 'Not yet'}</td>
            <td><span className="as-acts">{view === 'archived' ? <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void act('archive', l, { on: false }, 'Restored.')}><RotateCcw size={15} /> Restore</button>
              : l.kind === 'template' || !own ? <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void copy(l, 'assessment')}>Use it</button> : full ? <button type="button" className="hw-btn" onClick={() => setPop({ kind: 'set', l })}><CalendarClock size={15} /> Assign</button> : <Link className="hw-btn" to={to}>Continue</Link>}
              {view !== 'archived' && <Menu name={`More for ${l.title}`} float className="icon-btn" side="right" label={<MoreHorizontal size={19} />}>{(close) => <>
                {own && item(Pencil, 'Edit', () => navigate(to), close)}{own && l.kind === 'assessment' && item(PencilLine, 'Open in the slide editor', () => navigate('/teacher/lessons/edit/' + l.id), close)}
                {l.kind !== 'template' && full && item(CopyPlus, 'Add to a lesson', () => setPop({ kind: 'lesson', l }), close)}{l.kind !== 'starter' && item(Copy, 'Duplicate', () => void copy(l, l.kind === 'template' ? 'template' : 'assessment'), close)}
                {l.kind === 'assessment' && item(LayoutTemplate, 'Save as a template', () => void copy(l, 'template'), close)}{full && l.kind !== 'template' && <>{item(Eye, 'Preview', () => navigate('/teacher/papers/' + l.id), close)}{item(FileType, 'Export Word', () => void file(l, 'word'), close)}{item(FileText, 'Export PDF', () => void file(l, 'pdf'), close)}{item(ListChecks, 'Export mark scheme', () => void file(l, 'word', 'scheme'), close)}{item(Printer, 'Print', () => void file(l, 'print'), close)}{own && item(PencilLine, 'Enter marks from paper', () => setPop({ kind: 'marks', l }), close)}</>}{own && item(Archive, 'Archive', () => void act('archive', l, { on: true }, 'Archived. Work already set is not affected.'), close)}{isDraft(l) && item(Trash2, 'Delete draft', () => setPop({ kind: 'delete', l }), close)}</>}</Menu>}
              {view === 'archived' && isDraft(l) && <button type="button" className="hw-btn danger" onClick={() => setPop({ kind: 'delete', l })}><Trash2 size={15} /> Delete draft</button>}
              {view !== 'archived' && l.kind !== 'template' && full && <StartButton lesson={l.id} label="Launch" />}</span></td></tr>
        );
      })}</tbody></table></div> : <section className="panel ls-centre"><h2>{filtered ? 'Nothing matches' : NONE[view][0]}</h2><p>{filtered ? 'Remove a filter.' : NONE[view][1]}</p>{!filtered && view === 'all' && <Link className="action primary" to="/teacher/assessments/new"><Plus size={17} /> Create assessment</Link>}</section>}
      {pop?.kind === 'set' && <SetWork lesson={pop.l.id} assess={typeOf(pop.l)} title={pop.l.title} onClose={() => { setPop(undefined); void load(); }} />}
      {pop?.kind === 'delete' && <DeleteDraft l={pop.l} used={paper[pop.l.id]?.assigned ?? 0} onClose={() => setPop(undefined)} onDone={() => { setPop(undefined); setNote({ text: `“${pop.l.title}” was deleted.` }); void again(); }} />}
      {pop?.kind === 'marks' && <Suspense fallback={null}><StartMarks what={{ lesson: pop.l.id }} title={pop.l.title} load={async () => (await (await import('../../paper/saved')).openSaved(client!, pop.l.id)).source} onClose={() => setPop(undefined)} /></Suspense>}
      {pop?.kind === 'lesson' && <AddTo kind="lesson" what={{ assessment: pop.l.id }} name={`“${pop.l.title}”`} about={{ unit: pop.l.unit, specs: pop.l.specs, details: pop.l.details }} onClose={() => setPop(undefined)} />}
    </>
  );
}

function DeleteDraft({ l, used, onClose, onDone }: { l: LessonRow; used: number; onClose: () => void; onDone: () => void }) {
  const { client } = useLearning();
  const { busy, note, run } = useAction();
  const n = l.questions ?? 0;
  // The server only deletes what has been archived.
  const remove = async () => { if (await run('delete', async () => { await lessons(client, 'archive', { id: l.id, on: true }); return lessons(client, 'delete', { id: l.id }); })) onDone(); };
  return (
    <Dialog title="Delete this draft?" onClose={onClose}>
      <Note note={note} />
      <p><b>{l.title}</b>{n > 0 && `, ${count(n, 'question')}`}</p>
      <p className="hw-alert"><b>The draft and its layout will be deleted.</b> This cannot be undone.</p>
      <ul><li>Questions from the question banks stay in the banks. Anything written only in this draft is lost.</li>{used > 0 && <li>Work already set from it, with its answers and marks, is kept.</li>}</ul>
      <p className="hw-chips"><button type="button" className="hw-btn danger" disabled={!!busy} onClick={() => void remove()}><Trash2 size={16} /> Delete draft</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
