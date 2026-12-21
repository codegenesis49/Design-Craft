import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ChevronDown, Layers, Lightbulb, PenLine, Zap } from 'lucide-react';
import { topics } from '../examprep/bank/r050-topics';
import './overview.css';

const checks = [
  ['A mind map has “Sports day” in the centre. Events branches from it, and Relay branches from Events. Which is the main node?', 'Events links directly to the central idea. Relay is a sub-node because it adds detail to Events.', 'Where would you put the 100 m sprint? Why?'],
  ['A cook needs to move through a recipe without touching the screen. Which interaction method could help?', 'Voice commands let the cook move to the next step with both hands busy. A gesture sensor could also work.', 'How might a noisy kitchen affect your choice?'],
  ['A pupil types 41 instead of 14. The allowed range is 11 to 99. Will the range check catch the mistake?', 'No. Both values are within the range. Comparing the entry with the original record could reveal the mistake.', 'Would a presence check help here? Explain.'],
  ['Someone tests a website without permission out of curiosity. They report a weakness and intend no harm. Which type of hacker fits best?', 'Grey hat. They lacked authorisation. Reporting the weakness afterwards does not give them permission.', 'Which detail would you change to make this a white hat example?'],
  ['A school must send a short urgent message to parents who may have no mobile data. Which channel would you choose?', 'SMS can reach a phone with a mobile signal without requiring a mobile data connection.', 'What would stop the message reaching a parent?'],
  ['A sensor tells the heating to switch off when a window opens. Which two devices exchange data?', 'The window sensor sends its reading to the heating controller. This is device-to-device communication.', 'How would the interaction change if a person used an app to turn off the heating?'],
];
const course = topics.filter(t=>t.qualification==='j836-r050');
export type Evidence = Record<string,{attempted:number; available:number; mastery:string|null}>;
export function Revision({teacher=false, evidence}: {teacher?:boolean; evidence?:Evidence}) {
  const [index,setIndex]=useState(0);
  const [show,reveal]=useState(false);
  const topic=course[index], check=checks[index];
  return <section className="hub-box hub-revision">
    <div className="hub-head"><div><small>OCR J836 · R050</small><h2>{teacher?'Plan a knowledge check':'Revision by topic'}</h2></div>
    <Link to="/examprep/spec/j836-r050">Specification <ArrowRight size={15}/></Link></div>
    <div className="hub-split">
      <div className="hub-choices" aria-label="Topic areas">{course.map((t,i)=>{
        const result=evidence?.[t.id];
        return <button type="button" key={t.id} onClick={()=>{setIndex(i);reveal(false)}} aria-pressed={i===index}>
          <b>{t.code}</b><span>{t.title}{result && <small>{result.attempted} of {result.available} attempted{result.mastery?' · '+result.mastery:''}</small>}</span><ChevronDown size={15}/>
        </button>
      })}</div>
      <div className="hub-question" key={topic.id}>
        <small><Lightbulb size={16}/> {teacher?'Diagnostic question':'Quick check'} · {topic.code}</small>
        <h3>{check[0]}</h3>
        <button type="button" className="hub-toggle" aria-expanded={show} onClick={()=>reveal(v=>!v)}>{show?'Hide answer':'Reveal answer'}</button>
        {show && <div className="hub-answer"><p>{check[1]}</p><p><b>{teacher?'Follow-up':'Think further'}</b> · {check[2]}</p></div>}
        <div className="hub-links">
          <Link to={'/examprep/topics/'+topic.id}><BookOpen size={16}/>Topic guide</Link>
          <Link to={'/examprep/flashcards/study?set=all&topic='+topic.id}><Layers size={16}/>Flashcards</Link>
          <Link to={'/examprep/practice?topic='+topic.id}><PenLine size={16}/>Practise</Link>
        </div>
        <details><summary>Choose a subtopic</summary>{topic.subtopics.map(s=><Link key={s.id} to={'/examprep/practice?topic='+topic.id+'&sub='+s.id}>{s.title} <ArrowRight size={14}/></Link>)}</details>
      </div>
    </div>
  </section>;
}
export function TeacherLinks(){
  return <div className="hub-links">
    <Link className="hub-primary" to="/teacher/whiteboard"><PenLine size={17}/>Digital Whiteboard</Link>
    <Link data-tone="orange" to="/teacher/itcraft-live"><Zap size={17}/>Host a live game</Link>
    <Link data-tone="pink" to="/teacher/itcraft-live/questions"><Layers size={17}/>Question bank</Link>
  </div>
}
