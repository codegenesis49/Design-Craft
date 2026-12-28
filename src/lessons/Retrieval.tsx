// Questions on what pupils have met before. A starter does not have to match
// the lesson it opens: it can come from an earlier lesson, a past assessment,
// known mistakes, or any topic. Suggestions use this class's own results, and
// the teacher decides what goes in.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Sparkles } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, useLessons, type Bank, type Brief, type Sources } from './api';
import { BankRow, togglePlace, treeOf } from './BankBrowser';
import { percent } from './marking';
import { placeKey, placeName, unitOf } from './questions';
import { useClasses } from './start';
import { useBank } from './Tasks';
import { Note, useAction } from './ui';

export type From = 'lesson' | 'taught' | 'assessment' | 'misconceptions' | 'topics' | 'mixed';
const FROM: [From, string, string][] = [
  ['lesson', 'A previous lesson', 'What pupils met in a lesson you choose'], ['taught', 'Topics already taught', 'Pick from what this class has covered'], ['assessment', 'A previous assessment', 'The points that lost most marks'],
  ['misconceptions', 'Known misconceptions', 'What this class got wrong before'], ['topics', 'Topics I choose', 'Anything on the course'], ['mixed', 'Mixed retrieval', 'Older topics, longest ago first'],
];
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
type About = { unit: string | null; specs: string[]; topics: string[]; subtopics: string[] };
/** The narrowest places a lesson covered, as choices the teacher can tick. */
const placesOf = (a: About) => (a.subtopics.length ? a.subtopics.map(placeKey.subtopic) : a.unit ? a.specs.map((s) => placeKey.spec(a.unit!, s)) : a.topics.map(placeKey.topic));
/** What the server needs to pick questions from those places. */
export function askFor(places: string[], bank: Bank) {
  const part = (k: string) => places.filter((p) => p.startsWith(k + '|')).map((p) => p.split('|'));
  const specs = part('s'), topics = part('t').map((p) => p[1]), units = part('u').map((p) => p[1]);
  return { subtopics: part('b').map((p) => p[1]), specs: specs.map((p) => p[2]), topics, unit: specs.length ? specs[0][1] : units[0] ?? (unitOf(places, bank) || undefined) };
}

