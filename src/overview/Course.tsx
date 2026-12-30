import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, GraduationCap } from 'lucide-react';
import { getItem } from '../examprep/bank';
import { LIMITED, useQuestions } from '../examprep/content/load';
import { csPath, csStats, papers, toCsItem, units, type CSHistory } from '../examprep/j277';
import { useExamState } from '../examprep/store';

export function useCourse(){
  const store=useExamState();
  // A progress sync in another tab must not move a learner to a different course.
  const [course,setCourse]=useState(()=>store.state.qualification);
  const cs=course==='j277';
  const choose=(value:'j277'|'j836-r050')=>{
    setCourse(value);
    store.update(s=>({...s,qualification:value}));
  };
  const selector=<div className="hub-picker" role="group" aria-label="Choose your specification">
    <button aria-pressed={!cs} onClick={()=>choose('j836-r050')}><BookOpen size={19}/><span>Cambridge National in IT<small>J836 · R050</small></span></button>
    <button aria-pressed={cs} onClick={()=>choose('j277')}><GraduationCap size={20}/><span>GCSE Computer Science<small>J277 · Papers 1 and 2</small></span></button>
  </div>;
  return {cs,selector,state:store.state};
}

export function CSTopics({history,teacher=false,library}:{history:CSHistory;teacher?:boolean;library?:string}){
  const [paper,setPaper]=useState(1);
  const [code,select]=useState('1.1');
  const [show,reveal]=useState(false);
  const unit=units.find(u=>u.code===code)!;
  const {state}=useQuestions([code+'-0']);
  const item=getItem(code+'-0');
  const check=item&&!item.stub?toCsItem(item)?.check:undefined;
  const stats=csStats(history,code);
  return <section className="hub-box">
    <div className="hub-head"><div><small>OCR J277 · {papers[paper-1]}</small><h2>{teacher?'Plan a knowledge check':'Revision by topic'}</h2></div>
      <div className="hub-controls">{[1,2].map(p=><button key={p} aria-pressed={p===paper} onClick={()=>{setPaper(p);select(p+'.1');reveal(false)}}>Paper {p}</button>)}</div>
    </div>
    <div className="hub-split">
      <div className="hub-choices">{units.filter(u=>u.code.startsWith(paper+'.')).map(u=>{
        const s=csStats(history,u.code);
        return <button key={u.code} aria-pressed={code===u.code} onClick={()=>{select(u.code);reveal(false)}}><b>{u.code}</b><span>{u.title}{!teacher && <small>{s.done} of {s.total} attempted</small>}</span></button>
      })}</div>
      <div className="hub-question"><small>{teacher?'Diagnostic question':'Quick check'} · {unit.code}</small>{check?<><h3>{check[0]}</h3>
      <ol type="A">{check[1].map(a=><li key={a}>{a}</li>)}</ol>
      <button className="hub-toggle" aria-expanded={show} onClick={()=>reveal(!show)}>{show?'Hide answer':'Reveal answer'}</button>
      {show && <div className="hub-answer"><b>{check[1][check[2]]}</b><p>{check[3]}</p></div>}</>
        :<p role="status">{state==='loading'?'Loading the question…':state==='sign-in'?'Sign in with a student account to see a quick check question.':state==='limit'?LIMITED:'The question could not be loaded. Practice still opens below.'}</p>}
      <div className="hub-links"><Link className="hub-primary" to={csPath+'?set='+code}>Practise {code} · {stats.total} questions <ArrowRight size={15}/></Link>
      {library && <Link to={library+'?course=j277-p'+paper+'&topic='+code}>Read the topic</Link>}
      <Link to={csPath+'/flashcards?topic='+code}>Flashcards for {code}</Link>
      {unit.lab && <Link to={unit.lab[1]}>{unit.lab[0]}</Link>}</div>
      </div>
    </div>
  </section>;
}
