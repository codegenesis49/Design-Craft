// The paper builder: the question bank on the left, the paper as it will
// print in the middle, its settings on the right. What is made here is an
// ordinary assessment, so it can be printed or assigned online.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Copy, CopyPlus, FileArchive, FileText, FileType, Files, LayoutTemplate, Lock, LockOpen, MoreHorizontal, PanelLeft, PanelRight, Pencil, PencilLine, Plus, Printer, Redo2, Save, Send, Trash2, Undo2, X } from 'lucide-react';
import { SERIES_LABEL } from '../../examprep/support';
import { useLearning } from '../../learning/session';
import { lessons, message, type Brief, type FullLesson, type LessonRow } from '../../lessons/api';
import { ASSESS, ASSESS_TYPES, USUAL_QUESTIONS } from '../../lessons/assess';
import { AddTo } from '../../lessons/assessments/AddTo';
import { Reuse } from '../../lessons/assessments/AssessmentBuilder';
import { DeliveryForm } from '../../lessons/assessments/DeliveryForm';
import { placesIn } from '../../lessons/assessments/QuestionBank';
import { BankBrowser } from '../../lessons/BankBrowser';
import type { Assess, OwnQuestion as Own, Task } from '../../lessons/model';
import { EditMyQuestion, NewMyQuestion } from '../../lessons/MyQuestion';
import { DesignTaskForm } from '../../lessons/design/Editors';
import { OwnQuestion } from '../../lessons/OwnQuestion';
import { UploadQuestions, useMyBank } from '../../lessons/QuestionPicker';
import { covers, isIn, LEVELS, minutesFor, NO_FILTERS, placeKey, placeName, unitOf, type Filters } from '../../lessons/questions';
import { Retrieval } from '../../lessons/Retrieval';
import { useSelection } from '../../lessons/selection';
import { SetWork } from '../../lessons/SetWork';
import { StartButton } from '../../lessons/StartButton';
import { useClasses } from '../../lessons/start';
import { Menu } from '../../lessons/studio/bits';
import { describe, TaskList, useBank } from '../../lessons/Tasks';
import { Note, Screen, ThemeControls, useAction } from '../../lessons/ui';
import '../../lessons/studio/studio.css';
import '../../lessons/workspace.css';
import { rowToItem, type QuestionRow } from '../../examprep/content/map';
import { paperExport, usual, type FullPaper, type Saved } from '../api';
import { WHICH, type Setup, type Which } from '../build';
import { clues, generate, generateSections, RULES, type Fact, type Known } from '../generate';
import { numbered, problems, type Source } from '../source';
import { cleared, countOf, emptySheet, line, linesOf, openSheet, part, partsOfPaper, refOf, setupOf, SMALL, sourceOf, taskFor, type Line, type Sheet } from '../sheet';
import { count } from '../words';
import { Arrange, FULL, repeat, setLine, shift, without } from './Arrange';
import { Auto, type AutoAsk } from './Auto';
import { useUsual } from './ExportPaper';
import { Look } from './Look';
import { useFiles, usePaper } from './Preview';
import { ClearPaper, gapOf, nameOf as partLabel, SectionBar, SectionMarks } from './Sections';
import { QuestionPanel } from './Question';
import { StartMarks } from './Marks';
import { PaperSettings } from './Settings';
import { useBodies, useHistory, useSaved } from './useSheet';
import { Viewer } from './Viewer';
import './paper.css';
import './build.css';

/** One builder for each paper. Its own first save adds the ID to the address without starting again. */
export default function Build() {
  const [params] = useSearchParams(), edit = params.get('edit') ?? '', at = useRef({ edit, made: '', key: 0 });
  if (edit !== at.current.edit) { if (!edit || edit !== at.current.made) at.current.key++; at.current.edit = edit; }
  return <Builder key={at.current.key} edit={edit} onMade={(id) => { at.current.made = id; }} />;
}

type FactsReply = { paper: Brief[]; questions: Record<string, Fact>; used: Record<string, string>; set: string[] };
/** The bank, with what only this page needs to know about each question. */
function usePool(classId: string, skip?: string) {
  const { client } = useLearning(), { bank, error } = useBank(), mine = useMyBank(), [facts, setFacts] = useState<FactsReply>(), [bad, setBad] = useState(''), first = useRef(skip);
  useEffect(() => {
    let stop = false;
    paperExport<FactsReply>(client, 'facts', { class: classId || undefined, skip: first.current }).then((f) => !stop && setFacts(f), (e: Error) => !stop && setBad(e.message));
    return () => { stop = true; };
  }, [client, classId]);
  const pool = useMemo<Known[]>(() => {
    if (!bank || !facts) return [];
    const given = new Set(facts.set);
    return [...(mine.list ?? []).map((q) => ({ ...q, mine: true })), ...bank.questions.filter((q) => facts.questions[q.id]), ...facts.paper.map((q) => ({ ...q, paper: true }))].map((q) => ({ ...q, fact: facts.questions[q.id], used: facts.used[q.id], given: given.has(q.id) || given.has('mine:' + q.id) }));
  }, [bank, facts, mine.list]);
  return { bank, pool, ready: !!facts && !!bank, error: error || bad, addMine: mine };
}

const LOOK_ONLY = ['cover', 'instructions', 'tag', 'scores', 'candidate'];
/** One panel at a time fits here. */
const narrow = () => window.innerWidth <= 900;
type LeftTab = 'bank' | 'auto' | 'more';
type RightTab = 'about' | 'paper' | 'question';

