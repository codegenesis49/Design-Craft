type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
export type Place = { path: string; title: string; section: string };
const key = 'itcraft.reading.v1';
const valid = (p: Place | undefined): p is Place => !!p && typeof p.path === 'string'
  && !p.path.includes('..') && /^\/(j836-r050|j277-p[12]|ks3-computing)\/[\w.-]+(?:\/[\w%-]+)?(?:\?at=[\w%-]+)?$/.test(p.path)
  && typeof p.title === 'string' && typeof p.section === 'string';

export function reading(storage: StoragePort): {last?: Place; saved: Place[]} {
  try {
    const value = JSON.parse(storage.getItem(key) || '{}');
    return { last: valid(value.last) ? value.last : undefined,
      saved: Array.isArray(value.saved) ? value.saved.filter(valid) : [] };
  } catch { return { saved: [] }; }
}
export function remember(storage: StoragePort, p: Place, toggle = false) {
  if (!valid(p)) return false;
  const { saved } = reading(storage);
  const rest = saved.filter(x => x.path !== p.path);
  try {
    storage.setItem(key, JSON.stringify({ last:p, saved: !toggle ? saved : rest.length === saved.length ? [p,...saved] : rest }));
    return true;
  } catch { return false; }
}

const tools: Record<string,string> = {
  'Mind maps':'mindmap', 'Flowcharts':'flowchart', 'Visualisation diagrams':'visualisation', 'Wireframes':'wireframe',
};
export function practical(unit:string, code:string, group?:string): [string,string] | undefined {
  if(unit==='j836-r050'){
    if(code==='1.1' && group && Object.prototype.hasOwnProperty.call(tools,group)) return ['Open in DesignCraft','/lab/'+tools[group]];
    if(['3.2.2','3.2.3','3.5.2'].includes(code)) return ['Test a form','/formcraft'];
    if(code==='5.4.2') return ['NetworkCraft','/networkcraft'];
  }
  if(unit==='j277-p1'){
    if(code.startsWith('1.1.') || ['1.2.1','1.2.2'].includes(code)) return ['SystemsCraft','/systemscraft'];
    if(code.startsWith('1.3.')) return ['NetworkCraft','/networkcraft'];
  }
  if(unit==='j277-p2'){
    if(code==='2.1.2') return ['Build a flowchart','/lab/flowchart'];
    if(code==='2.4.1') return ['LogicCraft','/systemscraft/logic'];
    if(code.startsWith('2.2.') || code.startsWith('2.3.') || code==='2.5.2') return ['CodeCraft','/codecraft'];
  }
  if(unit==='ks3-computing' && code==='KS3.4') return ['SQLCraft','/sqlcraft'];
}

export function studyLinks(course:string,topic:string,code:string) {
  if(course !== 'j277' && course !== 'j836-r050') return;
  const query = new URLSearchParams({course,topic});
  if(!code.startsWith('intro-')) query.set('spec',code);
  const root = course==='j277' ? '/examprep/spec/j277' : '/examprep';
  return {cards:root+'/flashcards?'+query, practice:'/examprep/practice?'+query, quick:'/examprep/quick?'+query};
}