import { describe, expect, it } from 'vitest';
import { practical, reading, remember, studyLinks } from '../lessons/learningPath';
import { suggestedTopic } from '../overview/suggestedTopic';
import type { Attempt } from '../examprep/store';

describe('Lesson links and student progress',()=>{
  it('keeps exam practice in the right qualification and specification point',()=>{
    for(const [course,topic,code] of [['j277','1.1','1.1.1'],['j277','2.4','2.4.1'],['j836-r050','r050-ta1','1.1']]){
      const links=studyLinks(course,topic,code)!;
      for(const path of Object.values(links)){
        const q=new URLSearchParams(path.split('?')[1]);
        expect([q.get('course'),q.get('topic'),q.get('spec')]).toEqual([course,topic,code]);
      }
    }
    expect(studyLinks('j836-r050','r050-ta1','intro-r050-ta1')?.quick).not.toContain('spec=');
    expect(studyLinks('ks3','ks3-data','KS3.1')).toBeUndefined();
  });
  it('opens the practical tool for the current lesson',()=>{
    expect(practical('j836-r050','1.1','Mind maps')?.[1]).toBe('/lab/mindmap');
    expect(practical('j836-r050','1.1','Flowcharts')?.[1]).toBe('/lab/flowchart');
    expect(practical('j277-p2','2.4.1')?.[1]).toBe('/systemscraft/logic');
  });
  it('resumes a grouped step, keeps bookmarks separate and tolerates unavailable storage',()=>{
    let raw='invalid';
    const storage={getItem:()=>raw,setItem:(_:string,v:string)=>{raw=v}};
    const p={title:'Mind maps',section:'Branches',path:'/j836-r050/1.1/mind-maps?at=branches'};
    expect(reading(storage).saved).toEqual([]);
    expect(remember(storage,p,true)).toBe(true);
    const next={...p,path:'/j277-p2/2.4.1'};
    remember(storage,next);
    expect(reading(storage)).toEqual({last:next,saved:[p]});
    remember(storage,p,true);
    expect(reading(storage).saved).toEqual([]);
    expect(remember(storage,{...p,path:'/teacher/classes'})).toBe(false);
    expect(remember({...storage,setItem:()=>{throw Error()}},p)).toBe(false);
  });
  it('uses the latest independent mark per question and waits for three questions',()=>{
    const items=['a','b','c','d'].map(id=>({id,topic:'1.1'}));
    const a:Attempt={at:'2026-12-29',score:0,max:1,auto:true,mode:'practice'};
    const evidence:Record<string,Attempt[]>={a:[a,{...a,score:1}],b:[a],c:[{...a,pending:true}],d:[{...a,support:'full'}]};
    expect(suggestedTopic(items,evidence).focus).toBeUndefined();
    evidence.c.push(a);
    expect(suggestedTopic(items,evidence).focus).toMatchObject({count:3,score:1,max:3});
  });
});