function Builder({ edit, onMade }: { edit: string; onMade: (id: string) => void }) {
  const { client } = useLearning(), navigate = useNavigate(), [params, setParams] = useSearchParams(), chosen = useSelection();
  const { sheet, change, start, settle, undo, redo, canUndo, canRedo } = useHistory();
  const { data: classes } = useClasses(), [classId, setClassId] = useState(params.get('class') ?? '');
  const { bank, pool, ready, error: poolError } = usePool(classId, edit || undefined);
  const [saved, setSaved] = useState<Saved>({ look: {}, logo: null }), keep = useUsual();
  const [left, setLeft] = useState<LeftTab>(params.get('way') === 'auto' ? 'auto' : ['paper', 'past', 'reuse', 'own'].includes(params.get('way') ?? '') ? 'more' : 'bank'), [right, setRight] = useState<RightTab>('about');
  const [showLeft, setShowLeft] = useState(() => window.innerWidth > 900 || !!params.get('way')), [showRight, setShowRight] = useState(() => window.innerWidth > 1240);
  const [mode, setMode] = useState<'paper' | 'order'>(() => (narrow() ? 'order' : 'paper')), [which, setWhich] = useState<Which>('student');
  const [f, setF] = useState<Filters>(() => ({ ...NO_FILTERS, places: placesIn(params) }));
  const [ask, setAsk] = useState<AutoAsk>(), [notes, setNotes] = useState<string[]>();
  const [picked, setPicked] = useState(''), [target, setTarget] = useState<{ page: number; at: number }>();
  const [pop, setPop] = useState<'set' | 'lesson' | 'marks' | 'sections' | 'clear' | ''>(''), [looking, setLooking] = useState(''), [into, setInto] = useState(''), [editing, setEditing] = useState<{ key: string; q?: Brief; own?: Extract<Task, { kind: 'own' }>; design?: Extract<Task, { kind: 'design' }> }>();
  const [say, setSay] = useState<{ text: string; bad?: boolean }>(), { busy, note, run } = useAction();

  useEffect(() => { paperExport<Saved>(client, 'settings').then(setSaved, () => undefined); }, [client]);

  const marksOf = useCallback((t: Task) => describe(t, sheet?.briefs ?? {}, bank).marks, [sheet?.briefs, bank]);

  // ---------------------------------------------------------- opening
  const known = useMemo(() => (sheet ? linesOf(sheet).flatMap((l) => { const id = refOf(l.task), q = id && (sheet.briefs[id] ?? pool.find((x) => x.id === id) ?? bank?.questions.find((x) => x.id === id)); return q ? [q] : []; }) : []), [sheet, pool, bank]);
  const about = useMemo(() => covers(known), [known]);
  const total = useMemo(() => (sheet ? linesOf(sheet).reduce((n, l) => n + describe(l.task, sheet.briefs, bank).marks, 0) : 0), [sheet, bank]);
  const guess = useMemo(() => { const n = (sheet ? linesOf(sheet) : []).reduce((t, l) => { const id = refOf(l.task), q = id && known.find((x) => x.id === id); return t + (q ? minutesFor(q) : Math.max(2, describe(l.task, sheet!.briefs, bank).marks * 1.2)); }, 0); return n > 20 ? Math.ceil(n / 5) * 5 : Math.max(1, Math.ceil(n)); }, [sheet, known, bank]);
  const minutes = sheet?.minutes ?? guess;
  const subject = bank && (about.topics.length === 1 ? bank.topics.find((t) => t.id === about.topics[0])?.title : about.unit ? bank.units.find((u) => u.id === about.unit)?.title : '');
  const autoTitle = sheet ? (subject ? `${ASSESS[sheet.type].name}: ${subject}` : ASSESS[sheet.type].name).slice(0, 120) : '';
  const saver = useSaved(sheet, settle, bank, autoTitle, minutes);
  const { opened } = saver;
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    if (!edit) {
      const type = params.get('type');
      if (type && type in ASSESS || params.get('from') === 'selection' || params.get('way') || placesIn(params).length) {
        loaded.current = true;
        const s = emptySheet(type && type in ASSESS ? (type as Assess) : 'custom'), list = params.get('from') === 'selection' ? chosen.list : [];
        start({ ...s, parts: [part({ lines: list.slice(0, FULL).map((q) => line(taskFor(q as Known))) })], briefs: Object.fromEntries(list.map((q) => [q.id, q])) });
      }
      return;
    }
    loaded.current = true;
    lessons<FullLesson>(client, 'get', { id: edit }).then((l) => {
      // Slides and explanations need the full lesson editor.
      if (l.library || l.shared || l.list.some((b) => b.content.canvas || (!b.tasks.length && l.list.length > 1))) return navigate('/teacher/lessons/edit/' + l.id, { replace: true });
      opened(l); const s = openSheet(l);
      start(s); if (s.auto) setAsk(s.auto);
    }, (e) => setSay({ text: message(e), bad: true }));
  }, [edit, params, client, navigate, start, opened, chosen.list]);
  // Once saved, the address holds it, so a refresh or a bookmark comes back here.
  const id = sheet?.id;
  useEffect(() => { if (id && id !== edit) { onMade(id); if (params.get('from') === 'selection') chosen.clear(); setParams({ edit: id, ...(classId ? { class: classId } : {}) }, { replace: true }); } }, [id, edit]); // eslint-disable-line react-hooks/exhaustive-deps

  // Drawing tasks are not in the lesson bank, so what they are is kept with the paper.
  useEffect(() => { const s = sheet, list = s && ready ? pool.filter((q) => q.paper && !s.briefs[q.id] && linesOf(s).some((l) => refOf(l.task) === q.id)) : []; if (list.length) settle((x) => ({ ...x, briefs: { ...x.briefs, ...Object.fromEntries(list.map((q) => [q.id, q])) } })); }, [sheet, pool, ready, settle]);

  // --------------------------------------------------------- the paper
  const { bodies, error: bodyError, waiting, retry } = useBodies(sheet, settle);
  const parts = sheet?.parts, type = sheet?.type, title = sheet?.title;
  const fresh = useMemo(() => (sheet && !waiting && linesOf(sheet).length ? sourceOf(sheet, bodies) : undefined), [parts, type, title, bodies, waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = useRef<Source>(); if (fresh) last.current = fresh; else if (sheet && !linesOf(sheet).length) last.current = undefined;
  const source = last.current;
  const unit = bank?.units.find((u) => u.id === about.unit), course = bank?.courses.find((c) => c.id === unit?.course), className = classes?.find((c) => c.id === classId)?.name ?? '';
  const setup = useMemo(() => {
    const s = setupOf(sheet ?? emptySheet('custom'), { ...saved.look, logo: saved.logo ?? '', className }, { title: autoTitle, minutes, subject: unit?.title, qualification: course?.title });
    return s;
  }, [sheet?.type, sheet?.title, sheet?.paper, saved, className, autoTitle, minutes, unit, course]); // eslint-disable-line react-hooks/exhaustive-deps
  const setLook = useCallback((c: Partial<Setup>) => {
    const { title: t, minutes: m, logo, ...rest } = c;
    if (logo !== undefined) { setSaved((x) => ({ ...x, logo })); keep(setup, { logo }); }
    change((s) => ({ ...s, ...(t !== undefined ? { title: t } : {}), ...(m !== undefined ? { minutes: m || undefined } : {}), ...(Object.keys(rest).length ? { paper: { ...s.paper, ...rest } } : {}) }), 'look' + Object.keys(c)[0]);
    // The look is remembered for the next paper; the front of this one is not.
    if (Object.keys(rest).some((k) => !LOOK_ONLY.includes(k))) {
      const next = Object.fromEntries(Object.entries(usual({ ...setup, ...rest })).filter(([k]) => !LOOK_ONLY.includes(k)));
      keep({ ...saved.look, ...next } as Setup, rest);
    }
  }, [change, keep, setup, saved.look]);
  const paper = usePaper(source, setup, which), files = useFiles(source, setup);
  const labels = useMemo(() => {
    const m = new Map<string, string>();
    if (sheet) for (const s of numbered(sheet.parts.map((p) => ({ title: p.title, letter: p.letter, entries: p.lines.map((l) => { const b = source?.sections.flatMap((x) => x.entries).find((e) => e.key === l.key); return b ? { ...b, print: l.print } : { id: l.key, key: l.key, marks: 0, print: l.print }; }) })))) for (const q of s.questions) for (const p of q.parts) if (p.entry.key) m.set(p.entry.key, p.label);
    return m;
  }, [sheet, source]);
  const wrong = useMemo(() => (source ? problems(source) : []), [source]);
  const giveaways = useMemo(() => (source ? clues(source.sections.flatMap((s) => s.entries.map((e) => ({ id: e.key ?? e.id, item: e.item })))) : []), [source]);

  // ---------------------------------------------------------- changing
  const pick = (key: string, show = true) => { setPicked(key); if (key && show) { setRight('question'); if (!narrow()) setShowRight(true); } };
  const goTo = (key: string) => { const w = paper.made?.where?.find((x) => x.id === key); setMode('paper'); pick(key); if (w) setTarget({ page: w.page, at: Date.now() }); };
  const current = sheet && linesOf(sheet).find((l) => l.key === picked);
  // The section the teacher chose, or the first that still needs questions, or the last.
  const goesTo = (s: Sheet) => s.parts.find((p) => p.key === into) ?? s.parts.find((p) => { const o = countOf(p, marksOf).over; return (o.marks ?? 0) < 0 || (o.questions ?? 0) < 0; }) ?? s.parts[s.parts.length - 1];
  const add = (tasks: Task[], briefs: Record<string, Brief> = {}, v: Record<string, number | undefined> = {}) => {
    if (!sheet || !tasks.length) return;
    const dest = goesTo(sheet).key;
    const has = new Set(linesOf(sheet).map((l) => refOf(l.task))), list = tasks.filter((t) => !refOf(t) || !has.has(refOf(t))).map((t) => line(t, { v: v[refOf(t) ?? ''] }));
    const fits = list.slice(0, FULL - goesTo(sheet).lines.length);
    if (fits.length < list.length) setSay({ text: `A section holds up to ${FULL} questions. Choose or add another section for the rest.`, bad: true }); else setSay(undefined);
    change((s) => ({ ...s, briefs: { ...s.briefs, ...briefs }, parts: s.parts.map((p) => (p.key === dest ? { ...p, lines: [...p.lines, ...fits] } : p)) }));
  };
  const addBriefs = (l: Brief[]) => add(l.map((q) => taskFor(q as Known)), Object.fromEntries(l.map((q) => [q.id, q])));
  const flip = (q: Brief) => { const l = sheet && linesOf(sheet).find((x) => refOf(x.task) === q.id); if (l) change((s) => without(s, l.key)); else addBriefs([q]); };
  const swap = (l: Line, q: Brief) => change((s) => setLine({ ...s, briefs: { ...s.briefs, [q.id]: q } }, l.key, (x) => ({ ...x, task: taskFor(q as Known), v: undefined })));
  const beside = (l: Line, q: Brief) => change((s) => ({ ...s, briefs: { ...s.briefs, [q.id]: q }, parts: s.parts.map((p) => { const i = p.lines.findIndex((x) => x.key === l.key); return i < 0 || p.lines.length >= FULL ? p : { ...p, lines: [...p.lines.slice(0, i + 1), line(taskFor(q as Known)), ...p.lines.slice(i + 1)] }; }) }));
  const editLine = async (l: Line) => {
    if (l.task.kind === 'own') return setEditing({ key: l.key, own: l.task });
    if (l.task.kind === 'design') return setEditing({ key: l.key, design: l.task });
    const ref = refOf(l.task);
    if (!ref || !sheet) return;
    if (l.task.kind === 'mine') return setEditing({ key: l.key, q: { ...(sheet.briefs[ref] ?? pool.find((x) => x.id === ref)!), mine: true } });
    const q = await run('edit', () => lessons<Brief>(client, 'copy_question', { question: ref }));
    if (q) { const own = { ...q, mine: true }; swap(l, own); setEditing({ key: l.key, q: own }); }
  };

  const request: AutoAsk = ask ?? { rules: { ...RULES, marks: sheet && ['do_now', 'knowledge_check', 'plenary'].includes(sheet.type) ? undefined : sheet?.type === 'mock' ? 60 : sheet?.type === 'unit_test' ? 50 : 20, questions: sheet && ['do_now', 'knowledge_check', 'plenary'].includes(sheet.type) ? USUAL_QUESTIONS[sheet.type] : undefined, sections: sheet && ['mock', 'unit_test'].includes(sheet.type) ? 'ab' : 'one' }, places: f.places, unit: unitOf(f.places, bank) || undefined, seed: Math.floor(Math.random() * 1e5) };
  const inPlace = (q: Brief) => { const u = request.unit || bank?.units[0]?.id; return request.places.length ? request.places.some((p) => isIn(q, p)) : !u || isIn(q, placeKey.unit(u)); };
  const held = (s: Sheet) => linesOf(s).filter((l) => l.lock || (l.task.kind !== 'bank' && l.task.kind !== 'mine'));
  const build = (again: boolean) => {
    if (!sheet || !bank) return;
    const stay = held(sheet), knownOf = (l: Line) => pool.find((q) => q.id === refOf(l.task)), other = stay.filter((l) => !knownOf(l));
    const seed = request.seed + (again || notes ? 1 : 0), loose = linesOf(sheet).filter((l) => !stay.includes(l));
    const from = pool.filter((q) => inPlace(q) && q.kind !== undefined);
    const aims = sheet.parts.filter((p) => p.target);
    if (aims.length) {
      // Each section is filled to its own target. Sections without one are left alone.
      const rest = sheet.parts.filter((p) => !p.target).flatMap((p) => p.lines), brief = (l: Line[]) => l.flatMap((x) => knownOf(x) ?? []);
      const fixed = (p: Sheet['parts'][number]) => p.lines.filter((l) => stay.includes(l)), own = (p: Sheet['parts'][number]) => fixed(p).filter((l) => !knownOf(l)), ownMarks = (p: Sheet['parts'][number]) => own(p).reduce((n, l) => n + marksOf(l.task), 0);
      const fill = (avoid?: Set<string>) => generateSections(from, request.rules, aims.map((p) => ({ key: p.key, name: partLabel(p, sheet.parts.indexOf(p)), marks: p.target!.marks && Math.max(0, p.target!.marks - ownMarks(p)), questions: p.target!.questions && Math.max(0, p.target!.questions - own(p).length), locked: brief(fixed(p)) })), { beside: brief(rest), seed, avoid });
      let got = fill(again ? new Set(loose.filter((l) => !rest.includes(l)).flatMap((l) => refOf(l.task) ?? [])) : undefined);
      if (again && got.notes.length) { const wider = fill(); if (wider.marks > got.marks) { got = wider; got.notes.push('Some of the same questions are used again, because the bank has no others on these topics.'); } }
      const nextAsk = { ...request, seed };
      setAsk(nextAsk); setNotes(got.notes);
      change((s) => ({ ...s, auto: nextAsk, briefs: { ...s.briefs, ...Object.fromEntries([...got.lists.values()].flatMap((l) => l.map((q) => [q.id, q]))) },
        parts: s.parts.map((p) => (got.lists.has(p.key) ? { ...p, lines: [...got.lists.get(p.key)!.map((q) => fixed(p).find((l) => refOf(l.task) === q.id) ?? line(taskFor(q))), ...own(p)].slice(0, FULL) } : p)) }));
      if (!narrow()) setMode('paper');
      return;
    }
    const make = (avoid?: Set<string>) => generate(from, request.rules, { locked: stay.flatMap((l) => { const q = knownOf(l); return q ? [q] : []; }), seed, avoid, inside: isIn, name: (p) => placeName(p, bank) });
    let plan = make(again ? new Set(loose.flatMap((l) => refOf(l.task) ?? [])) : undefined);
    const wanted = request.rules.marks ?? 0;
    if (again && plan.marks < wanted) { const wider = make(); if (wider.marks > plan.marks) { plan = wider; plan.notes.push('Some of the same questions are used again, because the bank has no others on these topics.'); } }
    const nextAsk = { ...request, seed };
    setAsk(nextAsk); setNotes(plan.notes);
    const parts = plan.sections.map((s, i) => part({ id: sheet.parts[i]?.id, title: s.title, letter: s.letter, intro: sheet.auto ? sheet.parts[i]?.intro ?? '' : '', lines: s.list.map((q) => stay.find((l) => refOf(l.task) === q.id) ?? line(taskFor(q))) }));
    if (other.length) parts[parts.length - 1].lines.push(...other);
    if (parts.some((p) => p.lines.length > FULL)) { // too many for one activity: carried into the next section
      for (let i = 0; i < parts.length; i++) if (parts[i].lines.length > FULL) parts.splice(i + 1, 0, part({ lines: parts[i].lines.splice(FULL) }));
    }
    change((s) => ({ ...s, minutes: request.rules.minutes || undefined, auto: nextAsk, parts, briefs: { ...s.briefs, ...Object.fromEntries(plan.sections.flatMap((x) => x.list.map((q) => [q.id, q]))) } }));
    if (!narrow()) setMode('paper');
  };
  const usePaperAs = async (paperId: string, name: string) => {
    if (!sheet) return;
    const full = await run('paper', () => paperExport<FullPaper>(client, 'paper', { id: paperId }));
    // Section marks the teacher has set stay, so the paper is compared with them.
    if (full && narrow()) setShowLeft(false);
    if (full) change((s) => ({ ...s, title: s.title || `${full.unit.code} ${name}`.slice(0, 120), minutes: full.paper.minutes, parts: partsOfPaper(full).map((p) => ({ ...p, target: s.parts.find((x) => x.target && x.letter === p.letter)?.target })), paper: { ...s.paper, subtitle: full.paper.title } }));
  };

  // -------------------------------------------------- leaving the page
  const act = (job: (r: LessonRow) => void | Promise<unknown>, finished = true) => async () => {
    if (!linesOf(sheet!).length) { setSay({ text: 'Add a question first.', bad: true }); return; }
    const r = await saver.save();
    if (!r) return;
    if (finished) void paperExport(client, 'draft', { id: r.id, on: false }).catch(() => undefined);
    await job(r);
  };
  const copyAs = (kind: 'assessment' | 'template') => act(async (r) => {
    const x = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: r.id, kind, title: kind === 'template' ? r.title : undefined }), kind === 'template' ? 'Saved under Saved templates.' : '');
    if (x && kind === 'assessment') navigate('/teacher/assessments/new?edit=' + x.id);
  }, false);
  const alternative = act(async (r) => {
    const x = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: r.id, kind: 'assessment', title: `${r.title.replace(/ \(version [B-Z]\)$/, '')} (version ${String.fromCharCode((/ \(version ([B-Z])\)$/.exec(r.title)?.[1].charCodeAt(0) ?? 65) + 1)})`.slice(0, 120) }));
    if (x) navigate(`/teacher/assessments/new?edit=${x.id}&again=1`);
  }, false);
  // The copy made for an alternative paper swaps its questions as soon as it opens.
  const again = params.get('again') === '1', swapped = useRef(false);
  useEffect(() => { if (again && sheet?.id && ready && !swapped.current) { swapped.current = true; setLeft('auto'); build(true); setParams({ edit: sheet.id }, { replace: true }); } }); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest('input, textarea, select, [role=dialog]')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' || k === 'y') { e.preventDefault(); if (k === 'y' || e.shiftKey) redo(); else undo(); }
      if (k === 's') { e.preventDefault(); void saver.save(); }
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [undo, redo, saver]);

  // ------------------------------------------------------------ screen
  if (!sheet) return (
    <Screen title="Create assessment" className="pp-screen">
      <header className="ls-bar"><Link className="icon-btn" aria-label="Assessments" to="/teacher/assessments"><ArrowLeft size={18} /></Link><span className="ls-title"><strong>{edit ? 'Opening the paper…' : 'Create assessment'}</strong></span><span className="ls-space" /><ThemeControls /></header>
      <main className="ls-main hw tw pb-start">{say && <Note note={say} />}
        {!edit && <><h1>What are you making?</h1><ul className="tw-choices pb-kinds">{ASSESS_TYPES.map((k) => <li key={k}><button type="button" onClick={() => { loaded.current = true; start(emptySheet(k)); }}><span><b>{ASSESS[k].name}</b><small>{ASSESS[k].note}</small></span></button></li>)}</ul>
          <p className="ls-soft">Every type can be printed, exported to Word or PDF, and assigned online. You can change the type later. <Link to={`/teacher/assessments/steps?${params}`}>Build it step by step instead</Link></p></>}</main>
    </Screen>
  );
  const offTarget = !linesOf(sheet).length ? [] : sheet.parts.flatMap((p, i) => { const gap = p.target && gapOf(countOf(p, marksOf).over); return gap ? [`${partLabel(p, i)}: ${gap}`] : []; });
  const newOne = () => { void saver.save(); navigate('/teacher/assessments/new'); if (!edit) { loaded.current = false; start(undefined); } };
  const drawn = known.filter((q) => pool.find((x) => x.id === q.id)?.paper);
  const lines = linesOf(sheet), empty = !lines.length, off = !source || !!files.busy || waiting, stay = held(sheet).length;
  const state = { new: 'Not saved yet', waiting: 'Saving soon', saving: 'Saving…', saved: 'Saved', failed: 'Not saved', clash: 'Not saved' }[saver.state];
  const problem = say ?? note ?? (poolError ? { text: poolError, bad: true } : saver.state === 'failed' ? { text: `This paper has not been saved. ${saver.text}`, bad: true } : files.error || paper.error ? { text: files.error || paper.error, bad: true } : undefined);
  const item = (Icon: typeof Copy, text: string, go: () => void, close: () => void, disabled = empty) => <button key={text} type="button" className="st-item" disabled={disabled} onClick={() => { close(); go(); }}><Icon size={16} /> {text}</button>;
  const over = (page: number, scale: number) => {
    const where = paper.made?.where ?? [];
    if (which === 'scheme' || which === 'booklet' || !where.length || page < where[0].page || page > where[where.length - 1].page + 1) return null;
    const here = where.filter((w) => w.page === page), before = [...where].reverse().find((w) => w.page < page), end = 842 - 46;
    const spots = [...(before && (!here.length || here[0].y > 90) ? [{ id: before.id, y: 46, on: false }] : []), ...here.map((w) => ({ id: w.id, y: w.y - 3, on: true }))];
    return spots.map((w, i) => {
      const l = lines.find((x) => x.key === w.id), n = labels.get(w.id);
      if (!l) return null;
      const bottom = (spots[i + 1]?.y ?? end) - 2, on = picked === w.id;
      return (
        <div key={w.id + i} className={'pb-spot' + (on ? ' on' : '')} style={{ top: w.y * scale, height: Math.max(14, bottom - w.y) * scale }}>
          <button type="button" className="pb-hit" aria-label={`Question ${n}`} aria-pressed={on} onClick={() => pick(on ? '' : w.id)} />
          {l.lock && !on && <Lock className="pb-lock" size={15} aria-label="Locked" />}
          {on && w.on && <span className="pb-tools" role="toolbar" aria-label={`Question ${n}`}>
            <button type="button" title="Move up" aria-label="Move up" onClick={() => change((s) => shift(s, l.key, -1))}><ArrowUp size={16} /></button>
            <button type="button" title="Move down" aria-label="Move down" onClick={() => change((s) => shift(s, l.key, 1))}><ArrowDown size={16} /></button>
            <button type="button" title={l.lock ? 'Unlock' : 'Lock'} aria-label={l.lock ? 'Unlock' : 'Lock'} aria-pressed={!!l.lock} onClick={() => change((s) => setLine(s, l.key, (x) => ({ ...x, lock: !x.lock || undefined })))}>{l.lock ? <Lock size={16} /> : <LockOpen size={16} />}</button>
            <button type="button" title="Duplicate" aria-label="Duplicate" onClick={() => change((s) => repeat(s, l.key))}><Copy size={16} /></button>
            <button type="button" title="Edit" aria-label="Edit" onClick={() => void editLine(l)}><Pencil size={16} /></button>
            <button type="button" title="Remove" aria-label="Remove" onClick={() => change((s) => without(s, l.key))}><Trash2 size={16} /></button></span>}
        </div>
      );
    });
  };
  const tabs = <T extends string>(name: string, list: [T, string][], now: T, set: (t: T) => void, shut?: () => void) => <div className="pb-tabs" role="group" aria-label={name}>{list.map(([k, t]) => <button key={k} type="button" aria-pressed={now === k} onClick={() => set(k)}>{t}</button>)}{shut && <button type="button" className="pb-shut" aria-label="Close this panel" onClick={shut}><X size={19} /></button>}</div>;
  return (
    <Screen title={sheet.title || autoTitle} className="pp-screen pb-screen">
      <header className="ls-bar pb-bar hw">
        <Link className="icon-btn" aria-label="Assessment library" to="/teacher/assessments/library" onClick={() => void saver.save()}><ArrowLeft size={18} /></Link>
        <label className="pb-name"><span className="sr-only">Title</span><input value={sheet.title} maxLength={120} placeholder={autoTitle} onChange={(e) => change((s) => ({ ...s, title: e.target.value }), 'title')} /></label>
        <small className={'pb-saved' + (saver.state === 'failed' || saver.state === 'clash' ? ' bad' : '')} role="status">{state}</small>
        <span className="pb-pair"><button type="button" className="icon-btn" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo}><Undo2 size={18} /></button><button type="button" className="icon-btn" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={redo}><Redo2 size={18} /></button></span>
        <span className="ls-space" />
        <button type="button" className="hw-btn pb-wide" disabled={off} onClick={act(() => files.word(which)())}><FileType size={16} /> Export Word</button>
        <button type="button" className="hw-btn pb-wide" disabled={off} onClick={act(() => files.pdf(which)())}><FileText size={16} /> Export PDF</button>
        <button type="button" className="hw-btn pb-wide" disabled={off} onClick={act(() => files.print(which)())}><Printer size={16} /> Print</button>
        <button type="button" className="action primary" disabled={empty || saver.state === 'saving'} onClick={act(() => { const say = [...(offTarget.length ? [`This does not match your section marks yet. ${offTarget.join('. ')}.`] : []), ...(drawn.length ? [`${count(drawn.length, 'drawing task')} worth ${count(drawn.reduce((n, q) => n + q.marks, 0), 'mark')} will be on paper only. Students cannot do ${drawn.length === 1 ? 'it' : 'them'} online.`] : [])]; if (say.length) setSay({ text: say.join(' ') }); setPop('set'); })}><Send size={16} /> Assign online</button>
        <Menu name="More actions" className="icon-btn" side="right" label={<MoreHorizontal size={19} />}>{(close) => <>
          {narrow() && <>{item(FileType, 'Export Word', () => void act(() => files.word(which)())(), close, off)}{item(FileText, 'Export PDF', () => void act(() => files.pdf(which)())(), close, off)}{item(Printer, 'Print', () => void act(() => files.print(which)())(), close, off)}</>}
          {item(FileArchive, 'Complete pack (ZIP)', () => void act(() => files.pack())(), close, off)}
          {item(Save, 'Save to the library', () => void act(() => setSay({ text: 'Saved in My assessments.' }))(), close)}
          {item(Copy, 'Duplicate', () => void copyAs('assessment')(), close)}{item(Files, 'Make an alternative paper', () => void alternative(), close)}
          {item(PencilLine, 'Enter marks from paper', () => void act(() => setPop('marks'))(), close, off)}
          {item(LayoutTemplate, 'Save as a template', () => void copyAs('template')(), close)}{item(CopyPlus, 'Add to a lesson', () => void act(() => setPop('lesson'))(), close)}
          {item(Plus, 'Start a new one', newOne, close, false)}</>}</Menu>
        <ThemeControls />
      </header>
      {(problem || files.busy || bodyError) && <div className="pb-note hw">{files.busy ? <p className="hw-notice" role="status">{files.busy}…</p> : bodyError ? <p className="hw-alert" role="alert">{bodyError} <button type="button" className="hw-quiet" onClick={retry}>Try again</button></p> : <Note note={problem} />}{say && <button type="button" className="hw-quiet" onClick={() => setSay(undefined)}>Close</button>}</div>}
      {saver.state === 'clash' && <p className="hw-alert pb-note" role="alert">{saver.text} <button type="button" className="hw-btn" onClick={() => location.reload()}>Open the newer one</button> <button type="button" className="hw-btn" onClick={() => settle((s) => ({ ...s, id: undefined, title: `${s.title || autoTitle} (copy)`.slice(0, 120) }))}>Keep mine as a copy</button></p>}
      <div className={'pb-main hw' + (showLeft ? ' l' : '') + (showRight ? ' r' : '')}>
        {showLeft && <aside className="pb-side tw" aria-label="Add questions">
          {tabs<LeftTab>('Add questions', [['bank', 'Question bank'], ['auto', 'Build for me'], ['more', 'More']], left, setLeft, () => setShowLeft(false))}
          {left !== 'auto' && sheet.parts.length > 1 && <label className="pb-into">Add to<select value={goesTo(sheet).key} onChange={(e) => setInto(e.target.value)}>{sheet.parts.map((p, i) => <option key={p.key} value={p.key} disabled={p.lines.length >= FULL}>{partLabel(p, i)} ({countOf(p, marksOf).marks}{p.target?.marks ? ` of ${p.target.marks}` : ''} marks)</option>)}</select></label>}
          <div className="pb-scroll" key={left}>{!bank || !ready ? !poolError && <p role="status">Loading the question bank…</p>
            : left === 'bank' ? <BankBrowser bank={bank} pool={pool} f={f} set={setF} picked={known} flip={flip} more classes={!!classId} look={(q) => ((q as Known).paper ? <PaperOnly id={q.id} /> : undefined)} />
            : left === 'auto' ? <Auto bank={bank} ask={request} onAsk={(a) => { setAsk(a); setNotes(undefined); }} onBuild={build} notes={notes} parts={sheet.parts} onSections={() => setPop('sections')} locked={stay} loose={lines.length - stay} classes={!!classId} ready={ready} />
            : <More key="more" start={params.get('way') ?? ''} classId={classId} type={sheet.type} skip={sheet.id} used={lines.flatMap((l) => refOf(l.task) ?? [])} busy={!empty} working={!!busy} onPaper={usePaperAs}
                onBriefs={addBriefs} onTasks={(t, b) => add(t, b)} unit={about.unit ?? unitOf(f.places, bank)} />}</div></aside>}
        <main className="pb-mid"><h1 className="sr-only">{sheet.title || autoTitle}</h1>
          <div className="pb-centre">
            <span className="pb-pair"><button type="button" className="icon-btn" aria-pressed={showLeft} aria-label="Question bank panel" title="Question bank" onClick={() => { setShowLeft(!showLeft); if (narrow()) setShowRight(false); }}><PanelLeft size={18} /></button></span>
            {tabs<'paper' | 'order'>('View', [['paper', 'Paper'], ['order', 'Questions']], mode, setMode)}
            {mode === 'paper' && <label className="pb-doc"><span className="sr-only">Document</span><select value={which} onChange={(e) => setWhich(e.target.value as Which)}>{(['student', ...(setup.answers === 'booklet' ? ['booklet' as const] : []), 'scheme', 'answers', ...(SMALL.includes(sheet.type) ? ['both' as const] : [])] as Which[]).map((w) => <option key={w} value={w}>{WHICH[w]}</option>)}</select></label>}
            <span className="ls-space" /><span className="pb-sum"><b>{total}</b> {total === 1 ? 'mark' : 'marks'}<i /><b>{lines.length}</b> {lines.length === 1 ? 'question' : 'questions'}<i /><b>{minutes}</b> min</span>
            <button type="button" className="icon-btn" aria-pressed={showRight} aria-label="Settings panel" title="Settings" onClick={() => { setShowRight(!showRight); if (narrow()) setShowLeft(false); }}><PanelRight size={18} /></button>
          </div>
          <SectionBar sheet={sheet} marksOf={marksOf} empty={empty} onSet={() => setPop('sections')} onPreview={() => setLooking(picked && lines.some((l) => l.key === picked) ? picked : lines[0].key)} onClear={() => setPop('clear')} />
          {empty ? <div className="pb-empty"><h2>No questions yet</h2><p>Tick questions in the question bank, or say what you need and have the paper built for you. Set the section marks first and each section is filled to match.</p><p className="hw-chips"><button type="button" className="action primary" onClick={() => { setLeft('auto'); setShowLeft(true); }}>Build for me</button><button type="button" className="hw-btn" onClick={() => { setLeft('bank'); setShowLeft(true); }}>Choose questions</button></p></div>
            : mode === 'order' ? <Arrange sheet={sheet} change={change} bank={bank} labels={labels} picked={picked} onPick={(k) => (narrow() ? setLooking(k) : pick(k))} onLook={setLooking} />
            : <Viewer pdf={paper.pdf} busy={paper.busy || waiting} target={target} over={over} />}
        </main>
        {showRight && <aside className="pb-side right tw" aria-label="Settings">
          {tabs<RightTab>('Settings', [['about', 'Summary'], ['paper', 'Paper'], ['question', 'Question']], right, setRight, () => setShowRight(false))}
          <div className="pb-scroll" key={right}>{right === 'paper' ? <PaperSettings setup={setup} onChange={setLook} which={which} small={SMALL.includes(sheet.type)} />
            : right === 'question' ? (current && bank ? <QuestionPanel key={current.key} l={current} sheet={sheet} change={change} bank={bank} pool={pool} label={labels.get(current.key) ?? ''} first={sheet.parts.every((p) => !p.lines.length || p.lines[0] === current || !p.lines.includes(current)) && sheet.parts.some((p) => p.lines[0] === current)} onSwap={swap} onAdd={beside} onEdit={(l) => void editLine(l)} /> : <p>Choose a question on the paper to change its answer space, move it, or swap it for another.</p>)
            : <section className="pb-about">
                <label>Type<select value={sheet.type} onChange={(e) => { const t = e.target.value as Assess; change((s) => ({ ...s, type: t, delivery: ASSESS[t].delivery })); }}>{ASSESS_TYPES.map((k) => <option key={k} value={k}>{ASSESS[k].name}</option>)}</select></label>
                <label>Class<select value={classId} onChange={(e) => setClassId(e.target.value)}><option value="">Any class</option>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <label>Time in minutes<input type="number" min={1} max={300} value={sheet.minutes ?? ''} placeholder={`About ${guess}`} onChange={(e) => change((s) => ({ ...s, minutes: e.target.value ? Math.max(1, Math.min(300, Math.round(+e.target.value) || 1)) : undefined }), 'minutes')} /></label>
                {!empty && <Facts sheet={sheet} known={known} bank={bank} total={total} pages={which === 'student' ? paper.pdf?.numPages : undefined} />}
                {(offTarget.length > 0 || wrong.length > 0 || giveaways.length > 0) && <><h3>To check</h3><ul className="pb-checks">{offTarget.map((x) => <li key={x}>{x}.</li>)}{wrong.map((x, i) => <li key={i}><button type="button" className="hw-quiet" onClick={() => { const k = [...labels].find(([, v]) => v === x.label)?.[0]; if (k) goTo(k); }}>Question {x.label}</button> {x.text}</li>)}
                  {giveaways.map((g, i) => <li key={'g' + i}><button type="button" className="hw-quiet" onClick={() => goTo(g.teller)}>Question {labels.get(g.teller)}</button> contains “{g.word}”, which answers question {labels.get(g.answer)}.</li>)}</ul></>}
                <details><summary>Learning objectives</summary><label>One on each line<textarea rows={4} maxLength={3000} value={sheet.objectives} onChange={(e) => change((s) => ({ ...s, objectives: e.target.value }), 'aims')} /></label></details>
                <details><summary>When it is taken online</summary><DeliveryForm type={sheet.type} mode={sheet.delivery.mode ?? ASSESS[sheet.type].use} value={sheet.delivery} onChange={(delivery) => change((s) => ({ ...s, delivery }), 'delivery')} />{sheet.id && <StartButton lesson={sheet.id} make={async () => (await saver.save())?.id} label="Launch live now" />}</details>
              </section>}</div></aside>}
      </div>
      {pop === 'set' && sheet.id && <SetWork lesson={sheet.id} title={sheet.title || autoTitle} assess={sheet.type} classId={classId || undefined} delivery={{ ...sheet.delivery }} onClose={() => setPop('')} />}
      {pop === 'sections' && <SectionMarks sheet={sheet} unit={about.unit ?? undefined} marksOf={marksOf} onClose={() => setPop('')} onSave={(parts, mins) => { change((s) => ({ ...s, parts, ...(mins ? { minutes: mins } : {}) })); setPop(''); }} />}
      {pop === 'clear' && <ClearPaper sheet={sheet} onClose={() => setPop('')} onNew={() => { setPop(''); newOne(); }} onClear={(keep) => { change((s) => cleared(s, keep)); setPicked(''); setAsk(undefined); setNotes(undefined); setPop(''); setSay({ text: 'Cleared. Press Undo at the top to bring everything back.' }); }} />}
      {looking && lines.some((l) => l.key === looking) && <Look sheet={sheet} bank={bank} labels={labels} start={looking} onClose={() => setLooking('')} drawing={(id) => (id && drawn.some((q) => q.id === id) ? <PaperOnly id={id} /> : undefined)} />}
      {pop === 'marks' && sheet.id && fresh && <StartMarks what={{ lesson: sheet.id }} title={sheet.title || autoTitle} load={async () => fresh} onClose={() => setPop('')} />}
      {pop === 'lesson' && sheet.id && <AddTo kind="lesson" what={{ assessment: sheet.id }} name={`“${sheet.title || autoTitle}”`} about={{ unit: about.unit, specs: about.specs, details: { topics: about.topics, subtopics: about.subtopics } }} onClose={() => setPop('')} />}
      {editing?.q && bank && <EditMyQuestion brief={editing.q} bank={bank} onClose={() => setEditing(undefined)} onSaved={(b) => { change((s) => setLine({ ...s, briefs: { ...s.briefs, [b.id]: b } }, editing.key, (x) => ({ ...x, task: taskFor({ ...b, mine: true } as Known), v: undefined }))); setEditing(undefined); }} />}
      {editing?.own && <OwnQuestion draft={(editing.own.q as { draft?: never }).draft} onClose={() => setEditing(undefined)} onSave={(q: Own) => { change((s) => setLine(s, editing.key, (x) => ({ ...x, task: { ...x.task, kind: 'own', q } as Task }))); setEditing(undefined); }} />}
      {editing?.design && <DesignTaskForm task={editing.design} onClose={() => setEditing(undefined)} onSave={(t) => { change((s) => setLine(s, editing.key, (x) => ({ ...x, task: t }))); setEditing(undefined); }} />}
    </Screen>
  );
}

