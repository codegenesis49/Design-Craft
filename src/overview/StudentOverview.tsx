import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ChartColumn, FileText, Folder, GraduationCap, Layers, Trophy, Zap } from 'lucide-react';
import { useLearning } from '../learning/session';
import { useQuestionBank } from '../examprep/content/remote';
import { StudyShelf, StudyReview } from './StudyShelf';
import { useCourse, CSTopics } from './Course';
import type { Course } from '../examprep/results/api';
import { csLatest, csPath, csStats, units } from '../examprep/j277';
import { topics } from '../examprep/bank/r050-topics';
import { Revision, type Evidence } from './Revision';

/** The parts of ExamPrep for the chosen course, on every learner's dashboard. */
function ExamPrepParts({cs,to}:{cs:boolean;to:string}) {
  const parts=[
    {name:'Topics',about:'Learn and practise each topic',icon:BookOpen,tone:'blue',to:cs?csPath:'/examprep/spec/j836-r050'},
    {name:'Quick Marks',about:'Short tests with instant marks',icon:Zap,tone:'orange',to:'/examprep/quick?course='+(cs?'j277':'j836-r050')},
    {name:'Flashcards',about:'Remember the key terms',icon:Layers,tone:'violet',to:cs?csPath+'/flashcards':'/examprep/flashcards'},
    {name:'Full papers',about:'Exam papers with a timer',icon:FileText,tone:'emerald',to:cs?csPath+'?view=papers':'/examprep/mocks'},
    {name:'My progress',about:'Your marks and what to revise',icon:ChartColumn,tone:'pink',to},
  ];
  return <nav className="hub-parts" aria-label="ExamPrep">{parts.map(({name,about,icon:Icon,tone,to})=>
    <Link key={name} to={to} data-tone={tone}><Icon size={22} aria-hidden="true"/><b>{name}</b><small>{about}</small></Link>)}</nav>;
}
const practicePath=(cs:boolean)=>cs?csPath+'?view=progress':'/examprep/progress';

/** /guest/exam-prep: what is in ExamPrep, and how to get an account for it. */
export function GuestExamPrep({temporary}:{temporary:boolean}) {
  return <StudentOverview guest examPrep temporary={temporary}/>;
}

export function StudentOverview({name,group,guest=false,temporary=false,examPrep=false,results,children}:{guest?:boolean;examPrep?:boolean;name?:string;group?:string;temporary?:boolean;results?:(course:Course)=>ReactNode;children?:ReactNode}) {
  const {state,cs,selector}=useCourse();
  const library=guest?'/guest/curriculum':'/dashboard/curriculum';
  const {client}=useLearning();
  const bank=useQuestionBank(client);
  const history=csLatest(state);
  const next=units.find(u=>{const s=csStats(history,u.code);return s.done<s.total});
  const [plan,setPlan]=useState<{label:string;detail:string;to:string;evidence:Evidence}>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(cs || bank==='loading')return;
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
  },[state,cs,bank]);
  return <div className="hub">
    {examPrep?<div className="hub-head"><div><h1>ExamPrep</h1><p>Revise and practise for your exam. Questions, papers and flashcards need a student account.</p></div></div>
    :<div className="hub-head"><div><small>Student dashboard{group?' · '+group:''}</small>
      <h1>{name?'Welcome, '+name+'!':guest?'What would you like to learn?':'Welcome back!'}</h1></div>
    </div>}
    {!examPrep && <StudyShelf root={library}/>}
    {guest && <>
      <h2 className="hub-part">Curriculum</h2>
      <nav className="hub-links" aria-label="Curriculum">
        <Link className="hub-primary" to="/guest/curriculum"><BookOpen size={16} aria-hidden="true"/>Curriculum library</Link>
        <Link to="/guest/curriculum?course=ks3-computing">KS3 Computing</Link>
        <Link to="/guest/curriculum?course=j836-r050">IT · R050</Link>
        <Link to="/guest/curriculum?course=j277-p1">Computer Science · J277 Paper 1</Link>
        <Link to="/guest/curriculum?course=j277-p2">Computer Science · J277 Paper 2</Link>
      </nav>
    </>}
    {children && <><h2 className="hub-part">My classroom</h2>{children}<h2 className="hub-part">Independent learning</h2>
    <nav className="hub-links" aria-label="Independent learning"><Link to="/dashboard/curriculum"><BookOpen size={16}/>Curriculum library</Link><Link to="/dashboard/challenges"><Trophy size={16}/>Practical challenges</Link><Link to="/examprep"><GraduationCap size={16}/>ExamPrep</Link><Link to="/dashboard/my-projects"><Folder size={16}/>My projects</Link><Link to="/dashboard/progress"><ChartColumn size={16}/>My progress</Link></nav>
    <small>Your own practice is separate from work your teacher sets.</small></>}
    {!examPrep && <h2 className="hub-part">ExamPrep</h2>}
    {guest && <nav className="hub-links" aria-label="Student account"><Link className="hub-primary" to="/login">Sign in</Link><Link to="/join">Join with a class code</Link></nav>}
    {selector}
    <ExamPrepParts cs={cs} to={results?'/dashboard/exam-prep':practicePath(cs)}/>
    {bank!=='loading' && <StudyReview cs={cs} state={state} root={library}/>}
    {bank==='offline' && <small role="status">Showing the saved question list. New questions may be missing.</small>}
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
    {bank==='loading'?<p role="status">Loading practice topics…</p>:cs?<CSTopics history={history} library={library}/>:<Revision library={library} evidence={plan?.evidence}/>}
  </div>
}

