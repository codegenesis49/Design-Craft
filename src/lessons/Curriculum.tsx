// The curriculum library: every topic in one place, with something to read,
// words to learn, questions to try and things to make. Teachers also see
// lessons and guidance, which the server never sends to anyone else.
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, ClipboardList, FlaskConical, Layers, Printer, Zap } from 'lucide-react';
import { useLearning } from '../learning/session';
import { Curriculum as EarlierPage } from '../platform/Public';
import type { ScenarioRow } from '../examprep/content/map';
import { curriculum, message, useLoad, type Body, type LessonRow } from './api';
import { ART } from './art';
import { isAnswered } from './marking';
import type { Content } from './model';
import { StartButton } from './StartButton';
import { TaskView } from './TaskView';
import { Note } from './ui';
import '../homework/homework.css';
import './lessons.css';

type Index = {
  courses: { id: string; stage: string; title: string; unit: string | null }[];
  units: { id: string; course: string; code: string; title: string }[];
  topics: { id: string; unit: string; code: string; title: string }[];
  points: { unit: string; topic: string; code: string; title: string; elements?: string[]; page: boolean; questions: number; lessons: number }[];
};
type Topic = {
  unit: string; code: string; title: string; topic: string; course: string; elements: string[];
  body: { intro: string; sections: { heading: string; text: string; table?: Content['table']; art?: string; code?: string }[]; vocab: [string, string][]; links: { title: string; url: string }[] } | null;
  status: string | null;
  practice: string[];
  guidance?: { misconceptions?: string[]; teaching?: string[] };
  lessons?: LessonRow[];
  families?: { id: string; title: string; misconception: string }[];
};

export default function CurriculumPages() {
  const { pathname } = useLocation();
  const [base, rest] = pathname.split('/curriculum');
  const [, unit, spec] = rest.split('/').map(decodeURIComponent);
  const root = `${base}/curriculum`;
  return <div className="hw ls-curriculum">{unit && spec ? <TopicPage key={unit + spec} unit={unit} spec={spec} root={root} /> : <LibraryIndex root={root} />}</div>;
}

