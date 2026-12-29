// Teacher: every pupil's ExamPrep results by class, with the leaderboard.
// Used on the dashboard and on its own page.
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, GraduationCap, Trophy } from 'lucide-react';
import { homework, type ClassRow } from '../../homework/api';
import { useLearning } from '../../learning/session';
import { useCatchUp } from '../../lessons/autoMark';
import { classTopics, minutes, classTotals, COURSES, ENOUGH, lastSeen, PERIODS, results, share, topicShare, weakest, type ClassResults as Data, type Course, type Period, type PupilDetail, type PupilRow, type Practice, type SetResult, type Tally, type TopicRow } from './api';
import { BoardList, LearnerDetail, Problem, SavedTick, Stats, useResults } from './parts';

const isPeriod = (v: string | null): v is Period => !!v && v in PERIODS;
const isCourse = (v: string | null): v is Course => !!v && v in COURSES;

function useFilters() {
  const [params, setParams] = useSearchParams();
  const set = (name: string, value: string) =>
    setParams((p) => { const next = new URLSearchParams(p); next.set(name, value); return next; }, { replace: true });
  const period = params.get('period');
  const course = params.get('course');
  return { group: params.get('class'), period: isPeriod(period) ? period : 'month' as Period, course: isCourse(course) ? course : undefined, set, query: params.toString() };
}