/** A drawing task and what it is marked on. */
function PaperOnly({ id }: { id: string }) {
  const { client } = useLearning(), [row, setRow] = useState<QuestionRow>(), [error, setError] = useState('');
  useEffect(() => { let stop = false; paperExport<{ questions: QuestionRow[] }>(client, 'questions', { list: [{ id }] }).then((r) => !stop && setRow(r.questions[0]), (e: Error) => !stop && setError(e.message)); return () => { stop = true; }; }, [client, id]);
  const i = row && rowToItem(row);
  return <div className="bk-scheme">{error ? <p role="alert">{error}</p> : !i ? <p role="status">Loading…</p> : <><p>{i.prompt}</p>{i.kind === 'practical' && <>{i.brief && <p>{i.brief}</p>}{!!i.requirements.length && <ul>{i.requirements.map((x) => <li key={x}>{x}</li>)}</ul>}<h4>Mark points</h4><ul>{i.criteria.map((c) => <li key={c.id}>{c.text}</li>)}</ul></>}<p className="ls-soft">This drawing task is for paper. It is left out when the work is set online.</p></>}</div>;
}

/** What the paper covers, counted from the questions on it. */
function Facts({ sheet, known, bank, total, pages }: { sheet: Sheet; known: Brief[]; bank?: ReturnType<typeof useBank>['bank']; total: number; pages?: number }) {
  const by = (key: (q: Brief) => string | undefined | null) => { const m = new Map<string, number>(); for (const l of linesOf(sheet)) { const q = known.find((x) => x.id === refOf(l.task)), k = q ? key(q) : 'Your own tasks'; if (k) m.set(k, (m.get(k) ?? 0) + describe(l.task, sheet.briefs, bank).marks); } return [...m]; };
  const Bars = ({ name, list }: { name: string; list: [string, number][] }) => <><h3>{name}</h3><ul className="pb-bars">{list.map(([k, n]) => <li key={k}><span>{k}</span><b>{count(n, 'mark')}</b><i style={{ width: `${total ? (n / total) * 100 : 0}%` }} /></li>)}</ul></>;
  return <>{pages !== undefined && <p>Prints on <b>{count(pages, 'page')}</b> of A4.</p>}
    <Bars name="Topics" list={by((q) => bank?.topics.find((t) => t.id === q.topic)?.title ?? 'Other').sort((a, b) => b[1] - a[1])} />
    {known.length > 0 && <Bars name="Difficulty" list={LEVELS.flatMap((l): [string, number][] => { const n = by((q) => LEVELS[q.difficulty - 1]).find(([k]) => k === l)?.[1]; return n ? [[l, n]] : []; })} />}</>;
}

