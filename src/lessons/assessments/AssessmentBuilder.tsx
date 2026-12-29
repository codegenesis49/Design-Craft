// One builder for every kind of assessment: choose the type, choose the
// content, check it, say how pupils take it, then use it in any of five ways.
// Nothing here needs a lesson. Work in progress is kept while the tab is open.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookmarkPlus, Check, CopyPlus, Eye, PencilLine, Play, Printer, Save, Send } from 'lucide-react';
import { SERIES_LABEL } from '../../examprep/support';
import { useLearning } from '../../learning/session';
import { examPapers, lessons, message, useLessons, type Bank, type Brief, type ExamPaper, type FullLesson, type LessonRow } from '../api';
import { ASSESS, ASSESS_TYPES, USUAL_QUESTIONS } from '../assess';
import { BankBrowser, taskOf } from '../BankBrowser';
import { newBlock, type Assess, type Block, type Delivery, type LessonDetails, type Task } from '../model';
import { Assemble, useMyBank } from '../QuestionPicker';
import { aboutPlaces, covers, minutesFor, NO_FILTERS, placeName, placesFrom, unitOf, type Filters } from '../questions';
import { Retrieval } from '../Retrieval';
import { useSelection } from '../selection';
import { SetWork } from '../SetWork';
import { StartButton } from '../StartButton';
import { describe, TaskList, TaskPreview, useBank, type Briefs } from '../Tasks';
import { Dialog, Note, useAction } from '../ui';
import { AddTo } from './AddTo';
import { DeliveryForm, deliveryWords } from './DeliveryForm';
import { placesIn } from './QuestionBank';

