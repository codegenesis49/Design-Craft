// Writes supabase/migrations/20261230090100_design_tools_overview.sql:
//
//   npx vite-node scripts/content/curriculum/mind-map-lesson.ts
//
// The introduction to Topic area 1 and the prepared Mind Maps lesson. Both
// arrive as drafts. Another topic follows the same pattern: an introduction,
// and a lesson made of the twelve activities below.
import fs from 'node:fs';
import path from 'node:path';
import { artAt, mindMap, stagesOf, type DesignSetup } from '../../../src/lessons/design/doc';
import type { Content, Task } from '../../../src/lessons/model';
import type { TopicBody } from '../../../src/lessons/TopicBody';
import { block, bank, type LessonBlock } from '../lessons/kit';
import { check, compare, define, diagram, p, remember, section, story, activity } from './kit';

// ---------------------------------------------------------- the introduction
const intro: TopicBody = {
  intro: 'Designers plan a product before they build it. Design tools are the diagrams they use to do this.',
  sections: [
    section('design-tools', 'What are design tools?', [
      p('A design tool is a type of diagram. It helps a designer to plan a product, such as a website, an app or a game, before anybody builds it.\n\nDesign tools are used to:\n\n- collect and organise ideas\n- show how something will work\n- show what something will look like\n- share a plan with the client and the rest of the team.'),
      p('Planning saves time. It is quicker to move a box on a diagram than to rebuild a finished web page.'),
    ]),
    section('design-tools-scenario', 'Design tools at work', [
      story('A school wants a new website for sports day. The head teacher is the client. A small team of pupils will design it.\n\nFirst the team collects ideas. Next it plans how a pupil will sign up for an event. Then it agrees where everything goes on the page. Finally it shows the head teacher how the page will look.'),
      p('Each job needs a different design tool. You will learn about four of them.'),
    ]),
    section('four-tools', 'The four design tools', [
      { type: 'heading', text: 'Mind map' }, define('mind-map'), diagram('ta1-mm-sports'),
      p('Use a mind map to collect and organise ideas at the start of a project.'),
      { type: 'heading', text: 'Flowchart' }, define('flowchart'), diagram('ta1-flow-club'),
      p('Use a flowchart to plan the steps and decisions in a process, such as signing up for a club.'),
      { type: 'heading', text: 'Visualisation diagram' }, define('visualisation'), diagram('vis-open-evening'),
      p('Use a visualisation diagram to show a client the finished look, including colours, fonts and images.'),
      { type: 'heading', text: 'Wireframe' }, define('wireframe'), diagram('ta1-wire-club'),
      p('Use a wireframe to agree where each part of a page or screen will go.'),
    ]),
    section('choose-tool', 'Choosing the right tool', [
      p('Ask what the designer needs to show.'),
      compare(['The designer needs to show', 'Best tool'], ['Ideas and how they are connected', 'Mind map'], ['Steps and decisions in order', 'Flowchart'], ['Colours, fonts and images', 'Visualisation diagram'], ['The position of each part of a page', 'Wireframe']),
      activity('ta1-tools-match', 'Match each design tool to its job'),
    ]),
    section('tools-check', 'Quick check', [
      check('ta1-flow-define', 'What a flowchart shows'),
      check('ta1-vis-choose', 'Choose the right tool'),
      remember('A design tool is a diagram that plans a product before it is built.', 'Mind maps show ideas. Flowcharts show steps.', 'Wireframes show position. Visualisation diagrams show appearance.'),
    ]),
  ],
  vocab: [], links: [],
  words: ['mind-map', 'flowchart', 'visualisation', 'wireframe', 'target-audience', 'layout', 'annotation'],
};

