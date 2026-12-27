// The timetable as a month. Each day lists its lessons, and an empty day is a
// place to plan one.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { addDays, DAYS, mondayOf } from './model';
import { useClasses } from './start';
import { isoDay, longDay, nextUp, planLink, SLOT_NAMES, slotState, useSchedule } from './Timetable';
import { Note } from './ui';

export function Calendar({ classId }: { classId?: string }) {
  const [month, setMonth] = useState(() => isoDay().slice(0, 7));
  const [cls, setCls] = useState('');
  const { data: classes } = useClasses();
  const start = mondayOf(new Date(month + '-01T12:00:00')), last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
  const weeks = Math.ceil((Date.parse(last) - Date.parse(start) + 86400_000) / (7 * 86400_000));
  const { data, error } = useSchedule(start, addDays(start, weeks * 7 - 1), classId);
  const slots = useMemo(() => (data ?? []).filter((s) => !cls || s.class_id === cls), [data, cls]);
  const next = nextUp(slots), today = isoDay();
  // Weekends take no room unless something is on them.
  const days = slots.some((s) => [6, 0].includes(new Date(s.date + 'T12:00:00').getDay())) ? 7 : 5;
  const go = (n: number) => { const d = new Date(month + '-15T12:00:00'); d.setMonth(d.getMonth() + n); setMonth(isoDay(d).slice(0, 7)); };
  return (
    <section className="cal" aria-label="Calendar">
      <header className="ls-row"><span className="cal-nav"><button type="button" className="icon-btn" aria-label="Previous month" onClick={() => go(-1)}><ChevronLeft size={19} /></button><h2 aria-live="polite">{new Date(month + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2><button type="button" className="icon-btn" aria-label="Next month" onClick={() => go(1)}><ChevronRight size={19} /></button>
        <button type="button" className="hw-btn" disabled={month === today.slice(0, 7)} onClick={() => setMonth(today.slice(0, 7))}>Today</button></span>
        {!classId && <label className="ls-inline">Class<select value={cls} onChange={(e) => setCls(e.target.value)}><option value="">All classes</option>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}</header>
      <Note note={error ? { text: error, bad: true } : undefined} />
      <div className="cal-box"><table style={{ ['--days' as string]: days }}>
        <thead><tr>{DAYS.slice(0, days).map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>{Array.from({ length: weeks }, (_, w) => <tr key={w}>{Array.from({ length: days }, (_, n) => {
          const day = addDays(start, w * 7 + n), here = slots.filter((s) => s.date === day);
          return (
            <td key={day} className={[day === today ? 'now' : '', day.slice(0, 7) !== month ? 'other' : '', here.length ? '' : 'none'].join(' ')}>
              <span className="cal-day"><time dateTime={day} aria-label={longDay(day)}>{Number(day.slice(8))}</time><Link to={`/teacher/lessons/new?date=${day}${classId || cls ? '&class=' + (classId || cls) : ''}`} aria-label={`Plan a lesson on ${longDay(day)}`} title="Plan a lesson"><Plus size={15} /></Link></span>
              {here.map((s) => { const state = slotState(s, next); return <Link key={s.id} className={'cal-slot ' + state} to={(state === 'done' || state === 'live') && s.session ? '/teacher/lessons/live/' + s.session : planLink(s)} title={`${s.title}. ${SLOT_NAMES[state]}`}><small>{[s.period, s.class].filter(Boolean).join(' ')}</small><span>{s.title}</span></Link>; })}
            </td>
          );
        })}</tr>)}</tbody></table></div>
      <p className="ls-soft cal-key"><span className="as-state done">Completed</span><span className="as-state ready">Ready</span><span className="as-state draft">Draft</span></p>
    </section>
  );
}
