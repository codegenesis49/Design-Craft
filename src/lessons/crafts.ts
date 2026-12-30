// Which Craft activities a lesson can open, and what each Craft remembers
// about them. Every Craft keeps its own progress in the signed-in pupil's
// storage on this device; the lesson only reads it.
import { CHALLENGES as LOGIC } from '../labs/logic/challenges';
import { SCENARIOS } from '../labs/logic/scenarios';
import { CHALLENGES as CODE } from '../labs/code/challenges';
import { CHAPTERS, progressId } from '../labs/code/lessons';
import { KINDS, PUZZLES, puzzleProgressId } from '../labs/code/puzzles';
import { algoProgressId, ALGORITHMS } from '../labs/code/algorithms';
import { pathway } from '../sqlcraft/challenges';
import type { DesignActivity } from '../data/designActivities';
import { toolNames } from '../data/projects';

export type CraftPick = { craft: string; ref: string; title: string; route: string; group: string; marks: number };
export const CRAFTS: { id: string; name: string; note: string }[] = [
  { id: 'logiccraft', name: 'LogicCraft', note: 'Logic gates, truth tables and circuits' },
  { id: 'systemscraft', name: 'SystemsCraft', note: 'CPU, memory, storage and operating systems' },
  { id: 'codecraft', name: 'CodeCraft', note: 'Python programming' },
  { id: 'sqlcraft', name: 'SQLCraft', note: 'Databases and SQL' },
  { id: 'networkcraft', name: 'NetworkCraft', note: 'Building and testing networks' },
  { id: 'formcraft', name: 'FormCraft', note: 'Forms and validation' },
  { id: 'designcraft', name: 'DesignCraft', note: 'Mind maps, flowcharts and wireframes' },
  { id: 'cybercraft', name: 'CyberCraft', note: 'Cyber security missions' },
  { id: 'iotcraft', name: 'IoTCraft', note: 'Smart homes and greenhouses' },
  { id: 'examprep', name: 'ExamPrep', note: 'Revision, flashcards and exam practice' },
  { id: 'whiteboard', name: 'Digital Whiteboard', note: 'A separate whiteboard with its own code' },
  { id: 'live', name: 'ITCraft Live', note: 'A live quiz game' },
];
export const craftName = (id: string) => CRAFTS.find((c) => c.id === id)?.name ?? id;

const TIER = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', mastery: 'Mastery' };
const page = (craft: string, group: string, list: [string, string][]): CraftPick[] =>
  list.map(([route, title]) => ({ craft, ref: route, title, route, group, marks: 1 }));