const COURSE = 'itcraft.curriculum.unit';
const OPEN = 'itcraft.curriculum.open';
function LibraryIndex({ root }: { root: string }) {
  const { client } = useLearning();
  const { data, error } = useLoad<Index>(() => curriculum<Index>(client), 'index');
  const [unit, setUnit] = useState(() => localStorage.getItem(COURSE) ?? '');
  const [find, setFind] = useState('');
  // Coming back from a topic finds the list as it was left.
  const [opened, setOpened] = useState<string[]>(() => (sessionStorage.getItem(OPEN) ?? '').split(' ').filter(Boolean));
  const keepOpen = (id: string, on: boolean) => setOpened((list) => {
    const next = on ? [...new Set([...list, id])] : list.filter((x) => x !== id);
    sessionStorage.setItem(OPEN, next.join(' '));
    return next;
  });
  useEffect(() => { document.title = 'Curriculum library · ITCraft Lab'; }, []);
  // Until the library is set up on the server, keep the page that was here.
  if (error) return <EarlierPage personal={root.startsWith('/dashboard')} />;
  if (!data) return <p role="status">Loading the curriculum…</p>;
  const at = data.units.find((u) => u.id === unit) ?? data.units.find((u) => u.id === 'j277-p1') ?? data.units[0];
  const words = find.trim().toLowerCase();
  const found = words ? data.points.filter((p) => `${p.code} ${p.title} ${data.topics.find((t) => t.id === p.topic)?.title}`.toLowerCase().includes(words)) : undefined;
  const line = (p: Index['points'][number]) => (
    <li key={p.unit + p.code}><Link className="hw-line" to={`${root}/${p.unit}/${encodeURIComponent(p.code)}`}>
      <b className="ls-code-tag">{p.code}</b><div><b>{p.title}</b><small>{[found && data.units.find((u) => u.id === p.unit)?.title, p.page && 'Read and Learn', p.questions > 0 && `${p.questions} ${p.questions === 1 ? 'question' : 'questions'}`, p.lessons > 0 && `${p.lessons} ${p.lessons === 1 ? 'lesson' : 'lessons'}`].filter(Boolean).join(' · ') || (p.elements?.length ? '' : 'Coming soon')}</small></div><ArrowRight size={17} aria-hidden="true" /></Link>
      {!found && !!p.elements?.length && <ul className="ls-subtopics">{p.elements.map((e) => <li key={e}>{e}</li>)}</ul>}</li>
  );
  const stages = [...new Set(data.courses.map((c) => c.stage))];
  return (
    <>
      <header className="hw-head"><div><h1>Curriculum library</h1><p>Choose a topic to read, practise and revise.</p></div>
        <label><span className="sr-only">Find a topic</span><input type="search" placeholder="Find a topic" value={find} onChange={(e) => setFind(e.target.value)} /></label></header>
      {found ? <section className="panel">{found.length ? <ul className="hw-list">{found.slice(0, 40).map(line)}</ul> : <p>No topic matches. Try a shorter word.</p>}</section> : (
        <>
          <div className="ls-courses">{stages.map((s) => <section key={s} aria-label={s}><small>{s}</small><span className="hw-chips">{data.courses.filter((c) => c.stage === s).flatMap((c) => data.units.filter((u) => u.course === c.id).map((u) => (
            <button key={u.id} type="button" className="hw-btn" aria-pressed={u.id === at?.id} onClick={() => { setUnit(u.id); localStorage.setItem(COURSE, u.id); }}>{c.id === 'ks3' ? c.title : `${c.title.split(' ')[0]} ${u.code}`}</button>
          )))}</span></section>)}</div>
          {at && <h2>{at.title}</h2>}
          {data.topics.filter((t) => t.unit === at?.id).map((t) => {
            const points = data.points.filter((p) => p.unit === t.unit && p.topic === t.id);
            return points.length > 0 && (
              <details className="panel ls-topic" key={t.id} open={opened.includes(t.unit + t.id)} onToggle={(e) => keepOpen(t.unit + t.id, e.currentTarget.open)}>
                <summary><h3>{/^\d/.test(t.code) || /^TA/.test(t.code) ? `${t.code} ` : ''}{t.title}</h3><small>{points.length} {points.length === 1 ? 'section' : 'sections'}</small></summary>
                <ul className="hw-list">{points.map(line)}</ul></details>
            );
          })}
        </>
      )}
    </>
  );
}

