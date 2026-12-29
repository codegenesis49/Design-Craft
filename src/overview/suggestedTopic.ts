import type { Attempt } from '../examprep/store';
import { units } from '../examprep/j277';
import { topics } from '../examprep/bank/r050-topics';

type Row = { topic:string; title:string; score:number; max:number; count:number };
export function suggestedTopic(items: {id:string;topic:string}[], attempts:Record<string,Attempt[]>) {
  const totals = new Map<string,Row>();
  let count=0,score=0,max=0;
  for(const {id,topic} of items){
    const last=attempts[id]?.filter(a=>!a.pending && a.mode==='practice' && a.support!=='full' && a.max>0).pop();
    if(!last) continue;
    const title=units.find(u=>u.code===topic)?.title ?? topics.find(t=>t.id===topic)?.title ?? topic;
    const row=totals.get(topic) ?? {topic,title,score:0,max:0,count:0};
    row.count++;row.score+=last.score;row.max+=last.max;
    totals.set(topic,row);
    count++;score+=last.score;max+=last.max;
  }
  const rows=[...totals.values()].sort((a,b)=>a.score/a.max-b.score/b.max);
  return {count,score,max,rows,focus:rows.find(r=>r.count>=3 && r.score/r.max<.7)};
}