/** DesignCraft's challenges are kept in the database, so they are passed in. */
export function craftPicks(craft: string, designs: DesignActivity[] = []): CraftPick[] {
  switch (craft) {
    case 'logiccraft':
      return [
        ...LOGIC.map((c) => ({ craft, ref: c.id, title: `${c.n}. ${c.title}`, route: `/systemscraft/logic/challenge/${c.n}`, group: `${TIER[c.tier]} challenges`, marks: 1 })),
        ...SCENARIOS.map((s) => ({ craft, ref: s.activity.id, title: s.activity.title, route: s.activity.route, group: 'Scenarios', marks: 1 })),
        ...page(craft, 'Tools', [['/systemscraft/logic/builder', 'Circuit builder'], ['/systemscraft/logic/truth-tables', 'Truth table lab'], ['/systemscraft/logic/expressions', 'Boolean expressions']]),
      ];
    case 'codecraft':
      return [
        ...CODE.map((c) => ({ craft, ref: `code.py.${c.slug}`, title: c.title, route: `/codecraft/challenge/${c.slug}`, group: c.level, marks: 1 })),
        ...CHAPTERS.flatMap((ch) => ch.lessons.map((l) => ({ craft, ref: progressId(l), title: l.title, route: `/codecraft/learn/${l.slug}`, group: `Lessons: ${ch.title}`, marks: 1 }))),
        ...PUZZLES.map((p) => ({ craft, ref: puzzleProgressId(p), title: p.title, route: `/codecraft/puzzle/${p.slug}`, group: `Puzzles: ${KINDS.find((k) => k.id === p.kind)!.title}`, marks: 1 })),
        ...ALGORITHMS.map((a) => ({ craft, ref: algoProgressId(a), title: a.title, route: `/codecraft/algorithms/${a.slug}`, group: 'Searching and sorting', marks: 1 })),
        ...page(craft, 'Pages', [['/codecraft', 'CodeCraft home'], ['/codecraft/python', 'Python Editor'], ['/codecraft/cheat-sheet', 'Python and OCR exam language']]),
      ];
    case 'sqlcraft':
      return pathway.map((c) => ({ craft, ref: String(c.id), title: c.title, route: `/sqlcraft/challenges/${c.id}`, group: c.level, marks: 1 }));
    case 'systemscraft':
      return [...page(craft, 'Simulators', [
        ['simulators/cpu.html', 'Fetch, decode, execute: Inside the CPU'], ['simulators/computer.html', 'Inside the Computer'], ['simulators/ram.html', 'RAM memory simulator'],
        ['simulators/images-sound.html', 'Images and sound in binary'], ['simulators/translators.html', 'Compiler and interpreter'],
      ]), ...page(craft, 'Labs', [
        ['/systemscraft/cpu', 'CPU lab'], ['/systemscraft/fde', 'Fetch, decode, execute'], ['/systemscraft/memory', 'Memory lab'], ['/systemscraft/storage', 'Storage lab'],
        ['/systemscraft/os', 'Operating system lab'], ['/systemscraft/utility', 'Utility software'], ['/systemscraft/challenges', 'All challenges'],
      ])];
    case 'networkcraft': return page(craft, 'Activities', [['/networkcraft', 'NetworkCraft'], ['simulators/tcpip.html', 'TCP/IP model simulator'], ['simulators/connectivity.html', 'Which connection still works?']]);
    case 'formcraft': return page(craft, 'Activities', [['/formcraft', 'FormCraft']]);
    case 'designcraft':
      return [
        ...designs.filter((d) => d.kind === 'challenge' && d.status === 'published').map((d) => ({ craft, ref: d.id, title: d.title, route: `/designcraft/new?challenge=${d.id}`, group: `${toolNames[d.tool]} challenges`, marks: 1 })),
        ...page(craft, 'Hospital project', [['/lab/mindmap', 'Mind maps'], ['/lab/flowchart', 'Flowcharts'], ['/lab/visualisation', 'Visualisation diagrams'], ['/lab/wireframe', 'Wireframes']]),
        ...page(craft, 'Editor', [['/designcraft', 'Blank canvas'], ['/designcraft/templates', 'Templates']]),
      ];
    case 'cybercraft': return page(craft, 'Missions', [
      ['cybercraft/ransomware.html', 'Ransomware investigation'], ['cybercraft/virus.html', 'Operation Copycat (virus)'], ['cybercraft/worm.html', 'Operation Outbreak (worm)'],
      ['cybercraft/firewall.html', 'Operation Gatekeeper (firewall)'], ['cybercraft/spyware.html', 'Operation Shadow Watch (spyware)'],
      ['cybercraft/dos.html', 'DoS and DDoS attack simulator'], ['cybercraft/malware.html', 'Malware simulator'],
    ]);
    case 'iotcraft': return page(craft, 'Labs', [['/emerging/iot', 'IoTCraft']]);
    case 'examprep': return page(craft, 'Revision', [['/examprep', 'ExamPrep home'], ['/examprep/spec/j277', 'GCSE Computer Science topics'], ['/examprep/flashcards', 'Flashcards']]);
    case 'whiteboard': return page(craft, 'Join', [['/whiteboard/join', 'Join a whiteboard']]);
    case 'live': return page(craft, 'Join', [['/join-game', 'Join a live quiz']]);
    default: return [];
  }
}

type Store = { getItem(k: string): string | null };
const read = (s: Store, key: string): any => {
  try {
    return JSON.parse(s.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};
/**
 * What the Craft knows about this pupil's work on one activity.
 * null: this Craft does not record it, so the pupil says when they finish.
 */
export function craftProgress(s: Store, craft: string, ref: string): { done: boolean; share: number; detail: string } | null {
  if (craft === 'sqlcraft') {
    const a = read(s, 'sqlcraft.activity.v2')?.[ref];
    return { done: !!a?.complete, share: a?.complete ? 1 : 0, detail: a?.complete ? 'Challenge complete' : a ? 'Started' : '' };
  }
  if (craft === 'logiccraft' && !ref.startsWith('/')) {
    const m = read(s, 'itcraft.logiccraft.mastery.v1');
    const tries = (m?.attempts ?? []).filter((x: any) => x.activity === ref);
    const right = tries.some((x: any) => x.correct);
    if (tries.length) return { done: right, share: right ? 1 : 0, detail: right ? `Correct after ${tries.length} ${tries.length === 1 ? 'try' : 'tries'}` : `${tries.length} tries, not correct yet` };
    const lab = read(s, 'itcraft.labs.progress.v1')?.[ref];
    return { done: !!lab?.passed, share: lab?.max ? lab.best / lab.max : 0, detail: lab ? `Best ${lab.best} out of ${lab.max}` : '' };
  }
  if (craft === 'codecraft' && ref.startsWith('code.')) {
    const lab = read(s, 'itcraft.labs.progress.v1')?.[ref];
    return { done: !!lab?.passed, share: lab?.max ? lab.best / lab.max : 0, detail: lab ? `Best ${lab.best} out of ${lab.max} in ${lab.attempts} ${lab.attempts === 1 ? 'try' : 'tries'}` : '' };
  }
  if (craft === 'designcraft' && ref.startsWith('dc-')) {
    const mine = (read(s, 'designcraft.projects.v1')?.projects ?? []).filter((p: any) => p?.challenge === ref);
    const done = mine.some((p: any) => p.checkedAt);
    return { done, share: done ? 1 : 0, detail: done ? 'Design checked: everything is there' : mine.length ? 'Started' : '' };
  }
  return null;
}