type From = 'paper' | 'reuse' | 'past' | 'new' | 'upload' | 'task';
const FROM: [From, string, string][] = [
  ['paper', 'A full ExamPrep paper', 'Start from a published paper and change it'], ['reuse', 'Another assessment', 'Take questions from one you made before'], ['past', 'Previous learning', 'From earlier lessons, or what a class got wrong'],
  ['new', 'Write a question', 'Saved in My Question Bank'], ['upload', 'Import questions', 'From a spreadsheet or CSV file'], ['task', 'SQL, coding or design task', 'Practical tasks, with paper versions where there is one'],
];
const nameOf = (p: { series: keyof typeof SERIES_LABEL; number: number }) => `${SERIES_LABEL[p.series] ?? 'Paper'} ${p.number}`;
function More({ start, classId, type, skip, used, busy, working, unit, onPaper, onBriefs, onTasks }: {
  start: string; classId: string; type: Assess; skip?: string; used: string[]; busy: boolean; working: boolean; unit: string; onPaper: (id: string, name: string) => void; onBriefs: (l: Brief[]) => void; onTasks: (t: Task[], b?: Record<string, Brief>) => void;
}) {
  const { client } = useLearning(), { bank } = useBank(), [from, setFrom] = useState<From | ''>(start === 'own' ? 'new' : start === 'paper' || start === 'past' || start === 'reuse' ? start : '');
  const [papers, setPapers] = useState<{ id: string; series: keyof typeof SERIES_LABEL; number: number; title: string; marks: number; minutes: number }[]>(), [error, setError] = useState('');
  useEffect(() => { if (from === 'paper' && !papers) paperExport<NonNullable<typeof papers>>(client, 'papers').then(setPapers, (e: Error) => setError(e.message)); }, [from, papers, client]);
  let body: ReactNode = null;
  if (from === 'paper') body = error ? <Note note={{ text: error, bad: true }} /> : !papers ? <p role="status">Loading the papers…</p> : <><p className="ls-soft">Your copy can be changed. The published paper stays as it is.{busy && ' It takes the place of the questions you have now, and you can undo it.'}</p><ul className="tw-rows">{papers.map((p) => <li key={p.id}><span><b>{nameOf(p)}</b><small>{p.title} · {count(p.marks, 'mark')} · {p.minutes} min</small></span><button type="button" className="hw-btn" disabled={working} aria-label={`Use ${nameOf(p)}`} onClick={() => onPaper(p.id, nameOf(p))}>Use</button></li>)}</ul>{!papers.length && <p>No papers are published yet.</p>}</>;
  if (from === 'reuse') body = <Reuse skip={skip} onAdd={onTasks} />;
  if (from === 'past') body = <Retrieval classId={classId || undefined} count={USUAL_QUESTIONS[type]} used={used} onAdd={onBriefs} />;
  if (from === 'upload' && bank) body = <UploadQuestions bank={bank} unit={unit} onDone={onBriefs} />;
  if (from === 'task') body = <TaskList tasks={[]} briefs={{}} onBriefs={() => undefined} onChange={(t) => onTasks(t)} only={['sql', 'design', 'activity', 'craft', 'file']} />;
  return (
    <div className="pb-more">
      {from && from !== 'new' ? <><p><button type="button" className="hw-quiet" onClick={() => setFrom('')}><ArrowLeft size={15} /> All sources</button></p><h3>{FROM.find(([k]) => k === from)![1]}</h3>{body}</>
        : <ul className="tw-choices">{FROM.map(([k, name, text]) => <li key={k}><button type="button" onClick={() => setFrom(k)}><span><b>{name}</b><small>{text}</small></span></button></li>)}</ul>}
      {from === 'new' && bank && <NewMyQuestion bank={bank} unit={unit} onClose={() => setFrom('')} onSaved={(b) => { onBriefs([b]); setFrom(''); }} />}
    </div>
  );
}
