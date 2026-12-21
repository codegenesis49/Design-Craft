import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { csPath, csQuestions, csStats, correctRecall, units, papers, type CSItem } from '../j277';
import type { Store } from '../store';
import './computerScience.css';

export function ComputerScience({store}:{store:Store}){
  const [params]=useSearchParams();
  const set=params.get('set')||'';
  const history=store.state.csHistory??{};
  const progress=params.get('view')==='progress';
  const selected=units.find(u=>u.code===set);
  const paper=set==='1'||set==='2';
  const items=csQuestions.filter(q=>set==='retry'?!!history[q.id] && history[q.id].score<history[q.id].max:
    paper?q.unit.code.startsWith(set+'.'):q.unit.code===set);
  if(set && (items.length || set==="retry")) return <Run key={set} store={store} items={items} title={selected?.title??(paper?'Paper '+set+' practice':'Review missed marks')}/>;
  const stats=csStats(history);
  const missed=csQuestions.filter(q=>history[q.id] && history[q.id].score<history[q.id].max).length;
  return <section className="ep-p-page cs-course">
    <Link className="ep-p-back" to="/examprep">← All specifications</Link>
    <header className="ep-p-head"><p>OCR GCSE · J277</p>
      <h1>{progress?'Computer Science progress':params.get('view')==='papers'?'Full papers':'GCSE Computer Science'}</h1>
      <p>Original topic practice · {csQuestions.length} questions across two papers</p>
    </header>
    <div className="cs-overview"><div><b>{stats.done} / {stats.total}</b> questions attempted
      <p>{stats.max?stats.marks+' / '+stats.max+' marks on latest attempts, including self-marking.':'Complete a question to start tracking your progress.'}</p></div>
      {missed>0 && <Link className="ep-btn primary" to={csPath+'?set=retry'}>Review missed marks ({missed})</Link>}
    </div>
    {papers.map((title,i)=><section className="cs-paper" key={title}>
      <div className="cs-row"><h2>Paper {i+1} · {title}</h2><Link className="ep-btn" to={csPath+'?set='+(i+1)}>Practise paper {i+1}</Link></div>
      <Link className="ep-btn primary" to={csPath+'/flashcards'}>Revise with flashcards</Link>
      {units.filter(u=>u.code.startsWith((i+1)+'.')).map(u=>{
        const s=csStats(history,u.code);
        return <div className="cs-unit" key={u.code}>
          <Link to={csPath+'?set='+u.code}><b>{u.code}</b> {u.title}</Link>
          <span>{s.done}/{s.total} attempted{progress && s.max?' · '+s.marks+'/'+s.max+' marks':''}</span>
          {u.lab && <Link className="cs-lab" to={u.lab[1]}>{u.lab[0]} ↗</Link>}
        </div>
      })}
    </section>)}
  </section>
}

function Run({store,items,title}:{store:Store;items:CSItem[];title:string}){
  // Freeze the retry queue while the learner corrects answers.
  const [queue]=useState(items);
  const [n,move]=useState(0);
  const [scores,update]=useState<Record<string,number>>({});
  const item=queue[n];
  return <section className="ep-p-page cs-course">
    <Link className="ep-p-back" to={csPath}>← All J277 topics</Link>
    <h1>{title}</h1>
    {item?<Question key={item.id} item={item} number={n+1} total={queue.length} advance={()=>move(n+1)} record={score=>{
      update(s=>({...s,[item.id]:score}));
      store.update(s=>({...s,csHistory:{...s.csHistory,[item.id]:{
        score,max:item.check||item.recall?1:2,at:new Date().toISOString(),attempts:(s.csHistory?.[item.id]?.attempts??0)+1,
      }}}));
    }}/>:<div className="cs-paper" role="status"><h2>Practice complete</h2>
      <p>{Object.values(scores).reduce((a,b)=>a+b,0)} / {queue.reduce((a,q)=>a+(q.check||q.recall?1:2),0)} marks including self-marked answers</p>
      <Link className="ep-btn primary" to={csPath+'?view=progress'}>View progress</Link></div>}
  </section>
}
function Question({item,number,total,record,advance}:{item:CSItem;number:number;total:number;record:(score:number)=>void;advance:()=>void}){
  const [choice,pick]=useState(-1),[input,write]=useState(''),[reveal,show]=useState(false);
  const [ticks,tick]=useState([false,false]);
  const [score,mark]=useState<number>();
  const {check,recall,unit}=item;
  const manual=!check&&!recall;
  function save(n:number){mark(n);record(n)}
  return <div className="cs-paper">
    <div className="cs-row"><span>Question {number} of {total} · {unit.code}</span><b>{manual?'2 marks':'1 mark'}</b></div>
    <progress value={number} max={total}/>
    <h2 className="cs-prompt">{check?.[0]??recall?.[0]??unit.explain}</h2>
    {check?check[1].map((a,i)=><label key={i} className="cs-option">
      <input type="radio" name="cs-answer" checked={choice===i} disabled={reveal} onChange={()=>pick(i)}/>{a}
    </label>):<textarea aria-label="Your answer" rows={manual?5:2} value={input} disabled={reveal} placeholder="Write your answer" onChange={e=>write(e.target.value)}/>}
    {!reveal?<button className="ep-btn primary" disabled={check?choice<0:!input.trim()} onClick={()=>{
      show(true);if(check) save(Number(choice===check[2]));else if(recall)save(Number(correctRecall(input,recall[1])));
    }}>{manual?'Compare with model answer':'Check answer'}</button>:<>
      {manual?<div className="cs-feedback"><h3>Self-mark your explanation</h3><p>Tick each point you made in your own words. Award one mark per point.</p>
        {unit.points.map((p,i)=><label key={i} className="cs-option"><input type="checkbox" disabled={score!==undefined} checked={ticks[i]} onChange={()=>tick(ticks.map((v,j)=>j===i?!v:v))}/>{p}</label>)}
        {score===undefined && <button className="ep-btn" onClick={()=>save(ticks.filter(Boolean).length)}>Save {ticks.filter(Boolean).length} / 2</button>}
      </div>:<div className="cs-feedback"><b>{score?'Correct':'Check your answer'} · {check?check[1][check[2]]:recall?.[1][0]}</b><p>{check?.[3]??recall?.[2]}</p></div>}
      {score!==undefined && <div className="cs-row"><span role="status">{score} / {manual?2:1} {manual?'self-marked':''}</span>
        <button className="ep-btn primary" onClick={advance}>{number===total?'See results':'Next question'}</button></div>}
    </>}
  </div>
}
