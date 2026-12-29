import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useWorkspace } from '../data/workspace';
import { reading } from '../lessons/learningPath';
import { findItems } from '../examprep/bank';
import { attemptsFor } from '../examprep/j277';
import type { ExamState } from '../examprep/store';
import { suggestedTopic } from './suggestedTopic';

export function StudyShelf({root}:{root:string}){
  const {storage}=useWorkspace();
  const {last,saved}=reading(storage);
  if(!last && !saved.length) return null;
  return <section className="hub-box" aria-label="My reading">
    {last && <div className="hub-head">
      <div><small>Continue learning</small><h2>{last.title}</h2><span>{last.section}</span></div>
      <div className="hub-links"><Link className="hub-primary" to={root+last.path}>Resume lesson</Link></div>
    </div>}
    {!!saved.length && <details><summary>Bookmarks ({saved.length})</summary>
      <ul>{saved.map(p=><li key={p.path}><Link to={root+p.path}>{p.title} · {p.section}</Link></li>)}</ul>
    </details>}
    <small>Saved in this workspace on this device.</small>
  </section>;
}

export function StudyReview({cs,state,root}:{cs:boolean;state:ExamState;root:string}){
  const course=cs?'j277':'j836-r050';
  const summary=suggestedTopic(findItems({qualification:course}),attemptsFor(course,state));
  const [expanded,show]=useState(false);
  if(!summary.count) return null;
  const focus=summary.focus;
  const unit=cs?'j277-p'+focus?.topic[0]:course;
  return <section className="hub-box" aria-label="My practice summary">
    <div className="hub-head"><div><small>{cs?'J277':'R050'} · Latest practice marks by question</small>
      <h2>{summary.score} of {summary.max} marks</h2>
      <span>{summary.count} {summary.count===1?'question':'questions'} · excludes fully guided work</span>
    </div><button type="button" aria-expanded={expanded} onClick={()=>show(v=>!v)}>{expanded?'Hide':'Show'} breakdown</button></div>
    {expanded && <div className="study-breakdown">{summary.rows.map(t=><div key={t.topic}>
      <span>{t.title}</span><progress aria-label={t.title} value={t.score} max={t.max}/><b>{t.score}/{t.max}</b>
    </div>)}</div>}
    {focus && <div className="hub-links"><strong>Revisit {focus.title}</strong>
      <Link to={root+'?course='+unit+'&topic='+focus.topic}>Read the topic</Link>
      <Link to={'/examprep/quick?course='+course+'&topic='+focus.topic}>Quick Marks</Link>
      <Link to={'/examprep/practice?course='+course+'&topic='+focus.topic}>Practise the topic</Link>
    </div>}
  </section>;
}