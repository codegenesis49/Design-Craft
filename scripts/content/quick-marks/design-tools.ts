// Topic Area 1: mind maps, flowcharts, visualisation diagrams and wireframes,
// then questions that compare all four.
import type { Item } from '../../../src/examprep/types';
import { gallery, label, link, one, sort, table, ticks, type Where } from './kit';

const at = (sub: string, element: string) => (section: string): Where => ['ta1-' + sub, '1.1', element, section];
const mind = at('mind', 'Mind maps');
const flow = at('flow', 'Flow charts');
const vis = at('vis', 'Visualisation diagrams');
const wire = at('wire', 'Wireframes');

export const mindMaps: Item[] = [
  gallery('mm-types', mind('Types of mind map'), 'Match each mind map to its correct type.', [
    ['mm-library', 'Library', 'It sorts a lot of information into groups, so facts are easy to find.'],
    ['mm-presentation', 'Presentation', 'It has a few key points in a numbered order, so an audience can follow the talk.'],
    ['mm-tunnel', 'Tunnel timeline', 'The outcome is in the middle, and dated steps show how to get there.'],
  ], { level: 2, hint: 'Ask what each one is for: finding facts, giving a talk, or reaching a goal by a date?', mistake: 'The type depends on what the mind map is for, not on its colours.', extras: { terms: ['mind-map'] } }),
  one('mm-define', mind('Mind maps'), 'What is the main purpose of a mind map?', 'To organise ideas around a central theme and show how they connect', ['To show the order of steps in a program', 'To show the exact layout of a screen', 'To test whether a product works'],
    'A mind map starts from one idea and branches out, so connections are easy to see.', { hint: 'Think of what the lines between the ideas do.' }),
  link('mm-type-uses', mind('Types of mind map'), 'Draw a line to link each task to the most suitable type of mind map.', [
    ['Sort research about rainforests into groups', 'Library', 'A library mind map organises and categorises information.'],
    ['Explain a new club idea to parents in an assembly', 'Presentation', 'A presentation mind map communicates key ideas to an audience.'],
    ['Plan the steps needed to open a school shop by May', 'Tunnel timeline', 'A tunnel timeline plans how to achieve an outcome.'],
  ], { hint: 'Look for the word that tells you the purpose: sort, explain or plan.' }),
  one('mm-tunnel-centre', mind('Types of mind map'), 'What goes in the centre of a tunnel timeline mind map?', 'The outcome you want to reach', ['The first step of the plan', 'A list of the audience', 'The date the plan was drawn'],
    'A tunnel timeline works towards an outcome or solves a problem, so that goes in the centre. The steps lead in to it.', { hint: 'Everything else on the diagram leads towards it.', level: 2 }),
  label('mm-label', mind('Mind maps'), 'Label the parts of the mind map. One term is not used.', 'mm-parts', [
    ['A', 'Central idea', 'It is in the middle and everything else is about it.'],
    ['B', 'Main node', 'It joins straight to the central idea.'],
    ['C', 'Sub-node', 'It hangs from a main node and adds detail.'],
    ['D', 'Connecting line', 'It shows which ideas belong together.'],
  ], ['Decision'], { hint: 'Start in the middle and work outwards.', mistake: 'A decision belongs on a flowchart, not a mind map.' }),
  one('mm-central', mind('Mind maps'), 'Which letter shows the central idea of this mind map?', 'A', ['B', 'C', 'D'], 'The central idea is in the middle, and every branch starts from it.', { figure: 'mm-which', hint: 'Which one do all the thick lines meet at?' }),
  ticks('mm-main', mind('Mind maps'), 'Tick the two letters that show main nodes.', ['B', 'D'], ['A', 'C'], 'Main nodes join straight to the central idea. C is a sub-node, because it hangs from the main node Shop.', { figure: 'mm-which', hint: 'Main nodes are one line away from the centre.' }),
  one('mm-sub', mind('Mind maps'), 'Which letter shows a sub-node?', 'C', ['A', 'B', 'D'], 'Team shirts is a detail of Shop, so it is a sub-node.', { figure: 'mm-which', hint: 'A sub-node adds detail to a main node.' }),
  table('mm-gaps', mind('Mind maps'), 'Four nodes are missing from this mind map. Choose the best word for each gap. Two words are not used.', ['Gap', 'Missing node'], [
    ['1, a main node', 'Matches', 'Fixtures and results are both about matches.'],
    ['2, under Training', 'Coaches', 'Coaches are part of training.'],
    ['3, under Shop', 'Water bottles', 'A water bottle is something the shop sells.'],
    ['4, a main node', 'Contact', 'Email and Find us are both ways to contact the club.'],
  ], ['Football club website', 'Referee whistle'], { figure: 'mm-gaps', level: 2, command: 'complete', hint: 'For a main node, ask what its two sub-nodes have in common.' }),
  sort('mm-place', mind('Mind maps'), 'Sort each sub-node under the correct main node of a mind map for a cinema website.', ['Films', 'Food', 'Visiting us'], [
    ['Age ratings', 0, 'An age rating is information about a film.'], ['Trailers', 0, 'A trailer is a short advert for a film.'],
    ['Popcorn', 1, 'Popcorn is something to eat.'], ['Allergy advice', 1, 'Allergies are about what is in the food.'],
    ['Parking', 2, 'People need parking when they visit.'], ['Step-free entrance', 2, 'This helps people get into the building.'],
  ], { hint: 'Say “… is a detail of …” and see which main node makes sense.' }),
  one('mm-wrong', mind('Checking and improving a design'), 'One sub-node on this mind map is joined to the wrong main node. Which one?', 'B', ['A', 'C', 'D'], 'Allergies has been joined to Rewards. It belongs with Menu or Help, because it is about what is in the food.', { figure: 'mm-wrong-node', level: 2, hint: 'Read each main node with its sub-nodes. Which pair does not make sense?' }),
  ticks('mm-software', mind('Mind maps'), 'Tick two types of software that are suitable for making a mind map.', ['Mind-mapping app', 'Presentation software'], ['Anti-virus software', 'Media player'], 'A mind-mapping app has nodes and branches ready to use. Presentation software has shapes, lines and text boxes.', { hint: 'Which ones let you draw shapes, lines and text?' }),
  sort('mm-advdis', mind('Strengths and limits of mind maps'), 'Sort each statement about mind maps into the correct group.', ['Advantage', 'Disadvantage'], [
    ['New ideas can be added quickly', 0, 'You can add a branch at any time.'], ['It shows how ideas are connected', 0, 'The lines show which ideas belong together.'],
    ['It can become cluttered when there are a lot of ideas', 1, 'Too many branches make it hard to read.'], ['Somebody else may not understand your keywords', 1, 'Keywords are short, so the full meaning can be lost.'],
  ], { hint: 'Would the designer be pleased or annoyed by each one?' }),
  one('mm-improve', mind('Checking and improving a design'), 'A pupil has written full sentences on every node of a mind map. Which change would improve it most?', 'Replace the sentences with keywords', ['Make the sentences longer', 'Remove the connecting lines', 'Put every sentence in the centre'],
    'Keywords keep a mind map short and easy to scan.', { level: 2, hint: 'A mind map should be quick to read.' }),
  one('mm-suit', mind('Choosing a design tool'), 'A team has just started work on a new travel website. They want to collect everyone’s ideas and see how they are connected. Why is a mind map suitable?', 'Ideas can be added in any order and joined to related ideas', ['It shows the exact size of each picture', 'It shows the order in which the program runs', 'It shows how the finished page will look'],
    'A mind map is good at the start of a project because ideas do not have to be in order.', { level: 2, command: 'justify', hint: 'What do you need when ideas arrive in any order?' }),
];

