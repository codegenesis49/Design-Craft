// Usage summary for administrators. The database checks the role again in
// public.usage_report; every figure here is a total, never a person.
import { useEffect, useMemo, useState } from 'react';
import { useAdmin } from './api';

type Counts = Record<string, number>;
export type UsageReport = {
  today: string;
  accounts: number;
  active_whiteboards: number;
  active_games: number;
  days: Record<string, Counts>;
};
type Period = 'day' | 'week' | 'month';

const TOOLS: Record<string, string> = {
  whiteboard: 'Digital Whiteboard',
  live: 'ITCraft Live',
  examprep: 'ExamPrep',
  flashcards: 'Flashcards',
  logiccraft: 'LogicCraft',
  systemscraft: 'SystemsCraft',
  networkcraft: 'NetworkCraft',
  cybercraft: 'CyberCraft',
  sqlcraft: 'SQLCraft',
  formcraft: 'FormCraft',
  designcraft: 'DesignCraft',
  codecraft: 'CodeCraft',
  iotcraft: 'IoTCraft',
  homework: 'Homework',
  projects: 'Projects',
};
const DONE: Record<string, string> = {
  done_homework: 'Homework handed in',
  done_exams: 'Set exams handed in',
  done_labs: 'Lab activities handed in',
  done_whiteboard: 'Whiteboard answers',
};
const sum = (c: Counts, keys: string[]) => keys.reduce((n, k) => n + (c[k] ?? 0), 0);

/** The first day of the period a date belongs to. Weeks start on Monday. */
export function periodStart(day: string, period: Period) {
  if (period === 'day') return day;
  if (period === 'month') return day.slice(0, 7) + '-01';
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Adds days together, newest period first. */
export function byPeriod(days: Record<string, Counts>, period: Period) {
  const out: Record<string, Counts> = {};
  for (const [day, counts] of Object.entries(days)) {
    const row = (out[periodStart(day, period)] ??= {});
    for (const [k, n] of Object.entries(counts)) row[k] = (row[k] ?? 0) + n;
  }
  return Object.entries(out)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([start, counts]) => ({ start, counts }));
}

const label = (start: string, period: Period) => {
  const d = new Date(start + 'T00:00:00Z');
  const text = d.toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    ...(period !== 'month' && { day: 'numeric' }),
    month: 'short',
    year: 'numeric',
  });
  return period === 'week' ? 'Week of ' + text : text;
};

export function Usage() {
  const { client } = useAdmin();
  const [report, setReport] = useState<UsageReport>();
  const [error, setError] = useState('');
  const [period, setPeriod] = useState<Period>('day');
  useEffect(() => {
    let active = true;
    void client.rpc('usage_report', { days: 400 }).then(({ data, error: e }) => {
      if (!active) return;
      if (!e) setReport(data as UsageReport);
      else
        setError(
          e.code === 'PGRST202'
            ? 'Usage counts have not been set up on the server yet.'
            : e.code === 'P0001'
              ? e.message
              : 'Could not load the usage summary. Check your connection and try again.',
        );
    });
    return () => {
      active = false;
    };
  }, [client]);
  const rows = useMemo(
    () => (report ? byPeriod(report.days, period).slice(0, period === 'day' ? 31 : 14) : []),
    [report, period],
  );
  if (error) return <p className="ca-alert" role="alert">{error}</p>;
  if (!report) return <p role="status">Loading the usage summary…</p>;
  const n = (v: number | undefined) => (v ?? 0).toLocaleString('en-GB');
  const now = rows[0]?.counts ?? {};
  const visitors = 'visitors_' + period;
  return (
    <section className="ca-usage">
      <h2>Usage</h2>
      <p>
        Estimates from anonymous totals. A visitor is a browser where someone
        clicked or typed, so pupils sharing one computer count once.
      </p>
      <dl className="ca-usage-now">
        <div><dt>Registered users</dt><dd>{n(report.accounts)}</dd></div>
        <div><dt>Whiteboards open now</dt><dd>{n(report.active_whiteboards)}</dd></div>
        <div><dt>Live games open now</dt><dd>{n(report.active_games)}</dd></div>
      </dl>
      <div className="ca-usage-period" role="group" aria-label="Period">
        {(['day', 'week', 'month'] as const).map((p) => (
          <button
            key={p}
            type="button"
            className={'ep-btn small' + (p === period ? ' primary' : '')}
            aria-pressed={p === period}
            onClick={() => setPeriod(p)}
          >
            {{ day: 'Daily', week: 'Weekly', month: 'Monthly' }[p]}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p>Nothing has been counted yet.</p>
      ) : (
        <>
          <div className="ca-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Period</th>
                  <th scope="col">Visitors</th>
                  <th scope="col">Sessions</th>
                  <th scope="col">Page views</th>
                  <th scope="col">Tools opened</th>
                  <th scope="col">New accounts</th>
                  <th scope="col">Class sessions</th>
                  <th scope="col">Completed</th>
                  <th scope="col">No interaction</th>
                  <th scope="col">Automated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ start, counts: c }) => (
                  <tr key={start}>
                    <th scope="row">{label(start, period)}</th>
                    <td>{n(c[visitors])}</td>
                    <td>{n(c.sessions)}</td>
                    <td>{n(c.page_views)}</td>
                    <td>{n(sum(c, Object.keys(TOOLS).map((k) => 'open:' + k)))}</td>
                    <td>{n(c.new_accounts)}</td>
                    <td>{n(sum(c, ['whiteboards', 'live_games']))}</td>
                    <td>{n(sum(c, Object.keys(DONE)))}</td>
                    <td>{n(c.unconfirmed_sessions)}</td>
                    <td>{n(c.automated_sessions)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>{label(rows[0].start, period)} in detail</h3>
          <div className="ca-table">
            <table>
              <tbody>
                {[
                  ...Object.entries(TOOLS).map(([k, t]) => [t + ' opened', now['open:' + k]] as const),
                  ...Object.entries(DONE).map(([k, t]) => [t, now[k]] as const),
                ]
                  .filter(([, v]) => v)
                  .map(([t, v]) => (
                    <tr key={t}><th scope="row">{t}</th><td>{n(v)}</td></tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p>
        “Automated” covers robots that open the site like a browser. Robots
        that only request files never appear here; they are in the hosting logs.
      </p>
    </section>
  );
}
