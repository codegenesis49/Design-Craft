// TA1 Design tools: four lessons on one specification point (1.1). OCR gives
// the four tools no numbers of their own, so each is a `group` of sections.
// It holds everything that was in DesignCraft's Read and Learn steps.
import type { Section } from '../../../src/lessons/TopicBody';
import { activity, check, compare, define, diagram, exam, grid, h, make, myth, p, remember, section, story, worked, type Page } from './kit';

const lesson = (group: string, list: Section[]) => list.map((s) => ({ ...s, group }));
const design = (challenge: string, title: string, text: string) => make('#/designcraft/new?challenge=' + challenge, title, text);

const mindMaps = lesson('Mind maps', [
  section('mind-map', 'What is a mind map?', [
    story('A school wants a new website for sports day. Pupils, teachers and parents all have ideas for it. The ideas arrive in no particular order.\n\nHow could the team collect them all and see which ones belong together?'),
    define('mind-map'),
    p('You may also hear a mind map called a spider diagram.\n\nThe team writes “Sports day website” in the middle of a page. Each time somebody has an idea, it is added and joined to the idea it belongs with. Nobody has to put the ideas in order first.'),
    diagram('ta1-mm-sports', [['A', 'Central idea'], ['B', 'Main node'], ['C', 'Sub-node'], ['D', 'Branch']]),
  ]),
  section('mind-map-parts', 'Components of a mind map', [
    grid(['Component', 'What it is', 'On the sports day map'],
      ['Central idea', 'term:central-idea', 'Sports day website'], ['Main node', 'term:main-node', 'Events, Location'], ['Sub-node', 'term:sub-node', '100-metre race, Long jump'], ['Branch', 'term:branch', 'The line from Events to Long jump']),
    p('Three more things make a mind map easier to read.\n\n- Keywords: write one or two words, not a sentence.\n- Colours: give each main node and its sub-nodes the same colour, so each group stands out.\n- Images: a small picture, such as a trophy beside “Results”, helps people to remember the idea.'),
    worked('Worked example: where does each idea go?', 'The team has four new ideas: Events, 100-metre race, Location, School sports field.\n\nStep 1. Find the big ideas. “Events” and “Location” are groups that could hold other ideas. They are main nodes, so join them to “Sports day website”.\n\nStep 2. Find the details. The 100-metre race is one of the events, so it is a sub-node of “Events”. The school sports field is a place, so it is a sub-node of “Location”.\n\nStep 3. Check each branch by saying it aloud: “The 100-metre race is a type of event.” If the sentence makes sense, the sub-node is in the right place.'),
    activity('ta1-mm-label', 'Name the parts of the sports day mind map'),
    activity('ta1-mm-sort', 'Central idea, main node or sub-node?'),
    activity('ta1-mm-attach', 'Match each sub-node to its main node'),
    myth('A sub-node can be joined to any main node.', 'A sub-node must add detail to the main node it is joined to. On this map, “Long jump” joined to “Results” is wrong. The long jump is an event. The winner of the long jump would be a result.'),
    check('ta1-mm-wrong', 'Find the sub-node in the wrong place'),
    activity('ta1-mm-finish', 'Complete the unfinished mind map'),
  ]),
  section('mind-map-types', 'Types of mind map', [
    p('OCR names three types. Choose the type by asking what the mind map is for.'),
    h('Library'), define('library-map'), diagram('mm-library'),
    p('It has many groups, each with its own list. Use it to sort research or to organise what a client has asked for. A library mind map is also called a reference mind map, because people go back to it to look things up.'),
    h('Presentation'), define('presentation-map'), diagram('mm-presentation'),
    p('It has a few large points, in the order they will be spoken about. Use it to support a talk or to explain an idea to people who have not seen it before.'),
    h('Tunnel timeline'), define('tunnel-map'), diagram('mm-tunnel'),
    p('The branches lead in towards the outcome. Use it to break down a problem, to compare different ways to solve it, or to plan the actions that are needed.'),
    myth('A tunnel timeline is a list of dates in order.', 'It can include dates, but it does not have to. Its purpose is to show the paths towards solving a problem or reaching an outcome.'),
    activity('ta1-mm-types', 'Match each mind map to its type'),
    check('ta1-mm-choose', 'Choose the right type of mind map'),
  ]),
  section('mind-map-uses', 'When to use a mind map', [
    p('Use a mind map at the start of a project, before any detailed design work.\n\n- Collect everybody’s ideas.\n- Organise what the client has asked for.\n- Break a big topic into smaller parts.\n- Show how ideas are connected.'),
    p('Do not use one to plan the position of buttons on a screen. That needs a wireframe. Do not use one to show a process with decisions. That needs a flowchart.'),
    h('Software you could use'),
    grid(['Software', 'Why it is suitable'],
      ['Mind-mapping software', 'Nodes and branches are ready to use. Moving a main node moves its sub-nodes too.'], ['Presentation software', 'It has shapes and lines, and the finished map can be shown to an audience.'], ['Desktop publishing (DTP) or word-processing software', 'Shapes, text boxes and images can be placed on the page.'], ['Diagramming software', 'Lines stay joined to a shape when you move it.'], ['Online whiteboard', 'Several people can add ideas at the same time.']),
  ]),
  section('mind-map-evaluation', 'Advantages and disadvantages of mind maps', [
    compare(['Advantage', 'What it means', 'Why it helps the sports day team'],
      ['Ideas can be added at any time', 'A new branch can be drawn wherever it fits.', 'A parent’s late idea about parking can go straight under “Location”.'], ['It shows how ideas are connected', 'Lines join each detail to its group.', 'The team can see that “Winners” and “House points” belong on the same page.'], ['It is quick to read', 'It uses keywords, colours and images.', 'A busy head teacher can understand the plan in a minute.']),
    compare(['Disadvantage', 'What it means', 'How it could affect the team'],
      ['It can become crowded', 'Too many nodes make it hard to follow.', 'An important page could be missed.'], ['Other people may not understand it', 'Keywords make sense to the person who wrote them.', 'A web developer may not know what “Houses” means at this school.'], ['It does not show order, layout or appearance', 'It only organises ideas.', 'The team will still need a wireframe and a visualisation diagram.']),
    check('ta1-mm-advantage', 'Explain an advantage of a mind map'),
  ]),
  section('mind-map-practice', 'Practise', [
    remember('The central idea is in the middle.', 'Main nodes join to the central idea. Sub-nodes add detail to a main node.', 'Library organises, presentation shares, tunnel timeline solves.', 'A mind map plans ideas, not steps, layout or appearance.'),
    design('dc-mm-finish', 'Finish a mind map', 'Opens the unfinished sports day map in DesignCraft.'),
    design('dc-mm-new', 'Create a mind map', 'Start from a blank canvas with a new brief.'),
    exam('ta1-mm-exam', 'Exam-style question: a charity app'),
  ], { nav: false }),
]);