type Way = 'paper' | 'quick' | 'bank' | 'auto' | 'reuse' | 'past' | 'own';
const WAYS: [Way, string, string][] = [
  ['paper', 'A full ExamPrep paper', 'Every question of a published practice paper'], ['quick', 'A Quick Marks test', 'Short questions the site marks itself, with hints'],
  ['bank', 'Choose from the question bank', 'Filter by specification, then tick questions'], ['auto', 'Build it for me', 'Say how many questions or marks'],
  ['past', 'Previous learning and mistakes', 'From earlier lessons, assessments or what a class got wrong'], ['reuse', 'Reuse another assessment', 'Take questions from one you made before'], ['own', 'Write my own, or add a practical task', 'Your questions, SQL, coding, design and lab tasks'],
];
const STEPS = ['Type', 'Content', 'Review', 'Settings', 'Finish'] as const;
type Draft = { id?: string; type?: Assess; title: string; tasks: Task[]; briefs: Briefs; objectives: string; places: string[]; delivery: Delivery; minutes?: number; instructions: string };
const KEY = 'itcraft.assessment.draft';
const EMPTY: Draft = { title: '', tasks: [], briefs: {}, objectives: '', places: [], delivery: {}, instructions: '' };
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function AssessmentBuilder() {
  const { client, user } = useLearning();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { bank, error } = useBank();
  const picked = useSelection();
  const { busy, note, setNote, run } = useAction();
  const asked = params.get('type');
  const classId = params.get('class') ?? undefined;
  const editing = params.get('edit');
  const [d, setD] = useState<Draft>(() => {
    const type = asked && asked in ASSESS ? (asked as Assess) : undefined;
    const places = placesIn(params), chosen = params.get('from') === 'selection' ? picked.list : [];
    if (!editing && !type && !places.length && !chosen.length) { try { const kept = JSON.parse(sessionStorage.getItem(KEY) ?? '') as { user: string; d: Draft }; if (kept.user === user?.id && !kept.d.id) return kept.d; } catch { /* nothing kept */ } }
    return { ...EMPTY, type, places, delivery: type ? ASSESS[type].delivery : {}, tasks: chosen.map(taskOf), briefs: Object.fromEntries(chosen.map((q) => [q.id, q])) };
  });
  const [step, setStep] = useState(() => (d.type && !editing ? 1 : 0));
  const [way, setWay] = useState<Way>(() => (params.get('way') === 'auto' ? 'auto' : WAYS.some(([w]) => w === params.get('way')) ? (params.get('way') as Way) : 'bank'));
  const [rest, setRest] = useState<Filters>(NO_FILTERS);
  const f = useMemo(() => ({ ...rest, places: d.places }), [rest, d.places]); // the draft holds the places, so the two never differ
  const setF = (x: Filters) => { setRest(x); put({ places: x.places }); };
  const mine = useMyBank();
  const [pop, setPop] = useState<'student' | 'lesson' | 'set' | 'saved' | ''>('');
  const [row, setRow] = useState<LessonRow>();
  // Once its questions change, it is no longer the full paper.
  const put = (p: Partial<Draft>) => setD((x) => ({ ...x, ...(p.tasks && !p.delivery ? { delivery: { ...x.delivery, paper: undefined } } : {}), ...p }));
  const loaded = useRef('');
  const source = useRef<Block>(); // the activity being changed, with its layout and notes

  useEffect(() => {
    if (!editing || loaded.current === editing) return;
    loaded.current = editing;
    lessons<FullLesson>(client, 'get', { id: editing }).then((l) => {
      // A long assessment with slides of its own opens in the full editor.
      if (l.list.length !== 1 || l.list[0].content.canvas || (l.library || l.shared)) return navigate('/teacher/lessons/edit/' + l.id, { replace: true });
      source.current = l.list[0];
      const type = l.assess ?? 'classwork';
      setD({ id: l.id, type, title: l.title, tasks: l.list[0].tasks, briefs: l.bank, objectives: l.details?.objectives?.join('\n') ?? '', places: placesFrom({ unit: l.unit, specs: l.specs, topics: l.details?.topics, subtopics: l.details?.subtopics }), delivery: l.delivery && Object.keys(l.delivery).length ? l.delivery : ASSESS[type].delivery, minutes: l.minutes, instructions: l.list[0].instructions });
      setRow(l);
      setStep(l.list[0].tasks.length ? 2 : 1);
    }, (e) => setNote({ text: message(e), bad: true }));
  }, [client, editing, navigate, setNote]);
  useEffect(() => { try { if (d.tasks.length || d.title) sessionStorage.setItem(KEY, JSON.stringify({ user: user?.id, d })); } catch { /* it lasts until the page closes */ } }, [d, user?.id]);
  useEffect(() => { document.title = `${d.id ? 'Edit' : 'Create'} assessment · ITCraft Lab`; }, [d.id]);

  const find = (t: Task) => (t.kind === 'bank' || t.kind === 'mine' ? d.briefs[t.question] ?? bank?.questions.find((q) => q.id === t.question) : undefined);
  const known = useMemo(() => d.tasks.flatMap((t) => { const q = find(t); return q ? [q] : []; }), [d.tasks, d.briefs, bank]); // eslint-disable-line react-hooks/exhaustive-deps
  const about = covers(known);
  const marks = d.tasks.reduce((n, t) => n + describe(t, d.briefs, bank).marks, 0);
  const guess = Math.max(1, Math.ceil(d.tasks.reduce((n, t) => { const q = find(t); return n + (q ? minutesFor(q) : t.kind === 'activity' ? bank?.activities.find((a) => a.id === (t as { id: string }).id)?.minutes ?? 5 : Math.max(2, describe(t, d.briefs, bank).marks * 1.2)); }, 0)));
  const minutes = d.minutes ?? guess;
  const type = d.type;
  const subject = bank && (d.places.length === 1 ? placeName(d.places[0], bank) : about.topics.length === 1 ? bank.topics.find((t) => t.id === about.topics[0])?.title : '');
  const autoTitle = type ? (subject ? `${ASSESS[type].name}: ${subject}` : `${ASSESS[type].name}, ${today()}`).slice(0, 120) : '';
  const add = (list: Brief[]) => setD((x) => {
    const has = new Set(x.tasks.flatMap((t) => (t.kind === 'bank' || t.kind === 'mine' ? [t.question] : [])));
    return { ...x, delivery: { ...x.delivery, paper: undefined }, tasks: [...x.tasks, ...list.filter((q) => !has.has(q.id)).map(taskOf)].slice(0, 60), briefs: { ...x.briefs, ...Object.fromEntries(list.map((q) => [q.id, q])) } };
  });
  const flip = (q: Brief) => { if (d.tasks.some((t) => (t.kind === 'bank' || t.kind === 'mine') && t.question === q.id)) put({ tasks: d.tasks.filter((t) => !((t.kind === 'bank' || t.kind === 'mine') && t.question === q.id)) }); else add([q]); };
  const pool = useMemo(() => [...(mine.list ?? []), ...(bank?.questions ?? [])], [mine.list, bank]);

  const saved = useRef('');
  const key = JSON.stringify([d, minutes]);
  async function save(): Promise<LessonRow | undefined> {
    if (!type || !d.tasks.length) return undefined;
    if (row && saved.current === key) return row;
    const a = ASSESS[type];
    const block: Block = { ...(source.current ?? newBlock(a.block, a.name, minutes)), type: a.block, title: source.current?.title && type === row?.assess ? source.current.title : a.name, instructions: d.instructions, minutes: Math.min(300, minutes), tasks: d.tasks };
    block.settings = { ...block.settings, answers: d.delivery.feedback ?? 'teacher', order: d.delivery.shuffle_questions ? 'shuffle' : 'set', ...(d.delivery.resubmit === false ? { can_edit: false } : { can_edit: true }) };
    const unit = about.unit ?? (unitOf(d.places, bank) || undefined);
    const details: LessonDetails = { topics: about.topics, subtopics: about.subtopics, objectives: d.objectives.split('\n').map((x) => x.trim()).filter(Boolean) };
    const body = { title: d.title.trim() || autoTitle, kind: 'assessment', assess: type, minutes: Math.min(300, minutes), unit, course: bank?.units.find((u) => u.id === unit)?.course, specs: about.specs, details, delivery: d.delivery, list: [block] };
    const r = await run('save', async () => {
      const now = d.id ? await lessons<FullLesson>(client, 'get', { id: d.id }) : undefined;
      return lessons<LessonRow>(client, 'save', now ? { ...body, id: d.id, seen: now.updated_at, summary: now.summary, year_group: now.year_group, folder: now.folder, design: now.design } : body);
    });
    if (!r) return undefined;
    source.current = block;
    saved.current = JSON.stringify([{ ...d, id: r.id }, minutes]);
    setD((x) => ({ ...x, id: r.id }));
    setRow(r);
    if (params.get('from') === 'selection') picked.clear();
    return r;
  }
  const then = async (go: (r: LessonRow) => void) => { const r = await save(); if (r) go(r); };
  const fresh = () => { setRest(NO_FILTERS); try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ } setD(EMPTY); setRow(undefined); source.current = undefined; loaded.current = ''; setStep(0); setParams({}, { replace: true }); };
  const ready = [!!type, d.tasks.length > 0, d.tasks.length > 0, true, true];
  const reach = (n: number) => ready.slice(0, n).every(Boolean);
  const problem = note ?? (error ? { text: error, bad: true } : undefined);

  return (
    <div className="hw tw as-build">
      <header className="hw-head"><div><Link className="hw-quiet" to="/teacher/assessments"><ArrowLeft size={15} /> Assessments</Link><h1>{d.id ? 'Edit assessment' : 'Create assessment'}</h1></div>{(d.tasks.length > 0 || d.id) && <button type="button" className="hw-btn" onClick={() => { if (row || confirm('Clear this assessment and start again?')) fresh(); }}>Start a new one</button>}</header>
      <ol className="as-steps" aria-label="Steps">{STEPS.map((s, i) => <li key={s}><button type="button" aria-current={i === step ? 'step' : undefined} disabled={!reach(i)} onClick={() => setStep(i)}><i>{i < step && ready[i] ? <Check size={14} aria-label="Done" /> : i + 1}</i>{s}</button></li>)}</ol>
      <Note note={problem} />

      {step === 0 && <section className="panel" aria-label="Type"><h2>What are you making?</h2>
        <fieldset className="tw-types"><legend className="sr-only">Type</legend>{ASSESS_TYPES.map((k) => <label key={k}><input type="radio" name="assess" checked={type === k} onChange={() => put({ type: k, delivery: ASSESS[k].delivery })} /><span><b>{ASSESS[k].name}</b><small>{ASSESS[k].note}</small></span></label>)}</fieldset></section>}

      {step === 1 && type && <section className="panel" aria-label="Content">
        <div className="hw-row"><label className="grow">Title<input value={d.title} maxLength={120} placeholder={autoTitle} onChange={(e) => put({ title: e.target.value })} /></label></div>
        <details className="as-more" open={!!d.objectives || undefined}><summary>Learning objectives</summary><label>One on each line<textarea rows={3} value={d.objectives} maxLength={3000} onChange={(e) => put({ objectives: e.target.value })} /></label></details>
        <fieldset className="as-ways"><legend>How do you want to choose questions?</legend>{WAYS.map(([k, name, text]) => <label key={k}><input type="radio" name="way" checked={way === k} onChange={() => setWay(k)} /><span><b>{name}</b><small>{text}</small></span></label>)}</fieldset>
        {!bank ? !error && <p role="status">Loading the question bank…</p>
          : way === 'bank' ? <BankBrowser bank={bank} pool={pool} f={f} set={setF} picked={known} flip={flip} />
          : way === 'paper' ? <Papers bank={bank} busy={d.tasks.length > 0} onPick={(p) => { put({ type: 'mock', title: `${paperName(p)}`.slice(0, 120), tasks: p.questions.map((question) => ({ kind: 'bank', question })), minutes: p.minutes, delivery: { mode: 'set', time_limit: p.minutes, attempts: 1, resubmit: false, hints: false, conditions: 'exam', paper: p.id } }); setStep(2); }} />
          : way === 'quick' ? <BankBrowser bank={bank} pool={bank.questions.filter((q) => !SLOW.has(q.kind) && !known.some((k) => k.id === q.id))} f={f} set={setF} picked={[]} flip={() => undefined}>{(found) => <Assemble pool={found} amount={10} onAdd={(l) => { add(l); put({ delivery: { ...d.delivery, mode: 'set', feedback: 'on_submit', conditions: undefined, hints: true } }); setStep(2); }} />}</BankBrowser>
          : way === 'auto' ? <BankBrowser bank={bank} pool={bank.questions.filter((q) => !known.some((k) => k.id === q.id))} f={f} set={setF} picked={[]} flip={() => undefined}>{(found) => <Assemble key={type} pool={found} amount={USUAL_QUESTIONS[type]} onAdd={(l) => { add(l); setStep(2); }} />}</BankBrowser>
          : way === 'past' ? <Retrieval classId={classId} count={USUAL_QUESTIONS[type]} used={d.tasks.flatMap((t) => (t.kind === 'bank' ? [t.question] : []))} onAdd={(l) => { add(l); setStep(2); }} />
          : way === 'reuse' ? <Reuse skip={d.id} onAdd={(t, b) => { put({ tasks: [...d.tasks, ...t].slice(0, 60), briefs: { ...d.briefs, ...b } }); setStep(2); }} />
          : <TaskList tasks={d.tasks} briefs={d.briefs} onChange={(tasks) => put({ tasks })} onBriefs={(b) => setD((x) => ({ ...x, briefs: { ...x.briefs, ...b } }))} unit={unitOf(d.places, bank)} covers={aboutPlaces(d.places, bank)} />}
      </section>}

      {step === 2 && type && <section className="panel" aria-label="Review">
        <header className="ls-row"><h2>{d.title.trim() || autoTitle}</h2><button type="button" className="hw-btn" onClick={() => setPop('student')}><Eye size={16} /> Preview as a student</button></header>
        <div className="hw-row"><label className="grow">Title<input value={d.title} maxLength={120} placeholder={autoTitle} onChange={(e) => put({ title: e.target.value })} /></label>
          <label>Time in minutes<input type="number" min={1} max={300} value={minutes} onChange={(e) => put({ minutes: Math.max(1, Math.min(300, Math.round(Number(e.target.value)) || 1)) })} /></label></div>
        <label>Instructions for pupils<input value={d.instructions} maxLength={600} placeholder="Optional" onChange={(e) => put({ instructions: e.target.value })} /></label>
        <TaskList tasks={d.tasks} briefs={d.briefs} onChange={(tasks) => put({ tasks })} onBriefs={(b) => setD((x) => ({ ...x, briefs: { ...x.briefs, ...b } }))} unit={about.unit ?? unitOf(d.places, bank)} covers={bank && aboutPlaces(d.places, bank)} />
        <p className="ls-soft">Suggested time for these questions is about {guess} min. To change the wording or marks of a bank question, edit it: you get your own copy.</p></section>}

      {step === 3 && type && <section className="panel" aria-label="Settings"><h2>How will pupils take it?</h2>
        <fieldset className="as-ways two"><legend className="sr-only">Delivery</legend>{([['live', 'Live in class', 'You control the pace and see answers arrive'], ['set', 'Self-paced', 'Pupils work through it by a due date']] as const).map(([k, name, text]) => <label key={k}><input type="radio" name="mode" checked={(d.delivery.mode ?? ASSESS[type].use) === k} onChange={() => put({ delivery: { ...d.delivery, mode: k } })} /><span><b>{name}</b><small>{text}</small></span></label>)}</fieldset>
        <DeliveryForm type={type} mode={d.delivery.mode ?? ASSESS[type].use} value={d.delivery} onChange={(delivery) => put({ delivery })} />
        <p className="ls-soft">These are its usual settings. You choose classes, opening dates and due dates when you assign it, and can change the settings for each class.</p></section>}

      {step === 4 && type && <section className="panel as-finish" aria-label="Finish"><h2>{d.title.trim() || autoTitle}</h2>
        <p className="as-line"><span>{ASSESS[type].name}</span><span><b>{d.tasks.length}</b> {d.tasks.length === 1 ? 'task' : 'tasks'}</span><span><b>{marks}</b> {marks === 1 ? 'mark' : 'marks'}</span><span><b>{minutes}</b> min</span></p>
        <p className="ls-soft">{deliveryWords({ ...d.delivery, mode: d.delivery.mode ?? ASSESS[type].use }).join(' · ')}</p>
        <ul className="tw-choices as-outcomes">
          <li><button type="button" disabled={!!busy} onClick={() => void then(() => setPop('saved'))}><Save size={20} /><span><b>Save to the assessment library</b><small>Use it later, with any class</small></span></button></li>
          <li><button type="button" disabled={!!busy} onClick={() => void then(() => setPop('lesson'))}><CopyPlus size={20} /><span><b>Add to a lesson</b><small>One you have, or a new one</small></span></button></li>
          <li><button type="button" disabled={!!busy} onClick={() => void then(() => setPop('set'))}><Send size={20} /><span><b>Assign to a class</b><small>One or several classes, each with its own dates</small></span></button></li>
          <li className="as-launch"><Play size={20} aria-hidden="true" /><span><b>Launch it live</b><small>Pupils join on their own devices now</small></span><StartButton lesson={row?.id ?? ''} make={async () => (await save())?.id} classId={undefined} label="Launch live" /></li>
          <li><button type="button" disabled={!!busy} onClick={() => void then((r) => navigate('/teacher/lessons/print/' + r.id))}><Printer size={20} /><span><b>Print</b><small>The paper, and a separate mark scheme</small></span></button></li>
        </ul></section>}

      {type && <div className="hw-bar"><span>{d.tasks.length ? <><b>{count(d.tasks.length, 'task')}</b> · {count(marks, 'mark')} · about {minutes} min</> : step === 0 ? ASSESS[type].name : 'No questions yet'}</span>
        <span className="hw-chips">{step > 0 && <button type="button" className="hw-btn" onClick={() => setStep(step - 1)}>Back</button>}{step < 4 && <button type="button" className="action primary" disabled={!reach(step + 1)} onClick={() => { setStep(step + 1); window.scrollTo(0, 0); }}>{['Choose content', 'Review', 'Settings', 'Finish'][step]} <ArrowRight size={16} /></button>}</span></div>}

      {pop === 'student' && <Dialog title="What a student sees" wide onClose={() => setPop('')}><ol className="as-student">{d.tasks.map((t, i) => <li key={i} className="own-scale"><TaskPreview task={t} bank={bank} /></li>)}</ol></Dialog>}
      {pop === 'saved' && row && <Dialog title="Saved" onClose={() => setPop('')}><p><b>{row.title}</b> is in your assessment library.</p><p className="hw-chips"><Link className="action primary" to="/teacher/assessments/library">Open the library</Link><button type="button" className="hw-btn" onClick={() => void run('template', () => lessons(client, 'duplicate', { id: row.id, kind: 'template', title: row.title }), 'A template was saved too.').then(() => setPop(''))}><BookmarkPlus size={16} /> Save as a template too</button><Link className="hw-btn" to={'/teacher/lessons/edit/' + row.id}><PencilLine size={16} /> Add slides</Link><button type="button" className="hw-btn" onClick={() => setPop('')}>Stay here</button></p></Dialog>}
      {pop === 'lesson' && row && <AddTo kind="lesson" what={{ assessment: row.id }} name={`“${row.title}”`} about={{ unit: row.unit, specs: row.specs, details: { topics: about.topics, subtopics: about.subtopics } }} onClose={() => setPop('')} />}
      {pop === 'set' && row && <SetWork lesson={row.id} title={row.title} assess={type} classId={classId} delivery={{ ...d.delivery }} onClose={() => setPop('')} />}
    </div>
  );
}

