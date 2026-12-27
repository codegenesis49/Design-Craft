// Slide and lesson templates. They hold structure and prompts for the teacher
// to fill in, never teaching content. Colours and fonts come from the theme.
import { DEFAULT_STAGES, type Block, type Content, type Settings } from '../model';
import { blank, newTable, para, uid, type Canvas, type Obj, type Para, type ShapeObj } from './doc';

type Look = { s?: number; b?: 1; c?: string; f?: string };
const title = (hint: string, text = ''): ShapeObj => ({ id: uid(), k: 'shape', x: 48, y: 44, w: 1184, h: 68, role: 'title', an: 'm', hint, pad: [0, 0, 0, 0], p: [para(text, { s: 32, b: 1, c: '@text', f: '@head' })] });
const text = (x: number, y: number, w: number, h: number, hint: string, l: Look = {}, more: Partial<ShapeObj> = {}): ShapeObj => ({ id: uid(), k: 'shape', x, y, w, h, hint, p: [para('', { s: 20, c: '@text', ...l })], ...more });
const said = (x: number, y: number, w: number, h: number, words: string, l: Look = {}, more: Partial<ShapeObj> = {}): ShapeObj => ({ id: uid(), k: 'shape', x, y, w, h, p: [para(words, { s: 20, c: '@text', ...l })], ...more });
const panel = (x: number, y: number, w: number, h: number, hint: string, l: Look = {}, more: Partial<ShapeObj> = {}) => text(x, y, w, h, hint, l, { geom: 'roundRect', rad: 0.06, fill: '@panel', pad: [24, 18, 24, 18], ...more });
const list = (o: ShapeObj, bu = '•'): ShapeObj => ({ ...o, p: o.p!.map((p): Para => ({ ...p, bu, in: 34, hg: -34, sa: 8 })) });
/** An answer that waits for a click. */
const answer = (x: number, y: number, w: number, h: number, hint: string, st: number): ShapeObj => text(x, y, w, h, hint, { s: 18, b: 1, c: '@bg' }, { geom: 'roundRect', rad: 0.16, fill: '@good', an: 'm', st });
const label = (x: number, y: number, words: string, c = '@accent') => said(x, y, 420, 40, words, { s: 18, b: 1, c }, { pad: [0, 4, 0, 4] });
const dot = (x: number, y: number, n: number | string): ShapeObj => said(x, y, 44, 44, String(n), { s: 18, b: 1, c: '@on' }, { geom: 'ellipse', fill: '@accent', an: 'm', pad: [0, 0, 0, 0], p: [para(String(n), { s: 18, b: 1, c: '@on' }, { al: 'c' })] });
const rows = (n: number, top: number, step: number, hint: string): Obj[] => Array.from({ length: n }, (_, i) => [dot(48, top + i * step, i + 1), text(108, top + i * step - 2, 1120, 48, hint, { s: 22 }, { an: 'm' })]).flat();
const quiz = (n: number, hint = 'Question'): Obj[] => Array.from({ length: n }, (_, i): Obj[] => { const y = 140 + i * (540 / n); return [dot(48, y, i + 1), text(108, y - 2, 620, 480 / n, hint, { s: 20 }, { an: 'm' }), answer(752, y - 2, 480, Math.min(64, 480 / n), 'Answer', i + 1)]; }).flat();
const columns = (heads: string[], hint: string, top = 140): Obj[] => { const w = (1184 - (heads.length - 1) * 24) / heads.length; return heads.flatMap((h, i) => [label(48 + i * (w + 24), top, h), panel(48 + i * (w + 24), top + 48, w, 480, hint)]); };

