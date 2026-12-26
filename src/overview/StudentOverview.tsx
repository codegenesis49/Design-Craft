import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ChartColumn, Folder, GraduationCap, Layers, Trophy } from 'lucide-react';
import { useCourse, CSTopics } from './Course';
import type { Course } from '../examprep/results/api';
import { csPath, csStats, units } from '../examprep/j277';
import { topics } from '../examprep/bank/r050-topics';
import { Revision, type Evidence } from './Revision';

export function StudentOverview({name,group,temporary=false,results,children}:{name?:string;group?:string;temporary?:boolean;results?:(course:Course)=>ReactNode;children?:ReactNode}) {
  const {state,cs,selector}=useCourse();
  const history=state.csHistory??{};
  const next=units.find(u=>{const s=csStats(history,u.code);return s.done<s.total});
  const [plan,setPlan]=useState<{label:string;detail:string;to:string;evidence:Evidence}>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(cs)return;
    let current=true;
    void import('../examprep/insights').then(({topicEvidence,nextActivity})=>{
      if(!current)return;
      const course=topics.filter(t=>t.qualification==='j836-r050');
      const next=nextActivity(state,course);
      const evidence=Object.fromEntries(course.map(t=>[t.id,topicEvidence(t,state)]));
      setPlan({label:next.label,detail:next.detail,evidence,
        to:next.kind==='topic'?'/examprep/topics/'+next.topic.id:next.kind==='mock'?'/examprep/mocks':'/examprep/revision'});
    }).catch(()=>{if(current)setFailed(true)});
    return ()=>{current=false};
  },[state,cs]);
  return <div className="hub">
    <div className="hub-head"><div><small>Student dashboard{group?' · '+group:''}</small>
      <h1>{name?'Welcome, '+name+'!':'Welcome back!'}</h1></div>
      <div className="hub-links">{cs?<><Link to={csPath}>J277 practice</Link><Link to={csPath+'?view=progress'}>My results</Link></>:<><Link to="/examprep/flashcards"><Layers size={16}/>Flashcards</Link>
      <Link to="/examprep/mocks"><BookOpen size={16}/>Full papers</Link></>}</div>
    </div>
    {children && <><h2 className="hub-part">My classroom</h2>{children}<h2 className="hub-part">Independent learning</h2>
    <nav className="hub-links" aria-label="Independent learning"><Link to="/dashboard/curriculum"><BookOpen size={16}/>Curriculum library</Link><Link to="/dashboard/challenges"><Trophy size={16}/>Practical challenges</Link><Link to="/examprep"><GraduationCap size={16}/>ExamPrep</Link><Link to="/dashboard/my-projects"><Folder size={16}/>My projects</Link><Link to="/dashboard/progress"><ChartColumn size={16}/>My progress</Link></nav>
    <small>Your own practice is separate from work your teacher sets.</small></>}
    {selector}
    {results?null:cs?<section className="hub-next">
      <div><small>Next in ExamPrep · J277</small><h2>{next?next.code+' · '+next.title:'Review your results'}</h2><p>{csStats(history).done} of {csStats(history).total} questions attempted</p></div>
      <Link to={next?csPath+'?set='+next.code:csPath+'?view=progress'}>{next?'Practise topic':'My results'} <ArrowRight size={16}/></Link>
    </section>:<section className="hub-next">
      <div><small>Next in ExamPrep · J836</small><h2>{plan?.label??'Explore R050'}</h2>
      <p>{plan?.detail??'IT in the digital world'}</p></div>
      <Link to={plan?.to??'/examprep/spec/j836-r050'}>Open activity <ArrowRight size={16}/></Link>
    </section>}
    {results?.(cs?'j277':'j836-r050')}
    {!cs && failed && <p role="status">Your practice summary could not be loaded. Open ExamPrep to retry.</p>}
    <small>{temporary?'Practice is saved in this session.':results?'Your answers are saved in this browser and your marks on your account.':'Practice is saved in this browser.'} {!cs && !results && 'Topic counts exclude fully guided and unmarked attempts.'}</small>
    {cs?<CSTopics history={history}/>:<Revision evidence={results?undefined:plan?.evidence}/>}
  </div>
}