// ----------------------------------------------------------------- the lesson
const youth: [string, string[]][] = [
  ['What’s on', ['Craft club', 'Film night']],
  ['Trips', ['Dates', 'Prices']],
  ['Contact', ['Phone', 'Address']],
  ['About', ['Leaders', 'Opening times']],
];
const club = mindMap('Youth club app', youth);
const clubScenario = { title: 'The youth club app', text: 'Hillside Youth Club wants an app for its members. Members need to see what’s on each week, such as craft club and film night. They also ask about trips, so the app must list dates and prices.\n\nNew members want to know about the club, including its leaders and opening times. Parents need a way to contact the club by phone, and its address.' };
const modelling: DesignSetup = {
  tool: 'mindmap', map_type: 'library', scenario: clubScenario, example: club,
  // The central idea and main nodes are there. The sub-nodes are added together.
  start: artAt(club, 5),
  words: [
    { text: 'app for its members', kind: 'central' },
    { text: 'what’s on', kind: 'main' }, { text: 'trips', kind: 'main' }, { text: 'about the club', kind: 'main' }, { text: 'contact the club', kind: 'main' },
    { text: 'craft club', kind: 'sub' }, { text: 'film night', kind: 'sub' }, { text: 'dates', kind: 'sub' }, { text: 'prices', kind: 'sub' },
    { text: 'leaders', kind: 'sub' }, { text: 'opening times', kind: 'sub' }, { text: 'phone', kind: 'sub' }, { text: 'address', kind: 'sub' },
  ],
};
if (stagesOf(club).length !== 9) throw new Error('The model mind map has changed');

const library = mindMap('School library website', [['Books', ['New titles', 'Search']], ['Events', ['Author visit', 'Book club']], ['Help', ['Homework help', 'Printing']], ['Visit', ['Opening times', 'Map']]]);
const drop = new Set(['m1', 'm1-0', 'm1-1', 'm2-1', 'm3-0', 'm3-1']);
const libraryStart = { nodes: library.nodes.filter((n) => !drop.has(n.id)), edges: library.edges.filter((e) => !drop.has(e.source) && !drop.has(e.target)) };

const festival = mindMap('Food festival website', [['Food stalls', ['Menus', 'Allergy information']], ['Music', ['Bands', 'Stage times']], ['Tickets', ['Prices', 'Buy online']], ['Getting there', ['Bus times', 'Parking']]]);
const design = (t: Omit<Extract<Task, { kind: 'design' }>, 'kind' | 'tool' | 'map_type'>): Task => ({ kind: 'design', tool: 'mindmap', map_type: 'library', ...t });