/** Answers a person has to read, so they never appear in a Quick Marks test. */
const SLOW = new Set(['written', 'practical']);
export const paperName = (p: ExamPaper) => `${SERIES_LABEL[p.series as keyof typeof SERIES_LABEL] ?? 'Paper'} ${p.number}: ${p.title}`;
function Papers({ bank, busy, onPick }: { bank: Bank; busy: boolean; onPick: (p: ExamPaper) => void }) {
  const { client } = useLearning();
  const [list, setList] = useState<ExamPaper[]>();
  const [error, setError] = useState('');
  useEffect(() => { let stop = false; examPapers(client).then((l) => !stop && setList(l), (e) => !stop && setError(message(e))); return () => { stop = true; }; }, [client]);
  if (error) return <p className="hw-alert" role="alert">{error}</p>;
  if (!list) return <p role="status">Loading the papers…</p>;
  const none = bank.courses.filter((c) => !list.some((p) => p.course === c.id));
  return (
    <div className="as-papers">{bank.courses.map((c) => {
      const papers = list.filter((p) => p.course === c.id);
      if (!papers.length) return null;
      return <section key={c.id} aria-label={c.title}><h3>{c.title}</h3>
        <ul className="tw-rows">{papers.map((p) => <li key={p.id}><span><b>{paperName(p)}</b><small>{count(p.questions.length, 'question')} · {count(p.marks, 'mark')} · {p.minutes} min{p.left_out > 0 && `. Leaves out ${count(p.left_out, 'practical task')} worth ${count(p.total - p.marks, 'mark')}`}</small></span>
            <button type="button" className="hw-btn" aria-label={`Use ${paperName(p)}`} onClick={() => { if (!busy || confirm('Use this paper in place of the questions you have chosen?')) onPick(p); }}>Use this paper</button></li>)}</ul></section>;
    })}
      {none.length > 0 && <p className="ls-soft">No papers are published yet for {none.map((c) => c.title).join(' or ')}. You can build a test from the questions instead.</p>}</div>
  );
}

