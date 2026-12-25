// The editor's dialogs: choosing a layout, adding an activity, turning a slide
// into one, themes, and saving for later.
import { useMemo, useState } from 'react';
import { ArrowRight, Check, Pencil, Trash2, TriangleAlert } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { lessons, message, useLessons, type Covers, type LessonRow } from '../api';
import { canvasOf, SLIDES, type SlideTemplate } from '../canvas/templates';
import { fontOf, FONTS, THEMES, themeOf, TOKENS, type Canvas, type Design } from '../canvas/doc';
import { LazySlide, SlideView } from '../canvas/SlideView';
import { draftProblem, OWN_TYPES, type Ask, type Block, type Draft, type OwnType, type Task } from '../model';
import { OwnQuestion, uploadPicture } from '../OwnQuestion';
import { TaskList, type Briefs } from '../Tasks';
import { Dialog, Note, useAction } from '../ui';
import { ACTIVITIES, answerOf, ownTask, questionsIn, toAsk, type Activity } from './activities';

const GROUPS = ['Start', 'Teach', 'Discuss', 'Check', 'Practise', 'Finish'] as const;
export function LayoutPicker({ design, onPick, onClose, title = 'Add a slide', note }: { design: Design; onPick: (t: SlideTemplate | Block) => void; onClose: () => void; title?: string; note?: string }) {
  const { client } = useLearning();
  const all = useMemo(() => SLIDES.map((s) => ({ s, canvas: canvasOf(s) })), []);
  const { data: mine } = useLessons<LessonRow[]>(client, 'list', { kind: 'slide' });
  const own = mine?.filter((l) => !l.shared && l.blocks) ?? [];
  const { data: covers } = useLessons<Covers>(client, 'covers', { ids: own.map((l) => l.id) });
  const { note: failed, run } = useAction();
  return (
    <Dialog title={title} onClose={onClose} wide>
      {note && <p>{note}</p>}<Note note={failed} />
      {own.length > 0 && <section><h3>My saved slides</h3><ul className="st-layouts">{own.map((l) => { const c = covers?.[l.id]?.block.content.canvas; return <li key={l.id}><button type="button" onClick={async () => { const full = await run('get', () => lessons<{ list: Block[] }>(client, 'get', { id: l.id })); if (full?.list[0]) onPick(full.list[0]); }}>{c ? <LazySlide canvas={c} design={design} /> : <span className="sv" />}<b>{l.title}</b></button></li>; })}</ul></section>}
      {GROUPS.map((g) => <section key={g}><h3>{g}</h3><ul className="st-layouts">{all.filter((x) => x.s.group === g).map(({ s, canvas }) => <li key={s.id}><button type="button" onClick={() => onPick(s)}><LazySlide canvas={canvas} design={design} hints /><b>{s.name}</b></button></li>)}</ul></section>)}
    </Dialog>
  );
}

export function AddActivity({ canConvert, onNew, onConvert, onClose }: { canConvert: boolean; onNew: (a: Activity) => void; onConvert: (a: Activity) => void; onClose: () => void }) {
  const [at, setAt] = useState<Activity>();
  return (
    <Dialog title={at ? at.name : 'Add an activity'} onClose={onClose} wide>
      {!at ? <ul className="st-activities">{ACTIVITIES.map((a) => <li key={a.id}><button type="button" onClick={() => (canConvert && a.convert ? setAt(a) : onNew(a))}><b>{a.name}</b><small>{a.note}</small></button></li>)}</ul> : (
        <><p>{at.note}</p>
          <ul className="st-activities two"><li><button type="button" onClick={() => onConvert(at)}><b>Use the slide I am on</b><small>Keep the slide and choose which of its questions pupils answer.</small></button></li>
            <li><button type="button" onClick={() => onNew(at)}><b>Add a new slide after it</b><small>Start fresh and choose or write the questions.</small></button></li></ul>
          <button type="button" className="hw-quiet" onClick={() => setAt(undefined)}>Back</button></>
      )}
    </Dialog>
  );
}