const list: LessonBlock[] = [
  block('do_now', 'Do Now: design tools', 6, {
    instructions: 'Answer on your own, in silence. Use what you remember from the introduction.',
    tasks: ['tl-a01', 'tl-a04', 'ta1-flow-define', 'ta1-vis-choose'].map(bank),
    notes: { teacher: 'Start the timer as pupils come in. Watch the answers arrive, then go to Review starter answers.' },
  }),
  block('starter_review', 'Review the Do Now', 4, { notes: { teacher: 'Open the question with the lowest score first. Ask a pupil who was right to explain why.', ask: 'What clue in the question told you which tool to choose?' } }),
  block('objectives', 'Learning objectives', 2, { content: { items: ['Name the components of a mind map.', 'Choose the right type of mind map for a purpose.', 'Create a mind map from a scenario.'] } }),
  block('keywords', 'Keywords', 3, {
    content: { table: { head: ['Word', 'Meaning'], rows: [
      ['Central idea', 'The main topic of a mind map. Every branch starts from it.'],
      ['Main node', 'A key idea that is joined directly to the central idea.'],
      ['Sub-node', 'A detail that is joined to a main node.'],
      ['Branch', 'A line that shows which ideas are connected.'],
    ] } },
    notes: { ask: 'Which is more general, a main node or a sub-node?', expect: 'A main node. Its sub-nodes add detail.' },
  }),
  block('slide', 'What is a mind map?', 8, {
    content: {
      text: 'A mind map organises and connects ideas around a central idea.\n\nWrite the central idea in the middle. Join each main node to it. Join sub-nodes to a main node to add detail.\n\nUse keywords, not sentences. Give each group its own colour.',
      table: { head: ['Type', 'Use it to', 'Example'], rows: [['Library', 'Sort information into groups', 'Planning the content of an app'], ['Presentation', 'Share finished ideas with an audience', 'Showing a client your plan'], ['Tunnel timeline', 'Explore the paths to an outcome', 'Working out how to shorten a queue']] },
    },
    notes: { teacher: 'The Mind maps pages in the curriculum have the pictures for each type. Show them alongside this explanation.', misconceptions: 'Pupils often think a mind map shows steps in order. It does not. That is a flowchart.' },
  }),
  block('whiteboard', 'Knowledge check', 5, {
    instructions: 'Write your answer on your whiteboard. Show it when your teacher asks.',
    content: { question: 'A cinema wants a website. “Films” is a main node. Write two sub-nodes that could join to it.' },
    notes: { model: 'For example: film times, trailers, age ratings.', expect: 'Two details about films. “Tickets” or “Snacks” would be main nodes of their own.' },
  }),
  block('modelling', 'I do: from scenario to mind map', 7, {
    instructions: 'Watch how the scenario becomes a mind map. Be ready to explain one decision.',
    notes: { teacher: 'Read the scenario aloud. Highlight the central idea, then the main nodes, then the sub-nodes. Think aloud: say why each word belongs where it does.', ask: 'Why is “Prices” a sub-node and not a main node?', expect: 'It is a detail about trips, so it joins to “Trips”.', design: modelling },
  }),
  block('guided', 'We do: finish a mind map together', 5, {
    instructions: 'Complete the mind map. Talk to your partner about where each idea belongs.',
    tasks: [
      design({ title: 'School library website', marks: 0, prompt: 'A school library wants a website. It should show new books and let pupils search. It should advertise an author visit and a book club. Pupils also need homework help, printing, opening times and a map.\n\nThree groups have been started. Add the missing main node, its two sub-nodes and any other details that are missing.', starter: libraryStart, help: 'Which two ideas are about things that happen on a date? Give that group a name.', key: { art: library, notes: 'The missing main node is Events. Author visit and Book club join to it. Printing joins to Help. Opening times and Map join to Visit.' } }),
      bank('ta1-mm-wrong'),
    ],
    notes: { teacher: 'Pause the activity after two minutes and ask one pair to explain where they put “Printing”.' },
  }),
  block('workbook', 'You do: create your own mind map', 12, {
    instructions: 'Work on your own. Your work saves as you go. Hand it in when you have finished.',
    content: { criteria: ['The central idea is in the middle.', 'At least four main nodes join to the central idea.', 'Each main node has at least two sub-nodes.', 'Every node uses keywords, not sentences.'] },
    tasks: [design({
      title: 'Food festival website', marks: 6,
      prompt: 'A town is planning a food festival and wants a website for visitors.\n\nVisitors want to know which food stalls are coming, with menus and allergy information. They want to see which bands are playing and the stage times. They need ticket prices and a way to buy online. They also need bus times and parking.\n\nCreate a library mind map to plan the content of the website.',
      help: 'Find the big groups first. Each group becomes a main node. The details about it become sub-nodes.',
      key: { art: festival, notes: 'Your main nodes may have different names. Check that each sub-node is a detail about the main node it joins to.' },
    })],
    settings: { support: 'full', answers: 'teacher', can_edit: true },
    notes: { teacher: 'Open Class designs to watch every mind map grow. Pause the class to share a good example without a name.', marking: '1 mark: central idea. 2 marks: four or more main nodes. 2 marks: sub-nodes joined to the correct main nodes. 1 mark: keywords, not sentences.', extend: 'Add a fifth main node of your own and explain why visitors would need it.' },
  }),
  block('model_review', 'Review the model answer', 3, {
    instructions: 'Compare your mind map with the model answer. Decide on one thing that would make yours better.',
    notes: { teacher: 'Release the model answer with the button on this screen. Yours does not have to match it exactly: ask pupils to defend a different choice.', ask: 'What did you group differently, and why?' },
  }),
  block('plenary', 'Plenary', 4, {
    instructions: 'Answer both questions. Then decide how confident you feel about each objective.',
    tasks: [bank('ta1-mm-choose'), bank('ta1-mm-advantage')],
  }),
  block('homework', 'Homework: explain your choice', 1, {
    instructions: 'Answer the exam-style question. Use details from the scenario.',
    tasks: [bank('ta1-mm-exam')],
    settings: { hold: true },
    notes: { teacher: 'Choose Set as homework to give this to the class with a due date.' },
  }),
];
const minutes = list.reduce((n, b) => n + b.minutes, 0);
if (minutes !== 60) throw new Error(`The lesson is ${minutes} minutes, not 60`);
const lesson = {
  slug: 'r050-mind-maps', title: 'Mind maps', summary: 'Model a mind map from a scenario, practise together, then set an independent mind map for the class.',
  year_group: 'Year 10', course: 'j836-r050', unit: 'j836-r050', specs: ['1.1'], minutes, list,
};