export function Reuse({ skip, onAdd }: { skip?: string; onAdd: (t: Task[], b: Briefs) => void }) {
  const { client } = useLearning();
  const { bank } = useBank();
  const { data, error } = useLessons<LessonRow[]>(client, 'list');
  const { note, run } = useAction();
  const [open, setOpen] = useState<FullLesson>();
  const [off, setOff] = useState<string[]>([]);
  const rows = data?.filter((l) => (l.kind === 'assessment' || l.kind === 'starter' || (l.kind === 'template' && l.assess)) && !l.library && l.id !== skip && (l.questions ?? 1) > 0) ?? [];
  const tasks = open?.list.flatMap((b) => b.tasks) ?? [];
  const on = tasks.filter((_, i) => !off.includes(String(i)));
  return (
    <section className="qp-auto"><Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      {!data ? !error && <p role="status">Loading…</p> : !rows.length ? <p>You have not saved another assessment or Do Now yet.</p>
        : <label>Assessment<select value={open?.id ?? ''} onChange={(e) => { setOff([]); const id = e.target.value; if (!id) setOpen(undefined); else void run('open', () => lessons<FullLesson>(client, 'get', { id })).then(setOpen); }}><option value="">Choose one</option>{rows.map((l) => <option key={l.id} value={l.id}>{l.title}{l.assess ? ` (${ASSESS[l.assess].name})` : ''}</option>)}</select></label>}
      {open && <><div className="hw-pick">{tasks.map((t, i) => { const x = describe(t, open.bank, bank); return <label key={i}><input type="checkbox" checked={!off.includes(String(i))} onChange={() => setOff(off.includes(String(i)) ? off.filter((o) => o !== String(i)) : [...off, String(i)])} /><span><b>{x.title}</b><small>{x.note} · {count(x.marks, 'mark')}</small></span></label>; })}</div>
        <p><button type="button" className="action primary" disabled={!on.length} onClick={() => onAdd(on, open.bank)}>Add {count(on.length, 'task')}</button></p></>}
    </section>
  );
}