const flowcharts = lesson('Flowcharts', [
  section('flowchart', 'What is a flowchart?', [
    story('A school runs a coding club for Years 9, 10 and 11. There are only 20 places. Pupils will join by using a form on the school website.\n\nHow can the developer plan exactly what the website should do when somebody tries to join?'),
    define('flowchart'),
    p('Follow the arrows from Start. When you reach a question, take the route that matches the answer.'),
    diagram('ta1-flow-club'),
    check('ta1-flow-define', 'What does this flowchart show?'),
  ]),
  section('flowchart-symbols', 'Flowchart symbols', [
    p('Everybody uses the same symbols, so anyone who knows them can read your flowchart.'),
    diagram('ta1-flow-key'),
    p('Large flowcharts sometimes use a small circle, called a connector, to join one part to another.'),
    myth('“Show ‘Club is full’” goes in a rectangle because the system does it.', 'Look at what happens to the data. A message on the screen is data coming out of the system, so it is an output. Input/Output is a parallelogram. A rectangle is for an action inside the system, such as adding a name to a list.'),
    activity('ta1-flow-symbols', 'Choose the symbol for each step'),
  ]),
  section('flowchart-decisions', 'Sequence and decisions', [
    define('sequence'),
    p('Without a decision, a flowchart is one straight sequence. A decision splits it into two routes. Each route must have a label, usually Yes or No. Without labels, nobody can tell which way to go.\n\nA route can also go back to an earlier step. For example, a wrong password can lead back to “Enter password”. This is called a loop.'),
    worked('Worked example: can this pupil join the club?', 'Ella is in Year 8.\n\nStep 1. Start at the top. The input is “Enter year group”. Ella enters 8.\n\nStep 2. The first decision asks “Is it Year 9, 10 or 11?” The answer is No, so follow the No route.\n\nStep 3. The output is “Show ‘Not for your year’”. The arrow then goes to End.\n\nElla never reaches the second decision. The system does not check for a space, because she cannot join.'),
    check('ta1-flow-trace', 'Follow the flowchart for a Year 10 pupil'),
    activity('ta1-flow-order', 'Put the steps in order'),
    activity('ta1-flow-finish', 'Complete the unfinished flowchart'),
  ]),
  section('flowchart-uses', 'When to use a flowchart', [
    p('Use a flowchart when the order of the steps matters.\n\n- Plan how a process works, step by step.\n- Show decisions and the different routes.\n- Plan what happens when something goes wrong, such as a wrong password.\n- Plan an algorithm before writing the code.'),
    p('Do not use one to show what a screen looks like. A flowchart shows what happens. A wireframe shows where things go.'),
    h('Software you could use'),
    grid(['Software', 'Why it is suitable'], ['Diagramming software', 'The symbols are ready to use, and arrows stay joined when a symbol is moved.'], ['Word-processing software', 'Flowchart shapes are in the shapes menu.'], ['Presentation or desktop publishing (DTP) software', 'Shapes and arrows can be placed exactly where you want them.']),
  ]),
  section('flowchart-evaluation', 'Advantages and disadvantages of flowcharts', [
    compare(['Advantage', 'What it means', 'Why it helps the developer'],
      ['It shows the order of the steps', 'Arrows lead from one step to the next.', 'The website checks the year group before it checks for a space.'], ['It shows every decision and route', 'Each answer has its own path.', 'Nobody forgets to plan what happens when the club is full.'], ['Mistakes can be found early', 'You can follow each route before anything is built.', 'It is quicker to correct a drawing than a finished website.'], ['No code is needed', 'The symbols are the same for everyone.', 'The club leader can check the plan too.']),
    compare(['Disadvantage', 'What it means', 'How it could affect the developer'],
      ['It can become large and complicated', 'Many decisions make many crossing lines.', 'A plan for all 30 school clubs could be hard to follow.'], ['People must know the symbols', 'The shape is part of the meaning.', 'A parent may not know that a diamond is a question.'], ['It takes time to change on paper', 'Adding one step can mean redrawing the rest.', 'If the club opens to Year 8, a hand-drawn plan may need to start again.'], ['It does not show appearance', 'It shows what happens, not what users see.', 'The form still needs a wireframe.']),
    check('ta1-flow-advantage', 'Explain why a flowchart is suitable'),
  ]),
  section('flowchart-practice', 'Practise', [
    remember('Rounded box: start or end. Parallelogram: input or output. Rectangle: process. Diamond: decision.', 'Every decision has two or more labelled routes.', 'Every route must reach an end.', 'A flowchart shows what happens, not what it looks like.'),
    design('dc-flow-finish', 'Finish a flowchart', 'Opens the unfinished club flowchart in DesignCraft.'),
    design('dc-flow-new', 'Create a flowchart', 'Start from a blank canvas with a new brief.'),
    exam('ta1-flow-exam', 'Exam-style question: a library kiosk'),
  ], { nav: false }),
]);

