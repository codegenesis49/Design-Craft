// Quick Marks on the Progress page: how marks have changed, topics to be
// proud of and to work on, and every test taken.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ThumbsUp, Target, Zap } from 'lucide-react';
import { getTopic } from '../bank';
import { useMember } from '../content/load';
import { Bars, day } from './pages';
import { clock, percent, topicTrend, type QuickSummary } from './session';
import type { QuickStore } from './store';

const SHOWN = 8;
export function QuickHistory({ quick, course = 'j836-r050' }: { quick: QuickStore; course?: string }) {
  const { hash } = useLocation();
  const member = useMember();
  const [all, setAll] = useState(false);
  const here = useRef<HTMLElement>(null);
  const list = useMemo(() => quick.list.filter((s) => s.course === course), [quick.list, course]);
  const done = useMemo(() => list.filter((s) => s.status === 'finished'), [list]);
  const topics = useMemo(() => topicTrend(done), [done]);
  const named = (t: (typeof topics)[number]) => ({ key: t.topic, label: `${getTopic(t.topic)?.code ?? ''} ${getTopic(t.topic)?.title ?? t.topic}`.trim(), score: t.score, max: t.max });
  const strong = topics.filter((t) => t.percent >= 70).slice(0, 3);
  const weak = [...topics].reverse().filter((t) => t.percent < 70).slice(0, 3);
  useEffect(() => {
    if (hash.endsWith('quick')) here.current?.scrollIntoView?.({ block: 'start' });
  }, [hash]);
  return (
    <section ref={here} id="quick" aria-labelledby="ep-quick-h" className="ep-qm-history">
      <div className="ep-section-head">
        <h2 id="ep-quick-h">Quick Marks</h2>
        <Link className="ep-btn small" to={`/examprep/quick?course=${course}`}><Zap size={16} aria-hidden="true" /> New test</Link>
      </div>
      {!list.length ? (
        <p className="ep-panel">Finish a Quick Marks test and your marks, best topics and topics to work on appear here.</p>
      ) : (
        <>
          {done.length > 1 && <Trend tests={[...done].reverse().slice(-20)} />}
          {topics.length > 0 && (
            <div className="ep-two">
              <section className="ep-panel" aria-labelledby="qm-strong">
                <h3 id="qm-strong"><ThumbsUp size={18} aria-hidden="true" /> Strongest topics</h3>
                {strong.length ? <Bars rows={strong.map(named)} /> : <p className="ep-muted">Topics appear here once you win 70% of their marks.</p>}
              </section>
              <section className="ep-panel" aria-labelledby="qm-weak">
                <h3 id="qm-weak"><Target size={18} aria-hidden="true" /> Topics to work on</h3>
                {weak.length ? <><Bars rows={weak.map(named)} /><Link className="ep-btn small" to={`/examprep/quick?topic=${weak[0].topic}`}>Practise {getTopic(weak[0].topic)?.code} <ArrowRight size={16} aria-hidden="true" /></Link></> : <p className="ep-muted">Nothing below 70%. Keep it up.</p>}
              </section>
            </div>
          )}
          <section className="ep-panel" aria-labelledby="qm-past">
            <h3 id="qm-past">Your tests</h3>
            <div className="ep-table-wrap">
              <table className="ep-qm-table">
                <thead><tr><th scope="col">Test</th><th scope="col">Date</th><th scope="col">Marks</th><th scope="col">Time</th><th scope="col"><span className="ep-sr">Open</span></th></tr></thead>
                <tbody>
                  {(all ? list : list.slice(0, SHOWN)).map((s) => (
                    <tr key={s.id}>
                      <th scope="row">{s.title}<small>{s.status === 'open' ? `${s.done} of ${s.total} answered` : `${s.total} questions`}</small></th>
                      <td>{day(s.startedAt)}</td>
                      <td>{s.status === 'open' ? 'Not finished' : <><strong>{percent(s.score, s.max)}%</strong> <small>{s.score}/{s.max}</small></>}</td>
                      <td>{clock(s.seconds)}</td>
                      <td><Link className="ep-btn small" to={`/examprep/quick/${s.id}${s.status === 'open' ? '' : '/results'}`}>{s.status === 'open' ? 'Resume' : 'Results'}<span className="ep-sr"> for {s.title}, {day(s.startedAt)}</span></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.length > SHOWN && <button className="ep-btn small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
            {!member && <p className="ep-muted">Sign in to keep your tests. Without an account they are cleared when you close the browser.</p>}
          </section>
        </>
      )}
    </section>
  );
}

/** One line: the share of marks won in each test, oldest first. */
function Trend({ tests }: { tests: QuickSummary[] }) {
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(680);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setW(Math.max(260, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 190, L = 44, R = 20, T = 16, B = 30;
  const pct = tests.map((s) => percent(s.score, s.max));
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, tests.length - 1);
  const y = (p: number) => T + ((100 - p) * (H - T - B)) / 100;
  const change = pct[pct.length - 1] - pct[0];
  const date = (s: QuickSummary) => new Date(s.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return (
    <figure className="ep-panel ep-qm-trend">
      <figcaption><h3>Marks in each test</h3><span className="ep-muted">{change > 0 ? `Up ${change} percentage points since the first one shown` : change < 0 ? `Down ${-change} percentage points since the first one shown` : 'The same as the first one shown'}</span></figcaption>
      <div ref={box} className="ep-qm-plot" onPointerLeave={() => setAt(null)}
        onPointerMove={(e) => {
          const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
          setAt(Math.max(0, Math.min(tests.length - 1, Math.round(((px - L) / (W - L - R)) * (tests.length - 1)))));
        }}>
        <svg width={W} height={H} role="img" aria-label={`Line chart of marks in ${tests.length} tests: ${pct.join('%, ')}%. The table below has the details.`}>
          {[0, 50, 100].map((p) => <g key={p}><line className="grid" x1={L} x2={W - R} y1={y(p)} y2={y(p)} /><text x={L - 8} y={y(p) + 4} textAnchor="end">{p}%</text></g>)}
          <text x={x(0)} y={H - 8}>{date(tests[0])}</text>
          <text x={x(tests.length - 1)} y={H - 8} textAnchor="end">{date(tests[tests.length - 1])}</text>
          {at !== null && <line className="cross" x1={x(at)} x2={x(at)} y1={T} y2={H - B} />}
          <polyline points={pct.map((p, i) => `${x(i)},${y(p)}`).join(' ')} />
          {pct.map((p, i) => <circle key={tests[i].id} cx={x(i)} cy={y(p)} r={at === i ? 6 : 4.5} />)}
          <text className="last" x={x(pct.length - 1)} y={y(pct[pct.length - 1]) + (pct[pct.length - 1] > 85 ? 22 : -11)} textAnchor="end">{pct[pct.length - 1]}%</text>
        </svg>
        {at !== null && (
          <div className="ep-qm-tip" style={{ left: Math.max(4, Math.min(x(at) - 85, W - 174)), top: y(pct[at]) > 90 ? y(pct[at]) - 78 : y(pct[at]) + 14 }}>
            <strong>{pct[at]}%</strong> {tests[at].score} of {tests[at].max} marks<br />{tests[at].title}<br />{day(tests[at].startedAt)}
          </div>
        )}
      </div>
    </figure>
  );
}
