// Assessments that can be used again, whether or not they have been set.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, CalendarClock, Copy, CopyPlus, LayoutTemplate, MoreHorizontal, Pencil, PencilLine, Plus, Printer, RotateCcw, Star } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { lessons, useLessons, type LessonRow } from '../api';
import { ASSESS, ASSESS_TYPES } from '../assess';
import { mins, type Assess } from '../model';
import { SetWork } from '../SetWork';
import { StartButton } from '../StartButton';
import { Menu } from '../studio/bits';
import { unitName, useBank } from '../Tasks';
import { Note, useAction } from '../ui';
import { AddTo } from './AddTo';
import { count } from './QuestionBank';

type View = 'all' | 'draft' | 'template' | 'recent' | 'starred' | 'shared' | 'archived';
const VIEWS: [View, string][] = [['all', 'My assessments'], ['draft', 'Drafts'], ['template', 'Saved templates'], ['recent', 'Recently used'], ['starred', 'Favourites'], ['shared', 'Shared with me'], ['archived', 'Archived']];
const NONE: Record<View, [string, string]> = {
  all: ['Your library is empty', 'Create an assessment and save it here to use with any class, as often as you like.'], draft: ['No drafts', 'Assessments without any questions yet appear here.'],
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
  const { bank } = useBank();
  const { busy, note, run } = useAction();
  const [by, setBy] = useState({ type: '', unit: '', topic: '', find: '' });
  const [pop, setPop] = useState<{ kind: 'set' | 'lesson'; l: LessonRow }>();
  const codes = useMemo(() => new Set(bank?.specs.filter((s) => s.topic === by.topic).map((s) => s.code)), [bank, by.topic]);
  const all = (view === 'archived' ? old.data : data)?.filter((l) => l.kind === 'assessment' || l.kind === 'starter' || (l.kind === 'template' && !!l.assess));
  const shares = data?.some((l) => l.shared && l.kind === 'assessment');
  const shown = all?.filter((l) => {
    const made = l.kind !== 'template' && !l.shared && !l.library, full = (l.questions ?? l.blocks) > 0;
    return view === 'archived' || (view === 'all' ? made && full : view === 'draft' ? made && !full : view === 'template' ? l.kind === 'template' && !l.shared : view === 'recent' ? made && !!l.taught : view === 'starred' ? !!l.starred : l.shared);
  }).filter((l) => (!by.type || typeOf(l) === by.type) && (!by.unit || l.unit === by.unit) && (!by.topic || l.details?.topics?.includes(by.topic) || l.specs.some((s) => codes.has(s))) && l.title.toLowerCase().includes(by.find.trim().toLowerCase()));
  const rows = view === 'recent' ? shown?.sort((a, b) => (b.taught ?? '').localeCompare(a.taught ?? '')) : shown;
  const again = () => Promise.all([load(), old.load()]);
  const act = (action: string, l: LessonRow, extra: object, done = '') => run(action, () => lessons(client, action, { id: l.id, ...extra }), done).then(again);
  const copy = async (l: LessonRow, to: 'assessment' | 'template') => {
    const r = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: l.id, kind: to, title: to === 'template' || l.kind === 'template' ? l.title : undefined }), to === 'template' ? 'Saved under Saved templates.' : '');
    if (r && to === 'assessment') navigate('/teacher/assessments/new?edit=' + r.id); else await again();
  };
  const pick = (k: keyof typeof by, name: string, list: [string, string][]) => <label>{name}<select value={by[k]} onChange={(e) => setBy({ ...by, [k]: e.target.value, ...(k === 'unit' ? { topic: '' } : {}) })}><option value="">All</option>{list.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  const filtered = Object.values(by).some(Boolean);
  return (
    <>
      <nav className="as-views" aria-label="Library">{VIEWS.filter(([k]) => k !== 'shared' || shares).map(([k, name]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setParams(k === 'all' ? {} : { view: k }, { replace: true })}>{name}</button>)}</nav>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      <div className="hw-row tw-filter"><label className="grow">Search<input type="search" value={by.find} onChange={(e) => setBy({ ...by, find: e.target.value })} /></label>{pick('type', 'Type', ASSESS_TYPES.map((k) => [k, ASSESS[k].name]))}{pick('unit', 'Specification', bank?.units.map((u) => [u.id, unitName(bank, u.id)]) ?? [])}
        {by.unit && pick('topic', 'Topic', bank?.topics.filter((t) => t.unit === by.unit).map((t) => [t.id, t.title]) ?? [])}</div>
      {!rows ? !error && <p role="status">Loading…</p> : rows.length ? <div className="hw-scroll as-scroll"><table className="as-table"><thead><tr><th scope="col">Assessment</th><th scope="col">Type</th><th scope="col">Content</th><th scope="col">Last used</th><th scope="col">Actions</th></tr></thead><tbody>{rows.map((l) => {
        const to = l.kind === 'starter' ? '/teacher/do-now?source=previous&from=' + l.id : '/teacher/assessments/new?edit=' + l.id, full = l.blocks > 0, own = !l.shared && !l.library;
        const item = (Icon: typeof Copy, text: string, go: () => void, close: () => void) => <button key={text} type="button" className="st-item" onClick={() => { close(); go(); }}><Icon size={16} /> {text}</button>;
        return (
          <tr key={l.id}><th scope="row"><span className="as-name"><button type="button" className="as-star" aria-pressed={!!l.starred} aria-label={l.starred ? `Remove ${l.title} from favourites` : `Add ${l.title} to favourites`} onClick={() => void act('tidy', l, { starred: !l.starred })}><Star size={16} /></button><Link to={to}>{l.title}</Link></span></th>
            <td>{ASSESS[typeOf(l)].name}</td><td>{[l.questions !== undefined && count(l.questions, 'task'), mins(l.planned || l.minutes)].filter(Boolean).join(', ')}<small> {l.specs.slice(0, 3).join(', ')}</small></td><td>{l.taught ? day(l.taught) : 'Not yet'}</td>
            <td><span className="as-acts">{view === 'archived' ? <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void act('archive', l, { on: false }, 'Restored.')}><RotateCcw size={15} /> Restore</button>
              : l.kind === 'template' || !own ? <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void copy(l, 'assessment')}>Use it</button> : full ? <button type="button" className="hw-btn" onClick={() => setPop({ kind: 'set', l })}><CalendarClock size={15} /> Assign</button> : <Link className="hw-btn" to={to}>Continue</Link>}
              {view !== 'archived' && <Menu name={`More for ${l.title}`} className="icon-btn" side="right" label={<MoreHorizontal size={19} />}>{(close) => <>
                {own && item(Pencil, 'Edit', () => navigate(to), close)}{own && l.kind === 'assessment' && item(PencilLine, 'Open in the slide editor', () => navigate('/teacher/lessons/edit/' + l.id), close)}
                {l.kind !== 'template' && full && item(CopyPlus, 'Add to a lesson', () => setPop({ kind: 'lesson', l }), close)}{l.kind !== 'starter' && item(Copy, 'Duplicate', () => void copy(l, l.kind === 'template' ? 'template' : 'assessment'), close)}
                {l.kind === 'assessment' && item(LayoutTemplate, 'Save as a template', () => void copy(l, 'template'), close)}{full && item(Printer, 'Print', () => navigate('/teacher/lessons/print/' + l.id), close)}{own && item(Archive, 'Archive', () => void act('archive', l, { on: true }, 'Archived. Work already set is not affected.'), close)}</>}</Menu>}
              {view !== 'archived' && l.kind !== 'template' && full && <StartButton lesson={l.id} label="Launch" />}</span></td></tr>
        );
      })}</tbody></table></div> : <section className="panel ls-centre"><h2>{filtered ? 'Nothing matches' : NONE[view][0]}</h2><p>{filtered ? 'Remove a filter.' : NONE[view][1]}</p>{!filtered && view === 'all' && <Link className="action primary" to="/teacher/assessments/new"><Plus size={17} /> Create assessment</Link>}</section>}
      {pop?.kind === 'set' && <SetWork lesson={pop.l.id} assess={typeOf(pop.l)} title={pop.l.title} onClose={() => { setPop(undefined); void load(); }} />}
      {pop?.kind === 'lesson' && <AddTo kind="lesson" what={{ assessment: pop.l.id }} name={`“${pop.l.title}”`} about={{ unit: pop.l.unit, specs: pop.l.specs, details: pop.l.details }} onClose={() => setPop(undefined)} />}
    </>
  );
}
