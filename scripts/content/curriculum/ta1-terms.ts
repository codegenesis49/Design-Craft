// Definitions for TA1. The first group replaces the short drafts from the
// Quick Marks release; the second moves DesignCraft's word bank here.
import type { Card, Term } from './kit';

const s = ['1.1'];
export const terms: Term[] = [
  { id: 'mind-map', term: 'Mind map', aliases: ['mind maps', 'spider diagram'], specs: s, definition: 'A visual diagram that organises and connects ideas around a central idea.', example: 'Planning the topics for a sports day website.' },
  { id: 'central-idea', term: 'Central idea', aliases: ['central node', 'central theme', 'central focus'], specs: s, definition: 'The main topic of a mind map. It is placed in the centre and every branch starts from it.', example: '“Sports day website”' },
  { id: 'main-node', term: 'Main node', aliases: ['main nodes', 'node'], specs: s, definition: 'A key idea that is joined directly to the central idea of a mind map.', example: '“Events” on a mind map for a sports day website.' },
  { id: 'sub-node', term: 'Sub-node', aliases: ['sub-nodes', 'sub node', 'subnode', 'subnodes'], specs: s, definition: 'A smaller idea that adds detail to the main node it is joined to.', example: '“Long jump” under “Events”.' },
  { id: 'branch', term: 'Branch', aliases: ['branches', 'connecting line', 'connecting lines', 'linking line'], specs: s, definition: 'A line on a mind map that shows which ideas are connected.', example: 'The line from “Events” to “Long jump”.' },
  { id: 'keyword', term: 'Keyword', aliases: ['keywords'], specs: s, definition: 'One important word, or a very short phrase, that stands for a whole idea.', example: '“Results” in place of “A page that shows who won each event”.' },
  { id: 'library-map', term: 'Library mind map', aliases: ['reference mind map'], specs: s, definition: 'A mind map that sorts information into groups so that facts are easy to find.', example: 'Research about healthy eating, sorted into food groups, vitamins and recipes.' },
  { id: 'presentation-map', term: 'Presentation mind map', specs: s, definition: 'A mind map that shares key ideas with an audience in a clear order.', example: 'Showing head teachers why a new website is needed.' },
  { id: 'tunnel-map', term: 'Tunnel timeline mind map', aliases: ['tunnel timeline'], specs: s, definition: 'A mind map that explores the paths towards solving a problem or reaching an outcome. The problem or outcome is in the centre.', example: 'Working out how to launch a school app by 1 July.' },
  { id: 'flowchart', term: 'Flowchart', aliases: ['flow chart', 'flowcharts', 'flow charts'], specs: s, definition: 'A diagram that uses standard symbols and arrows to show the steps and decisions in a process, in order.', example: 'The steps for joining an after-school club.' },
  { id: 'start-end', term: 'Start/End', aliases: ['terminator', 'terminators'], specs: s, definition: 'A rounded box on a flowchart that shows where the process begins or stops.', example: '“Start”' },
  { id: 'input-output', term: 'Input/Output', aliases: ['input/output symbol'], specs: s, definition: 'A parallelogram on a flowchart that shows data going into the system or coming out of it.', example: '“Enter year group” is an input. “Show ‘Club is full’” is an output.' },
  { id: 'process-symbol', term: 'Process', specs: s, definition: 'A rectangle on a flowchart that shows an action that is carried out.', example: '“Add name to the club list”' },
  { id: 'decision-symbol', term: 'Decision', specs: s, definition: 'A diamond on a flowchart that asks a question. Each route out of it has a label, such as Yes or No.', example: '“Is there a space?”' },
  { id: 'flow-line', term: 'Flow line', aliases: ['flow lines'], specs: s, definition: 'An arrow on a flowchart that shows which step comes next.', example: 'The arrow from “Start” to the first input.' },
  { id: 'sequence', term: 'Sequence', specs: s, definition: 'The order in which steps or instructions happen.', example: 'Enter details, check details, then show the result.' },
  { id: 'visualisation', term: 'Visualisation diagram', aliases: ['visualisation diagrams', 'visualisation'], specs: s, definition: 'A drawing that shows how a finished product will look, including its layout, colours, fonts and images, with notes that explain the design.', example: 'A sketch of an open evening poster with notes about its fonts and colours.' },
  { id: 'annotation', term: 'Annotation', aliases: ['annotations'], specs: s, definition: 'A note on a design that explains a choice, such as a font, size, colour or position.', example: '“Heading: Verdana bold, 48 pt, white, centred.”' },
  { id: 'static', term: 'Static', specs: s, definition: 'Does not move or change when somebody uses it.', example: 'A printed poster.' },
  { id: 'typography', term: 'Typography', specs: s, definition: 'The choice of fonts and how the text is arranged.', example: 'A large bold heading with plain text below it.' },
  { id: 'font', term: 'Font', aliases: ['fonts', 'typeface', 'typefaces'], specs: s, definition: 'The style of the letters used for text.', example: 'Verdana bold.' },
  { id: 'target-audience', term: 'Target audience', specs: s, definition: 'The people that a product is made for.', example: 'Year 7 pupils using a leaflet about their new school.' },
  { id: 'wireframe', term: 'Wireframe', aliases: ['wireframes'], specs: s, definition: 'A visual diagram that shows the structure and layout of a website or application, including the size and position of elements such as buttons, images, text boxes and navigation menus.', example: 'A plan of a page for booking after-school clubs.' },
  { id: 'placeholder', term: 'Placeholder', aliases: ['placeholders', 'image placeholder', 'text placeholder', 'video placeholder'], specs: s, definition: 'A simple shape that marks where content will go later.', example: 'A box with a cross in it, where an image will go.' },
  { id: 'navigation-bar', term: 'Navigation menu', aliases: ['navigation bar', 'navigation menus'], specs: s, definition: 'A set of links that lets users move between the main pages of a website or app.', example: 'Home, Clubs, Book, Contact.' },
  { id: 'interactivity', term: 'Interactivity', aliases: ['interactive'], specs: s, definition: 'Features that respond to what a user does.', example: 'A button that opens another page.' },
  { id: 'low-fidelity', term: 'Low-fidelity wireframe', aliases: ['low fidelity', 'low-fidelity'], specs: s, definition: 'A simple first version of a wireframe, made of labelled boxes and placeholders, usually in grey.', example: 'A quick pencil sketch of a home page.' },
  { id: 'high-fidelity', term: 'High-fidelity wireframe', aliases: ['high fidelity', 'high-fidelity'], specs: s, definition: 'A detailed wireframe with real text, colours or images. Some let you try the buttons and menus.', example: 'A clickable plan of an app that a user can test.' },
  { id: 'layout', term: 'Layout', aliases: ['layouts'], specs: s, definition: 'How the parts of a page or screen are arranged.', example: 'A heading at the top with an image below it.' },
];

