import type { SessionSummary } from '../whiteboard/api';
import type { GameSummary } from '../live/api';

export type Lesson = {
  id: string; title: string; type: 'Whiteboard' | 'Live game'; at: string;
  participants: number; questions: number; active: boolean; to: string;
};
export function lessons(boards: SessionSummary[], games: GameSummary[]): Lesson[] {
  return [
    ...boards.map(b => ({
      id: 'w-'+b.id, type: 'Whiteboard' as const, at: b.created_at,
      title: b.title, participants: b.participants, questions: b.questions,
      active: b.status === 'active',
      to: '/teacher/whiteboard/'+(b.status === 'active' ? 'host/' : 'report/')+b.id,
    })),
    ...games.map(g => ({
      id: 'g-'+g.id, type: 'Live game' as const, at: g.created_at, title: g.title,
      participants: g.players, questions: g.questions, active: g.state !== 'completed',
      to: '/teacher/itcraft-live/'+(g.state === 'completed' ? 'report/' : 'host/')+g.id,
    })),
  ].sort((a,b) => Date.parse(b.at)-Date.parse(a.at));
}
export function summary(rows: Lesson[], days: number, now = Date.now()) {
  const inRange = rows.filter(r => Date.parse(r.at) <= now &&
    (!days || Date.parse(r.at) >= now - days * 86400000));
  return {
    rows: inRange,
    joins: inRange.reduce((sum,x) => sum + Number(x.participants), 0),
    questions: inRange.reduce((sum,x) => sum + Number(x.questions), 0),
    boards: inRange.filter(x => x.type === 'Whiteboard').length,
  };
}
type TaskSet = {id:string; class_id:string; title:string; published?:string; tasks:string[]; activity:string; due?:string};
type RecordRow = {assignment:string; person:string; task:string; review?:number; evidence:{complete:boolean}};
export type ClassData = {
  classes: {id:string; name:string; archived:boolean}[];
  learners: {id:string; class_id:string}[];
  assignments: TaskSet[]; progress: RecordRow[];
};
export function assignmentStats(data:ClassData, selected:string) {
  const groups = data.classes.filter(c=>!c.archived && (!selected || c.id===selected));
  const members = data.learners.filter(l=>groups.some(c=>c.id===l.class_id));
  const rows = data.assignments.filter(a=>a.published && groups.some(c=>c.id===a.class_id)).map(a=>{
    const roster = members.filter(l=>l.class_id===a.class_id);
    const records = data.progress.filter(p=>p.assignment===a.id && a.tasks.includes(p.task) && roster.some(l=>l.id===p.person));
    const finished = roster.filter(l=>a.tasks.length && a.tasks.every(t=>records.some(p=>p.person===l.id && p.task===t && p.evidence.complete))).length;
    const started = new Set(records.map(p=>p.person)).size;
    const reviews = records.filter(p=>a.activity==='j277' && p.task==='8' && p.review==null).length;
    return { ...a, group: groups.find(c=>c.id===a.class_id)?.name, finished, total:roster.length, started, reviews };
  });
  return { groups, members, rows:rows.sort((a,b)=>b.reviews-a.reviews || (a.due||'9999').localeCompare(b.due||'9999')) };
}
