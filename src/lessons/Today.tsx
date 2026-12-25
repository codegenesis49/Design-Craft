// The top of the teacher's dashboard: what is on today and who needs help.
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, PenLine, Radio, Zap } from 'lucide-react';
import { useLearning } from '../learning/session';
import { NOT_READY, useLessons, type Home } from './api';
import { Rate } from './ClassReport';
import { shortDay } from './Planner';
import { StartButton } from './StartButton';
import '../homework/homework.css';
import './lessons.css';

export default function Today() {
  const { client } = useLearning();
  const { data, error, load } = useLessons<Home>(client, 'home');
  const busy = data?.classes.filter((c) => c.rate !== null || c.taught > 0 || c.support.length > 0) ?? [];
  return (
    <>
      <nav className="ls-quick" aria-label="Quick start">
        <Link to="/teacher/do-now"><Zap size={22} /><b>Quick Do Now</b></Link>
        <Link to="/teacher/whiteboard"><PenLine size={22} /><b>Quick whiteboard</b></Link>
        <Link to="/teacher/lessons"><BookOpen size={22} /><b>My lessons</b></Link>
        <Link to="/teacher/planner"><CalendarDays size={22} /><b>Planner</b></Link>
      </nav>
      {error && error !== NOT_READY && <p role="status">{error} <button type="button" onClick={() => void load()}>Try again</button></p>}
      {data && (
        <section className="hub-box hw" aria-label="Today">
          <div className="hub-head"><h2>Today’s lessons</h2>{data.to_mark > 0 && <Link to="/teacher/lessons?tab=taught">{data.to_mark} {data.to_mark === 1 ? 'answer' : 'answers'} to mark</Link>}</div>
          {data.live.map((s) => <Link key={s.id} className="hub-line" to={'/teacher/lessons/live/' + s.id}><span><b>{s.title}</b><small>{s.class ?? 'No class'} · code {s.code}</small></span><span className="hub-live"><Radio size={16} /> Live now</span><ArrowRight size={18} /></Link>)}
          {data.today.length > 0 && <ul className="hw-list">{data.today.map((d) => <li key={d.id}><div><b>{d.title}</b><small>{d.class}{d.kind !== 'lesson' ? ` · ${d.kind === 'assessment' ? 'Assessment' : 'Revision'}` : ''}</small></div>
            {d.status === 'done' ? <span className="hw-tag on">Taught</span> : d.lesson_id ? <StartButton lesson={d.lesson_id} classId={d.class_id} planItem={d.id} /> : <Link className="hw-btn" to="/teacher/planner">Choose a lesson</Link>}</li>)}</ul>}
          {!data.today.length && !data.live.length && <p>Nothing is planned for today. {data.next ? <>Next: <b>{data.next.title}</b> with {data.next.class} on {shortDay(data.next.date, true)}.</> : <Link to="/teacher/planner">Plan your half-term</Link>}</p>}
        </section>
      )}
      {busy.length > 0 && (
        <section className="hub-box hw" aria-label="My classes"><h2>How my classes are doing</h2>
          <ul className="hw-list ls-classlist">{busy.map((c) => (
            <li key={c.id}><div><Link to={'/teacher/lessons/class/' + c.id}><b>{c.name}</b></Link>
              <small>{[c.weakest && c.weakest.rate < 0.7 && `Weakest: ${c.weakest.title}`, c.points > 0 && `${c.taught} of ${c.points} topics taught`].filter(Boolean).join(' · ')}</small>
              {c.support.length > 0 && <small className="ls-try">May need support: {c.support.slice(0, 4).map((p) => p.name).join(', ')}{c.support.length > 4 ? ` and ${c.support.length - 4} more` : ''}</small>}</div>
              <Rate value={c.rate} /></li>
          ))}</ul>
          <small>Accuracy is from first answers in lessons and homework over the last 30 days.</small></section>
      )}
    </>
  );
}