export type SlideTemplate = { id: string; name: string; group: 'Start' | 'Teach' | 'Discuss' | 'Check' | 'Practise' | 'Finish'; type: string; minutes: number; make: () => Obj[]; dark?: boolean; content?: Content; settings?: Settings };
const t = (id: string, name: string, group: SlideTemplate['group'], type: string, minutes: number, make: () => Obj[], more: Partial<SlideTemplate> = {}): SlideTemplate => ({ id, name, group, type, minutes, make, ...more });
const TPS: Content = { question: '', stages: DEFAULT_STAGES.map((s) => ({ ...s })) };
export const SLIDES: SlideTemplate[] = [
  t('blank', 'Blank', 'Start', 'slide', 2, () => []),
  t('welcome', 'Welcome', 'Start', 'title', 1, () => [said(0, 0, 1280, 720, '', {}, { fill: '@accent', p: undefined }), text(96, 210, 1088, 130, 'Lesson title', { s: 48, b: 1, c: '@on', f: '@head' }, { role: 'title', an: 'b' }), text(96, 356, 1088, 60, 'The big question for today', { s: 24, c: '@on' }), text(96, 600, 1088, 50, 'Year group, subject, lesson number', { s: 18, c: '@on' })]),
  t('do_now', 'Do Now', 'Start', 'do_now', 5, () => [title('Do Now', 'Do Now'), ...quiz(5)]),
  t('retrieval', 'Retrieval questions', 'Start', 'retrieval', 5, () => [title('Retrieval', 'What do you remember?'), label(48, 126, 'Last lesson'), text(48, 168, 1184, 90, 'A question from last lesson', { s: 22 }), label(48, 290, 'Last topic'), text(48, 332, 1184, 90, 'A question from last topic', { s: 22 }), label(48, 454, 'Further back'), text(48, 496, 1184, 90, 'A question from earlier in the year', { s: 22 })]),
  t('objectives', 'Learning objectives', 'Start', 'objectives', 2, () => [title('Learning objective', 'Learning objective'), panel(48, 140, 1184, 110, 'To understand…', { s: 24 }, { an: 'm' }), label(48, 282, 'Success criteria: I can…'), ...rows(4, 336, 80, 'I can…')]),
  t('criteria', 'Success criteria', 'Start', 'criteria', 1, () => [title('Success criteria', 'Success criteria: I can…'), ...rows(5, 160, 100, 'I can…')]),
  t('vocab', 'Key vocabulary', 'Teach', 'slide', 3, () => [title('Key vocabulary', 'Key words'), ...[0, 1, 2, 3].flatMap((i) => { const x = 48 + (i % 2) * 604, y = 140 + Math.floor(i / 2) * 276; return [panel(x, y, 580, 252, ''), text(x + 20, y + 16, 540, 50, 'Key word', { s: 24, b: 1, c: '@accent' }), text(x + 20, y + 76, 540, 150, 'What it means', { s: 20 })]; })]),
  t('organiser', 'Knowledge organiser', 'Teach', 'slide', 4, () => [title('Topic', ''), ...columns(['Key words', 'Key facts', 'Diagram or example'], 'Add your points')]),
  t('explain', 'Teacher explanation', 'Teach', 'slide', 5, () => [title('One idea, as a question or statement'), panel(48, 130, 1184, 86, 'The definition, in one sentence', { s: 22, b: 1 }, { an: 'm' }), list(text(48, 244, 720, 420, 'Explain it in short points', { s: 22 })), panel(800, 244, 432, 420, 'Example, picture or diagram', { s: 18 }, { an: 'm' })]),
  t('worked', 'Worked example', 'Teach', 'modelling', 6, () => [title('Worked example'), panel(48, 130, 1184, 110, 'The problem', { s: 22 }, { an: 'm' }), ...[1, 2, 3, 4].flatMap((n) => [{ ...dot(48, 176 + n * 100, n), st: n }, text(108, 174 + n * 100, 1120, 80, 'Step ' + n, { s: 22 }, { an: 'm', st: n })])]),
  t('i_do', 'I Do', 'Teach', 'modelling', 5, () => [title('What I am showing you'), said(1052, 14, 180, 32, 'I DO: watch', { s: 14, b: 1, c: '@accent' }), panel(48, 130, 560, 530, 'What you are working on', { s: 20 }), ...[1, 2, 3, 4].map((n) => text(640, 130 + (n - 1) * 136, 592, 116, 'Say and show step ' + n, { s: 20 }, { geom: 'roundRect', rad: 0.12, fill: '@panel', an: 'm', st: n, pad: [20, 8, 20, 8] }))]),
  t('we_do', 'We Do', 'Practise', 'guided', 6, () => [title('What we are doing together'), said(1000, 14, 232, 32, 'WE DO: together', { s: 14, b: 1, c: '@accent2' }), panel(48, 130, 560, 530, 'A new example for the class', { s: 20 }), ...[1, 2, 3].flatMap((n) => [text(640, 130 + (n - 1) * 182, 592, 76, `Question ${n} to the class`, { s: 20, b: 1 }, { an: 'm' }), answer(640, 212 + (n - 1) * 182, 592, 72, 'Answer', n)])]),
  t('you_do', 'You Do', 'Practise', 'independent', 10, () => [title('What to do on your own'), said(960, 14, 272, 32, 'YOU DO: on your own', { s: 14, b: 1, c: '@good' }), ...rows(5, 140, 86, 'Task'), panel(48, 588, 1184, 76, 'Finished? Try this…', { s: 18, b: 1 }, { an: 'm' })]),
  t('tps', 'Think, Pair, Share', 'Discuss', 'think_pair_share', 2.5, () => [title('Think, Pair, Share', 'Think, Pair, Share'), panel(48, 150, 1184, 260, 'Your question', { s: 30, b: 1 }, { an: 'm' }), ...['Think: 30 seconds alone', 'Pair: 1 minute together', 'Share: be ready to speak'].map((w, i) => said(48 + i * 400, 450, 384, 110, w, { s: 20, b: 1, c: '@on' }, { geom: 'homePlate', fill: '@accent', an: 'm' }))], { content: TPS }),
  t('turn', 'Turn and Talk', 'Discuss', 'turn_talk', 1, () => [title('Turn and Talk', 'Turn to your partner'), panel(48, 170, 1184, 300, 'One quick question', { s: 32, b: 1 }, { an: 'm' }), text(48, 510, 1184, 60, 'Start your answer with…', { s: 22, c: '@soft' })]),
  t('group', 'Group discussion', 'Discuss', 'discussion', 5, () => [title('Discuss in your group'), panel(48, 140, 1184, 160, 'The question', { s: 28, b: 1 }, { an: 'm' }), label(48, 330, 'Talk about'), list(text(48, 376, 1184, 280, 'Points to consider', { s: 22 }))]),
  t('prediction', 'Prediction', 'Discuss', 'prediction', 3, () => [title('What do you think will happen?', 'What do you think will happen?'), panel(48, 140, 1184, 330, 'The situation, code or picture', { s: 22 }), text(48, 490, 1184, 60, 'I predict… because…', { s: 22, c: '@soft' }), answer(48, 570, 1184, 90, 'What really happens', 1)]),
  t('diagnostic', 'Diagnostic question', 'Check', 'diagnostic', 3, () => options('Which one is right?')),
  t('hinge', 'Hinge question', 'Check', 'hinge', 3, () => options('Before we move on…')),
  t('whiteboard', 'Mini Whiteboard', 'Check', 'slide', 3, () => [title('Whiteboards', 'Whiteboards'), text(48, 150, 1184, 260, 'The question', { s: 34, b: 1, c: '@on' }, { geom: 'roundRect', rad: 0.06, fill: '@accent', an: 'm', pad: [36, 20, 36, 20] }), text(48, 430, 1184, 50, 'Write your answer. Hold it up on 3, 2, 1.', { s: 20, c: '@soft' }), answer(48, 510, 1184, 120, 'Answer', 1)]),
  t('mc', 'Multiple choice', 'Check', 'quiz', 3, () => options('Question')),
  t('matching', 'Matching', 'Check', 'quiz', 4, () => [title('Match each word to its meaning', 'Match each word to its meaning'), ...[0, 1, 2, 3, 4].flatMap((i) => [panel(48, 140 + i * 106, 400, 86, 'Word', { s: 20, b: 1 }, { an: 'm' }), panel(640, 140 + i * 106, 592, 86, 'Meaning, in a different order', { s: 18 }, { an: 'm' })])]),
  t('gaps', 'Fill in the gaps', 'Check', 'quiz', 4, () => [title('Fill in the gaps', 'Fill in the gaps'), text(48, 150, 1184, 360, 'Your text, with ______ for each missing word', { s: 26 }), panel(48, 550, 1184, 100, 'Word bank', { s: 22, b: 1 }, { an: 'm' })]),
  t('table', 'Table completion', 'Check', 'quiz', 5, () => [title('Complete the table', 'Complete the table'), newTable(5, 3, 48, 150, 1184)]),
  t('labels', 'Diagram labelling', 'Check', 'quiz', 4, () => [title('Label the diagram', 'Label the diagram'), panel(48, 140, 760, 520, 'Insert your diagram here', { s: 20 }, { an: 'm' }), ...[0, 1, 2, 3].flatMap((i) => [dot(840, 150 + i * 130, String.fromCharCode(65 + i)), answer(900, 142 + i * 130, 332, 60, 'Label', i + 1)])]),
  t('practical', 'Practical instructions', 'Practise', 'practical', 12, () => [title('Practical task'), panel(48, 130, 1184, 80, 'What you will make or find out', { s: 22, b: 1 }, { an: 'm' }), ...rows(5, 240, 84, 'Step')]),
  t('independent', 'Independent task', 'Practise', 'independent', 10, () => [title('Independent task'), panel(48, 130, 1184, 80, 'How to work: on your own, in silence', { s: 20, b: 1 }, { an: 'm' }), ...rows(4, 240, 90, 'Task'), panel(48, 600, 1184, 70, 'If you are stuck…', { s: 18 }, { an: 'm' })]),
  t('extension', 'Extension task', 'Practise', 'independent', 5, () => [title('Extension', 'Extension'), panel(48, 140, 1184, 520, 'A harder task for those who have finished', { s: 24 })]),
  t('exam', 'Exam-style question', 'Check', 'exam_question', 6, () => [title('Exam question', 'Exam question'), panel(48, 140, 1184, 330, 'The question, with its command word', { s: 24 }), text(1032, 480, 200, 44, '[4 marks]', { s: 20, b: 1 }), text(48, 540, 1184, 110, 'What the command word asks you to do', { s: 20, c: '@soft' })]),
  t('model', 'Model answer', 'Check', 'slide', 4, () => [title('A strong answer', 'A strong answer'), panel(48, 130, 1184, 90, 'The question', { s: 20, b: 1 }, { an: 'm' }), text(48, 240, 760, 420, 'The model answer', { s: 20 }, { st: 1 }), panel(840, 240, 392, 420, 'Where the marks come from', { s: 18 }, { st: 2 })]),
  t('self', 'Self-assessment', 'Finish', 'self_assessment', 2, () => [title('How did you do?', 'How did you do?'), ...columns(['I can', 'Nearly there', 'I need help with'], 'Add a statement')]),
  t('peer', 'Peer assessment', 'Finish', 'peer_assessment', 4, () => [title('Mark your partner’s work', 'Mark your partner’s work'), label(48, 130, 'Look for'), ...rows(3, 180, 80, 'Success criterion'), panel(48, 450, 580, 200, 'What went well…', { s: 20 }), panel(652, 450, 580, 200, 'Even better if…', { s: 20 })]),
  t('exit', 'Exit ticket', 'Finish', 'exit_ticket', 4, () => [title('Exit ticket', 'Exit ticket'), ...quiz(3)]),
  t('homework', 'Homework', 'Finish', 'homework', 1, () => [title('Homework', 'Homework'), panel(48, 140, 1184, 360, 'What to do', { s: 24 }), text(48, 530, 1184, 60, 'Due…', { s: 24, b: 1, c: '@accent2' })]),
];
function options(heading: string): Obj[] {
  return [title('Question', heading), panel(48, 130, 1184, 150, 'The question', { s: 26, b: 1 }, { an: 'm' }), ...[0, 1, 2, 3].flatMap((i): Obj[] => {
    const x = 48 + (i % 2) * 604, y = 310 + Math.floor(i / 2) * 176;
    return [text(x, y, 580, 152, 'Answer ' + 'ABCD'[i], { s: 22 }, { geom: 'roundRect', rad: 0.08, fill: '@bg', line: { c: '@line', w: 3 }, an: 'm', pad: [86, 10, 20, 10] }), dot(x + 22, y + 54, 'ABCD'[i])];
  })];
}
export const canvasOf = (s: SlideTemplate): Canvas => ({ ...blank(s.make()), tpl: s.id });
/** `slide`: a page to show, with no pupil task until the teacher adds one. */
export function blockFrom(s: SlideTemplate): Block {
  return {
    id: crypto.randomUUID(), type: s.type, title: s.name, instructions: '', minutes: s.minutes, content: { ...structuredClone(s.content ?? {}), canvas: canvasOf(s) }, tasks: [], notes: {},
    settings: { ...s.settings },
  };
}