export const flowcharts: Item[] = [
  one('flow-define', flow('Flowcharts'), 'What does a flowchart show?', 'The steps of a process in order', ['The ideas around a topic', 'The finished look of a poster', 'The layout of a web page'], 'A flowchart shows the steps in a process and the order they happen in, including any decisions.', { hint: 'Think about what the arrows tell you.' }),
  label('flow-symbols', flow('Flowchart symbols'), 'Name each flowchart component. One name is not used.', 'flow-symbols', [
    ['A', 'Start/End', 'A rounded box shows where the flowchart begins or stops.'], ['B', 'Process', 'A rectangle is an action.'],
    ['C', 'Decision', 'A diamond asks a question.'], ['D', 'Input/Output', 'A parallelogram shows data going in or coming out.'], ['E', 'Flow line', 'An arrow shows which step comes next.'],
  ], ['Placeholder'], { hint: 'The diamond is the only one with two ways out.' }),
  label('flow-parts', flow('Flowchart symbols'), 'Label the components of the flowchart. One name is not used.', 'flow-parts', [
    ['A', 'Start/End', 'This is where the process begins.'], ['B', 'Input/Output', 'The user enters data, so it is an input.'],
    ['C', 'Decision', 'It asks a question with a Yes route and a No route.'], ['D', 'Process', 'Lending the laptop is an action.'],
  ], ['Sub-node'], { hint: 'Ask whether each box starts, asks, does something, or lets data in or out.', mistake: 'A sub-node belongs on a mind map.' }),
  link('flow-steps', flow('Flowchart symbols'), 'Draw a line to link each step in a car park system to the correct flowchart symbol.', [
    ['Scan the number plate', 'Input/Output', 'Scanning puts data into the system.'], ['Has the driver paid?', 'Decision', 'It is a question with two answers.'],
    ['Raise the barrier', 'Process', 'It is an action.'], ['The driver leaves and the system stops', 'Start/End', 'This is where the process finishes.'],
  ], { level: 2, hint: 'Find the question first.' }),
  one('flow-follow', flow('Flowcharts'), 'Follow the flowchart. What happens if the ID number is not valid?', 'A message is shown and the ID number is entered again', ['The laptop is lent anyway', 'The process ends straight away', 'A new ID number is made'],
    'The No route goes to “ID not found”, then back to “Enter ID number”.', { figure: 'flow-loan', level: 2, hint: 'Put your finger on the diamond and follow the arrow marked No.' }),
  one('flow-order', flow('Flowcharts'), 'In this flowchart, what is the first thing that happens after a wash is chosen?', 'The machine checks whether the door is closed', ['The machine fills with water', 'The machine beeps', 'The process ends'],
    'The arrow from “Choose a wash” goes to the question “Is the door closed?”.', { figure: 'flow-washing', hint: 'Find “Choose a wash” and follow its arrow.' }),
  one('flow-error', flow('Checking and improving a design'), 'One symbol in this flowchart is the wrong shape. Which one?', 'B', ['A', 'C', 'D'], 'B asks a question and has two routes out, so it should be a diamond (decision).', { figure: 'flow-errors', level: 2, hint: 'Which box asks a question?' }),
  one('flow-missing', flow('Checking and improving a design'), 'What is missing from this flowchart?', 'Yes and No labels on the two routes from the decision', ['A start symbol', 'An input', 'A second end symbol'],
    'Without Yes and No, nobody can tell which route to follow.', { figure: 'flow-no-labels', level: 2, hint: 'Look at the arrows that leave the diamond.' }),
  one('flow-gap', flow('Flowchart symbols'), 'A component has been left out where the dashed box is. What should go there?', 'A decision: “Is the PIN correct?”', ['A process: “Lock the locker”', 'An input: “Enter your name”', 'An end symbol'],
    'There are two routes out, labelled Yes and No, so the missing component must be a decision.', { figure: 'flow-gap', level: 2, hint: 'How many arrows leave the gap, and what do they say?' }),
  sort('flow-advdis', flow('Strengths and limits of flowcharts'), 'Sort each statement about flowcharts into the correct group.', ['Advantage', 'Disadvantage'], [
    ['Mistakes in the order of steps can be found before anything is built', 0, 'You can follow the arrows and check each route.'], ['Standard symbols mean other people can read it', 0, 'Everyone uses the same shapes with the same meanings.'],
    ['It can become large and hard to follow for a complex system', 1, 'A lot of decisions need a lot of routes.'], ['It does not show what a screen will look like', 1, 'It shows steps, not layout, colours or pictures.'],
  ], { hint: 'Think about what it helps with, and what it cannot show.' }),
  ticks('flow-software', flow('Flowcharts'), 'Tick two types of software that are suitable for making a flowchart.', ['Diagramming software', 'Word processor with a shapes tool'], ['Web browser history', 'File compression software'], 'Diagramming software has the standard symbols and connectors. A word processor can draw them with its shapes tool.', { hint: 'Which ones let you draw boxes and arrows?' }),
  one('flow-suit', flow('Choosing a design tool'), 'Which of these would be best planned with a flowchart?', 'How a ticket machine works, step by step', ['The colours of a ticket machine', 'Ideas for a new machine’s name', 'Where the logo goes on the machine'],
    'A flowchart shows steps in order and what happens at each decision.', { hint: 'Which one has an order and decisions?' }),
  table('flow-purpose', flow('Flowchart symbols'), 'Complete the table to show what each flowchart component is used for. One answer is not used.', ['Component', 'What it is used for'], [
    ['Start/End', 'Shows where the process begins or stops', 'Every flowchart needs a clear beginning and end.'], ['Decision', 'Asks a question to choose a route', 'The answer decides which arrow to follow.'],
    ['Flow line', 'Shows which step comes next', 'The arrowhead gives the direction.'], ['Input/Output', 'Shows data going in or coming out', 'For example, typing a password or showing a message.'],
  ], ['Shows where a picture will go'], { command: 'complete', hint: 'Picture the shape, then think about its job.' }),
];