// Readable for Key Stage 4: no sentence over 22 words, no paragraph over 45.
const texts: string[] = [];
const walk = (v: unknown, key = '') => {
  if (typeof v === 'string') { if (!['id', 'type', 'kind', 'question', 'color', 'unit', 'slug', 'source', 'target', 'name'].includes(key)) texts.push(v); }
  else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
  else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, k));
};
walk(intro); walk(list);
for (const t of texts) for (const para of t.split(/\n+/)) {
  if (/—|–/.test(para)) throw new Error('Dash: ' + para);
  for (const s of para.split(/(?<=[.?!:])\s+/)) if (s.split(/\s+/).length > 22) console.warn('LONG SENTENCE', s);
  if (para.split(/\s+/).length > 45 && !para.startsWith('- ')) console.warn('LONG PARAGRAPH', para);
}
export type { Content };

const json = (v: unknown) => { const s = JSON.stringify(v); if (s.includes('$seed$')) throw new Error('quote marker'); return `$seed$${s}$seed$::jsonb`; };
const wanted = [...new Set([...JSON.stringify(intro).matchAll(/"id":"((?:ta1|tl)-[a-z0-9-]+)"/g)].map((x) => x[1]).concat(list.flatMap((b) => b.tasks.flatMap((t) => (t.kind === 'bank' ? [t.question] : [])))))];
const sql = `-- The introduction to Design Tools (J836 R050, Topic area 1) and the prepared
-- Mind Maps lesson. Both arrive as DRAFTS: only a content administrator sees
-- them until they are published.
-- NOT APPLIED to production. Needs 20261230090000_teacher_workspace.sql.
-- Written by scripts/content/curriculum/mind-map-lesson.ts. Only adds what is
-- missing, so running it again never replaces an edit.

do $check$ declare gone text; begin
  select string_agg(x, ', ') into gone from unnest(array[${wanted.map((x) => `'${x}'`).join(', ')}]) x
   where not exists (select 1 from qbank.questions q where q.id = x);
  if gone is not null then raise exception 'These questions are missing: %', gone; end if;
end $check$;

insert into lessons.topic_overviews (topic_id, title, body, status)
values ('r050-ta1', 'Introduction to design tools', ${json(intro)}, 'draft')
on conflict (topic_id) do nothing;

do $lesson$
declare x jsonb := ${json(lesson)}; nid uuid;
begin
  if exists (select 1 from lessons.lessons l where l.slug = x ->> 'slug') then return; end if;
  insert into lessons.lessons (slug, kind, title, summary, year_group, course_id, unit_id, spec_refs, minutes, status)
  values (x ->> 'slug', 'lesson', x ->> 'title', x ->> 'summary', x ->> 'year_group', x ->> 'course', x ->> 'unit',
          qbank.texts(x -> 'specs'), (x ->> 'minutes')::int, 'draft')
  returning id into nid;
  perform lessons.put_blocks(nid, x -> 'list');
end $lesson$;
`;
fs.writeFileSync(path.resolve(import.meta.dirname, '../../../supabase/migrations/20261230090100_design_tools_overview.sql'), sql);
console.log(intro.sections.length, 'sections,', list.length, 'activities,', Math.round(sql.length / 1024) + ' KB');