const visuals = lesson('Visualisation diagrams', [
  section('visualisation', 'What is a visualisation diagram?', [
    story('A school is holding an open evening. It has asked a designer to make a poster. The head teacher wants to see how the poster will look before 500 copies are printed.\n\nWhat could the designer show the head teacher?'),
    define('visualisation'),
    diagram('vis-open-evening'),
    p('The drawing shows the planned poster. The notes tell the person who makes it exactly what to do. This is a plan, not the finished poster.'),
  ]),
  section('visualisation-parts', 'Components of a visualisation diagram', [
    grid(['Component', 'What to show', 'Question to ask'],
      ['Layout', 'Where each part goes and how much space it has', 'What should people see first?'], ['Images and graphics', 'What each picture shows, its size and its position', 'Does it suit the message?'], ['Colours', 'The background, the text and the main shapes', 'Can everyone read the words?'], ['Fonts', 'The font, its size and its style', 'Can it be read from far away?'], ['Text', 'The words, such as the date, time and place', 'Is anything important missing?'], ['Annotations', 'Notes that explain each choice', 'Could somebody else make it from this plan?'], ['Dimensions', 'Measurements, such as “A3 portrait” or “logo 3 cm wide”', 'Will it fit?']),
    activity('ta1-vis-parts', 'Match each part to the question it answers'),
  ]),
  section('visualisation-annotations', 'Annotations and dimensions', [
    define('annotation'),
    p('A good annotation says what, and often why. If two people could read it and make different things, it needs more detail.'),
    compare(['Not enough detail', 'Better annotation', 'What was added'],
      ['Big heading', 'Heading: Arial Black, 54 pt, white, centred', 'The font, size, colour and position'], ['Nice picture', 'Photograph of pupils in a science lesson, 12 cm wide, to show what the school offers', 'What it shows, its size and the reason'], ['Blue', 'Dark blue background, to match the school uniform', 'Which blue, where, and why']),
    p('Before you finish, check that nothing is missing. A poster for an event needs the date, the time, the place and a way to find out more.'),
    diagram('ta1-vis-app'),
    worked('Worked example: explain a design choice', 'Question: The Drink Up app is for people who forget to drink water. Explain why the designer chose an orange button. [2]\n\nStep 1. Say what the choice does: “Orange is very different from the pale blue background, so the button stands out.”\n\nStep 2. Link it to the user: “Users can find it quickly and are more likely to record each glass.”\n\n“Because it looks nice” would not earn a mark. It does not say how the choice helps anyone.'),
    check('ta1-vis-annotate', 'Which annotation is detailed enough?'),
    check('ta1-vis-colour', 'Explain a design choice'),
  ]),
  section('visualisation-uses', 'When to use a visualisation diagram', [
    p('Use it to plan how a static product will look. Static means that it does not move or change. Examples are posters, leaflets, magazine covers, adverts, and single pages of a website or app.'),
    h('An event advert'), diagram('vis-festival'),
    p('The main act is the largest text, so people see it first. The ticket price and date are easy to find.'),
    h('A web page'), diagram('ta1-vis-club'),
    p('The plan shows the colours, the heading, the picture and the look of the button. It does not show what happens when somebody presses the button.'),
    h('Software you could use'),
    grid(['Software', 'Why it is suitable'], ['Desktop publishing (DTP) software', 'Text and images can be placed and sized exactly.'], ['Image-editing or drawing software', 'You can draw, choose colours and add labels.'], ['Presentation software', 'Text, shapes and images are quick to arrange on a slide.']),
    check('tl-a04', 'Choose the design tool for a festival poster'),
  ]),
  section('visualisation-evaluation', 'Advantages and disadvantages of visualisation diagrams', [
    compare(['Advantage', 'What it means', 'Why it helps the designer'],
      ['The client can see the idea', 'No technical knowledge is needed.', 'The head teacher can ask for changes before the posters are printed.'], ['Different designs can be tried', 'Colours, fonts and layout can be changed on the plan.', 'Two versions can be compared without paying for printing.'], ['Annotations guide the maker', 'Sizes, fonts and positions are written down.', 'Another designer could finish the poster.']),
    compare(['Disadvantage', 'What it means', 'How it could affect the designer'],
      ['It may not have enough detail', 'Missing notes leave people guessing.', 'The poster could be printed in the wrong blue.'], ['It does not show movement or interaction', 'It is a single still picture.', 'It cannot show a video, or where a button leads.'], ['A detailed one takes time', 'Drawing and annotating is slow.', 'If the head teacher keeps changing the idea, work is wasted.']),
    activity('ta1-vis-ticks', 'Advantage or disadvantage? Complete the tick table'),
  ]),
  section('visualisation-practice', 'Practise', [
    remember('It shows how a finished product will look.', 'Include layout, images, colours, fonts, text and annotations.', 'A good annotation gives exact details and a reason.', 'It is for static products. It does not show steps or interaction.'),
    design('dc-vis-notes', 'Annotate a poster', 'Opens a poster plan in DesignCraft. Its notes are missing.'),
    design('dc-vis-new', 'Create a visualisation diagram', 'Start from a blank canvas with a new brief.'),
    exam('ta1-vis-exam', 'Exam-style question: a museum leaflet'),
  ], { nav: false }),
]);