export const visualisations: Item[] = [
  one('vis-define', vis('Visualisation diagrams'), 'What is the purpose of a visualisation diagram?', 'To show how a finished product will look', ['To show the steps in a program', 'To sort research into groups', 'To test a product with users'],
    'A visualisation diagram is a rough drawing of the finished product, with notes about the design.', { hint: 'The name is a clue: what can you see?' }),
  label('vis-label', vis('Parts of a visualisation diagram'), 'Label the parts of this visualisation diagram for a poster. One term is not used.', 'vis-parts', [
    ['A', 'Heading', 'The largest text says what the poster is about.'], ['B', 'Slogan', 'A short, catchy line under the heading.'], ['C', 'Illustration', 'The main picture shows what the event is like.'],
    ['D', 'Logo', 'The badge shows who the poster is from.'], ['E', 'Background', 'The colours behind everything else.'],
  ], ['Navigation bar'], { hint: 'Follow each arrow to the poster and ask what that part does.', mistake: 'A poster does not need a navigation bar. That belongs on a web page.' }),
  table('vis-notes', vis('Annotations'), 'The notes on this visualisation diagram are missing. Choose the best annotation for each number. One note is not used.', ['Note', 'Annotation'], [
    ['1', 'Film title: Arial Black, 66 pt, cream and white', 'Arrow 1 points to the film title, so the note gives its font, size and colour.'], ['2', 'Popcorn picture with the offer in yellow, 18 pt', 'Arrow 2 points to the offer.'],
    ['3', 'Dark blue background to suggest night at sea', 'Arrow 3 points to the area behind the picture.'], ['4', 'Cinema logo, bottom right, 3.5 cm wide', 'Arrow 4 points to the star logo.'],
  ], ['Search box, 200 pixels wide'], { figure: 'vis-notes-gap', level: 2, command: 'complete', hint: 'Follow each arrow to see what the note is about.' }),
  ticks('vis-missing', vis('Checking and improving a design'), 'This poster advertises a festival. Tick the two pieces of information that are missing from the design.', ['The date', 'The ticket price'], ['The name of the festival', 'A way to book'], 'People need to know when the festival is and what it costs. The name is in the heading, and the QR code is a way to book.', { figure: 'vis-missing', level: 2, hint: 'What would you need to know before you could go?' }),
  one('vis-vague', vis('Annotations'), 'Which annotation does not give the designer enough detail?', 'A', ['B', 'C', 'D'], '“Nice big font” does not say which font, what size or what colour. Two designers could make very different headings.', { figure: 'vis-vague', level: 2, hint: 'Which note could be understood in several ways?' }),
  one('vis-better-note', vis('Annotations'), 'Which annotation would help the person making the product most?', 'Heading: Verdana bold, 48 pt, white, centred', ['Make the heading stand out', 'Heading goes here', 'I like this heading'], 'It gives the font, style, size, colour and position, so the designer does not have to guess.', { hint: 'Which one tells you exactly what to do?' }),
  one('vis-no-notes', vis('Annotations'), 'A designer hands over this visualisation diagram. What should be added so that somebody else can make the poster?', 'Annotations that give fonts, sizes, colours and positions', ['Arrows that show the order of the steps', 'Crossed boxes in place of the picture', 'A central idea with branches'],
    'The design shows the look, but not the exact fonts, sizes and colours. Annotations explain them.', { figure: 'vis-no-notes', level: 2, hint: 'What questions would you ask before making it?' }),
  sort('vis-static', vis('Choosing a design tool'), 'Which products could be planned with a visualisation diagram? Sort each one.', ['Suitable', 'Not suitable'], [
    ['A poster for a school play', 0, 'A poster is static: it does not move or change.'], ['A leaflet about recycling', 0, 'A leaflet is a static product with a look to plan.'], ['A cover for a magazine', 0, 'A cover is a single static design.'],
    ['The steps in a login system', 1, 'Steps need a flowchart.'], ['The links between research ideas', 1, 'Connected ideas need a mind map.'],
  ], { hint: 'A visualisation diagram shows the look of something that does not move.' }),
  sort('vis-advdis', vis('Strengths and limits of visualisation diagrams'), 'Sort each statement about visualisation diagrams into the correct group.', ['Advantage', 'Disadvantage'], [
    ['A client can see the design before it is made', 0, 'They can ask for changes early.'], ['Colours, fonts and layout can be tried out', 0, 'It is quicker to change a sketch than a finished product.'],
    ['It does not show movement or how a user interacts', 1, 'It is a still picture.'], ['Missing notes can lead to a product that does not match the plan', 1, 'The designer has to guess what is not written down.'],
  ], { hint: 'What does a still picture show well, and what can it not show?' }),
  link('vis-parts-why', vis('Parts of a visualisation diagram'), 'Draw a line to link each part of a poster design to the reason it is there.', [
    ['Large heading', 'Tells people what it is about from a distance', 'Big text can be read from far away.'], ['QR code', 'Opens a web page to book or find out more', 'People scan it with a phone.'],
    ['Logo', 'Shows which organisation made it', 'People recognise the badge.'], ['Contrasting colours', 'Make the text easy to read', 'Light text on a dark background stands out.'],
  ], { hint: 'Imagine walking past the poster. What does each part do for you?' }),
  ticks('vis-software', vis('Visualisation diagrams'), 'Tick two types of software that are suitable for making a visualisation diagram.', ['Desktop publishing (DTP) software', 'Drawing software'], ['Spreadsheet formula checker', 'Voice recorder'], 'DTP software places text and pictures exactly. Drawing software makes sketches and illustrations.', { hint: 'You need to place pictures and text.' }),
  one('vis-audience', vis('Checking and improving a design'), 'This advertisement is for a charity that helps dogs. Why is the picture a good choice?', 'It shows the charity’s purpose and makes people want to help', ['It shows the order in which to do things', 'It hides the date of the event', 'It is the cheapest picture to print'],
    'The happy dog links straight to the charity and gets an emotional response.', { figure: 'vis-charity', level: 2, command: 'justify', hint: 'What does the picture tell you, and how does it make you feel?' }),
  one('vis-hierarchy', vis('Checking and improving a design'), 'On this poster, why are the acts written in different sizes?', 'The size shows which act is most important', ['It uses more ink', 'It shows the order to read the page numbers', 'It makes every act look the same'],
    'The largest name is the main act. Size tells the reader what matters most.', { figure: 'vis-festival', level: 2, hint: 'Which name do you read first?' }),
];