function TopicPage({ unit, spec, root }: { unit: string; spec: string; root: string }) {
  const { client } = useLearning();
  const { data: t, error } = useLoad<Topic | null>(() => curriculum<Topic | null>(client, unit, spec), unit + spec);
  useEffect(() => { if (t) document.title = `${t.title} · ITCraft Lab`; }, [t]);
  if (error) return <Note note={{ text: error, bad: true }} />;
  if (t === undefined) return <p role="status">Opening the topic…</p>;
  const back = <Link to={root} className="hw-quiet no-print"><ArrowLeft size={15} /> Curriculum library</Link>;
  if (!t) return <>{back}<h1>Topic not found</h1></>;
  const cs = t.course === 'j277';
  const links = [
    ...(t.body?.links ?? []).filter((l) => l.url.startsWith('#/')).map((l) => ({ to: l.url.slice(1), title: l.title, Icon: FlaskConical })),
    ...(cs ? [{ to: '/examprep/spec/j277?set=' + t.code, title: 'Exam practice', Icon: ClipboardList }, { to: '/examprep/spec/j277/flashcards', title: 'Flashcards', Icon: Layers }] : []),
    ...(t.course === 'j836-r050' ? [{ to: '/examprep/topics/' + t.topic, title: 'Exam practice', Icon: ClipboardList }, { to: '/examprep/flashcards', title: 'Flashcards', Icon: Layers }] : []),
  ];
  return (
    <>
      <header className="hw-head"><div>{back}<h1>{t.title}</h1><p className="ls-soft">{t.code}</p></div>
        {t.body && <button type="button" className="hw-btn no-print" onClick={() => window.print()}><Printer size={16} /> Print</button>}</header>
      {t.guidance && <TeacherPart t={t} />}
      {t.body ? (
        <article className="panel ls-read" aria-label="Read and Learn">
          <p className="ls-lead">{t.body.intro}</p>
          {t.body.sections.map((s) => {
            const Art = s.art ? ART[s.art] : undefined;
            return (
              <section key={s.heading}><h2>{s.heading}</h2>
                {s.text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
                {s.code && <pre className="ls-code"><code>{s.code}</code></pre>}
                {Art && <figure className="ls-art"><Art /></figure>}
                {s.table && <div className="hw-scroll"><table><thead><tr>{s.table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{s.table.rows.map((r, i) => <tr key={i}>{r.map((c, n) => <td key={n}>{c}</td>)}</tr>)}</tbody></table></div>}</section>
            );
          })}
        </article>
      ) : (
        <section className="panel"><h2>What you need to know</h2>{t.elements.length ? <ul className="ls-points">{t.elements.map((e) => <li key={e}>{e}</li>)}</ul> : <p>The reading for this topic is not ready yet. You can still practise it below.</p>}</section>
      )}
      {!!t.body?.vocab.length && <KeyWords words={t.body.vocab} />}
      {t.practice.length > 0 && <Practice ids={t.practice} />}
      {links.length > 0 && <section className="panel no-print"><h2>Keep going</h2><p className="hw-chips">{links.map((l) => <Link key={l.to + l.title} className="hw-btn" to={l.to}><l.Icon size={16} /> {l.title}</Link>)}</p></section>}
    </>
  );
}

function KeyWords({ words }: { words: [string, string][] }) {
  const [testing, setTesting] = useState(false);
  const [open, setOpen] = useState<string[]>([]);
  return (
    <section className="panel"><header className="hw-head"><h2>Key words</h2><button type="button" className="hw-btn no-print" aria-pressed={testing} onClick={() => { setTesting(!testing); setOpen([]); }}><Layers size={16} /> Test yourself</button></header>
      {testing && <p className="ls-soft">Say what each word means, then choose it to check.</p>}
      <dl className="ls-words">{words.map(([w, m]) => <div key={w}><dt>{w}</dt><dd>{testing && !open.includes(w) ? <button type="button" className="hw-quiet" onClick={() => setOpen([...open, w])}>Show the meaning<span className="sr-only"> of {w}</span></button> : m}</dd></div>)}</dl></section>
  );
}

/** Five questions at a time. Nothing here is sent to a teacher. */
function Practice({ ids }: { ids: string[] }) {
  const { client, user } = useLearning();
  const [round, setRound] = useState(0);
  const [rows, setRows] = useState<Body[]>();
  const [at, setAt] = useState(0);
  const [given, setGiven] = useState<any>();
  const [shown, setShown] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const order = useMemo(() => [...ids].sort(() => Math.random() - 0.5), [ids]);
  const size = 5;
  async function begin(n: number) {
    setBusy(true);
    setError('');
    try {
      const pick = order.slice((n * size) % order.length, ((n * size) % order.length) + size);
      const { data, error: failed } = (await client?.rpc('examprep_questions', { ids: pick })) ?? { data: null, error: true };
      if (failed || !data) throw new Error('The questions could not be loaded. Check your connection and try again.');
      const contexts = new Map((data.scenarios as (ScenarioRow & { id: string })[]).map((s) => [s.id, s]));
      const list = (data.questions as Body[]).map((q) => ({ ...q, context: q.scenario ? contexts.get(q.scenario) : undefined }));
      if (!list.length) throw new Error(data.limited ? 'You have opened today’s limit of questions. Come back tomorrow.' : user ? 'These questions are not available just now.' : 'Sign in to practise this topic.');
      setRows(list);
      setRound(n);
      setAt(0);
      setGiven(undefined);
      setShown(false);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const row = rows?.[at];
  return (
    <section className="panel ls-practice no-print" aria-label="Practice"><header className="hw-head"><h2>Check what you know</h2>{row && <span className="ls-soft">{at + 1} of {rows!.length}</span>}</header>
      {error && <p className="hw-alert" role="alert">{error}</p>}
      {!row ? <p className="hw-chips"><button type="button" className="action primary" disabled={busy} onClick={() => void begin(round)}><BookOpen size={16} /> {busy ? 'Loading…' : 'Try some questions'}</button><span className="ls-soft">Just for you. Your teacher does not see this.</span></p> : (
        <>
          <TaskView key={row.id} task={{ id: row.id ?? '', kind: 'question', body: row, marks: row.marks }} response={given} shown={shown} explained={shown} onChange={setGiven} />
          <p className="hw-chips">{!shown ? <button type="button" className="action primary" disabled={!isAnswered({ kind: 'question', body: row }, given)} onClick={() => setShown(true)}>Check my answer</button>
            : at < rows!.length - 1 ? <button type="button" className="action primary" onClick={() => { setAt(at + 1); setGiven(undefined); setShown(false); }}>Next <ArrowRight size={16} /></button>
              : <><b>That is the end of this set.</b>{ids.length > size && <button type="button" className="hw-btn primary" disabled={busy} onClick={() => void begin(round + 1)}>More questions</button>}</>}</p>
        </>
      )}
    </section>
  );
}

function TeacherPart({ t }: { t: Topic }) {
  const g = t.guidance!;
  return (
    <section className="panel ls-private no-print" aria-label="For teachers"><header className="hw-head"><h2>For teachers</h2><span className="ls-soft">Pupils do not see this box.</span></header>
      <p className="hw-chips"><Link className="hw-btn primary" to={`/teacher/do-now?unit=${t.unit}&spec=${encodeURIComponent(t.code)}`}><Zap size={16} /> Do Now on this topic</Link>
        <Link className="hw-btn" to={`/teacher/assignments/new?course=${t.course}&find=${encodeURIComponent(t.code)}&title=${encodeURIComponent(t.title)}`}><ClipboardList size={16} /> Set homework</Link></p>
      {!!t.lessons?.length && <><h3>Lessons</h3><ul className="hw-list">{t.lessons.map((l) => <li key={l.id}><div><Link to={'/teacher/lessons/edit/' + l.id}><b>{l.title}</b></Link><small>{[l.year_group, `${l.minutes} min`, l.library ? 'Ready-made' : 'My lesson'].filter(Boolean).join(' · ')}</small></div><Link className="hw-btn" to={'/teacher/lessons/print/' + l.id}><Printer size={16} /> Worksheet</Link><StartButton lesson={l.id} /></li>)}</ul></>}
      {(!!g.misconceptions?.length || !!g.teaching?.length || !!t.families?.length) && <details><summary>Teaching advice</summary>
        {!!g.misconceptions?.length && <><h3>Common misconceptions</h3><ul className="ls-points">{g.misconceptions.map((m) => <li key={m}>{m}</li>)}</ul></>}
        {!!g.teaching?.length && <><h3>How to teach it</h3><ul className="ls-points">{g.teaching.map((m) => <li key={m}>{m}</li>)}</ul></>}
        {!!t.families?.length && <><h3>Diagnostic questions</h3><ul className="ls-points">{t.families.map((f) => <li key={f.id}><b>{f.title}.</b> Finds: {f.misconception}</li>)}</ul></>}</details>}
    </section>
  );
}
