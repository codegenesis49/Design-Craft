// Pieces shared by the pupil's and the teacher's ExamPrep pages.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Compass, FileText, Layers, Target, ThumbsUp, Zap } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { bestSoFar, ENOUGH, lastSeen, markedWeeks, NOT_READY, PERIODS, plan, practiseLink, results, share, strengths, topicShare, untried, weakPoints, type Board, type Course, type Learner, type Period, type SpecRow, type Tally, type TopicRow, type Week } from './api';
import './results.css';

/** Loads again when the question changes, and keeps the last answer on screen meanwhile. */
export function useResults<T>(client: SupabaseClient | null, action: string | null, payload: object, before?: () => Promise<unknown>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tick, bump] = useState(0);
  const key = JSON.stringify(payload);
  useEffect(() => {
    if (!action) return;
    let live = true;
    setBusy(true);
    (async () => {
      await before?.().catch(() => {});
      return results<T>(client, action, JSON.parse(key));
    })().then(
      (r) => live && (setData(r), setError('')),
      (e: Error) => live && setError(e.message),
    ).finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
    // `before` is the same job every time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, action, key, tick]);
  return { data, error, busy, load: useCallback(() => bump((n) => n + 1), []) };
}

export const Problem = ({ error, retry }: { error: string; retry: () => void }) =>
  error ? <p role="status">{error} {error !== NOT_READY && <button type="button" onClick={retry}>Try again</button>}</p> : null;

export function Periods({ value, onChange, label }: { value: Period; onChange: (p: Period) => void; label: string }) {
  return (
    <div className="er-periods" role="group" aria-label={label}>
      {(Object.keys(PERIODS) as Period[]).map((p) => (
        <button key={p} type="button" aria-pressed={p === value} onClick={() => onChange(p)}>{PERIODS[p]}</button>
      ))}
    </div>
  );
}

export const Stats = ({ items }: { items: [value: ReactNode, label: string][] }) => (
  <dl className="er-stats">
    {items.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>
);

const said = (t?: Tally) => (t?.n ? `${t.n} ${t.n === 1 ? 'question' : 'questions'}` : 'Not started');

/** One bar for each topic: the share of marks won. */
export function TopicBars({ topics, tally }: { topics: TopicRow[]; tally: Record<string, Tally> }) {
  return (
    <ul className="er-bars">
      {topics.map((t) => {
        const own = tally[t.id];
        const percent = topicShare(own);
        return (
          <li key={t.id} title={own?.marks ? `${own.score} of ${own.marks} marks` : undefined}>
            <span><b>{t.code}</b> {t.title}</span>
            <strong>{percent === null ? '–' : percent + '%'}</strong>
            <i aria-hidden="true"><i style={{ width: (percent ?? 0) + '%' }} /></i>
            <small>{said(own)}{own?.n && percent === null ? (own.n < ENOUGH ? ` · a percentage shows after ${ENOUGH}` : ' · not marked by the site') : ''}</small>
          </li>
        );
      })}
    </ul>
  );
}

const date = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function Weeks({ weeks }: { weeks: Learner['weeks'] }) {
  const top = Math.max(1, ...weeks.map((w) => w.questions));
  return (
    <ol className="er-weeks" aria-label="Questions answered each week">
      {weeks.map((w, i) => (
        <li key={w.start} title={`Week of ${date(w.start)}: ${w.questions} questions`}>
          <span>{w.questions || ''}</span>
          <i aria-hidden="true" style={{ height: (100 * w.questions) / top + '%' }} />
          <small>{i === weeks.length - 1 ? 'Now' : date(w.start)}</small>
          <span className="er-sr">Week of {date(w.start)}: {w.questions} questions</span>
        </li>
      ))}
    </ol>
  );
}

/** One line: the share of marks won in each week with enough marks to tell. */
function MarksOverTime({ weeks }: { weeks: Week[] }) {
  const points = markedWeeks(weeks);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(480);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setW(Math.max(220, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (points.length < 2) return <p>Your line appears here after practising in two different weeks.</p>;
  const H = 170, L = 46, R = 22, T = 20, B = 30;
  const x = (w: Week) => L + (weeks.findIndex((v) => v.start === w.start) * (W - L - R)) / (weeks.length - 1);
  const y = (p: number) => T + ((100 - p) * (H - T - B)) / 100;
  const last = points[points.length - 1];
  const change = last.percent - points[0].percent;
  return (
    <>
      <div ref={box} className="er-line">
        <svg width={W} height={H} role="img" aria-label={'Marks won each week: ' + points.map((p) => `${date(p.start)} ${p.percent}%`).join(', ')}>
          {[0, 50, 100].map((p) => <g key={p}><line x1={L} x2={W - R} y1={y(p)} y2={y(p)} /><text x={L - 8} y={y(p) + 4} textAnchor="end">{p}%</text></g>)}
          <polyline points={points.map((p) => `${x(p)},${y(p.percent)}`).join(' ')} />
          {points.map((p) => (
            <g key={p.start} className="er-dot"><title>{`Week of ${date(p.start)}: ${p.percent}%, ${p.score} of ${p.marks} marks`}</title>
              <circle className="er-hit" cx={x(p)} cy={y(p.percent)} r={16} /><circle cx={x(p)} cy={y(p.percent)} r={5} /></g>
          ))}
          {[points[0], last].map((p) => <text key={p.start} className="er-value" x={x(p)} y={y(p.percent) + (p.percent > 82 ? 22 : -11)} textAnchor="middle">{p.percent}%</text>)}
          <text x={x(points[0])} y={H - 6} textAnchor="middle">{date(points[0].start)}</text>
          <text x={x(last)} y={H - 6} textAnchor="middle">{last.start === weeks[weeks.length - 1].start ? 'Now' : date(last.start)}</text>
        </svg>
      </div>
      <p>{change > 0 ? `Up ${change} percentage points since the week of ${date(points[0].start)}.` : change < 0 ? `Down ${-change} percentage points since the week of ${date(points[0].start)}.` : `The same as the week of ${date(points[0].start)}.`}</p>
    </>
  );
}

const LEVELS: Record<string, string> = { exam: 'Exam', practice: 'Practice', guided: 'Guided' };
const marksOf = (x: { score: number; max: number }) => <strong>{x.score} / {x.max}</strong>;

function Points({ specs, course, own }: { specs: SpecRow[]; course: Course; own: boolean }) {
  return (
    <ul className="er-list">
      {specs.slice(0, 5).map((s) => (
        <li key={s.code}>
          {own ? <Link to={practiseLink(course, s)}>{s.code} {s.title}</Link> : <span>{s.code} {s.title}</span>}
          <strong>{share(s)}%</strong>
          <small>{s.score} of {s.marks} marks · {s.n} questions</small>
        </li>
      ))}
    </ul>
  );
}

/** Everything about one person. The pupil and their teacher see the same page. */
export function LearnerDetail({ data, own = false }: { data: Learner; own?: boolean }) {
  const strong = strengths(data.specs);
  const best = bestSoFar(data.specs);
  const weak = weakPoints(data.specs);
  const gaps = untried(data.specs);
  return (
    <>
      <LearnerStats data={data} />
      <div className="er-two">
        <section className="panel"><h2>Marks over time</h2><MarksOverTime weeks={data.weeks} /></section>
        <section className="panel"><h2>Questions answered each week</h2><Weeks weeks={data.weeks} /></section>
      </div>
      <div className="er-two">
        <section className="panel er-good">
          <h2><ThumbsUp size={20} aria-hidden="true" /> Strengths</h2>
          {strong.length ? <Points specs={strong} course={data.course} own={own} />
            : best.length ? <><p>Nothing at 70% yet. {own ? 'Your' : 'The'} best points so far:</p><Points specs={best} course={data.course} own={own} /></>
            : <p>Specification points with 70% or more appear here after three questions.</p>}
        </section>
        <section className="panel er-weak">
          <h2><Target size={20} aria-hidden="true" /> Points to work on</h2>
          {weak.length ? <Points specs={weak} course={data.course} own={own} /> : <p>Specification points below 70% appear here after two questions.</p>}
        </section>
      </div>
      <section className="panel">
        <div className="er-head"><h2>Marks by topic</h2><small>{data.specs.filter((s) => s.questions > 0).length - gaps.length} of {data.specs.filter((s) => s.questions > 0).length} specification points tried</small></div>
        <TopicBars topics={data.all_topics} tally={data.topics} />
        {gaps.length > 0 && (
          <div>
            <h3>Not tried yet</h3>
            <ul className="er-chips">{gaps.map((s) => <li key={s.code}>{own ? <Link to={practiseLink(data.course, s)}>{s.code} {s.title}</Link> : <span>{s.code} {s.title}</span>}</li>)}</ul>
          </div>
        )}
      </section>
      <div className="er-two">
        {(own || !("quickHistory" in data)) && <section className="panel"><h2>Quick Marks tests</h2>
          {data.tests.length ? <ul className="er-list">
            {data.tests.map((t, i) => <li key={i}><span>{t.title}</span>{marksOf(t)}<small>{lastSeen(t.at)} · {t.questions} questions</small></li>)}
          </ul> : <p>No tests yet.</p>}
        </section>}
        <section className="panel"><h2>Full papers</h2>
          {data.papers.length ? <ul className="er-list">
            {data.papers.map((t, i) => <li key={i}><span>{t.title}</span>{marksOf(t)}<small>{lastSeen(t.at)} · {LEVELS[t.mode] ?? t.mode} conditions{t.pending ? ` · ${t.pending} written answers not counted` : ''}</small></li>)}
          </ul> : <p>No papers yet.</p>}
        </section>
      </div>
      {data.recent.length > 0 && (
        <section className="panel">
          <h2>Latest answers</h2>
          <ul className="er-list">
            {data.recent.map((r) => (
              <li key={r.id + r.at}><span>{r.prompt}{r.prompt.length === 160 && '…'}</span>{marksOf(r)}
                <small>{r.topic} · {lastSeen(r.at)}{!r.auto && ' · marked by ' + (own ? 'you' : 'the pupil')}{r.support === 'full' && ' · with full support'}</small></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const STEP = { weak: [Target, 'rose'], new: [Compass, 'sky'], test: [Zap, 'orange'], paper: [FileText, 'violet'], cards: [Layers, 'teal'] } as const;
/** What to do next, in order, with the reason. */
export function RevisePlan({ data }: { data: Learner }) {
  return (
    <section aria-labelledby="er-plan" className="er-stack">
      <h2 id="er-plan">What to revise next</h2>
      <ol className="er-plan">
        {plan(data).map((s, i) => {
          const [Icon, tone] = STEP[s.kind];
          return (
            <li key={s.kind + s.title} className="panel" data-tone={tone}>
              <span className="er-step"><Icon size={22} aria-hidden="true" /> Step {i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.why}</p>
              <div className="er-filters"><Link className="action primary" to={s.to}>{s.action}<span className="er-sr">: {s.title}</span></Link>{s.more && <Link className="action outline" to={s.more.to}>{s.more.label}</Link>}</div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export const LearnerStats = ({ data }: { data: Learner }) => (
  <Stats items={[
    [data.questions, 'Different questions'],
    [share(data) === null ? '–' : share(data) + '%', 'Marks won first time'],
    [data.days, data.days === 1 ? 'Day practised' : 'Days practised'],
    [lastSeen(data.last_at), 'Last practised'],
  ]} />
);

export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'));
export const RULES = 'Only the first answer to each question counts. Trying again, marking your own work and answers given with full support do not add marks.';

export function BoardList({ board, limit = 10 }: { board: Board; limit?: number }) {
  if (!board.rows.length) return <p>No marks yet for this period. The first pupil to answer a question goes to the top.</p>;
  return (
    <ol className="er-board">
      {board.rows.slice(0, limit).map((r, i) => (
        <li key={r.id ?? i} data-place={r.place <= 3 ? r.place : undefined} data-me={r.me || undefined}>
          <b aria-label={ordinal(r.place) + ' place'}>{r.place}</b>
          <span>{r.name}{r.me && ' (you)'}{r.hidden && <small>Name hidden from classmates</small>}</span>
          <strong>{r.score} <small>{r.score === 1 ? 'mark' : 'marks'}</small></strong>
        </li>
      ))}
    </ol>
  );
}

/** A tick box saved on the account. It changes at once, and back if saving fails. */
export function SavedTick({ checked, save, children }: { checked: boolean; save: (on: boolean) => Promise<unknown>; children: ReactNode }) {
  const [on, setOn] = useState(checked);
  const [problem, setProblem] = useState('');
  useEffect(() => setOn(checked), [checked]);
  return (
    <>
      <label className="er-tick">
        <input type="checkbox" checked={on} onChange={(e) => {
          const next = e.target.checked;
          setOn(next);
          setProblem('');
          save(next).catch((x: Error) => { setOn(!next); setProblem(x.message); });
        }} />
        <span>{children}</span>
      </label>
      {problem && <p role="alert">{problem}</p>}
    </>
  );
}