export const wireframes: Item[] = [
  one('wire-define', wire('Wireframes'), 'What does a wireframe show?', 'The layout of a screen or page', ['The final colours and photos', 'The steps in a program', 'How ideas are connected'], 'A wireframe is a simple outline that shows where each part of a screen will go.', { hint: 'Think of the frame of a house before it is decorated.' }),
  label('wire-label', wire('Parts of a wireframe'), 'Label the parts of the wireframe. Two terms are not used.', 'wire-parts', [
    ['A', 'Logo', 'A small crossed box in the top left corner is where the logo goes.'], ['B', 'Navigation bar', 'The links that take users to other pages.'], ['C', 'Search box', 'The magnifying glass shows that users can search.'],
    ['D', 'Image placeholder', 'A crossed box shows where a picture will go.'], ['E', 'Text placeholder', 'Lines or bars show where text will go.'], ['F', 'Button', 'Something the user presses to do an action.'],
  ], ['Decision', 'Sub-node'], { hint: 'Think of a shopping website you know. What is usually in each place?' }),
  ticks('wire-missing', wire('Checking and improving a design'), 'This wireframe is for an online shop. Tick the two components that are missing.', ['Navigation bar', 'Search box'], ['Footer', 'Image placeholder', 'Trolley icon'], 'Without a navigation bar or a search box, customers cannot find other products.', { figure: 'wire-missing', level: 2, hint: 'How would you get to a different part of the shop?' }),
  ticks('wire-flaws', wire('Checking and improving a design'), 'This wireframe is for a booking screen. Tick the two problems with the design.', ['The boxes to fill in have no labels', 'Two buttons overlap'], ['There is no colour', 'The picture is a crossed box'], 'Users will not know what to type, and could press the wrong button. No colour and crossed boxes are normal on a wireframe.', { figure: 'wire-flawed', level: 2, hint: 'Imagine using this screen. What would confuse you?', mistake: 'A wireframe is not meant to have colour or real pictures.' }),
  one('wire-fix', wire('Checking and improving a design'), 'Which change would help users of this screen get back to the page before?', 'Add a back arrow at the top', ['Make the picture larger', 'Add a second Cancel button', 'Move the text closer to the edge'], 'A back arrow in the usual place lets users return without starting again.', { figure: 'wire-flawed', level: 2, hint: 'What do phone apps have in the top left corner?' }),
  link('wire-symbols', wire('Parts of a wireframe'), 'Draw a line to link each thing on a wireframe to what it stands for.', [
    ['A box with a cross in it', 'A picture', 'The cross shows that an image will go there.'], ['A set of short grey lines', 'A block of text', 'The words are not written yet, so lines stand in for them.'],
    ['A row of words across the top', 'Links to other pages', 'This is the navigation bar.'], ['A small rounded box with a word in it', 'A button to press', 'The word says what the button does.'],
  ], { hint: 'Wireframes use simple shapes in place of the real thing.' }),
  sort('wire-in-out', wire('Parts of a wireframe'), 'Which of these belong on a wireframe? Sort each one.', ['On a wireframe', 'Not on a wireframe'], [
    ['Position of the menu', 0, 'A wireframe shows where things go.'], ['Size of each picture box', 0, 'The boxes show how much space each picture has.'], ['Buttons', 0, 'Users need to see where to press.'],
    ['Final photographs', 1, 'Pictures are shown as crossed boxes.'], ['The full colour scheme', 1, 'Wireframes are usually plain. Colours are planned in a visualisation diagram.'],
  ], { hint: 'A wireframe is about layout, not decoration.' }),
  sort('wire-advdis', wire('Strengths and limits of wireframes'), 'Sort each statement about wireframes into the correct group.', ['Advantage', 'Disadvantage'], [
    ['The layout can be changed quickly', 0, 'Moving a box takes seconds.'], ['Users can check that they can find everything', 0, 'Problems with navigation show up early.'],
    ['It does not show the final colours or pictures', 1, 'A client may find it hard to imagine the finished page.'], ['It does not show whether the working page is fast or free of errors', 1, 'A wireframe is a drawing, so it cannot be used for technical testing.'],
  ], { hint: 'It is quick and plain. What does that help with, and what does it leave out?' }),
  one('wire-suit', wire('Choosing a design tool'), 'A designer wants to agree where the menu, search box and pictures will go on a new library app. Which design tool is most suitable?', 'Wireframe', ['Mind map', 'Flowchart', 'Tunnel timeline'], 'A wireframe shows the position of each part of a screen.', { hint: 'The key words are “where” and “app”.' }),
  one('wire-why-plain', wire('Wireframes'), 'Why does a wireframe usually have no colour?', 'So that people think about layout first', ['Because colour printers are expensive', 'Because colour is never used on screens', 'So that nobody can copy it'], 'Without colours and photos, it is easier to talk about where things go and how to move around.', { level: 2, hint: 'What would you talk about if you saw bright pictures?' }),
  ticks('wire-software', wire('Wireframes'), 'Tick two types of software that are suitable for making a wireframe.', ['Prototyping software', 'Presentation software'], ['Spell checker', 'Disk clean-up tool'], 'Prototyping software has ready-made screen parts. Presentation software can draw boxes, lines and buttons.', { hint: 'You need to draw boxes and place them on a screen.' }),
  one('wire-read', wire('Wireframes'), 'Look at the wireframe. What will the user do first on this screen?', 'Fill in their name, date and time', ['Search for a product', 'Choose a photograph', 'Read a long article'], 'There are three labelled boxes above the Book lesson button.', { figure: 'wire-booking', hint: 'Read the labels above the button.' }),
  one('wire-access', wire('Checking and improving a design'), 'A user with shaky hands finds it hard to press the links on a phone app. Which change to the wireframe would help most?', 'Make the buttons larger with more space between them', ['Put the buttons closer together', 'Add more text to each page', 'Replace the buttons with small icons'], 'Large targets with gaps are easier to press without hitting the wrong one.', { level: 2, hint: 'What makes a button easy to hit?' }),
];

