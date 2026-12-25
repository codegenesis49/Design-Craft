// The audit of the TA1 questions that were in the bank before these lessons.
// IDs, types and marks stay the same, because papers and pupils' attempts use
// them. A change makes a new version; the old wording stays in the history.
import type { Fix, Unit } from './kit';

const tools = 'design-tool-purpose';
export const fixes: Fix[] = [
  {
    id: 'tl-a01', note: 'Too vague: it gave no product, no user and no task. Now has a scenario, four options and feedback for each.',
    prompt: 'A school is designing a website that allows pupils to book after-school clubs.\n\nThe designer wants to plan the position of the buttons, navigation menus, images and text boxes before choosing the colours and fonts.\n\nIdentify the most suitable design tool for this task.',
    content: { options: ['Wireframe', 'Flowchart', 'Mind map', 'Visualisation diagram'] },
    answer: { answer: 0, traps: { 1: tools, 2: tools, 3: tools }, why: 'A wireframe shows the size and position of each part of a page. Colours and fonts can be added later.', whys: ['', 'A flowchart shows steps and decisions. It could plan how a booking is made, but not where the buttons go.', 'A mind map organises ideas. It does not show where anything goes on a screen.', 'A visualisation diagram shows the finished look, including colours and fonts. The designer has not chosen those yet.'] },
    hints: ['The designer is planning position, not appearance. Which tool leaves colours out?'], misconceptions: ['Choosing a visualisation diagram because it also shows a page. Look for the words “before choosing the colours and fonts”.'],
  },
  {
    id: 'tl-a02', note: 'Had no situation, and wrong choices had no feedback.',
    prompt: 'A developer is drawing a flowchart for a school website. The website must check whether a password is correct before it lets a pupil sign in.\n\nWhich flowchart symbol should be used for this check?',
    answer: { why: 'A diamond is a decision. It asks a question, and each route out has a label, such as Yes and No.', whys: ['A rectangle is a process: an action, such as saving a file. It has only one route out.', '', 'An oval shows the start or the end of the process.'] }, hints: ['The check has two possible results. Which symbol can have two routes out?'],
  },
  {
    id: 'tl-a03', note: '“Over time” suggested that dates are required. Now has a situation that shows the purpose.',
    prompt: 'A youth club is losing members. The leader writes “Get more members” in the centre of a mind map, then explores different ways to reach this goal.\n\nWhich type of mind map is this?',
    answer: { why: 'A tunnel timeline has a problem or an outcome in the centre. Each branch is a path towards it.', whys: ['A presentation mind map shares ideas with an audience. The leader is still working out what to do.', 'A library mind map sorts information into groups. The leader is trying to solve a problem.', ''] }, hints: ['Is the leader sharing facts, sorting facts or solving a problem?'],
  },
  {
    id: 'tl-a04', note: '“Plan” and “intended appearance” were unclear. Now says who needs to see what.',
    prompt: 'A designer is planning a poster for a music festival. The organiser wants to see how the finished poster will look, including its colours, fonts and pictures.\n\nIdentify the most suitable way to show this.',
    answer: { why: 'A visualisation diagram shows how a finished product will look, with annotations that explain the colours, fonts and pictures.', whys: ['A flowchart shows the steps and decisions in a process. A poster has no steps.', '', 'A test plan lists what will be tested. It does not show what a product looks like.'] }, hints: ['Look at what the organiser wants to see.'],
  },
  {
    id: 'hw-1f', note: 'Had no situation, so an “explain” answer had nothing to be linked to.',
    prompt: 'A designer is using a mind map to plan the content of a new website for a sports club.\n\nExplain one advantage and one disadvantage of using a mind map.', hints: ['After each point, say what it means for the designer.'],
  },
  {
    id: 'wb2-dn3', note: 'Feedback for each wrong choice.',
    answer: { whys: ['An oval shows the start or end of the process.', '', 'A rectangle shows a process: an action.', 'A parallelogram shows an input or an output.'] }, hints: ['Which symbol asks a question and has a labelled route for each answer?'],
  },
  {
    id: 'nm-05', note: 'Feedback for each wrong choice.',
    answer: { whys: ['A rectangle shows a process: an action.', 'A parallelogram shows an input or an output.', '', 'A rounded rectangle shows the start or end of the process.'] }, hints: ['A decision needs a route for each answer.'],
  },
];