export function TasksDialog({ block, briefs, onBriefs, onChange, onWrite, unit, spec, onClose }: { block: Block; briefs: Briefs; onBriefs: (b: Briefs) => void; onChange: (t: Task[]) => void; onWrite?: () => void; unit?: string | null; spec?: string; onClose: () => void }) {
  return (
    <Dialog title={`Questions: ${block.title || 'activity'}`} onClose={onClose} wide>
      <TaskList tasks={block.tasks} briefs={briefs} onBriefs={onBriefs} onChange={onChange} unit={unit} spec={spec} help={block.type === 'workbook'} />
      <p className="ls-row ls-sticky"><span>{onWrite && block.tasks.length > 0 && <button type="button" className="hw-btn" onClick={onWrite}>Write these on the slide</button>}</span><button type="button" className="action primary" onClick={onClose}>Done</button></p>
    </Dialog>
  );
}

type Row = { on: boolean; draft: Draft; st?: number; check: string };
const QUICK: OwnType[] = ['choice', 'truefalse', 'short', 'written', 'table', 'gaps', 'match', 'multi', 'categorise', 'diagram'];
/** Changing the type keeps the wording and the answer. */
function retype(d: Draft, type: OwnType): Draft {
  const a = answerOf(d);
  return { ...d, type, options: type === 'choice' && !d.options.some(Boolean) ? [a, '', '', ''] : d.options, right: type === 'truefalse' ? [/^false/i.test(a) ? 1 : 0] : d.right, accept: d.accept || a, model: d.model || a, points: d.points || a };
}
/** Reads the questions off a slide, and lets the teacher settle each one before anything changes. */
export function Convert({ block, design, start, onDone, onClose }: { block: Block; design: Design; start?: Activity; onDone: (a: Activity, r: { tasks?: Task[]; asks?: Ask[]; minutes: number; hold: boolean; autostart: boolean }) => void; onClose: () => void }) {
  const [a, setA] = useState<Activity | undefined>(start);
  const [rows, setRows] = useState<Row[]>(() => {
    const found = questionsIn(block), sure = found.some((f) => f.st);
    // A question whose answer appears on a click is one the teacher meant to ask.
    return found.map((f) => ({ ...f, on: sure ? !!f.st : found.length <= 8 }));
  });
  const [edit, setEdit] = useState<number>();
  const [minutes, setMinutes] = useState(block.minutes || start?.minutes || 5);
  const [hold, setHold] = useState(true);
  const [auto, setAuto] = useState(true);
  const put = (i: number, c: Partial<Row>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...c } : r)));
  const chosen = rows.filter((r) => r.on);
  const board = a?.use === 'board', talk = a?.use === 'talk';
  const bad = !board && !talk ? chosen.filter((r) => draftProblem(r.draft)).length : 0;
  return (
    <Dialog title={a ? `${a.name}: check the questions` : 'Turn this slide into…'} onClose={onClose} wide>
      {!a ? <ul className="st-activities">{ACTIVITIES.filter((x) => x.convert).map((x) => <li key={x.id}><button type="button" onClick={() => { setA(x); setHold(x.id !== 'do_now'); }}><b>{x.name}</b><small>{x.note}</small></button></li>)}</ul> : (
        <>
          <div className="st-review">
            <div>{block.content.canvas && <SlideView canvas={block.content.canvas} design={design} />}<p className="ls-soft">Your slide does not change. Its answers stay hidden until you click.</p>
              {(block.notes.teacher || block.notes.expect) && <details className="st-mynotes"><summary>Your notes for this slide</summary><p>{[block.notes.teacher, block.notes.expect].filter(Boolean).join('\n\n')}</p></details>}</div>
            <div className="st-found">
              {talk ? <p>The class talks about what is on the slide. {a.id === 'think_pair_share' ? 'The board moves through Think, Pair and Share by itself.' : 'You control the time.'}</p>
                : rows.length ? <p>{rows.length === 1 ? 'One question was' : `${rows.length} questions were`} found. Tick the ones pupils should answer, and check each answer.</p> : <p>No questions were found on this slide. Add them here.</p>}
              {!talk && <ol>{rows.map((r, i) => { const p = !board && r.on && draftProblem(r.draft); return (
                <li key={i} className={r.on ? 'on' : ''}><input type="checkbox" aria-label={`Use question ${i + 1}`} checked={r.on} onChange={(e) => put(i, { on: e.target.checked })} />
                  <div><textarea className="short" aria-label={`Question ${i + 1}`} value={r.draft.prompt} onChange={(e) => put(i, { draft: { ...r.draft, prompt: e.target.value } })} />
                    {r.on && <>{!board && <span className="st-row"><label className="grow">Answered by<select value={r.draft.type} onChange={(e) => put(i, { draft: retype(r.draft, e.target.value as OwnType) })}>{QUICK.map((t) => <option key={t} value={t}>{OWN_TYPES[t]}</option>)}</select></label>
                      <label className="ls-min">Marks<input type="number" min={1} max={60} value={r.draft.marks} onChange={(e) => put(i, { draft: { ...r.draft, marks: Math.max(1, Math.min(60, Number(e.target.value) || 1)) } })} /></label>
                      <button type="button" className="hw-btn" onClick={() => setEdit(i)}><Pencil size={15} /> Edit</button></span>}
                      <Answer d={r.draft} board={board} onChange={(draft) => put(i, { draft })} />
                      {p ? <p className="ls-try"><TriangleAlert size={14} /> {p}</p> : r.check && !board && <p className="ls-soft">{r.check}</p>}</>}</div>
                  <button type="button" className="icon-btn" aria-label={`Remove question ${i + 1}`} onClick={() => setRows(rows.filter((_, n) => n !== i))}><Trash2 size={16} /></button></li>); })}</ol>}
              {!talk && <button type="button" className="hw-btn" onClick={() => setEdit(rows.length)}>Add a question</button>}
              <div className="hw-row"><label className="ls-min">Minutes<input type="number" min={0} max={300} step={0.5} value={minutes} onChange={(e) => setMinutes(Math.max(0, Number(e.target.value) || 0))} /></label>
                <label className="grow">Timer<select value={auto ? 'auto' : 'me'} onChange={(e) => setAuto(e.target.value === 'auto')}><option value="auto">Starts by itself</option><option value="me">I start it</option></select></label>
                {!board && !talk && <label className="grow">Pupils get the questions<select value={hold ? 'hold' : 'now'} onChange={(e) => setHold(e.target.value === 'hold')}><option value="now">As soon as I reach the slide</option><option value="hold">When I press Launch</option></select></label>}</div>
            </div>
          </div>
          <p className="ls-row ls-sticky"><button type="button" className="hw-btn" onClick={() => setA(undefined)}>Choose a different activity</button>
            <button type="button" className="action primary" disabled={!!bad || (!talk && !chosen.length)} onClick={() => onDone(a, { minutes, hold, autostart: auto, ...(board ? { asks: chosen.map(toAsk) } : talk ? {} : { tasks: chosen.map((r) => ownTask(r.draft)) }) })}><Check size={16} /> {bad ? `${bad} to finish` : `Use as ${a.name}`}</button></p>
          {edit !== undefined && <OwnQuestion draft={rows[edit]?.draft} onClose={() => setEdit(undefined)} onSave={(q) => { const draft = (q as { draft?: Draft }).draft!; setRows(edit < rows.length ? rows.map((r, n) => (n === edit ? { ...r, draft, check: '' } : r)) : [...rows, { on: true, draft, check: '' }]); setEdit(undefined); }} />}
        </>
      )}
    </Dialog>
  );
}
function Answer({ d, board, onChange }: { d: Draft; board: boolean; onChange: (d: Draft) => void }) {
  if (d.type === 'truefalse' && !board) return <label>Answer<select value={d.right[0] === 1 ? 1 : 0} onChange={(e) => onChange({ ...d, right: [Number(e.target.value)] })}><option value={0}>True</option><option value={1}>False</option></select></label>;
  if (d.type === 'short') return <label>{board ? 'Expected answer' : 'Answers you accept, with other wordings after a slash'}<input value={d.accept} onChange={(e) => onChange({ ...d, accept: e.target.value })} /></label>;
  if (d.type === 'written') return <label>{board ? 'Expected answer' : 'Model answer (optional)'}<textarea className="short" value={d.model} onChange={(e) => onChange({ ...d, model: e.target.value, points: e.target.value })} /></label>;
  const a = answerOf(d);
  return a ? <p className="ls-soft"><b>Answer:</b> {a}</p> : null;
}

