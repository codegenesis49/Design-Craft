// DesignCraft challenges and templates. Kept in the database, so a teacher's
// link, a lesson and DesignCraft all open the same one.
import type { DesignActivity } from '../../../src/data/designActivities';
import type { ArtifactData } from '../../../src/types';

const COLOURS = ['#3d5ae0', '#0e8a7b', '#b45309', '#be185d'];
/** The four main nodes around the centre, as in the lesson. */
const map = (centre: string, branches: [string, string[]][]): ArtifactData => {
  const art: ArtifactData = { nodes: [{ id: 'central', type: 'mind', position: { x: 0, y: 0 }, data: { label: centre, kind: 'central', color: COLOURS[0], icon: null } }], edges: [] };
  branches.forEach(([name, subs], i) => {
    const side = i % 2 ? 1 : -1, up = i < 2 ? -1 : 1, id = 'm' + i, color = COLOURS[i % 4];
    art.nodes.push({ id, type: 'mind', position: { x: side * 260 + 20, y: up * 110 }, data: { label: name, kind: 'main', color, icon: null, parentId: 'central' } });
    art.edges.push({ id: 'e-' + id, source: 'central', target: id });
    subs.forEach((t, k) => {
      art.nodes.push({ id: id + k, type: 'mind', position: { x: side * (k ? 300 : 460) + 20, y: up * (k ? 220 : 170) }, data: { label: t, kind: 'sub', color, icon: null, parentId: id } });
      art.edges.push({ id: 'e-' + id + k, source: id, target: id + k });
    });
  });
  return art;
};
type Fc = [id: string, symbol: 'start' | 'end' | 'process' | 'decision' | 'io', label: string, x: number, y: number];
const flow = (steps: Fc[], links: [from: string, to: string, label?: string, side?: 'r'][]): ArtifactData => ({
  nodes: steps.map(([id, symbol, label, x, y]) => ({ id, type: 'fc', position: { x, y }, data: { symbol, label } })),
  edges: links.map(([a, b, label, side]) => ({ id: `${a}-${b}`, source: a, target: b, sourceHandle: side ? 'r' : 'b', targetHandle: side ? 'l' : 't', ...(label ? { label } : {}) })),
});
type Box = [kind: string, label: string, x: number, y: number, w: number, h: number];
const page = (boxes: Box[]): ArtifactData => ({
  nodes: boxes.map(([kind, label, x, y, w, h], i) => ({ id: 'b' + i, type: 'layout', position: { x, y }, data: { kind, label, ...(kind === 'colour' ? { colour: '#dbe4ff' } : {}) }, width: w, height: h })), edges: [],
});