function PeriodPicker({ value, set }: { value: Period; set: (name: string, value: string) => void }) {
  return <select aria-label="Period" value={value} onChange={(e) => set('period', e.target.value)}>
    {Object.entries(PERIODS).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
  </select>;
}
function CoursePicker({ value, set }: { value: Course; set: (name: string, value: string) => void }) {
  return <select aria-label="Course" value={value} onChange={(e) => set('course', e.target.value)}>
    {Object.entries(COURSES).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
  </select>;
}

const Elsewhere = ({ list, set }: { list?: Course[]; set: (name: string, value: string) => void }) =>
  <>{list?.filter((c) => c in COURSES).map((c) => <p key={c}>There is also work for {COURSES[c]}. <button type="button" onClick={() => set('course', c)}>Show {COURSES[c]}</button></p>)}</>;

export function ClassExamPrep({ compact = false }: { compact?: boolean }) {
  const { client } = useLearning();
  const [classes, setClasses] = useState<ClassRow[]>();
  const [failed, setFailed] = useState('');
  const [tick, again] = useState(0);
  const { group, period, course, set } = useFilters();
  useEffect(() => {
    let live = true;
    homework<ClassRow[]>(client, 'classes').then((c) => live && (setClasses(c), setFailed('')), (e: Error) => live && setFailed(e.message));
    return () => { live = false; };
  }, [client, tick]);
  const current = classes?.find((c) => c.id === group) ?? classes?.find((c) => c.pupils.length) ?? classes?.[0];
  const { data, error, busy, load } = useResults<Data>(client, current ? 'class' : null, { class: current?.id, period, ...(course && { course }) });
  const shown = data && data.id === current?.id ? data : undefined;
  const totals = classTotals(shown?.pupils ?? []);
  const topicTotals = classTopics(shown?.pupils ?? []);
  const low = shown && weakest({ topics: topicTotals } as PupilRow, shown.topics);
  const Title = compact ? 'h2' : 'h1';
  return (
    <section className="er" aria-labelledby="er-class">
      <div className="er-head">
        <Title id="er-class">{compact && <GraduationCap size={22} aria-hidden="true" />} ExamPrep results</Title>
        {current && classes && (
          <div className="er-filters">
            <select aria-label="Class" value={current.id} onChange={(e) => set('class', e.target.value)}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {shown && <CoursePicker value={shown.course} set={set} />}
            <PeriodPicker value={period} set={set} />
            <button type="button" disabled={busy} onClick={load}>Refresh results</button>
          </div>
        )}
      </div>
      <Problem error={failed || error} retry={() => (failed ? again(tick + 1) : load())} />
      {classes && !current && (
        <div className="panel"><p>Create a class and share its invitation link. Each pupil’s ExamPrep marks and the class leaderboard then appear here.</p>
          <Link className="action primary" to="/teacher/classes">Create a class <ArrowRight size={16} aria-hidden="true" /></Link></div>
      )}
      {((!classes && !failed) || (current && !shown && !error)) && <p role="status">Loading results…</p>}
      {shown && !shown.pupils.length && (
        <div className="panel"><p>Nobody has joined {shown.name} yet. Share the invitation link with your pupils.</p><Link className="action primary" to="/teacher/classes">Open My Classes <ArrowRight size={16} aria-hidden="true" /></Link></div>
      )}
      {shown && shown.pupils.length > 0 && (
        <div className="er-stack" aria-busy={busy}>
          <Elsewhere list={shown.other} set={set} />
          <Stats items={[
            [`${totals.active} of ${shown.pupils.length}`, 'Pupils answering questions'],
            [totals.questions.toLocaleString('en-GB'), 'Questions answered'],
            [totals.percent === null ? '–' : totals.percent + '%', 'Marks won first time'],
            [low ? `${low.topic.code} · ${low.percent}%` : '–', 'Weakest topic'],
          ]} />
          <div className="er-class">
            <PupilTable data={shown} totals={topicTotals} compact={compact} query={new URLSearchParams({ class: shown.id, course: shown.course, period }).toString()} />
            <section className="panel" aria-labelledby="er-lead">
              <div className="er-head"><h3 id="er-lead"><Trophy size={20} aria-hidden="true" /> Leaderboard</h3><small>{PERIODS[period]}</small></div>
              <BoardList board={shown.board} />
              <small>Only a pupil’s first answer to each question counts, and only if the site marked it. The marks come from pupils’ own computers, so treat them as practice.</small>
              <SavedTick key={shown.id} checked={shown.board.shown} save={(show) => results(client, 'show_board', { class: shown.id, show }).then(load)}>
                Show the leaderboard to this class<small>They see first names with an initial, and only the top half of the class.</small>
              </SavedTick>
            </section>
          </div>
        </div>
      )}
    </section>
  );
}

const HELP: Record<string, string> = { hint: 'hint', lesson: 'lesson page', terms: 'key terms', cards: 'flashcards', simpler: 'simpler wording' };
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/London' });
const KINDS: Record<string, string> = { do_now: 'Do Now', knowledge_check: 'Knowledge check', classwork: 'Classwork', homework: 'Homework', quiz: 'Quiz', test: 'Test', mock: 'Mock examination', assessment: 'Assessment' };

function PracticeStats({ p }: { p: Practice }) {
  return <Stats items={[
    [p.answers, 'Questions attempted'], [p.answers ? `${p.correct} (${Math.round((100 * p.correct) / p.answers)}%)` : p.correct, 'Answered correctly'],
    [p.finished, 'Tests completed'], [p.open, 'Tests in progress'], [minutes(p.seconds), 'Time on Quick Marks'], [p.helped, 'Test questions with help'],
  ]} />;
}
/** Work this teacher set. Kept apart from what the student chose to practise. */
function SetWork({ list }: { list: SetResult[] }) {
  return <section className="panel" aria-labelledby="er-set"><h2 id="er-set">Set by you</h2>
    {!list.length && <p>No work set for this course in this period.</p>}
    {list.map((s) => {
      const late = !s.done && !!s.due && Date.parse(s.due) < Date.now();
      const state = s.done ? (s.waiting ? 'Handed in, marking not finished' : 'Completed') : s.begun ? 'In progress' : late ? 'Not done' : 'Not started';
      return <details key={s.id} className="er-work">
        <summary><strong>{s.title}</strong> · {s.paper ? 'Full ExamPrep paper' : KINDS[s.kind ?? ''] ?? 'Assessment'} · {s.conditions === 'paper' ? 'Done on paper' : state}{s.marks > 0 && ' · ' + result({ score: s.score, max: s.marks })}</summary>
        <p>{[s.conditions === 'paper' ? `Marks entered for ${s.sent} of ${s.tasks} questions` : `${s.sent} of ${s.tasks} questions handed in`, s.waiting > 0 && `${s.waiting} to mark`, s.attempt > 1 && `attempt ${s.attempt}`, s.conditions === 'exam' && 'exam conditions', s.hints > 0 && `hints used on ${s.hints}`, s.due && 'due ' + when(s.due), s.at && 'last saved ' + when(s.at)].filter(Boolean).join(' · ')}</p>
        <ol>{(s.items ?? []).map((q, i) => <li key={i}><strong>{[q.spec, q.topic].filter(Boolean).join(' · ')}</strong> {q.prompt} <b>{q.score !== null ? `${q.score}/${q.max}` : q.status === 'submitted' ? 'To mark' : q.status === 'draft' ? 'Started' : 'Not answered'}</b>{q.hints > 0 && ` · ${q.hints} ${q.hints === 1 ? 'hint' : 'hints'}`}</li>)}</ol>
        <Link to={s.source === 'homework' ? `/teacher/assignments/${s.id}` : `/teacher/assessments/${s.conditions === 'paper' ? 'paper' : 'results'}/${s.id}`}>{s.conditions === 'paper' ? 'See or change the marks' : 'See the answers and mark'}</Link>
      </details>;
    })}</section>;
}

type QuickTotals = { finished: number; open: number; score: number; max: number; last: string | null };
type Session = { title: string; status: string; score: number; max: number; questions: number; updated: string; seconds: number | null;
  items: { prompt: string; topic: string | null; spec: string | null; score: number | null; max: number | null; help: boolean; kinds?: string[] }[] | null };
const latest = (p: PupilRow & { quick?: QuickTotals }) => p.quick?.last && (!p.last_at || Date.parse(p.quick.last) > Date.parse(p.last_at)) ? p.quick.last : p.last_at;
const result = (s: { score: number; max: number }) => s.max ? s.score + '/' + s.max + ' (' + Math.round(100*s.score/s.max) + '%)' : '–';
function QuickHistory({ sessions }: { sessions: Session[] }) {
  return <section className="panel"><h2>Quick Marks</h2>
    <p>Independent practice. The latest 30 tests in this period, with time on screen.</p>
    {!sessions.length && <p>No saved tests in this period.</p>}
    {sessions.map((s,i) => {
      const items = s.items ?? [];
      const done = items.filter(q => q.score !== null).length;
      const finished = s.status === 'finished';
      return <details key={s.updated + i} className="er-work">
        <summary><strong>{s.title || 'Quick Marks'}</strong> · {finished ? 'Completed · ' + result(s) : 'In progress'} · {done}/{s.questions} marked · {new Date(s.updated).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'})}</summary>
        <p>{s.seconds !== null && minutes(s.seconds) + ' · '}{items.filter(q=>q.help).length} questions with help</p>
        <ol>{items.map((q,j)=><li key={j}><strong>{[q.spec,q.topic].filter(Boolean).join(' · ')}</strong> {q.prompt} <b>{q.score == null ? 'Unmarked' : q.score + '/' + q.max}</b>{q.help && ' · Used: ' + ((q.kinds ?? []).map((k) => HELP[k]).filter(Boolean).join(', ') || 'help')}</li>)}</ol>
      </details>;
    })}
  </section>;
}

type Sort = 'name' | 'questions' | 'marks' | 'last';
const sorters: Record<Sort, (a: PupilRow, b: PupilRow) => number> = {
  name: () => 0, // the server sends them in name order
  questions: (a, b) => b.questions - a.questions,
  // Lowest first: that is who a teacher is looking for. No marks go last.
  marks: (a, b) => (share(a) ?? 101) - (share(b) ?? 101),
  last: (a, b) => (latest(b) ?? '').localeCompare(latest(a) ?? ''),
};
const FEW = 10;

function PupilTable({ data, totals, compact, query }: { data: Data; totals: Record<string, Tally>; compact: boolean; query: string }) {
  const [sort, setSort] = useState<Sort>('name');
  const [all, setAll] = useState(!compact);
  const list: (PupilRow & { quick?: QuickTotals })[] = [...data.pupils].sort(sorters[sort]);
  const head = (id: Sort, label: string) => (
    <th scope="col" aria-sort={sort === id ? (id === 'name' || id === 'marks' ? 'ascending' : 'descending') : undefined}>
      <button type="button" aria-pressed={sort === id} onClick={() => setSort(id)}>{label}</button>
    </th>
  );
  return (
    <section className="panel" aria-labelledby="er-pupils">
      <div className="er-head"><h3 id="er-pupils">Pupils</h3><small>Questions, marks and topics are independent practice. Work you set has its own column. – means fewer than {ENOUGH} questions.</small></div>
      <div className="er-scroll">
        <table>
          <thead><tr>{head('name', 'Pupil')}{head('questions', 'Questions')}{head('marks', 'Marks')}<th scope="col">Quick Marks</th><th scope="col">Set by you</th>
            {data.topics.map((t) => <th scope="col" key={t.id} title={t.title}>{t.code}</th>)}{head('last', 'Last active')}</tr></thead>
          <tbody>
            {(all ? list : list.slice(0, FEW)).map((p) => (
              <tr key={p.id}>
                <th scope="row"><Link to={`/teacher/exam-prep/${p.id}?${query}`}>{p.name}</Link></th>
                <td>{p.practice?.answers ?? p.questions}{!!p.practice?.answers && <><br/><small>{p.practice.correct} correct</small></>}</td>
                <td><strong>{share(p) === null ? '–' : share(p) + '%'}</strong></td>
                <td>{p.quick ? <>{p.quick.finished ? <strong>{result(p.quick)}</strong> : '–'}<br/><small>{p.quick.finished} finished · {p.quick.open} open</small></> : '–'}</td>
                <td>{p.set?.set ? <>{p.set.marks ? <strong>{result({ score: p.set.score, max: p.set.marks })}</strong> : '–'}<br/><small>{p.set.done} of {p.set.set} done</small></> : '–'}</td>
                {data.topics.map((t) => <Cell key={t.id} topic={t} tally={p.topics[t.id]} />)}
                <td>{lastSeen(latest(p))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row">Whole class</th><td>{classTotals(data.pupils).questions}</td><td><strong>{classTotals(data.pupils).percent === null ? '–' : classTotals(data.pupils).percent + '%'}</strong></td>
            <td /><td />{data.topics.map((t) => <Cell key={t.id} topic={t} tally={totals[t.id]} />)}<td /></tr></tfoot>
        </table>
      </div>
      {list.length > FEW && <button type="button" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length} pupils`}</button>}
    </section>
  );
}

function Cell({ topic, tally }: { topic: TopicRow; tally?: Tally }) {
  const percent = topicShare(tally);
  return (
    <td className="er-cell" title={`${topic.code} ${topic.title}: ${tally?.n ? `${tally.score} of ${tally.marks} marks, ${tally.n} questions` : 'not started'}`}
      style={percent === null ? undefined : { '--fill': 6 + percent * 0.38 + '%' } as React.CSSProperties}>
      {percent === null ? '–' : percent + '%'}
    </td>
  );
}

/** One pupil: /teacher/exam-prep/:pupil?class= */
export function PupilPage() {
  const { client } = useLearning();
  const pupil = useLocation().pathname.split('/')[3];
  const { group, period, course, set, query } = useFilters();
  const { data: response, error, load } = useResults<PupilDetail & { quickHistory?: Session[] }>(client, 'pupil', { class: group, pupil, period, ...(course && { course }) });
  const reload = useCallback(async () => load(), [load]);
  useCatchUp(client, response?.set?.reduce((n, s) => n + s.waiting, 0), reload);
  const data = response?.id === pupil && !error && response.course === (course ?? response.course) ? response : undefined;
  return (
    <section className="er">
      <Link to={'/teacher/exam-prep?' + query}><ArrowLeft size={16} aria-hidden="true" /> All pupils</Link>
      <div className="er-head"><div><h1>{data?.name ?? 'ExamPrep results'}</h1>{data && <small>{data.class}</small>}</div>
        {data && <div className="er-filters"><CoursePicker value={data.course} set={set} /><PeriodPicker value={period} set={set} /></div>}
      </div>
      <Problem error={error} retry={load} />
      {!data && !error && <p role="status">Loading results…</p>}
      {data && <button type="button" onClick={load}>Refresh results</button>}
      <Elsewhere list={data?.other} set={set} />
      {data?.practice && <PracticeStats p={data.practice} />}
      {data?.set && <SetWork list={data.set} />}
      {data?.quickHistory && <QuickHistory sessions={data.quickHistory} />}
      {data && (data.last_at || data.tests.length || data.papers.length ? <LearnerDetail data={data} /> : <p>No other ExamPrep answers for this course.</p>)}
    </section>
  );
}
export default ClassExamPrep;