export function Retrieval({ classId, lesson, count = 5, used, only, onAdd, verb = 'Add' }: {
  classId?: string; /** The lesson being planned, which is left out of the list. */ lesson?: string; count?: number; used: string[]; only?: From[]; onAdd: (l: Brief[]) => void; verb?: string;
}) {
  const { client } = useLearning();
  const { bank } = useBank();
  const { data: classes } = useClasses();
  const [cls, setCls] = useState<string>();
  const klass = cls ?? classId ?? classes?.[0]?.id ?? '';
  const { data, error } = useLessons<Sources>(client, 'sources', { class_id: klass || undefined, lesson });
  const [from, setFrom] = useState<From>(only?.[0] ?? 'lesson');
  const [which, setWhich] = useState('');
  const [places, setPlaces] = useState<string[]>([]);
  const [n, setN] = useState(count);
  const [found, setFound] = useState<Brief[]>([]);
  const [off, setOff] = useState<string[]>([]);
  const { busy, note, setNote, run } = useAction();
  const taught = useMemo(() => [...new Set((data?.taught ?? []).flatMap(placesOf))], [data]);
  const past = data?.assessments.find((a) => a.id === which);
  const earlier = data && [...data.taught.map((l) => ({ ...l, key: 'taught:' + l.id, note: `taught ${day(l.at)}` })), ...data.lessons.map((l) => ({ ...l, key: 'plan:' + l.id, note: 'your lesson' }))].filter((l) => placesOf(l).length);
  const chosen = earlier?.find((l) => l.key === which);
  const choices = from === 'lesson' ? (chosen ? placesOf(chosen) : []) : from === 'taught' ? taught : from === 'assessment' ? (past?.weak ?? []).map((w) => placeKey.spec(w.unit, w.spec)) : [];
  const needs = !['misconceptions', 'mixed'].includes(from);
  const change = (k: From) => { setFrom(k); setWhich(''); setPlaces([]); setFound([]); setOff([]); setNote(undefined); };
  const pick = (key: string) => { setWhich(key); setFound([]); const l = earlier?.find((x) => x.key === key), a = data?.assessments.find((x) => x.id === key); setPlaces(l ? placesOf(l) : a ? a.weak.map((w) => placeKey.spec(w.unit, w.spec)) : []); };
  async function choose(more = false) {
    if (!bank) return;
    const r = await run('pick', () => lessons<{ questions: Brief[]; note: string }>(client, 'pick', { mode: needs ? 'topic' : from, class_id: klass || undefined, count: more ? 1 : n, exclude: [...used, ...(more ? found.map((q) => q.id) : [])], ...(needs ? askFor(places, bank) : {}) }));
    if (!r) return;
    setNote(r.note ? { text: r.note } : undefined);
    setFound(more ? [...found, ...r.questions] : r.questions);
    if (!more) setOff([]);
  }
  const on = found.filter((q) => !off.includes(q.id));
  return (
    <section className="rt" aria-label="Previous learning">
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      {!classId && <label className="ls-inline">Class<select value={klass} onChange={(e) => { setCls(e.target.value); setFound([]); setWhich(''); setPlaces([]); }}>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="">No class</option></select></label>}
      <fieldset className="as-ways"><legend>{only ? 'Which earlier learning?' : 'Where should the questions come from?'}</legend>{FROM.filter(([k]) => !only || only.includes(k)).map(([k, name, text]) => <label key={k}><input type="radio" name="retrieval" checked={from === k} onChange={() => change(k)} /><span><b>{name}</b><small>{text}</small></span></label>)}</fieldset>
      {from === 'lesson' && (!earlier ? <p role="status">Loading…</p> : earlier.length ? <label>Lesson<select value={which} onChange={(e) => pick(e.target.value)}><option value="">Choose a lesson</option>{earlier.map((l) => <option key={l.key} value={l.key}>{l.title} ({l.note})</option>)}</select></label>
        : <p>Your earlier lessons appear here once their topics are set. Choose Topics I choose to pick any part of the course now.</p>)}
      {from === 'assessment' && data && (data.assessments.length ? <label>Assessment<select value={which} onChange={(e) => pick(e.target.value)}><option value="">Choose an assessment</option>{data.assessments.map((a) => <option key={a.id} value={a.id}>{a.title} ({day(a.at)}, {percent(a.rate)})</option>)}</select></label>
        : <p>Assessments this class has done and had marked appear here.</p>)}
      {from === 'assessment' && past && !past.weak.length && <p>No point in this assessment was below 70%, so there is nothing to go over again.</p>}
      {from === 'taught' && data && !taught.length && <p>Topics appear here after you teach a lesson to this class. <Link to="/teacher/lessons">Open My Lessons</Link></p>}
      {bank && choices.length > 0 && <fieldset className="rt-places"><legend>Topics to ask about</legend>{choices.map((p) => { const w = past?.weak.find((x) => placeKey.spec(x.unit, x.spec) === p); return <label key={p} className="ls-tick"><input type="checkbox" checked={places.includes(p)} onChange={() => setPlaces(places.includes(p) ? places.filter((x) => x !== p) : [...places, p])} /> {placeName(p, bank)}{w && ` (${percent(w.rate)})`}</label>; })}</fieldset>}
      {from === 'topics' && bank && <PlaceTree bank={bank} places={places} onChange={setPlaces} />}
      <p className="hw-chips"><label className="ls-inline">Questions<input type="number" min={1} max={20} value={n} onChange={(e) => setN(Math.max(1, Math.min(20, Math.round(Number(e.target.value)) || 1)))} /></label>
        <button type="button" className="hw-btn primary" disabled={!!busy || !bank || (needs && !places.length)} onClick={() => void choose()}><Sparkles size={16} /> {found.length ? 'Choose a new set' : 'Suggest questions'}</button>
        {found.length > 0 && <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void choose(true)}><RefreshCw size={15} /> One more</button>}</p>
      {bank && found.length > 0 && <><ul className="bk-list">{found.map((q) => <BankRow key={q.id} q={q} bank={bank} on={!off.includes(q.id)} flip={() => setOff(off.includes(q.id) ? off.filter((x) => x !== q.id) : [...off, q.id])} />)}</ul>
        <p><button type="button" className="action primary" disabled={!on.length} onClick={() => { onAdd(on); setFound([]); }}>{verb} {on.length} {on.length === 1 ? 'question' : 'questions'}</button></p></>}
    </section>
  );
}

/** Opens when something in it is chosen, and stays open when that is taken away. */
function Fold({ held, children }: { held: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(held);
  useEffect(() => { if (held) setOpen(true); }, [held]);
  return <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>{children}</details>;
}

/** The specification as a short list of tick boxes, one unit at a time. */
export function PlaceTree({ bank, places, onChange, unit: first }: { bank: Bank; places: string[]; onChange: (p: string[], unit: string) => void; unit?: string }) {
  const [unit, setUnit] = useState(() => unitOf(places, bank) || first || bank.units[0]?.id || '');
  const node = treeOf(bank).flatMap((c) => c.units).find((u) => u.key === placeKey.unit(unit));
  return (
    <div className="rt-tree"><label>Qualification and unit<select value={unit} onChange={(e) => { setUnit(e.target.value); onChange([], e.target.value); }}>{bank.courses.map((c) => <optgroup key={c.id} label={c.title}>{bank.units.filter((u) => u.course === c.id).map((u) => <option key={u.id} value={u.id}>{u.code} {u.title}</option>)}</optgroup>)}</select></label>
      <div className="rt-topics" role="group" aria-label="Topics">{node?.kids.map((t) => {
        const inner = t.kids.flatMap((s) => (s.kids.length ? s.kids : [s]));
        return <Fold key={t.key} held={places.includes(t.key) || inner.some((k) => places.includes(k.key)) || node.kids.length === 1}><summary>{t.code && !/^KS3/.test(t.code) ? t.code + ' ' : ''}{t.name}{inner.filter((k) => places.includes(k.key)).length > 0 && ` (${inner.filter((k) => places.includes(k.key)).length} chosen)`}</summary>
          {[t, ...inner].map((k) => <label key={k.key} className="ls-tick"><input type="checkbox" checked={places.includes(k.key)} onChange={() => onChange(togglePlace(places, k, k === t ? [node.key] : [node.key, t.key]), unit)} /> {k === t ? 'All of this topic' : `${k.code ? k.code + ' ' : ''}${k.name}`}</label>)}</Fold>;
      })}</div></div>
  );
}
