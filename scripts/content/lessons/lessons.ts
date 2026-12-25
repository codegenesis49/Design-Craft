// Three complete 50-minute lessons for the ready-made library.
import { GATES, OS, SELECT, TRUTH } from './families';
import { bank, block, gaps, group, match, mc, own, short, sql, table, written, type LibraryLesson } from './kit';

const TPS = (think: string, pair: string, share: string) => [
  { title: 'Think', text: think, seconds: 30 }, { title: 'Pair', text: pair, seconds: 60 }, { title: 'Share', text: share, seconds: 60 },
];
const confidence = (what: string, where: typeof OS) => own({ ...mc(`How sure are you that you can ${what}?`, 'I could teach someone else', ['I can do it with a little help', 'I need to go over it again'], 'This helps your teacher plan the next lesson.'), options: ['I could teach someone else', 'I can do it with a little help', 'I need to go over it again'], right: [0] }, where);

export const operatingSystems: LibraryLesson = {
  slug: 'j277-operating-systems', title: 'Operating systems', year_group: 'Year 11', course: 'j277', unit: 'j277-p1', specs: ['1.5.1'], minutes: 50,
  summary: 'What an operating system does, with a close look at memory management. OCR J277 1.5.1.',
  list: [
    block('do_now', 'Do Now: what do you remember?', 5, {
      instructions: 'Answer on your own. Your teacher will go through them in five minutes.',
      tasks: [
        own(mc('Which type of memory loses its data when the power is turned off?', 'RAM', ['ROM', 'A solid-state drive', 'A DVD'], 'RAM is volatile. ROM and secondary storage keep their data.'), { ...OS, topic: '1.2', spec: '1.2.1' }),
        own(mc('What is stored in RAM while a computer is running?', 'The programs and data in use', ['Only the start-up instructions', 'Every file on the computer', 'Nothing until you save'], 'RAM holds the operating system, open programs and their data.'), { ...OS, topic: '1.2', spec: '1.2.1' }),
        own(mc('Which of these is secondary storage?', 'A solid-state drive', ['RAM', 'Cache', 'A register'], 'Secondary storage keeps files when the power is off.'), { ...OS, topic: '1.2', spec: '1.2.2' }),
        own(mc('What does the processor do with each instruction?', 'Fetches it, decodes it, then executes it', ['Saves it, prints it, then deletes it', 'Encrypts it, sends it, then receives it', 'Sorts it, searches it, then stores it'], 'This is the fetch–decode–execute cycle.'), { ...OS, topic: '1.1', spec: '1.1.1' }),
        own(short('Name one operating system.', ['Windows/Microsoft Windows/macOS/Mac OS/Linux/Android/iOS/iPadOS/ChromeOS/Chrome OS/Ubuntu/Unix'], 'Examples are Windows, macOS, Linux, Android, iOS and ChromeOS.'), OS),
      ],
      notes: { teacher: 'Questions 1 to 4 bring back memory and the processor, which this lesson builds on. If question 1 is weak, reteach volatile memory before the memory demonstration.' },
    }),
    block('objectives', 'Learning objectives', 2, {
      content: { items: ['Describe the main functions of an operating system.', 'Explain how an operating system manages memory.', 'Apply this to a computer that is running slowly.'], criteria: ['I can name at least four functions.', 'I can explain what happens when RAM is full.', 'I can use the words RAM, secondary storage and virtual memory correctly.'] },
    }),
    block('slide', 'What is an operating system?', 4, {
      content: { text: 'An operating system is system software. It manages the computer’s hardware and lets you run programs.\n\nApplications ask the operating system to use the hardware. They do not control it directly.', art: 'os-layers' },
      notes: { teacher: 'Ask: “When you press Print, which layers does the request pass through?”\n\nMisconception to listen for: the operating system is the desktop. The desktop is only its user interface.' },
    }),
    block('slide', 'The functions of an operating system', 5, {
      content: { art: 'os-functions', table: { head: ['Function', 'What it does', 'Example'], rows: [
        ['User interface', 'Lets a person give instructions and see results', 'Icons, menus, typed commands'],
        ['Memory management and multitasking', 'Shares out RAM and processor time', 'A game and music open together'],
        ['Peripheral management and drivers', 'Communicates with devices', 'A driver for a printer'],
        ['User management', 'Controls accounts and access rights', 'Pupils cannot open staff folders'],
        ['File management', 'Names, organises, moves and deletes files', 'Creating a folder'],
      ] } },
      notes: { teacher: 'These are the five headings in the J277 specification. Give one quick example each and ask pupils for another.' },
    }),
    block('diagnostic', 'Check: which function?', 4, {
      instructions: 'Four quick questions. Choose the best answer.',
      tasks: [bank('os.files-users.2'), bank('os.drivers.2'), bank('os.interface.2'), bank('os.files-users.1')],
      notes: { teacher: 'If fewer than 70% are right on a question, use Explain further or Try another variant before moving on.' },
    }),
    block('modelling', 'How memory is managed', 7, {
      content: { art: 'virtual-memory', steps: [
        { text: 'A browser is opened. The operating system copies it from secondary storage into a free part of RAM.' },
        { text: 'A photo editor is opened. It gets its own, separate part of RAM, so the two programs cannot overwrite each other.' },
        { text: 'A game is opened, but RAM is now full. The operating system finds data that has not been used recently.' },
        { text: 'It moves that data to an area of secondary storage called virtual memory. The game now has space in RAM.' },
        { text: 'You click back to the browser. Its data is moved back into RAM and something else moves out. This takes time, so the computer feels slow.' },
        { text: 'You close the game. The operating system frees its part of RAM for other programs.' },
      ] },
      notes: { teacher: 'Reveal one step at a time. Before step 3, ask pupils to predict what the operating system can do when RAM is full.\n\nFor a live demonstration, open SystemsCraft, then the Memory lab.', model: 'When RAM is full, the operating system moves data that is not being used to virtual memory in secondary storage. When that data is needed again, it is moved back. This keeps programs open, but it is slower because secondary storage has slower access than RAM.' },
      instructions: 'Watch each step. Be ready to say what happens next.',
    }),
    block('think_pair_share', 'Why does it slow down?', 2.5, {
      content: { question: 'Why does a computer slow down when RAM is full, even though the programs still work?', stages: TPS('On your own, write one reason.', 'Compare reasons with your partner. Agree on the best one.', 'Be ready to read out your partner’s idea.') },
      notes: { model: 'Data must be moved between RAM and secondary storage. Secondary storage is much slower than RAM, so the processor waits.' },
    }),
    block('workbook', 'Operating systems workbook', 14, {
      instructions: 'Work through the tasks in order. Your work saves as you type. Start the extension tasks if you finish.',
      tasks: [
        own(match('Match each function to what it does.', [['User interface', 'Lets a person give instructions'], ['Memory management', 'Shares out RAM between programs'], ['Multitasking', 'Shares processor time between programs'], ['Device driver', 'Lets the operating system use a device'], ['File management', 'Organises data in folders']], ['Joins the computer to the internet'], 'Think about which resource each function looks after.'), OS),
        own(gaps('Complete the paragraph about memory.', 'When a program is opened, it is copied from [secondary storage] into [RAM]. If there is no space left, the operating system moves data that is not in use into [virtual memory]. This makes the computer [slower] because secondary storage takes longer to access.', ['ROM', 'faster', 'the processor'], 'Virtual memory is part of secondary storage.'), OS, { help: 'Look back at the memory demonstration. Which one loses its data when the power is off?' }),
        { kind: 'activity', id: 'systems.os-functions', title: 'Which OS function?', marks: 8 },
        own(written('A tablet has three apps open. Describe how the operating system’s memory management keeps them working.', 3, 'The operating system gives each app its own part of RAM. This stops them overwriting each other. When an app closes, its memory is freed for another app.', ['Each app is given its own part of RAM', 'This stops apps overwriting each other', 'Memory is freed when an app closes, or moved to virtual memory when RAM is full']), OS,
          { example: 'Question: Describe how the operating system’s user management keeps a school’s files safe. (2)\n\nAnswer: Each person signs in to their own account. (1) The operating system checks the account’s access rights before it opens a file. (1)\n\nNotice that each sentence makes one clear point.', help: 'Try starting: “The operating system gives each app…” Then say why that matters, and what happens when an app closes.' }),
        own(written('Omar’s laptop has 4 GB of RAM. It becomes very slow when Omar opens a video editor and a game together. Explain why, and recommend one upgrade.', 4, 'The two programs need more than 4 GB of RAM. The operating system moves data to virtual memory in secondary storage. Reading it back is much slower than reading from RAM, so the laptop slows down. Omar should add more RAM so that less data has to be moved.', ['The programs fill the RAM', 'Data is moved to virtual memory or secondary storage', 'Secondary storage is slower to access than RAM', 'Recommend more RAM, with a reason']), OS, { stretch: true }),
        { kind: 'design', tool: 'mindmap', title: 'Mind map: operating systems', prompt: 'Make a mind map with “Operating system” in the middle and a branch for each function. Add an example to every branch.', marks: 0, stretch: true },
      ],
      notes: { teacher: 'Task 3 marks itself. Check task 4 on the workbook wall and ask for corrections where pupils have described what memory is, not how it is managed.\n\nPupils who need support: hints and the worked example are open to everyone. Pupils ready for more: tasks 5 and 6.' },
    }),
    block('exit_ticket', 'Exit ticket', 4.5, {
      instructions: 'Last check. Do this on your own.',
      tasks: [bank('os.memory.3'), bank('os.memory.6'), own(written('Name two functions of an operating system and describe one of them.', 3, 'File management and multitasking. Multitasking shares processor time between the open programs so that they seem to run together.', ['First function named', 'Second function named', 'Accurate description of one of them']), OS), confidence('explain memory management', OS)],
      notes: { teacher: 'Question 2 shows who still thinks that virtual memory is as good as RAM. Use Add to future retrieval so it comes back in a later Do Now.' },
    }),
    block('homework', 'Homework', 2, {
      content: { text: '1. Finish your workbook.\n\n2. Look at a device at home, such as a phone, television or games console. Write down which operating system it uses and three jobs that the operating system does for you.', links: [{ title: 'Revise 1.5.1 Operating systems', url: '#/curriculum/j277-p1/1.5.1' }] },
      notes: { teacher: 'The workbook stays open for a week after the lesson. To set marked questions with a deadline, use Set homework from this lesson.' },
    }),
  ],
};

