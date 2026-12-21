import { describe, expect, it } from 'vitest';
import { assignmentStats, summary, type Lesson } from '../overview/metrics';
import { csQuestions, csStats, units, correctRecall } from '../examprep/j277';

describe('dashboard and J277 practice',()=>{
  it('counts session visits and filters by creation date',()=>{
    const row:Lesson={id:'a',title:'T',participants:7,questions:3,type:'Whiteboard',at:'2026-12-20T16:00:00Z',active:false,to:'/'};
    const rows=[row,{...row,id:'b',at:'2026-11-01T00:00:00Z'}];
    expect(summary(rows,7,Date.parse('2026-12-21')).joins).toBe(7);
    expect(summary(rows,0,Date.parse('2026-12-21')).joins).toBe(14);
  });
  it('excludes other classes, archived classes and drafts from assignment counts',()=>{
    const a={id:'x',title:'Test',class_id:'c',published:'2026-01-01',tasks:['1'],activity:'sql'};
    const result=assignmentStats({classes:[{id:'c',name:'C',archived:false},{id:'d',name:'D',archived:true}],
      learners:[{id:'p',class_id:'c'},{id:'q',class_id:'d'}],assignments:[a,{...a,id:'y',published:undefined},{...a,id:'z',class_id:'d'}],
      progress:[{person:'q',task:'1',assignment:'x',evidence:{complete:true}}]},'');
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].finished).toBe(0);
  });
  it('provides unique practice items for both papers',()=>{
    expect(units.length).toBe(11);
    expect(new Set(csQuestions.map(q=>q.id)).size).toBe(csQuestions.length);
    for(const u of units)expect(csStats({},u.code).total).toBeGreaterThanOrEqual(4);
    for(const q of csQuestions){
      if(q.check)expect(q.check[1][q.check[2]]).toBeTruthy();
      if(q.recall)expect(correctRecall(q.recall[1][0],q.recall[1])).toBe(true);
    }
  });
  it('accepts harmless SQL formatting but rejects a changed condition',()=>{
    const accepted=['SELECT Title, Artist FROM Tracks WHERE Plays > 500'];
    expect(correctRecall('select title,artist from tracks where plays>500;',accepted)).toBe(true);
    expect(correctRecall('SELECT Title, Artist FROM Tracks WHERE Plays >= 500',accepted)).toBe(false);
  });
});