const SAMPLE: Canvas = canvasOf(SLIDES.find((s) => s.id === 'vocab')!);
export function ThemeDialog({ design, imported, onApply, onClose }: { design: Design; /** Slides that came with their own colours. */ imported: number; onApply: (d: Design, all: boolean) => void; onClose: () => void }) {
  const { client, user } = useLearning();
  const [d, setD] = useState(design);
  const [all, setAll] = useState(!imported);
  const [note, setNote] = useState('');
  const t = themeOf(d);
  const set = (p: Partial<Design>) => setD((x) => { const n = { ...x, ...p }; for (const k of Object.keys(n) as (keyof Design)[]) if (n[k] === undefined || n[k] === '' || n[k] === false) delete n[k]; return n; });
  return (
    <Dialog title="Theme" onClose={onClose} wide>
      <div className="st-themes" role="group" aria-label="Themes">{THEMES.map((x) => <button key={x.id} type="button" aria-pressed={t.id === x.id} onClick={() => set({ theme: x.id, c: undefined })}><SlideView canvas={SAMPLE} design={{ ...d, theme: x.id, c: undefined }} hints links={false} /><b>{x.name}</b></button>)}</div>
      <details><summary>Colours, fonts and logo</summary>
        <div className="ls-fields">
          <div className="st-colours">{TOKENS.map(([k, name]) => <label key={k}><input type="color" value={d.c?.[k] ?? t.c[k]} onChange={(e) => set({ c: { ...d.c, [k]: e.target.value } })} /> {name}</label>)}{d.c && <button type="button" className="hw-quiet" onClick={() => set({ c: undefined })}>Reset colours</button>}</div>
          <div className="hw-row"><label className="grow">Headings<select value={d.head ?? ''} style={{ fontFamily: fontOf('@head', d) }} onChange={(e) => set({ head: e.target.value })}><option value="">{t.head}</option>{FONTS.map((f) => <option key={f}>{f}</option>)}</select></label>
            <label className="grow">Text<select value={d.body ?? ''} style={{ fontFamily: fontOf('@body', d) }} onChange={(e) => set({ body: e.target.value })}><option value="">{t.body}</option>{FONTS.map((f) => <option key={f}>{f}</option>)}</select></label></div>
          <div className="hw-row"><label className="grow">Header<input value={d.header ?? ''} maxLength={80} onChange={(e) => set({ header: e.target.value })} /></label><label className="grow">Footer<input value={d.footer ?? ''} maxLength={80} onChange={(e) => set({ footer: e.target.value })} /></label></div>
          <p className="hw-chips"><label className="ls-tick"><input type="checkbox" checked={!!d.num} onChange={(e) => set({ num: e.target.checked })} /> Slide numbers</label>
            <label className="hw-btn ls-upload">{d.logo ? 'Change logo' : 'Add a logo'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f || !user) return; setNote('Uploading…'); try { set({ logo: await uploadPicture(client, user.id, f) }); setNote(''); } catch (x) { setNote(message(x)); } }} /></label>
            {d.logo && <button type="button" className="hw-quiet" onClick={() => set({ logo: undefined })}>Remove logo</button>}{note && <span role="status">{note}</span>}</p>
        </div></details>
      {imported > 0 && <label className="ls-tick"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Also recolour the {imported} {imported === 1 ? 'slide' : 'slides'} from PowerPoint. Leave this off to keep your own colours.</label>}
      <p className="hw-chips"><button type="button" className="action primary" onClick={() => onApply(d, all)}>Apply <ArrowRight size={16} /></button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
