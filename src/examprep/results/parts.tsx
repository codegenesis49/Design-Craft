// Pieces shared by the pupil's and the teacher's ExamPrep pages.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ENOUGH, lastSeen, NOT_READY, PERIODS, results, share, topicShare, type Board, type Learner, type Period, type Tally, type TopicRow } from './api';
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

function Weeks({ weeks }: { weeks: Learner['weeks'] }) {
  const top = Math.max(1, ...weeks.map((w) => w.questions));
  const date = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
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

const LEVELS: Record<string, string> = { exam: 'Exam', practice: 'Practice', guided: 'Guided' };
const marksOf = (x: { score: number; max: number }) => <strong>{x.score} / {x.max}</strong>;

/** Everything about one person. The pupil and their teacher see the same page. */
export function LearnerDetail({ data, own = false }: { data: Learner; own?: boolean }) {
  const weak = data.specs.filter((s) => s.n >= 2 && (share(s) ?? 100) < 70).slice(0, 5);
  return (
    <>
      <LearnerStats data={data} />
      <div className="er-two">
        <section className="panel">
          <h2>Marks by topic</h2>
          <TopicBars topics={data.all_topics} tally={data.topics} />
        </section>
        <div className="er-stack">
          <section className="panel">
            <h2>Questions answered each week</h2>
            <Weeks weeks={data.weeks} />
          </section>
          <section className="panel">
            <h2>Points to work on</h2>
            {weak.length ? (
              <ul className="er-list">
                {weak.map((s) => (
                  <li key={s.code}>
                    {own && data.course === 'j836-r050' ? <a href={'#/examprep/practice?spec=' + encodeURIComponent(s.code)}>{s.code} {s.title}</a> : <span>{s.code} {s.title}</span>}
                    <strong>{share(s)}%</strong>
                    <small>{s.score} of {s.marks} marks · {s.n} questions</small>
                  </li>
                ))}
              </ul>
            ) : <p>Specification points below 70% appear here after two or more questions.</p>}
          </section>
        </div>
      </div>
      {(data.tests.length > 0 || data.papers.length > 0) && (
        <div className="er-two">
          {data.tests.length > 0 && <section className="panel"><h2>Quick Marks tests</h2><ul className="er-list">
            {data.tests.map((t, i) => <li key={i}><span>{t.title}</span>{marksOf(t)}<small>{lastSeen(t.at)} · {t.questions} questions</small></li>)}
          </ul></section>}
          {data.papers.length > 0 && <section className="panel"><h2>Full papers</h2><ul className="er-list">
            {data.papers.map((t, i) => <li key={i}><span>{t.series || t.title} {String(t.number).padStart(2, '0')}</span>{marksOf(t)}<small>{lastSeen(t.at)} · {LEVELS[t.mode] ?? t.mode} conditions{t.pending ? ` · ${t.pending} written answers not counted` : ''}</small></li>)}
          </ul></section>}
        </div>
      )}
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