const wireframes = lesson('Wireframes', [
  section('wireframe', 'What is a wireframe?', [
    story('A school is designing a website where pupils can book after-school clubs. Before choosing any colours or pictures, the designer wants to agree where everything will go on the page.\n\nHow can the designer show this?'),
    define('wireframe'),
    diagram('ta1-wire-club', [['A', 'Logo'], ['B', 'Search bar'], ['C', 'Navigation menu'], ['D', 'Image placeholder'], ['E', 'Text placeholder'], ['F', 'Video placeholder'], ['G', 'Button']]),
    p('A wireframe is about structure and function: what is on the page, how large it is, and what it is for. Appearance comes later. That is why most wireframes are grey, with no real pictures.'),
    check('tl-a01', 'Choose the design tool for the clubs website'),
  ]),
  section('wireframe-parts', 'Components of a wireframe', [
    grid(['Component', 'How it is drawn', 'What it is for'],
      ['Navigation menu', 'A strip with the names of the main pages', 'Moving around the website'], ['Image placeholder', 'A box with a cross in it', 'Where a picture will go'], ['Video placeholder', 'A box with a play triangle', 'Where a video will go'], ['Text placeholder', 'Grey lines or bars', 'Where text will go'], ['Button', 'A small box with a word in it', 'Something to press, such as “Book a club”'], ['Search bar', 'A long box with a magnifying glass', 'Finding something quickly'], ['Text box', 'An empty box with a label', 'Where the user types, such as their name'], ['Annotations', 'Notes beside the drawing', 'Explaining what a part does, such as “Opens the booking page”']),
    activity('ta1-wire-label', 'Name the parts of the clubs page'),
    h('How much detail?'),
    define('low-fidelity'), define('high-fidelity'),
    p('Start with low fidelity. It is quick to make and easy to change. Move to high fidelity when the layout is agreed and you want users to test it.'),
  ]),
  section('wireframe-worked', 'Planning a page, step by step', [
    worked('Worked example: the clubs booking page', 'Step 1. List what the page must do. Pupils must be able to find a club, read about it and book it.\n\nStep 2. Choose the components. Finding needs a search bar and a navigation menu. Reading needs text and an image. Booking needs a button.\n\nStep 3. Decide what matters most. Booking is the purpose of the page, so the button is large and has space around it.\n\nStep 4. Put things where users expect them. The logo is at the top left and the menu goes across the top.\n\nStep 5. Add annotations for anything a drawing cannot show: “Book a club opens the booking form.”'),
    p('Then check your page as if you had never seen it before. Can users find the menu? Does every box have a label? Can they get back to the page before? Are the buttons large enough, with space around them?'),
    activity('ta1-wire-place', 'Which component does each user need?'),
    check('ta1-wire-missing', 'What is missing from this page?'),
  ]),
  section('wireframe-visualisation', 'Wireframe or visualisation diagram?', [
    p('Here is the same page, planned with each tool.'),
    diagram('ta1-wire-vis'),
    compare(['', 'Wireframe', 'Visualisation diagram'],
      ['Main question', 'Where does everything go, and what is it for?', 'What will it look like?'], ['Pictures', 'A box with a cross', 'A drawing of the real picture'], ['Colour and fonts', 'Left out, or decided later', 'Shown and explained in notes'], ['Best for', 'Websites, apps and other screens', 'Posters, leaflets, adverts and the look of a page'], ['Used', 'First, to agree the structure', 'Next, to agree the appearance']),
    myth('A wireframe is just an unfinished visualisation diagram.', 'They answer different questions. A wireframe leaves out colours and pictures on purpose, so that people talk about the structure and not about the shade of blue.'),
    check('ta1-vis-choose', 'The structure is agreed: what is needed next?'),
    activity('ta1-wire-vis-ticks', 'Wireframe or visualisation diagram? Complete the tick table'),
  ]),
  section('wireframe-uses', 'When to use a wireframe', [
    p('Use a wireframe early, before a website, app or kiosk screen is built.\n\n- Agree the position of menus, buttons and images.\n- Check that nothing is missing.\n- Try different layouts quickly.\n- Let users say whether they can find what they need.'),
    h('Software you could use'),
    grid(['Software', 'Why it is suitable'], ['Wireframing or prototyping software', 'Buttons, menus and text boxes are ready to use, and pages can be linked together.'], ['Presentation software', 'Each slide can be a screen, and buttons can link to other slides.'], ['Desktop publishing (DTP) software', 'Boxes can be placed and lined up exactly.'], ['Word-processing software', 'Shapes and lines are enough for a simple first draft.']),
  ]),
  section('wireframe-evaluation', 'Advantages and disadvantages of wireframes', [
    compare(['Advantage', 'What it means', 'Why it helps the designer'],
      ['The layout is quick to change', 'Moving a box takes seconds.', 'If pupils cannot find the Book button, it can be moved before any code is written.'], ['Missing parts are easy to see', 'There is nothing else to look at.', 'The team notices that there is no way to search.'], ['Users can give feedback early', 'People can point to where they would press.', 'Problems are found before money is spent.']),
    compare(['Disadvantage', 'What it means', 'How it could affect the designer'],
      ['It does not show the final look', 'There are no real colours or pictures.', 'The head teacher may find it hard to imagine the finished website.'], ['It does not work like a website', 'A simple wireframe is only a drawing.', 'It cannot show whether booking a place really works.'], ['Placeholders can be misunderstood', 'A crossed box could be any picture.', 'Without a label, a developer could use the wrong image.'], ['Too much detail wastes time', 'A high-fidelity wireframe takes longer to change.', 'If the structure is wrong, the detailed work is lost.']),
    check('ta1-wire-disadvantage', 'Explain a disadvantage of a wireframe'),
  ]),
  section('choosing-a-tool', 'Choosing the right design tool', [
    p('Ask what you need to show.'),
    compare(['Design tool', 'What it shows', 'Use it to', 'Do not use it to'],
      ['Mind map', 'Ideas and how they are connected', 'Collect and organise ideas', 'Show steps in order'], ['Flowchart', 'Steps and decisions in order', 'Plan how something works', 'Show what a screen looks like'], ['Visualisation diagram', 'The finished look', 'Agree colours, fonts and images', 'Show movement or decisions'], ['Wireframe', 'The structure and layout of a screen', 'Agree where everything goes', 'Show colours and real pictures']),
    activity('ta1-tools-match', 'One project, four design tools'),
  ], { nav: false }),
  section('wireframe-practice', 'Practise', [
    remember('A wireframe shows structure and layout: the size and position of each element.', 'Placeholders stand in for images, video and text.', 'Plan structure first and appearance later.', 'A wireframe does not show the final look and is not a working website.'),
    design('dc-wire-finish', 'Finish a wireframe', 'Opens the unfinished clubs page in DesignCraft.'),
    design('dc-wire-new', 'Create a wireframe', 'Start from a blank canvas with a new brief.'),
    exam('ta1-wire-exam', 'Exam-style question: a cinema app'),
    exam('ta1-tools-exam', 'Exam-style question: choose and justify'),
  ], { nav: false }),
]);

export const pages: Page[] = [{
  spec: '1.1', title: 'Design tools',
  body: { intro: 'Design tools help you to plan a product before you make it. Each one shows something different.', continuous: true, sections: [...mindMaps, ...flowcharts, ...visuals, ...wireframes], vocab: [], words: ['mind-map', 'flowchart', 'visualisation', 'wireframe', 'annotation', 'placeholder', 'layout', 'interactivity', 'target-audience'], links: [{ title: 'DesignCraft', url: '#/designcraft' }] },
  guidance: {
    misconceptions: ['A wireframe is an unfinished visualisation diagram.', 'A mind map shows steps in order.', 'A tunnel timeline must have dates.', 'A message on a screen is a process.', '“Spider diagram” is one of the three types of mind map.'],
    teaching: ['Keep the sports day and clubs scenarios running through the lesson, so pupils compare the tools and not the topics.', 'Use the OCR names: library, tunnel timeline and presentation.', 'Ask pupils to say each branch aloud to check a sub-node.', 'Show the same page as a wireframe and as a visualisation diagram before asking pupils to choose.'],
  },
}];