export const booleanLogic: LibraryLesson = {
  slug: 'ks3-boolean-logic', title: 'Boolean logic: AND, OR and NOT', year_group: 'Year 9', course: 'ks3', unit: 'ks3-computing', specs: ['KS3.2', 'KS3.3'], minutes: 50,
  summary: 'Logic gates and truth tables, finishing with a motion-activated streetlight built in LogicCraft.',
  list: [
    block('do_now', 'Do Now: binary', 5, {
      instructions: 'Remember the place values 8, 4, 2 and 1.',
      tasks: [bank('ks3.binary-denary.4'), bank('ks3.binary-denary.1'), bank('ks3.binary-denary.2'), bank('ks3.binary-denary.6'), bank('ks3.binary-denary.7')],
      notes: { teacher: 'Today uses 1 for true or on, and 0 for false or off. Link back to why computers use binary.' },
    }),
    block('objectives', 'Learning objectives', 2, {
      content: { items: ['Say what AND, OR and NOT gates do.', 'Complete a truth table for each gate.', 'Build a logic circuit that solves a real problem.'], criteria: ['I can predict the output of a gate.', 'I can test every combination of inputs.', 'I can explain why my circuit uses an AND gate.'] },
    }),
    block('slide', 'True or false? On or off?', 4, {
      content: { text: 'Boolean logic uses only two values: true and false. Computers store them as 1 and 0.\n\nA logic gate takes one or two inputs and gives one output.', art: 'gates' },
      notes: { teacher: 'Act it out: two pupils are the inputs and stand up for 1. A third pupil is the gate and calls out the output.\n\nMisconception to listen for: “OR means one or the other, but not both.” In logic, both is allowed.' },
    }),
    block('modelling', 'Truth tables', 5, {
      instructions: 'Copy nothing yet. Say each output out loud before it appears.',
      content: { table: { head: ['A', 'B', 'A AND B', 'A OR B'], rows: [['0', '0', '0', '0'], ['0', '1', '0', '1'], ['1', '0', '0', '1'], ['1', '1', '1', '1']] }, steps: [
        { text: 'List every combination of inputs. Count up in binary so that you do not miss one: 00, 01, 10, 11.' },
        { text: 'AND: go down the rows and ask, “Are both inputs 1?” Only the last row says yes.' },
        { text: 'OR: ask, “Is at least one input 1?” Three rows say yes.' },
        { text: 'NOT has one input, so its table has two rows. The output is always the opposite.' },
      ] },
      notes: { teacher: 'Ask why two inputs need four rows. Then ask how many rows three inputs would need. (Eight.)' },
    }),
    block('hinge', 'Check: gates', 3, {
      instructions: 'Choose an answer on your own.',
      tasks: [bank('ks3.gates.5'), bank('ks3.gates.3')],
      notes: { teacher: 'Question 1 finds the misconception about OR. If many pupils answer 0, use Explain further: “Describe something at home that needs OR.” Then use Try another variant.' },
    }),
    block('prediction', 'Predict: the streetlight', 4, {
      instructions: 'A streetlight should save energy. It must come on only when it is dark and something is moving.',
      content: { art: 'streetlight' },
      tasks: [
        own(mc('Which gate should join the two sensors?', 'AND', ['OR', 'NOT'], 'Both conditions must be true: it is dark and something moves.'), GATES),
        own(mc('It is the middle of the day and a cyclist goes past. What should the light do?', 'Stay off', ['Come on', 'Flash'], 'It is not dark, so dark = 0. 0 AND 1 is 0.'), GATES),
      ],
      notes: { teacher: 'Collect predictions before you open the simulation. Do not reveal answers yet. Let the circuit show who was right.' },
    }),
    block('simulation', 'Demonstration: build it together', 5, {
      instructions: 'Watch the board, then connect the same circuit on your own device.',
      tasks: [{ kind: 'activity', id: 'logic.streetlight', title: 'Smart streetlight', marks: 4 }],
      notes: { teacher: 'Add the darkness sensor, the motion sensor and an AND gate. Join them to the streetlight. Test all four combinations. Then swap AND for OR and ask what goes wrong. (The light comes on in the day and stays on all night.)' },
    }),
    block('independent', 'Independent challenge', 15, {
      instructions: 'Choose your level. Finish the truth table first, then build a circuit.',
      tasks: [
        own(table('Complete the truth table for the streetlight.', ['Dark', 'Movement', 'Light'], [['0', '0', '=0'], ['0', '1', '=0'], ['1', '0', '=0'], ['1', '1', '=1']], [], 'The light uses dark AND movement.'), TRUTH),
        { kind: 'craft', craft: 'logiccraft', ref: 'logic.door', title: 'Automatic shop door', route: '/systemscraft/logic/door', prompt: 'Build a door that opens for a customer, unless the shop is locked. You will need a NOT gate.', marks: 1 },
        own(written('Explain why the streetlight uses an AND gate and not an OR gate.', 2, 'An AND gate gives 1 only when both inputs are 1, so the light comes on only when it is dark and something moves. With an OR gate it would also come on in the day, which wastes energy.', ['AND needs both conditions to be true', 'OR would turn the light on when only one is true, which wastes energy']), GATES, { help: 'Start with: “An AND gate gives 1 only when…”' }),
        { kind: 'craft', craft: 'logiccraft', ref: 'logic.alarm', title: 'Home security alarm', route: '/systemscraft/logic/alarm', prompt: 'Extension: use three inputs. The alarm sounds when it is set and a window opens or someone moves.', marks: 1, stretch: true },
      ],
      notes: { teacher: 'LogicCraft opens in the same tab. Pupils come back with “Back to the lesson”, and their result is saved with their work.' },
    }),
    block('exit_ticket', 'Exit ticket', 5, {
      tasks: [bank('ks3.gates.7'), bank('ks3.truth.4'), bank('ks3.gates.6'), confidence('choose the right gate for a problem', GATES)],
      notes: { teacher: 'Question 3 combines NOT and AND, which comes next lesson. It shows who is ready to move on.' },
    }),
    block('homework', 'Homework', 2, {
      content: { text: 'Find three things at home that use logic, such as a microwave, a security light or a car. For each one, write a sentence using AND, OR or NOT.', links: [{ title: 'Revise logic gates', url: '#/curriculum/ks3-computing/KS3.2' }] },
    }),
  ],
};