const at = (section: string) => ({ unit: 'j836-r050', spec: '1.1', section });
const list: Omit<DesignActivity, 'status' | 'version'>[] = [
  // ------------------------------------------------------------ challenges
  { id: 'dc-mm-finish', kind: 'challenge', tool: 'mindmap', map_type: 'library', level: 1, minutes: 10, title: 'Finish the sports day mind map', lesson: at('mind-map-parts'),
    brief: 'A school wants a website for sports day. The mind map has been started, but it is not finished. One sub-node is also joined to the wrong main node.',
    tasks: ['Move “Long jump” so that it is joined to the correct main node.', 'Add two sub-nodes to “Location”.', 'Add one more main node with at least one sub-node.'],
    needs: [{ kind: 'main', min: 5, label: 'Five main nodes' }, { kind: 'sub', min: 7, label: 'Seven sub-nodes' }],
    start: map('Sports day website', [['Events', ['100-metre race']], ['Location', []], ['Competitors', ['Year groups', 'Houses']], ['Results', ['Winners', 'Long jump']]]) },
  { id: 'dc-mm-new', kind: 'challenge', tool: 'mindmap', map_type: 'library', level: 2, minutes: 15, title: 'Plan an app for an animal charity', lesson: at('mind-map-types'),
    brief: 'An animal charity wants a mobile app. People should be able to look at animals that need a home, find opening hours, donate and become volunteers. Create a library mind map to plan the content.',
    tasks: ['Put the name of the project in the centre.', 'Add at least four main nodes.', 'Add at least two sub-nodes to each main node.', 'Use keywords, and one colour for each group.'],
    needs: [{ kind: 'main', min: 4, label: 'Four main nodes' }, { kind: 'sub', min: 8, label: 'Eight sub-nodes' }], start: null },
  { id: 'dc-flow-finish', kind: 'challenge', tool: 'flowchart', level: 1, minutes: 10, title: 'Finish the coding club flowchart', lesson: at('flowchart-decisions'),
    brief: 'Pupils in Years 9, 10 and 11 can join a coding club on the school website. The club has 20 places. The flowchart checks the year group, but it does not check for a space yet.',
    tasks: ['Label the two routes that leave the decision.', 'Add a second decision that asks if there is a space.', 'Add the step that puts the name on the club list.', 'Make sure that every route reaches an End symbol.'],
    needs: [{ kind: 'decision', min: 2, label: 'Two decisions' }, { kind: 'process', min: 1, label: 'A process for adding the name' }, { kind: 'io', min: 3, label: 'Three inputs or outputs' }],
    start: flow([['s', 'start', 'Start', 40, 0], ['i', 'io', 'Enter year group', 15, 100], ['d', 'decision', 'Is it Year 9, 10 or 11?', 10, 210], ['n', 'io', 'Show “Not for your year”', 320, 235], ['z', 'end', 'End', 345, 380]],
      [['s', 'i'], ['i', 'd'], ['d', 'n', undefined, 'r'], ['n', 'z']]) },
  { id: 'dc-flow-new', kind: 'challenge', tool: 'flowchart', level: 2, minutes: 15, title: 'Plan a library self-service kiosk', lesson: at('flowchart-symbols'),
    brief: 'A customer scans their library card. If the card is not valid, an error message is shown. If it is valid, they scan a book. The kiosk checks that they have fewer than six books, then lends the book.',
    tasks: ['Begin with Start and finish with End.', 'Use an input for scanning the card.', 'Use a decision for each check. Label every route.', 'Show a message on each route where the customer cannot borrow a book.'],
    needs: [{ kind: 'decision', min: 2, label: 'Two decisions' }, { kind: 'io', min: 3, label: 'Three inputs or outputs' }, { kind: 'process', min: 1, label: 'A process for lending the book' }], start: null },
  { id: 'dc-vis-notes', kind: 'challenge', tool: 'visualisation', level: 1, minutes: 10, title: 'Annotate an open evening poster', lesson: at('visualisation-annotations'),
    brief: 'A designer has planned a poster for a school open evening, but there are no annotations. Another person will make the finished poster from this plan.',
    tasks: ['Add an annotation for the heading. Give the font, size and colour.', 'Add an annotation that explains the choice of image.', 'Add an annotation for the background colour, with a reason.', 'The time of the event is missing. Add it.'],
    needs: [{ kind: 'annotation', min: 3, label: 'Three annotations' }, { kind: 'text', min: 3, label: 'Text for the date, time and place' }],
    start: page([['heading', 'OPEN EVENING', 60, 0, 420, 70], ['image', 'Pupils doing a science experiment', 60, 90, 420, 230], ['text', 'Thursday 15 October', 60, 340, 200, 60], ['text', 'Main hall, Hillside School', 280, 340, 200, 60], ['colour', 'Background colour', 60, 420, 200, 60]]) },
  { id: 'dc-vis-new', kind: 'challenge', tool: 'visualisation', level: 2, minutes: 20, title: 'Design a museum poster', lesson: at('visualisation-parts'),
    brief: 'A museum is opening a new dinosaur gallery. It wants an A3 poster that will attract families with young children. Create a visualisation diagram for the poster.',
    tasks: ['Show the heading, the image and the details of the event.', 'Choose colours that suit families with young children.', 'Annotate at least four choices. Include a font, a size and a reason.'],
    needs: [{ kind: 'heading', min: 1, label: 'A heading' }, { kind: 'image', min: 1, label: 'An image' }, { kind: 'text', min: 1, label: 'Text with the details' }, { kind: 'colour', min: 1, label: 'A colour' }, { kind: 'annotation', min: 4, label: 'Four annotations' }], start: null },
  { id: 'dc-wire-finish', kind: 'challenge', tool: 'wireframe', level: 1, minutes: 10, title: 'Finish the clubs page wireframe', lesson: at('wireframe-worked'),
    brief: 'Pupils will use this page to find an after-school club and book a place. The wireframe has been started. Two important components are missing.',
    tasks: ['Add a component that lets pupils find a club by typing its name.', 'Add a button that lets pupils book a club. Give it a clear label.', 'Add an annotation that explains what the button does.'],
    needs: [{ kind: 'search', min: 1, label: 'A search bar' }, { kind: 'button', min: 1, label: 'A button' }, { kind: 'annotation', min: 1, label: 'An annotation' }],
    start: page([['image', 'School logo', 0, 0, 90, 60], ['breadcrumb', 'Home, Clubs, Book, Contact', 0, 80, 520, 36], ['image', 'Pupils playing chess', 0, 136, 300, 180], ['heading', 'Try a new club', 320, 136, 200, 40], ['text', 'About the clubs', 320, 190, 200, 120]]) },
  { id: 'dc-wire-new', kind: 'challenge', tool: 'wireframe', level: 2, minutes: 15, title: 'Plan a cinema app screen', lesson: at('wireframe-parts'),
    brief: 'A cinema is making a mobile app. On this screen a customer chooses a film, a time and the number of tickets, then buys them. Create a wireframe for the screen.',
    tasks: ['Include a menu and a way to search for a film.', 'Leave space for the film’s picture and its description.', 'Let the customer choose a time and the number of tickets.', 'Make the most important button easy to find.', 'Annotate at least two components.'],
    needs: [{ kind: 'nav|breadcrumb', min: 1, label: 'A menu' }, { kind: 'search', min: 1, label: 'A search bar' }, { kind: 'image', min: 1, label: 'An image placeholder' }, { kind: 'input|dropdown|radio', min: 2, label: 'Two places to make a choice' }, { kind: 'button', min: 1, label: 'A button' }, { kind: 'annotation', min: 2, label: 'Two annotations' }], start: null },
  // ------------------------------------------------------------- templates
  { id: 'dc-t-library', kind: 'template', tool: 'mindmap', map_type: 'library', level: 1, minutes: 10, title: 'Library mind map', lesson: at('mind-map-types'), brief: 'Organise information into groups.', tasks: [], needs: [],
    start: map('Your topic', [['Group 1', ['Detail', 'Detail']], ['Group 2', ['Detail', 'Detail']], ['Group 3', ['Detail', 'Detail']], ['Group 4', ['Detail', 'Detail']]]) },
  { id: 'dc-t-tunnel', kind: 'template', tool: 'mindmap', map_type: 'tunnel', level: 1, minutes: 10, title: 'Tunnel timeline mind map', lesson: at('mind-map-types'), brief: 'Explore the paths towards solving a problem.', tasks: [], needs: [],
    start: map('The problem or outcome', [['Path 1', ['First action', 'Next action']], ['Path 2', ['First action', 'Next action']], ['Path 3', ['First action', 'Next action']]]) },
  { id: 'dc-t-decision', kind: 'template', tool: 'flowchart', level: 1, minutes: 10, title: 'Flowchart with one decision', lesson: at('flowchart-decisions'), brief: 'An input, a check and two routes.', tasks: [], needs: [],
    start: flow([['s', 'start', 'Start', 40, 0], ['i', 'io', 'Enter …', 15, 100], ['d', 'decision', 'Is it …?', 10, 210], ['p', 'process', 'Do …', 15, 370], ['n', 'io', 'Show “…”', 320, 235], ['z', 'end', 'End', 40, 480]],
      [['s', 'i'], ['i', 'd'], ['d', 'p', 'Yes'], ['d', 'n', 'No', 'r'], ['p', 'z'], ['n', 'z']]) },
  { id: 'dc-t-poster', kind: 'template', tool: 'visualisation', level: 1, minutes: 10, title: 'Poster', lesson: at('visualisation-parts'), brief: 'A heading, an image, details and notes.', tasks: [], needs: [],
    start: page([['heading', 'Heading', 0, 0, 420, 70], ['image', 'Main image', 0, 90, 420, 230], ['text', 'Date and time', 0, 340, 200, 60], ['text', 'Place', 220, 340, 200, 60], ['annotation', 'Heading: font, size, colour', 460, 10, 220, 60], ['annotation', 'Image: what it shows and why', 460, 170, 220, 60]]) },
  { id: 'dc-t-home', kind: 'template', tool: 'wireframe', level: 1, minutes: 10, title: 'Website home page', lesson: at('wireframe-parts'), brief: 'A logo, a menu, a main image and a button.', tasks: [], needs: [],
    start: page([['image', 'Logo', 0, 0, 90, 60], ['search', 'Search', 280, 10, 240, 40], ['breadcrumb', 'Home, About, Contact', 0, 80, 520, 36], ['image', 'Main image', 0, 136, 520, 180], ['text', 'Introduction', 0, 336, 340, 90], ['button', 'Find out more', 370, 356, 150, 48]]) },
  { id: 'dc-t-form', kind: 'template', tool: 'wireframe', level: 1, minutes: 10, title: 'Booking form', lesson: at('wireframe-parts'), brief: 'Labelled boxes to fill in, and a button.', tasks: [], needs: [],
    start: page([['heading', 'Book a place', 0, 0, 320, 44], ['input', 'Name', 0, 80, 320, 40], ['input', 'Email address', 0, 150, 320, 40], ['dropdown', 'Choose a date', 0, 220, 320, 40], ['button', 'Book', 0, 290, 320, 48]]) },
];
export const practicals: DesignActivity[] = list.map((x) => ({ ...x, status: 'draft', version: 1 }));
