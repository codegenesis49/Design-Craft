import { sameCode } from './answers';
import type { Item } from './types';
import type { Attempt, ExamState } from './store';
import { bundledCsItems } from './bank';
export type Check = [prompt:string, options:string[], correct:number, explanation:string];
export type CSUnit = {
  code:string; title:string; lab?:[string,string];
};
export const papers = ['Computer systems','Computational thinking, algorithms and programming'];
export const units:CSUnit[] = [
 {code:'1.1',title:'Systems architecture'},
 {code:'1.2',title:'Memory and storage'},
 {code:'1.3',title:'Computer networks, connections and protocols',lab:['Open NetworkCraft','/networkcraft']},
 {code:'1.4',title:'Network security',lab:['Open NetworkCraft','/networkcraft']},
 {code:'1.5',title:'Systems software'},
 {code:'1.6',title:'Ethical, legal, cultural and environmental impacts of digital technology'},
 {code:'2.1',title:'Algorithms',lab:['Build a flowchart','/lab/flowchart']},
 {code:'2.2',title:'Programming fundamentals',lab:['Practise SQL','/sqlcraft/j277/1']},
 {code:'2.3',title:'Producing robust programs',lab:['Test a form','/formcraft']},
 {code:'2.4',title:'Boolean logic'},
 {code:'2.5',title:'Programming languages and integrated development environments'},
];
export const csPath='/examprep/spec/j277';
export type Recall = [prompt:string, accepted:string[], why:string];
export function correctRecall(input:string,accepted:string[]) {
  return accepted.some(a=>sameCode(a,input));
}

/**
 * One J277 question. `check` and `recall` are the two quick formats the page
 * draws itself, `explain` is self-marked against its points, and any other
 * question type is shown with the shared ExamPrep components.
 */
export type CSItem={id:string;unit:CSUnit;marks:number;item:Item;check?:Check;recall?:Recall;explain?:{prompt:string;points:string[]}};
export function toCsItem(item:Item):CSItem|null{
 const unit=units.find(u=>u.code===item.topic);
 if(!unit) return null;
 const q:CSItem={id:item.id,unit,marks:item.marks,item};
 if(item.stub) return q;
 const plain=!item.figure&&!item.images&&!item.context;
 if(plain&&item.kind==='choice'&&item.marks===1) q.check=[item.prompt,item.options,item.answer,item.why];
 else if(plain&&item.kind==='short'&&item.marks===1&&item.answers===1&&item.accept.length===1) q.recall=[item.prompt,item.accept[0],item.why];
 else if(plain&&item.kind==='written'&&!item.parts&&!item.levels&&item.points?.length===item.marks) q.explain={prompt:item.prompt,points:item.points.map(p=>p.text)};
 return q;
}
const build=(items:Item[])=>items.map(toCsItem).filter((q):q is CSItem=>!!q)
 .sort((a,b)=>units.indexOf(a.unit)-units.indexOf(b.unit));
export let csQuestions:CSItem[]=build(bundledCsItems);
/** Swap in the published questions, or the list that ships with the app. */
export function setCsItems(items:Item[]=bundledCsItems){csQuestions=build(items)}
/**
 * J277 practice used to keep one result per question, in csHistory. New
 * answers are saved as attempts, like every other course. This gives both,
 * with the older result first, and only for J277.
 */
export function csAttempts(s: Pick<ExamState,'attempts'|'csHistory'>):Record<string,Attempt[]>{
  const out:Record<string,Attempt[]>={};
  for(const {id} of csQuestions){
    const h=s.csHistory?.[id];
    const list:Attempt[]=[...(h?[{at:h.at,score:h.score,max:h.max,auto:true,mode:'practice' as const}]:[]),...(s.attempts[id]??[])];
    if(list.length) out[id]=list;
  }
  return out;
}
/** Attempts for one course's pages. */
export const attemptsFor=(course:string,s:ExamState)=>course==='j277'?csAttempts(s):s.attempts;
/** The latest marked result of each J277 question. */
export function csLatest(s: Pick<ExamState,'attempts'|'csHistory'>):CSHistory{
  return Object.fromEntries(Object.entries(csAttempts(s)).flatMap(([id,list])=>{
    const done=list.filter(a=>!a.pending),last=done[done.length-1];
    return last?[[id,{score:last.score,max:last.max,at:last.at,attempts:done.length}]]:[];
  }));
}
export type CSHistory = Record<string,{score:number; max:number; at:string; attempts:number}>;
export function csStats(history:CSHistory,code='') {
  const questions=csQuestions.filter(q=>q.unit.code.startsWith(code));
  const marked=questions.filter(q=>history[q.id]);
  return {total:questions.length, done:marked.length, marks:marked.reduce((n,q)=>n+history[q.id].score,0),
    max:marked.reduce((n,q)=>n+history[q.id].max,0)};
}
