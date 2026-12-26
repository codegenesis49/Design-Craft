import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardList, PenLine, RefreshCw, Users, Zap } from 'lucide-react';
import { classroomEnabled, useLearning } from '../learning/session';
import { NOT_READY, timeLeft, useHomework, type ListRow } from '../homework/api';
import { live, type GameSummary } from '../live/api';
import { wb, type SessionSummary } from '../whiteboard/api';
import { lessons, summary, assignmentStats, type ClassData, type Lesson } from './metrics';
import { useCourse, CSTopics } from './Course';
import { lazyPart } from '../shared/updates';
import { Revision, TeacherLinks } from './Revision';

function ClassOverview({data}:{data: ClassData}) {
  const [filter,select]=useState('');
  const active = data.classes.filter(c=>!c.archived);
  const selected=active.some(c=>c.id===filter)?filter:'';
  const {members,rows}=assignmentStats(data,selected);
  return <section className="hub-box">
    <div className="hub-head"><h2>Assigned work</h2>
      <select aria-label="Filter assignments by class" value={selected} onChange={e=>select(e.target.value)}>
        <option value="">All active classes</option>
        {active.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </div>
    <p>{members.length} class members · {rows.length} published assignments</p>
    {rows.slice(0,5).map(a=><Link className="hub-line" key={a.id} to={'/teacher/live/'+a.id}>
      <span><b>{a.title}</b><small>{a.group} · {a.total-a.started} not started · {a.started-a.finished} in progress{a.reviews?' · '+a.reviews+' to mark':''}</small></span>
      <span>{a.finished}/{a.total} complete</span><ArrowRight size={18}/>
    </Link>)}
    <div className="hub-links"><Link to="/teacher/classes"><Users size={16}/>Manage classes</Link>
    {active.length>0 && <Link to={'/teacher/assignments/new'+(selected?'?class='+selected:'')}><ClipboardList size={16}/>Assign work</Link>}
    {rows.length>5 && <Link to="/teacher/reports">All reports</Link>}</div>
  </section>;
}

function HomeworkOverview() {
  const {client}=useLearning();
  const {data,error,load}=useHomework<ListRow[]>(client,'list');
  const open=data?.filter(s=>!s.expired)??[];
  return <section className="hub-box">
    <div className="hub-head"><h2>Homework and assignments</h2>
      <div className="hub-links"><Link className="hub-primary" to="/teacher/assignments/new"><ClipboardList size={16}/>Create a homework link</Link>
      <Link to="/teacher/classes"><Users size={16}/>Manage classes</Link></div></div>
    {error && <p role="status">{error===NOT_READY?'Homework is not available yet.':<>{error} <button type="button" onClick={()=>void load()}>Try again</button></>}</p>}
    {data && !data.length && <p>Choose questions or lab activities, set when the link expires, and share it with your pupils.</p>}
    {data && data.length>0 && !open.length && <p>No open homework. Earlier work and marks are under Homework.</p>}
    {open.slice(0,5).map(s=><Link className="hub-line" key={s.id} to={'/teacher/assignments/'+s.id}>
      <span><b>{s.title}</b><small>{s.class??'Anyone with the link'} · {timeLeft(Date.parse(s.expires_at)-Date.now())}</small></span>
      <span>{s.submitted}{s.pupils?'/'+s.pupils:''} handed in</span><ArrowRight size={18}/>
    </Link>)}
    {data && data.length>0 && <Link to="/teacher/assignments">See all homework</Link>}
  </section>;
}

const Today=lazyPart(()=>import('../lessons/Today'));
const ExamPrepResults=lazyPart(()=>import('../examprep/results/ClassResults'));

type Props={data?: ClassData; status:ReactNode; refresh:()=>Promise<void>};
export function TeacherOverview({data,status,refresh}:Props) {
  const {client}=useLearning();
  const {cs,selector}=useCourse();
  const [days,period]=useState(30);
  const [tick,reload]=useState(0);
  const [feed,setFeed]=useState<{rows:Lesson[]; missing:string[]; at:Date}>();
  const [limit,show]=useState(5);
  useEffect(()=>{
    let valid=true;
    setFeed(undefined);
    void Promise.allSettled([wb<SessionSummary[]>(client,'sessions'),live<GameSummary[]>(client,'games')]).then(([boards,games])=>{
      if(!valid) return;
      const missing:string[]=[];
      if(boards.status==='rejected'||!Array.isArray(boards.value)) missing.push('Whiteboard');
      if(games.status==='rejected'||!Array.isArray(games.value)) missing.push('ITCraft Live');
      setFeed({rows:lessons(boards.status==='fulfilled' && Array.isArray(boards.value)?boards.value:[],
        games.status==='fulfilled' && Array.isArray(games.value)?games.value:[]),missing,at:new Date()});
    });
    return ()=>{valid=false};
  },[client,tick]);
  const stats=summary(feed?.rows??[],days);
  const peak=Math.max(1,...stats.rows.map(r=>r.participants));
  const available=feed && feed.missing.length<2;
  return <div className="hub">
    <div className="hub-head"><h1>Teacher dashboard</h1><TeacherLinks/></div>
    <Suspense fallback={null}><Today/></Suspense>
    {!classroomEnabled && <HomeworkOverview/>}
    {!classroomEnabled && <Suspense fallback={null}><ExamPrepResults compact/></Suspense>}
    <section className="hub-box">
      <div className="hub-head">
        <div><h2>Lesson activity</h2><small>{feed?'Updated '+feed.at.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'Loading sessions…'}</small></div>
        <div className="hub-controls">
          <select aria-label="Session date range" value={days} onChange={e=>{period(Number(e.target.value));show(5)}}>
            <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={0}>All available sessions</option>
          </select>
          <button type="button" aria-label="Refresh dashboard" onClick={()=>{reload(tick+1);void refresh()}}><RefreshCw size={16}/></button>
        </div>
      </div>
      {feed && feed.missing.length>0 && <p role="alert">{feed.missing.join(' and ')} unavailable. {available?'Totals only include the service that responded.':'Refresh to try again.'}</p>}
      {available && <>
        <div className="hub-stats">{([
          ['Whiteboards',stats.boards,PenLine,'teal'],['Live games',stats.rows.length-stats.boards,Zap,'orange'],
          ['Participant joins',stats.joins,Users,'violet'],['Questions',stats.questions,ClipboardList,'pink'],
        ] as const).map(([label,value,Icon,tone])=><div key={label} data-tone={tone}><Icon size={22}/><strong>{value}</strong><span>{label}</span></div>)}</div>
        {stats.rows.length ? <>
          <div className="hub-head"><h3>Participation by session</h3><small>Each visit to a different session counts separately.</small></div>
          {stats.rows.slice(0,limit).map(r=><Link className="hub-line" to={r.to} key={r.id} data-tone={r.type==='Whiteboard'?'teal':'orange'}>
            <span><b>{r.title}</b><small><em className="hub-tag">{r.type}</em> {new Date(r.at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})} · {r.questions} questions</small></span>
            <span className="hub-meter"><i style={{width:(100*r.participants/peak)+'%'}}/></span>
            <strong>{r.participants} joined</strong><span className={r.active?'hub-live':undefined}>{r.active?'Resume':'Report'}</span><ArrowRight size={18}/>
          </Link>)}
          {stats.rows.length>limit && <button className="hub-toggle" onClick={()=>show(limit+5)}>Show more sessions</button>}
        </>:<p>No sessions started during this period. Start a whiteboard or live game, or choose a wider date range.</p>}
      </>}
    </section>
    {!classroomEnabled ? null : data ? <>{status}<ClassOverview data={data}/></> : <details className="hub-info"><summary>Class assignments · setup and availability</summary>{status}</details>}
    {selector}
    {cs?<CSTopics teacher history={{}}/>:<Revision teacher/>}
  </div>
}