export const compareTools: Item[] = [
  gallery('tools-name', at('mind', 'Design tools')('Choosing a design tool'), 'Four designs for the same café project are shown. Name each design tool.', [
    ['tool-mind', 'Mind map', 'Ideas branch out from the centre.'], ['tool-flow', 'Flowchart', 'Symbols are joined by arrows that show the order of steps.'],
    ['tool-vis', 'Visualisation diagram', 'It shows the finished look, with notes about fonts, colours and sizes.'], ['tool-wire', 'Wireframe', 'It is a plain layout with crossed boxes for pictures.'],
  ], { hint: 'Look for branches, arrows, notes about colour, and crossed boxes.' }),
  link('tools-choose', at('wire', 'Design tools')('Choosing a design tool'), 'Draw a line to link each task to the most suitable design tool.', [
    ['Collect ideas for a new game', 'Mind map', 'Ideas can be added in any order and joined together.'], ['Show what happens when a wrong password is typed', 'Flowchart', 'There is a decision and an order to follow.'],
    ['Show a client the finished look of a leaflet', 'Visualisation diagram', 'The client can see colours, fonts and pictures.'], ['Plan where the buttons go on an app screen', 'Wireframe', 'It shows the position of each part of the screen.'],
  ], { level: 2, hint: 'Underline the key word in each task: ideas, happens, look or where.' }),
  sort('tools-parts', at('flow', 'Design tools')('Choosing a design tool'), 'Sort each component under the design tool it belongs to.', ['Mind map', 'Flowchart', 'Wireframe'], [
    ['Central idea', 0, 'Everything on a mind map starts from the central idea.'], ['Sub-node', 0, 'A sub-node adds detail to a main node.'], ['Decision', 1, 'A decision is the diamond on a flowchart.'], ['Start/End', 1, 'A flowchart shows where the process begins and stops.'],
    ['Image placeholder', 2, 'A crossed box shows where a picture will go.'], ['Navigation bar', 2, 'It shows how users move between pages.'],
  ], { hint: 'Picture each tool and look for the part.' }),
  one('tools-vis-wire', at('vis', 'Design tools')('Choosing a design tool'), 'What is the main difference between a wireframe and a visualisation diagram?', 'A wireframe shows layout only, and a visualisation diagram shows the finished look', ['A wireframe is always larger', 'A wireframe has arrows and a visualisation diagram has nodes', 'They are two names for the same thing'],
    'A wireframe leaves out colours and real pictures. A visualisation diagram includes them.', { level: 2, command: 'compare', hint: 'Which one would you show to a client who wants to see the colours?' }),
  table('tools-order', at('mind', 'Design tools')('Choosing a design tool'), 'A team is making an app that lets people order food. Choose the design tool for each stage.', ['Stage', 'Design tool'], [
    ['Gather ideas for features', 'Mind map', 'Ideas can be grouped and connected.'], ['Work out the steps for paying', 'Flowchart', 'Payment has an order and decisions.'],
    ['Decide where things go on each screen', 'Wireframe', 'Layout comes before decoration.'], ['Design the poster that advertises the app', 'Visualisation diagram', 'A poster is static, so its finished look can be drawn.'],
  ], [], { level: 2, command: 'complete', hint: 'Each tool is used once. Start with the stage you are surest of.' }),
  ticks('tools-true', at('flow', 'Design tools')('Choosing a design tool'), 'Tick the two statements that are correct.', ['A flowchart can show what happens after a wrong answer', 'A mind map can be started before the ideas are in order'], ['A wireframe shows the final photographs', 'A visualisation diagram shows the order of steps in a program'],
    'Flowcharts show decisions and mind maps connect ideas. Wireframes use placeholders, and a visualisation diagram shows a look, not steps.', { level: 2, hint: 'Test each statement against what the tool is for.' }),
  one('tools-wrong-choice', at('flow', 'Design tools')('Choosing a design tool'), 'A designer used a visualisation diagram to plan how a quiz app checks an answer. Why was this a poor choice?', 'It cannot show decisions or the order of steps', ['It cannot show colour', 'It cannot include pictures', 'It can only be drawn by hand'], 'Checking an answer has a decision with two routes, so a flowchart is more suitable.', { level: 3, command: 'justify', hint: 'What happens after an answer is right, or wrong?' }),
];