// ----------------------------------------------------------- whole lessons
export type LessonTemplate = { id: string; name: string; about: string; minutes: number; slides: [string, number, string?][] };
export const LESSONS: LessonTemplate[] = [
  { id: 'full', name: 'Full lesson sequence', about: 'Do Now, introduction, I Do, We Do, check, You Do, plenary and homework.', minutes: 50, slides: [['do_now', 5], ['objectives', 5, 'Introduction'], ['i_do', 8], ['we_do', 7], ['diagnostic', 5, 'Check for understanding'], ['you_do', 15], ['exit', 5, 'Plenary'], ['homework', 0]] },
  { id: 'std50', name: 'Standard 50-minute lesson', about: 'Retrieve, explain, check, practise, review.', minutes: 50, slides: [['welcome', 1], ['do_now', 6], ['objectives', 2], ['vocab', 3], ['explain', 6], ['whiteboard', 3], ['worked', 6], ['diagnostic', 3], ['you_do', 14], ['exit', 5], ['homework', 1]] },
  { id: 'std60', name: 'Standard 60-minute lesson', about: 'As the 50-minute lesson, with time to discuss.', minutes: 60, slides: [['welcome', 1], ['do_now', 7], ['objectives', 2], ['vocab', 3], ['explain', 7], ['whiteboard', 3], ['tps', 3], ['worked', 7], ['diagnostic', 3], ['you_do', 17], ['exit', 6], ['homework', 1]] },
  { id: 'iwy', name: 'I Do, We Do, You Do', about: 'Model it, do it together, then on their own.', minutes: 50, slides: [['welcome', 1], ['do_now', 5], ['objectives', 2], ['explain', 5], ['i_do', 7], ['we_do', 8], ['hinge', 3], ['you_do', 14], ['exit', 5]] },
  { id: 'explicit', name: 'Explicit instruction', about: 'One small idea at a time, checked before the next.', minutes: 50, slides: [['do_now', 5], ['objectives', 2], ['explain', 5, 'First idea'], ['whiteboard', 3], ['explain', 5, 'Second idea'], ['whiteboard', 3], ['worked', 6], ['we_do', 6], ['you_do', 10], ['exit', 5]] },
  { id: 'practical', name: 'Practical computing lesson', about: 'A short input, then most of the time at the keyboard.', minutes: 60, slides: [['welcome', 1], ['do_now', 5], ['objectives', 2], ['prediction', 4], ['i_do', 7], ['practical', 28], ['extension', 5], ['self', 3], ['exit', 5]] },
  { id: 'retrieval', name: 'Retrieval practice lesson', about: 'Bring back earlier topics and close the gaps.', minutes: 50, slides: [['welcome', 1], ['retrieval', 8], ['organiser', 6], ['whiteboard', 4], ['matching', 6], ['gaps', 6], ['exam', 11], ['self', 3], ['exit', 5]] },
  { id: 'revision', name: 'Revision lesson', about: 'Recall, exam practice and self-marking.', minutes: 50, slides: [['do_now', 6], ['organiser', 8], ['mc', 6], ['exam', 13], ['model', 6], ['self', 3], ['exam', 7, 'Try another'], ['homework', 1]] },
  { id: 'assessment', name: 'Assessment lesson', about: 'Clear instructions, time to work, then review.', minutes: 60, slides: [['welcome', 1], ['independent', 45, 'Assessment instructions'], ['model', 9], ['self', 5]] },
  { id: 'intervention', name: 'Intervention lesson', about: 'Find the misconception, teach it again, check it has gone.', minutes: 30, slides: [['diagnostic', 4], ['explain', 6], ['worked', 6], ['we_do', 7], ['diagnostic', 3, 'Check again'], ['exit', 4]] },
  { id: 'project', name: 'Project-based lesson', about: 'A goal, time to make, and feedback.', minutes: 60, slides: [['welcome', 1], ['objectives', 3], ['group', 6], ['practical', 37], ['peer', 8], ['self', 4], ['homework', 1]] },
  { id: 'cover', name: 'Cover lesson', about: 'Needs no specialist. Every instruction is on the slide.', minutes: 50, slides: [['welcome', 1], ['do_now', 7], ['objectives', 2], ['independent', 12, 'Task 1: read and answer'], ['independent', 17, 'Task 2: apply it'], ['extension', 6], ['exit', 5]] },
];
export const lessonBlocks = (l: LessonTemplate): Block[] => l.slides.flatMap(([id, minutes, name]) => {
  const s = SLIDES.find((x) => x.id === id);
  if (!s) return [];
  const b = blockFrom(s);
  return [{ ...b, minutes, title: name ?? b.title, ...(name === 'Plenary' ? { type: 'plenary' } : {}) }];
});
/** Writes the objectives and success criteria on the lesson's objectives slide. */
export function withAims(list: Block[], objectives: string[], criteria: string[]): Block[] {
  if (!objectives.length && !criteria.length) return list;
  return list.map((b) => {
    const c = b.content.canvas;
    if (b.type !== 'objectives' || !c) return b;
    let first = true, n = 0;
    const o = c.o.map((x): Obj => {
      if (x.k !== 'shape' || !x.hint || x.role === 'title') return x;
      const words = first ? objectives.join('\n') : criteria[n++];
      const lines = words ? words.split('\n') : [], { t: _t, ...look } = x.p?.[0]?.r[0] ?? { t: '' };
      first = false;
      return lines.length ? { ...x, p: lines.map((l) => para(l, { ...look, s: lines.length > 2 ? 18 : look.s ?? 22 })) } : x;
    });
    return { ...b, content: { ...b.content, canvas: { ...c, o } } };
  });
}
