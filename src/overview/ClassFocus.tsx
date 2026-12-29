import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Desk } from '../lessons/api';
import { percent } from '../lessons/marking';

export function ClassFocus({desk}:{desk:Desk}){
  const [selected,select]=useState('');
  const group=desk.classes.find(c=>c.id===selected) ?? desk.classes[0];
  if(!group) return null;
  const topics=(desk.reteach??[]).filter(r=>r.class_id===group.id && r.answers>=4 && r.rate<.6)
    .sort((a,b)=>a.rate-b.rate);
  const report='?class='+encodeURIComponent(group.id);
  return <section className="panel class-focus" aria-label="Class progress">
    <header className="ls-row"><h2>Class progress</h2>
      <label>Class <select value={group.id} onChange={e=>select(e.target.value)}>
        {desk.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
    </header>
    <dl className="tw-facts">
      <div><dt>Average mark</dt><dd>{group.rate==null?'No marks yet':percent(group.rate)}</dd></div>
      <div><dt>May need support</dt><dd><Link to={'/teacher/reports/students'+report}>{group.support.length} {group.support.length===1?'student':'students'}</Link></dd></div>
      <div><dt>Lowest scoring topic</dt><dd>{group.weakest ? group.weakest.title+' · '+percent(group.weakest.rate) : 'Awaiting evidence'}</dd></div>
    </dl>
    {topics.length>0 && <>
      <h3>Topics to revisit</h3>
      <p>Below 60% across at least four marked answers. Check the class report before planning a whole-class recap.</p>
      <ul className="tw-next">{topics.slice(0,3).map(t=>{
        const query=new URLSearchParams({class:group.id,unit:t.unit,spec:t.spec});
        return <li key={t.unit+'/'+t.spec}>
          <div><b>{t.spec} · {t.title}</b><small>{percent(t.rate)} across {t.answers} answers</small></div>
          <span className="hw-chips">
            <Link className="hw-btn" to={'/teacher/curriculum/'+encodeURIComponent(t.unit)+'/'+encodeURIComponent(t.spec)}>Open lesson</Link>
            <Link className="hw-btn primary" to={'/teacher/do-now?'+query}>Create Do Now</Link>
          </span>
        </li>;
      })}</ul>
    </>}
    <div className="hw-chips">
      <Link className="hw-btn" to={'/teacher/reports'+report}>Class report and misconceptions</Link>
      <Link className="hw-btn" to={'/teacher/reports/questions'+report}>Question analysis</Link>
    </div>
  </section>;
}