/** Where “Read the lesson” opens for each older question. */
const places: Record<string, string[]> = {
  'wireframe': ['tl-a01', 'wb1-wire-1', 'qm-wire-define', 'qm-wire-why-plain'],
  'flowchart-symbols': ['tl-a02', 'gep1-1b', 'hw-1b', 'rev-4a', 'rev-4e', 'wb2-dn1', 'wb2-dn3', 'sr-1b', 'nm-05', 'qr-flowchart-parts', 'qm-flow-symbols', 'qm-flow-parts', 'qm-flow-steps', 'qm-flow-gap', 'qm-flow-purpose'],
  'mind-map-types': ['tl-a03', 'hw-1d', 'tl-b09', 'wb2-dn2', 'qr-mindmap-reference', 'qr-mindmap-talk', 'qm-mm-types', 'qm-mm-type-uses', 'qm-mm-tunnel-centre'],
  'visualisation-uses': ['tl-a04', 'wb1-vis-3', 'qm-vis-static', 'qm-vis-software'],
  'choosing-a-tool': ['hw-1a', 'gep1-1a', 'sr-1a', 'qr-design-tools', 'qm-tools-name', 'qm-tools-choose', 'qm-tools-parts', 'qm-tools-order', 'qm-tools-true', 'qm-tools-wrong-choice'],
  'mind-map-parts': ['gep1-1c', 'mm-classify', 'mm-attach', 'mm-build', 'mm-repair', 'hw-1c', 'wb1-mind-4', 'wb2-1', 'os-12b', 'sr-10', 'qr-mindmap-parts', 'qm-mm-label', 'qm-mm-central', 'qm-mm-main', 'qm-mm-sub', 'qm-mm-gaps', 'qm-mm-place', 'qm-mm-wrong', 'qm-mm-improve'],
  'wireframe-parts': ['gep1-1d', 'pr-wire', 'rev-2a', 'rev-2b', 'qm-wire-label', 'qm-wire-symbols', 'qm-wire-in-out'],
  'flowchart-evaluation': ['hw-1e', 'wb1-flow-2', 'wb2-dn5', 'qm-flow-advdis'],
  'mind-map-evaluation': ['hw-1f', 'wb1-mind-2', 'nm-12a', 'qm-mm-advdis'],
  'flowchart-decisions': ['pr-flow', 'rev-4b', 'rev-4c', 'rev-4d', 'wb1-flow-4', 'wb2-2', 'pp-14b', 'bl-11a', 'nm-12b', 'qm-flow-follow', 'qm-flow-order', 'qm-flow-error', 'qm-flow-missing'],
  'visualisation-parts': ['rev-3a', 'wb1-vis-4', 'qr-visualisation-parts', 'qm-vis-label', 'qm-vis-parts-why', 'qm-vis-audience', 'qm-vis-hierarchy'],
  'visualisation-evaluation': ['rev-3b', 'wb1-vis-2', 'qm-vis-advdis'],
  'mind-map': ['wb1-mind-1', 'qm-mm-define'],
  'mind-map-uses': ['wb1-mind-3', 'wb2-dn4', 'os-12a', 'qm-mm-software', 'qm-mm-suit'],
  'flowchart': ['wb1-flow-1', 'qm-flow-define'],
  'flowchart-uses': ['wb1-flow-3', 'pp-14a', 'qm-flow-software', 'qm-flow-suit'],
  'visualisation': ['wb1-vis-1', 'qm-vis-define'],
  'wireframe-evaluation': ['wb1-wire-2', 'qm-wire-advdis'],
  'wireframe-uses': ['wb1-wire-3', 'fm-13a', 'gc-10a', 'qm-wire-suit', 'qm-wire-software'],
  'wireframe-worked': ['wb1-wire-4', 'fm-13b', 'se-12c', 'gc-10b', 'qm-wire-missing', 'qm-wire-flaws', 'qm-wire-fix', 'qm-wire-read', 'qm-wire-access'],
  'visualisation-annotations': ['qm-vis-notes', 'qm-vis-missing', 'qm-vis-vague', 'qm-vis-better-note', 'qm-vis-no-notes'],
  'wireframe-visualisation': ['qm-tools-vis-wire'],
};
export const reading: Unit['reading'] = Object.fromEntries(Object.entries(places).flatMap(([section, ids]) => ids.map((id): [string, [string, string]] => [id, ['1.1', section]])));