const say = (id: string) => terms.find((t) => t.id === id)!.definition;
const card = (sub: string, id: string, kind: string, front: string, back: string, more: Partial<Card> = {}): Card => ({ id, topic: 'r050-ta1', subtopic: 'ta1-' + sub, spec: '1.1', kind, front, back, ...more });
/** Both directions of one definition. */
const pair = (sub: string, id: string, term: string, name: string, answers: string[]): Card[] => [
  card(sub, id, 'definition', `What is meant by “${name}”?`, say(term), { term, side: 'back' }),
  card(sub, id + '-r', 'reverse', say(term), name, { term, side: 'front', answers }),
];
export const cards: Card[] = [
  ...pair('mind', 'fc-mindmap', 'mind-map', 'mind map', ['mind map', 'mindmap', 'spider diagram']),
  ...pair('mind', 'fc-central', 'central-idea', 'central idea', ['central idea', 'central node', 'central topic']),
  ...pair('mind', 'fc-main-node', 'main-node', 'main node', ['main node', 'main branch', 'main idea']),
  ...pair('mind', 'fc-subnode', 'sub-node', 'sub-node', ['sub-node', 'sub node', 'subnode', 'sub-branch']),
  ...pair('flow', 'fc-flowchart', 'flowchart', 'flowchart', ['flowchart', 'flow chart']),
  ...pair('vis', 'fc-vis', 'visualisation', 'visualisation diagram', ['visualisation diagram', 'visualisation', 'visualization diagram']),
  ...pair('wire', 'fc-wireframe', 'wireframe', 'wireframe', ['wireframe', 'wire frame']),
  card('mind', 'fc-mm-tunnel', 'scenario', 'A school wants shorter lunch queues. The team puts “Shorter lunch queues” in the centre of a mind map and draws different paths towards it. Which type of mind map is this?', 'A tunnel timeline mind map. The problem or outcome is in the centre, and the branches are paths towards it.', { answers: ['tunnel timeline', 'tunnel timeline mind map'] }),
  // New cards, added as drafts.
  card('mind', 'fc-branch', 'definition', 'What does a branch on a mind map show?', say('branch'), { term: 'branch', side: 'back' }),
  card('mind', 'fc-map-library', 'definition', 'What is a library mind map for?', say('library-map'), { term: 'library-map', side: 'back' }),
  card('mind', 'fc-map-presentation', 'definition', 'What is a presentation mind map for?', say('presentation-map'), { term: 'presentation-map', side: 'back' }),
  card('mind', 'fc-map-tunnel', 'definition', 'What is a tunnel timeline mind map for?', say('tunnel-map'), { term: 'tunnel-map', side: 'back' }),
  card('vis', 'fc-annotation', 'definition', 'What is an annotation on a design?', say('annotation'), { term: 'annotation', side: 'back' }),
  card('vis', 'fc-annotation-fix', 'scenario', 'An annotation on a poster says “big heading”. Write a better one.', 'For example, “Heading: Verdana bold, 60 pt, white, centred at the top.” It gives the font, size, colour and position, so nobody has to guess.'),
  card('vis', 'fc-ad-vis', 'advdis', 'Give one advantage and one disadvantage of a visualisation diagram.', 'Advantage: a client can see how the product will look and ask for changes before it is made. Disadvantage: it does not show movement, steps or what happens when a user presses something.'),
  card('wire', 'fc-placeholder', 'definition', 'What is a placeholder on a wireframe?', say('placeholder'), { term: 'placeholder', side: 'back' }),
  card('wire', 'fc-next-tool', 'scenario', 'A designer has planned where everything goes on a web page. Now the client wants to see its colours, fonts and images. Which design tool is needed next?', 'A visualisation diagram. A wireframe plans the layout. A visualisation diagram shows how the finished page will look.', { answers: ['visualisation diagram', 'visualisation'] }),
];