export const introToSql: LibraryLesson = {
  slug: 'ks3-introduction-to-sql', title: 'Introduction to SQL', year_group: 'Year 8', course: 'ks3', unit: 'ks3-computing', specs: ['KS3.4', 'KS3.5'], minutes: 50,
  summary: 'Asking a database questions with SELECT, FROM and WHERE, using real tables in SQLCraft.',
  list: [
    block('do_now', 'Do Now: database words', 5, {
      instructions: 'What do you remember from last lesson?',
      tasks: [bank('ks3.db-terms.1'), bank('ks3.db-terms.2'), bank('ks3.db-terms.3'), bank('ks3.db-terms.5'), bank('ks3.db-terms.6')],
      notes: { teacher: 'Pupils must be secure on field and record before they meet SELECT and WHERE. SELECT chooses fields. WHERE chooses records.' },
    }),
    block('objectives', 'Learning objectives', 2, {
      content: { items: ['Explain what SQL is used for.', 'Use SELECT and FROM to choose fields from a table.', 'Use WHERE to find the records you need.'], criteria: ['I can say what each line of a query does.', 'I can write a query that shows two fields.', 'I can filter records using =, < or >.'] },
    }),
    block('slide', 'Why do we need SQL?', 4, {
      content: { text: 'A streaming service stores millions of films. Nobody could scroll through them all.\n\nSQL is a language for asking a database a question. The question is called a query.', art: 'table-anatomy' },
      notes: { teacher: 'Ask: “What did an app search for you today?” Point out the fields, one record and the primary key on the diagram.\n\nSQL stands for Structured Query Language. Pupils may hear it said as letters or as “sequel”.' },
    }),
    block('modelling', 'SELECT, FROM and WHERE', 7, {
      instructions: 'Say what each query will show before it is run.',
      content: { art: 'sql-anatomy', steps: [
        { text: 'SELECT names the fields you want to see. FROM names the table.', code: 'SELECT Title\nFROM tblGames' },
        { text: 'Use a comma between two fields.', code: 'SELECT Title, Genre\nFROM tblGames' },
        { text: 'WHERE keeps only the records that match. Text goes inside quotation marks.', code: "SELECT Title, Genre\nFROM tblGames\nWHERE Genre = 'Puzzle'" },
        { text: 'Numbers do not need quotation marks. Use < for less than and > for greater than.', code: 'SELECT Player, Score\nFROM tblPlayers\nWHERE Score > 800' },
      ] },
      notes: { teacher: 'Reveal one step at a time. After step 3, change Puzzle to another genre and ask what changes: the records or the fields?\n\nMisconception to listen for: WHERE chooses the columns.', model: 'SELECT chooses the fields (columns). FROM chooses the table. WHERE chooses the records (rows).' },
    }),
    block('turn_talk', 'Turn and Talk', 1, { content: { question: 'Tell your partner what SELECT, FROM and WHERE each do. Swap after 30 seconds.' } }),
    block('diagnostic', 'Check: read the query', 4, {
      tasks: [bank('ks3.select.1'), bank('ks3.select.5'), bank('ks3.select.3')],
      notes: { teacher: 'Question 2 separates pupils who know what WHERE does from those who are guessing.' },
    }),
    block('guided', 'Guided practice', 7, {
      instructions: 'Finish each query, run it, then check it. Your teacher will do the first one with you.',
      tasks: [sql('Game catalogue', { starter: 'SELECT ___, ___ FROM tblGames;', help: 'Put the two field names after SELECT with a comma between them.' }), sql('High scorers', { starter: 'SELECT Player, Score FROM tblPlayers WHERE ___;', help: 'Which symbol means greater than? Numbers do not need quotation marks.' })],
      settings: { support: 'full' },
      notes: { teacher: 'Pupils replace each ___. If a query gives an error, ask them to check the commas and the spelling of the field names first.' },
    }),
    block('workbook', 'SQL workbook', 13, {
      instructions: 'Work on your own. Run each query and look at the results before you check it.',
      tasks: [
        own(match('Match each part of a query to its job.', [['SELECT', 'Names the fields to show'], ['FROM', 'Names the table'], ['WHERE', 'Filters the records']], ['Sorts the results'], 'SELECT chooses columns and WHERE chooses rows.'), SELECT),
        sql('Science shelf', { example: "Show the title of every game with the genre Puzzle.\n\nSELECT Title\nFROM tblGames\nWHERE Genre = 'Puzzle'\n\nThe text Puzzle is inside quotation marks." }),
        sql('Older films', { help: '“Before 2010” means that the year is less than 2010.' }),
        own(written('In your own words, explain the difference between SELECT and WHERE.', 2, 'SELECT chooses which fields are shown. WHERE chooses which records are shown by giving a condition.', ['SELECT chooses the fields or columns', 'WHERE chooses the records or rows']), SELECT, { help: 'Use the words field and record.' }),
        sql('Giant planets', { stretch: true }),
        sql('Travel bargains', { stretch: true, help: 'AND joins two conditions. Both must be true.' }),
      ],
      notes: { teacher: 'The SQL tasks mark themselves. On the workbook wall, look for missing quotation marks around text.\n\nTasks 5 and 6 are extension. AND links to Boolean logic in Year 9.' },
    }),
    block('exit_ticket', 'Exit ticket', 5, {
      tasks: [bank('ks3.select.7'), bank('ks3.select.6'), own(group('Sort each part of the query under what it is. SELECT Animal FROM tblAnimals WHERE Age > 10', { Field: ['Animal', 'Age'], Table: ['tblAnimals'], Condition: ['Age > 10'] }, 'Age is a field. Age > 10 is a condition that uses it.'), SELECT), confidence('write a query with SELECT, FROM and WHERE', SELECT)],
    }),
    block('homework', 'Homework', 2, {
      content: { text: '1. Finish the two extension queries in your workbook.\n\n2. Design a table about something you like. Give it four fields and three records. Write one question that a WHERE condition could answer.', links: [{ title: 'Revise SELECT, FROM and WHERE', url: '#/curriculum/ks3-computing/KS3.5' }, { title: 'More practice in SQLCraft', url: '#/sqlcraft' }] },
    }),
  ],
};
export const library: LibraryLesson[] = [operatingSystems, booleanLogic, introToSql];
