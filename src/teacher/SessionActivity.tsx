// How many pupils joined each whiteboard and live game. It was on the first
// version of the dashboard and is now part of Reports.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardList, PenLine, RefreshCw, Users, Zap } from 'lucide-react';
import { useLearning } from '../learning/session';
import { live, type GameSummary } from '../live/api';
import { lessons, summary, type Lesson } from '../overview/metrics';
import { wb, type SessionSummary } from '../whiteboard/api';
import '../overview/overview.css';

export type Feed = { rows: Lesson[]; missing: string[]; at: Date };
/** Whiteboard sessions and live games. One service failing does not hide the other. */
export function useSessions(tick = 0) {
  const { client } = useLearning();
  const [feed, setFeed] = useState<Feed>();
  useEffect(() => {
    let valid = true;
    void Promise.allSettled([wb<SessionSummary[]>(client, 'sessions'), live<GameSummary[]>(client, 'games')]).then(([boards, games]) => {
      if (!valid) return;
      const b = boards.status === 'fulfilled' && Array.isArray(boards.value) ? boards.value : undefined;
      const g = games.status === 'fulfilled' && Array.isArray(games.value) ? games.value : undefined;
      setFeed({ rows: lessons(b ?? [], g ?? []), missing: [...(b ? [] : ['Whiteboard']), ...(g ? [] : ['ITCraft Live'])], at: new Date() });
    });
    return () => { valid = false; };
  }, [client, tick]);
  return feed;
}

export function SessionActivity() {
  const [days, period] = useState(30);
  const [tick, reload] = useState(0);
  const [limit, show] = useState(8);
  const feed = useSessions(tick);
  const stats = summary(feed?.rows ?? [], days);
  const peak = Math.max(1, ...stats.rows.map((r) => r.participants));
  const available = feed && feed.missing.length < 2;
  return (
    <div className="hub"><section className="hub-box">
      <div className="hub-head">
        <div><h2>Whiteboards and live games</h2><small>{feed ? 'Updated ' + feed.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'Loading sessions…'}</small></div>
        <div className="hub-controls">
          <select aria-label="Session date range" value={days} onChange={(e) => { period(Number(e.target.value)); show(8); }}>
            <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={0}>All available sessions</option>
          </select>
          <button type="button" aria-label="Refresh" onClick={() => reload(tick + 1)}><RefreshCw size={16} /></button>
        </div>
      </div>
      {feed && feed.missing.length > 0 && <p role="alert">{feed.missing.join(' and ')} unavailable. {available ? 'Totals only include the service that responded.' : 'Refresh to try again.'}</p>}
      {available && <>
        <div className="hub-stats">{([
          ['Whiteboards', stats.boards, PenLine, 'teal'], ['Live games', stats.rows.length - stats.boards, Zap, 'orange'],
          ['Participant joins', stats.joins, Users, 'violet'], ['Questions', stats.questions, ClipboardList, 'pink'],
        ] as const).map(([label, value, Icon, tone]) => <div key={label} data-tone={tone}><Icon size={22} /><strong>{value}</strong><span>{label}</span></div>)}</div>
        {stats.rows.length ? <>
          <div className="hub-head"><h3>Participation by session</h3><small>Each visit to a different session counts separately.</small></div>
          {stats.rows.slice(0, limit).map((r) => <Link className="hub-line" to={r.to} key={r.id} data-tone={r.type === 'Whiteboard' ? 'teal' : 'orange'}>
            <span><b>{r.title}</b><small><em className="hub-tag">{r.type}</em> {new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · {r.questions} questions</small></span>
            <span className="hub-meter"><i style={{ width: (100 * r.participants) / peak + '%' }} /></span>
            <strong>{r.participants} joined</strong><span className={r.active ? 'hub-live' : undefined}>{r.active ? 'Resume' : 'Report'}</span><ArrowRight size={18} />
          </Link>)}
          {stats.rows.length > limit && <button className="hub-toggle" onClick={() => show(limit + 8)}>Show more sessions</button>}
        </> : <p>No sessions started during this period. Start a whiteboard or live game, or choose a wider date range.</p>}
      </>}
    </section></div>
  );
}
