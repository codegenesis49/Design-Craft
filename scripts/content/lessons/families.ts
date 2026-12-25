// Question families: several questions on one idea, so a class can be asked
// something new after reteaching instead of the same question again.
import { gaps, group, match, mc, multi, short, table, tf, written, type Family, type Where } from './kit';

export const OS: Where = { course: 'j277', unit: 'j277-p1', topic: '1.5', spec: '1.5.1' };
const ks3 = (topic: string, spec: string): Where => ({ course: 'ks3', unit: 'ks3-computing', topic, spec });
export const BINARY = ks3('ks3-data', 'KS3.1');
export const GATES = ks3('ks3-logic', 'KS3.2');
export const TRUTH = ks3('ks3-logic', 'KS3.3');
export const TABLES = ks3('ks3-databases', 'KS3.4');
export const SELECT = ks3('ks3-databases', 'KS3.5');

const os: Family[] = [
  {
    id: 'os.memory', where: OS, title: 'Memory management', objective: 'Describe how an operating system manages memory.',
    misconception: 'Virtual memory is extra RAM, or makes the computer faster.',
    followups: [
      { text: 'Why does adding more RAM often help a slow computer more than using virtual memory?', model: 'With more RAM, more programs and data fit in RAM at once. The operating system moves less data to and from secondary storage, which is much slower than RAM.' },
      { text: 'Explain what the operating system does with memory when you close a program.', model: 'It frees the part of RAM that the program was using, so that other programs can use it.' },
      { text: 'What could go wrong if two programs used the same part of RAM?', model: 'One program could overwrite the other’s data or instructions. A program could crash or give wrong results.' },
    ],
    questions: [
      ['original', mc('What does memory management do in an operating system?', 'Decides which parts of RAM each program uses', ['Stores files in folders', 'Keeps data in RAM when the power is off', 'Makes the processor run at a higher clock speed'], 'Memory management gives each open program its own part of RAM and frees it when the program closes.')],
      ['wording', mc('Which sentence best describes how an operating system manages memory?', 'It gives programs space in RAM and takes it back when they close', ['It saves every open file automatically', 'It adds more RAM to the computer', 'It moves files between folders'], 'Space in RAM is shared out while programs run and freed when they close.')],
      ['scenario', mc('Priya has a photo editor, a game and 20 browser tabs open. RAM is full. What does the operating system do?', 'Moves some data that is not being used to secondary storage', ['Deletes the oldest browser tabs', 'Moves the data into ROM', 'Turns off the photo editor to protect the hardware'], 'This is virtual memory. Pages that are not in use move to secondary storage until they are needed.')],
      ['easier', tf('An operating system decides which part of RAM each program can use.', true, 'This is memory management.')],
      ['harder', written('Explain why a computer slows down when it relies heavily on virtual memory.', 3, 'When RAM is full, the operating system moves data between RAM and secondary storage. Secondary storage is much slower to access than RAM, so the processor waits for data. Constant swapping leaves less time for running programs.', ['Data is moved between RAM and secondary storage', 'Secondary storage has slower access than RAM', 'The processor has to wait, or time is spent swapping'], { level: 3 })],
      ['misconception', mc('A pupil says, “Virtual memory is better than RAM because it is bigger.” What is wrong with this?', 'Virtual memory uses secondary storage, which is much slower than RAM', ['Virtual memory is part of ROM, so it cannot be changed', 'Virtual memory is always smaller than RAM', 'Nothing is wrong with it'], 'Virtual memory lets more programs stay open, but reading from secondary storage is slower than reading from RAM.', { level: 2, misconception: 'Virtual memory is the same as RAM.' })],
      ['application', mc('A school’s laptops are slow when pupils open several large programs at once. The storage light flickers constantly. Which change would help most?', 'Add more RAM', ['Fit a larger hard disk', 'Install a new device driver', 'Add more user accounts'], 'Constant storage activity suggests heavy use of virtual memory. More RAM means less swapping.', { level: 3 })],
      ['wording', gaps('Complete the sentences about memory management.', 'Programs must be in [RAM] to run. If it is full, the operating system moves some data to [secondary storage]. This is called [virtual memory].', ['ROM', 'cache', 'the CPU'], 'Virtual memory is part of secondary storage used when RAM is full.', { level: 2 })],
    ],
  },
  {
    id: 'os.multitasking', where: OS, title: 'Multitasking', objective: 'Describe how an operating system lets several programs run at once.',
    misconception: 'One processor core runs many programs at exactly the same moment.',
    followups: [
      { text: 'How can one processor core seem to run a music player and a game at the same time?', model: 'The operating system gives each program a short turn on the processor and switches between them very quickly.' },
      { text: 'What would you notice if the operating system could not multitask?', model: 'You could only use one program at a time. Music would stop when you opened a browser.' },
    ],
    existing: [['1.5-0', 'original']],
    questions: [
      ['wording', mc('What is multitasking?', 'Running several programs by sharing processor time between them', ['Several people using one computer', 'Copying a file to several folders', 'Using a keyboard and a mouse together'], 'Each program gets a short turn on the processor. The switching is so quick that they seem to run together.')],
      ['scenario', mc('Sam listens to music while typing an essay on a computer with one processor core. How is this possible?', 'The operating system switches the processor between the two programs very quickly', ['The two programs are joined into one', 'The music plays from ROM without using the processor', 'The keyboard has its own processor for typing'], 'One core runs one instruction stream at a time, so the operating system shares its time.')],
      ['easier', tf('Multitasking lets you have a browser and a word processor open together.', true, 'The operating system shares processor time and memory between them.')],
      ['misconception', mc('A processor with one core has five programs open. How many programs is the core running at any one instant?', 'One', ['Five', 'Two', 'None, until four are closed'], 'The core works on one program at a time and switches between them many times each second.', { level: 2, misconception: 'A single core runs several programs at the same instant.' })],
      ['harder', written('Explain how an operating system uses both memory management and processor time to support multitasking.', 4, 'Each open program is given its own part of RAM, so its instructions and data stay ready and are not overwritten. The operating system then gives each program short turns on the processor and switches between them quickly, so they seem to run at the same time.', ['Each program is given its own part of RAM', 'So programs do not overwrite each other', 'Each program gets short turns on the processor', 'Fast switching makes them appear to run together'], { level: 3 })],
      ['application', mc('A video call stutters each time a pupil exports a large video. What is the most likely reason?', 'Both programs need a lot of processor time, so each gets a smaller share', ['The operating system has deleted the call', 'The driver for the camera has been removed', 'The video file is saved in the wrong folder'], 'Multitasking shares a limited resource. Two demanding programs leave less for each.', { level: 3 })],
    ],
  },
  {
    id: 'os.drivers', where: OS, title: 'Peripherals and drivers', objective: 'Explain the job of a device driver.',
    misconception: 'A driver is a piece of hardware, or the cable that connects a device.',
    followups: [
      { text: 'Why might a brand-new printer not work until something is installed?', model: 'The operating system needs a driver that translates its instructions into commands the printer understands.' },
      { text: 'Why do device makers release updated drivers?', model: 'To fix faults, improve performance, or make the device work with a new version of the operating system.' },
    ],
    existing: [['1.5-1', 'original']],
    questions: [
      ['wording', mc('What does a device driver do?', 'Translates between the operating system and a piece of hardware', ['Powers a piece of hardware', 'Stores the user’s files', 'Checks passwords'], 'Each device works differently. Its driver translates the operating system’s instructions.')],
      ['scenario', mc('Leah plugs in a new graphics tablet, but the computer does not respond to the pen. What should Leah try first?', 'Install the correct driver', ['Create a new user account', 'Defragment the drive', 'Rename the tablet’s folder'], 'Without the right driver, the operating system cannot communicate with the device.')],
      ['easier', tf('A device driver is a piece of software.', true, 'It is a program that lets the operating system use a device.')],
      ['misconception', mc('Which of these is a device driver?', 'A program that lets the operating system use a printer', ['The cable that joins a printer to a computer', 'The motor inside a printer', 'The person who sets up a printer'], 'A driver is software, not hardware.', { level: 2, misconception: 'A driver is hardware.' })],
      ['harder', multi('Which three of these are peripherals that an operating system manages?', ['Printer', 'Mouse', 'Webcam'], ['RAM', 'Web browser', 'Control unit'], 'Peripherals are devices outside the main computer, such as input, output and storage devices.', { level: 2 })],
      ['application', written('After an operating system update, a school’s interactive boards stop responding to touch. Explain the likely cause and a fix.', 2, 'The old driver may not work with the new version of the operating system. The technician should install an updated driver for the boards.', ['The driver is out of date or does not work with the new version', 'Install an updated driver'], { level: 3 })],
    ],
  },
  {
    id: 'os.interface', where: OS, title: 'User interfaces', objective: 'Describe the user interface that an operating system provides.',
    misconception: 'The operating system is only what you can see on the screen.',
    followups: [
      { text: 'Why might a network manager choose a command line instead of a graphical interface?', model: 'Commands are quick for someone who knows them, can be saved in a script and repeated, and use fewer resources.' },
      { text: 'What does an operating system do that you never see?', model: 'It manages memory, shares processor time, controls peripherals and checks permissions.' },
    ],
    questions: [
      ['original', mc('What is the user interface of an operating system?', 'The way a person gives instructions to the computer and sees results', ['The cable between the monitor and the computer', 'The memory that stores passwords', 'The part that connects to the internet'], 'It may be graphical, use typed commands, or use touch or voice.')],
      ['wording', mc('What do the letters GUI stand for?', 'Graphical user interface', ['General user internet', 'Graphical unit input', 'Guided user instructions'], 'A GUI uses windows, icons, menus and a pointer.')],
      ['scenario', mc('A network manager types one line to create 200 user accounts. Which type of interface is this?', 'Command-line interface', ['Graphical user interface', 'Touch interface', 'Voice interface'], 'Typed commands can do repeated jobs quickly.')],
      ['easier', tf('Icons and menus are part of a graphical user interface.', true, 'A GUI uses pictures and menus instead of typed commands.')],
      ['misconception', tf('If you cannot see any windows or icons, the computer has no operating system.', false, 'Many servers and embedded computers have an operating system without a graphical interface.', { misconception: 'The operating system is the desktop.' })],
      ['harder', group('Sort each feature under the type of interface it belongs to.', { 'Graphical user interface': ['Click an icon', 'Drag a window', 'Choose from a menu'], 'Command-line interface': ['Type an exact command', 'Run a saved script of commands'] }, 'A graphical interface is easier to learn. A command line is quick for experts and can repeat jobs.', { level: 2 })],
    ],
  },
  {
    id: 'os.files-users', where: OS, title: 'File and user management', objective: 'Describe how an operating system manages files and users.',
    misconception: 'File management and user management are the same job.',
    followups: [
      { text: 'Which jobs belong to file management, and which belong to user management?', model: 'File management: naming, moving, copying, deleting and organising files in folders. User management: accounts, passwords and what each user is allowed to do.' },
    ],
    questions: [
      ['original', mc('Which operating system function lets you rename, move and delete documents?', 'File management', ['User management', 'Memory management', 'Multitasking'], 'File management organises data on secondary storage into files and folders.')],
      ['wording', mc('Which operating system function controls accounts and access rights?', 'User management', ['File management', 'Memory management', 'Peripheral management'], 'User management decides who can sign in and what they may do.')],
      ['scenario', mc('A pupil tries to open the staff folder and sees “Access denied”. Which function stopped them?', 'User management', ['File management', 'Memory management', 'Multitasking'], 'The pupil’s account does not have permission to open the folder.')],
      ['harder', group('Sort each job under the function that does it.', { 'File management': ['Create a folder', 'Copy a document', 'Rename a photo'], 'User management': ['Check a password', 'Stop pupils installing programs', 'Create an account'] }, 'Files are about organising stored data. Users are about accounts and permissions.', { level: 2 })],
      ['misconception', mc('A user moves a document to another folder. What has the operating system’s file management done?', 'Changed where the document is organised in storage', ['Moved the document from RAM to ROM', 'Given the user a new account', 'Made the document smaller'], 'File management organises files. It does not change who may use them or their size.', { level: 2 })],
      ['application', written('A school wants each pupil to see only their own work. Describe how user management helps.', 2, 'Each pupil signs in with their own account. The operating system checks the account’s access rights and allows it to open only that pupil’s files.', ['Each pupil has an account or signs in', 'Access rights limit which files the account can open'], { level: 3 })],
    ],
  },
];

const data: Family[] = [
  {
    id: 'ks3.binary-denary', where: BINARY, title: 'Binary to denary', objective: 'Convert between binary and denary for whole numbers up to 255.',
    misconception: 'Reading the place values from left to right as 1, 2, 4, 8.',
    followups: [
      { text: 'Explain how you know that 1010 is even without converting it.', model: 'The last digit is worth 1. It is 0, so nothing odd is added.' },
      { text: 'Why do computers use binary?', model: 'Computer circuits have two states, on and off, which we write as 1 and 0.' },
    ],
    questions: [
      ['original', mc('What is the binary number 0101 in denary?', '5', ['101', '10', '3'], 'The place values are 8, 4, 2, 1. So 0101 is 4 + 1 = 5.')],
      ['wording', short('Convert binary 0110 to denary.', ['6/six'], '4 + 2 = 6.')],
      ['scenario', mc('Four lights show a door number in binary. Lights 1 and 2 are on and lights 3 and 4 are off: on, on, off, off. What is the door number?', '12', ['3', '2', '1100'], 'On, on, off, off is 1100. That is 8 + 4 = 12.', { level: 2 })],
      ['easier', mc('In a 4-bit binary number, what is the digit on the far right worth?', '1', ['2', '8', '0'], 'The place values from left to right are 8, 4, 2, 1.')],
      ['harder', short('Convert binary 01001101 to denary.', ['77'], '64 + 8 + 4 + 1 = 77.', { level: 3 })],
      ['misconception', mc('Alex says 1000 in binary is 1. What mistake has Alex made?', 'Alex read the place values from the wrong end', ['Alex added the digits in denary', 'Alex forgot that 0 is worth 1', 'There is no mistake'], 'The far left digit of four is worth 8, so 1000 is 8.', { level: 2, misconception: 'Place values start with 1 on the left.' })],
      ['application', mc('A game stores a player’s level in 4 bits. What is the highest level it can store?', '15', ['16', '8', '1111'], '1111 is 8 + 4 + 2 + 1 = 15.', { level: 3 })],
      ['wording', table('Complete the table.', ['Binary', 'Denary'], [['0011', '=3'], ['1001', '=9'], ['=0111', '7'], ['=1110', '14']], ['4', '11', '1011'], 'Add the place values 8, 4, 2 and 1 wherever there is a 1.', { level: 2 })],
    ],
  },
];

const logic: Family[] = [
  {
    id: 'ks3.gates', where: GATES, title: 'AND, OR and NOT', objective: 'Say what an AND, OR and NOT gate does.',
    misconception: 'OR means one input or the other, but not both.',
    followups: [
      { text: 'Describe something at home that needs AND, and something that needs OR.', model: 'AND: a microwave heats only if the door is shut and the start button is pressed. OR: a doorbell rings if the front or the back button is pressed.' },
      { text: 'Why is a NOT gate useful even though it has only one input?', model: 'It lets a circuit respond when something is not happening, for example when it is not light.' },
    ],
    questions: [
      ['original', mc('Which gate gives 1 only when both inputs are 1?', 'AND', ['OR', 'NOT'], 'AND needs every input to be 1.')],
      ['wording', mc('Which gate gives 1 when at least one input is 1?', 'OR', ['AND', 'NOT'], 'OR gives 1 if either input is 1, or if both are.')],
      ['scenario', mc('A car alarm sounds if a door opens or a window breaks. Which gate does it need?', 'OR', ['AND', 'NOT'], 'Either event on its own should sound the alarm.')],
      ['easier', mc('Which gate swaps 1 to 0 and 0 to 1?', 'NOT', ['AND', 'OR'], 'NOT gives the opposite of its one input.')],
      ['misconception', mc('Both inputs of an OR gate are 1. What is the output?', '1', ['0', '2'], 'In Boolean logic, OR includes the case where both inputs are 1.', { level: 2, misconception: 'OR gives 0 when both inputs are 1.' })],
      ['harder', mc('A = 1 and B = 0. What is NOT (A AND B)?', '1', ['0', '10'], 'A AND B is 0. NOT 0 is 1.', { level: 3 })],
      ['application', mc('A theme park ride starts only when every bar is locked and the operator presses the button. Which gate joins the two conditions?', 'AND', ['OR', 'NOT'], 'It would be unsafe to start with only one of them true.', { level: 2 })],
      ['wording', match('Match each gate to what it does.', [['AND', 'Gives 1 only if both inputs are 1'], ['OR', 'Gives 1 if at least one input is 1'], ['NOT', 'Gives the opposite of its input']], ['Always gives 1'], 'AND needs both, OR needs at least one, NOT reverses.', { level: 2 })],
    ],
  },
  {
    id: 'ks3.truth', where: TRUTH, title: 'Truth tables', objective: 'Complete a truth table for AND, OR and NOT.',
    misconception: 'A truth table shows what usually happens, not every possible case.',
    followups: [
      { text: 'How do you know that you have not missed a row in a truth table?', model: 'With two inputs there are 2 × 2 = 4 combinations. Count up in binary: 00, 01, 10, 11.' },
    ],
    questions: [
      ['original', table('Complete the truth table for A AND B.', ['A', 'B', 'A AND B'], [['0', '0', '=0'], ['0', '1', '=0'], ['1', '0', '=0'], ['1', '1', '=1']], [], 'AND gives 1 only in the row where both inputs are 1.')],
      ['wording', table('Complete the truth table for A OR B.', ['A', 'B', 'A OR B'], [['0', '0', '=0'], ['0', '1', '=1'], ['1', '0', '=1'], ['1', '1', '=1']], [], 'OR gives 0 only when both inputs are 0.')],
      ['easier', table('Complete the truth table for NOT A.', ['A', 'NOT A'], [['0', '=1'], ['1', '=0']], [], 'NOT gives the opposite.')],
      ['scenario', mc('A streetlight uses dark AND movement. Which row of its truth table turns the light on?', 'dark = 1, movement = 1', ['dark = 1, movement = 0', 'dark = 0, movement = 1', 'dark = 0, movement = 0'], 'AND gives 1 only when both inputs are 1.', { level: 2 })],
      ['misconception', mc('How many rows does a truth table for two inputs need, not counting the headings?', '4', ['2', '3', '8'], 'Every combination needs a row: 00, 01, 10 and 11.', { level: 2 })],
      ['harder', table('Complete the truth table for A AND (NOT B).', ['A', 'B', 'NOT B', 'A AND (NOT B)'], [['0', '0', '=1', '=0'], ['0', '1', '=0', '=0'], ['1', '0', '=1', '=1'], ['1', '1', '=0', '=0']], [], 'Work out NOT B first, then use AND.', { level: 3 })],
    ],
  },
];

const databases: Family[] = [
  {
    id: 'ks3.db-terms', where: TABLES, title: 'Tables, records and fields', objective: 'Use the words table, record, field and primary key correctly.',
    misconception: 'Mixing up records (rows) and fields (columns).',
    followups: [
      { text: 'Why should a pupil’s name not be used as the primary key?', model: 'Two pupils may have the same name. A primary key must be different for every record.' },
      { text: 'In a table of films, give one example of a field and describe one record.', model: 'A field could be Title or Year. One record is all the data about a single film.' },
    ],
    questions: [
      ['original', mc('In a database table, what is a record?', 'All the data about one item, in one row', ['One column of data', 'The name of the table', 'A list of every table'], 'A record is a row. A field is a column.')],
      ['wording', mc('In a database table, what is a field?', 'One type of data, in one column', ['One row of data', 'The whole table', 'A search result'], 'A field holds one kind of data, such as Surname, for every record.')],
      ['scenario', mc('A vet stores the name, species and age of 40 animals in one table. How many records are there?', '40', ['3', '43', '120'], 'There is one record for each animal. Name, species and age are the fields.')],
      ['easier', tf('A database table is made of records and fields.', true, 'Records are the rows and fields are the columns.')],
      ['misconception', mc('A table has the headings Title, Artist and Year. It has 12 rows of data below them. Which is correct?', '3 fields and 12 records', ['12 fields and 3 records', '3 records and 36 fields', '15 records'], 'Headings name the fields. Each row below is a record.', { level: 2, misconception: 'Records are columns.' })],
      ['harder', mc('Which field is the best primary key for a table of pupils?', 'PupilID', ['Surname', 'DateOfBirth', 'FormGroup'], 'A primary key must be unique for every record.', { level: 2 })],
      ['application', match('Match each term to its example from a library table.', [['Field', 'Genre'], ['Record', 'All the details of one book'], ['Primary key', 'BookID, different for every book'], ['Table', 'Every book in the library']], [], 'Think: one column, one row, the unique field, the whole grid.', { level: 2 })],
    ],
  },
  {
    id: 'ks3.select', where: SELECT, title: 'SELECT, FROM and WHERE', objective: 'Read and write simple SQL queries.',
    misconception: 'SELECT chooses the records and WHERE chooses the fields.',
    followups: [
      { text: 'Explain the job of each line: SELECT, FROM and WHERE.', model: 'SELECT names the fields to show. FROM names the table. WHERE gives the condition that a record must meet.' },
      { text: 'What would happen if you left out the WHERE line?', model: 'The query would show every record in the table.' },
    ],
    questions: [
      ['original', mc('In SQL, what does SELECT choose?', 'The fields to show', ['The table to use', 'The records to keep', 'The order of the results'], 'SELECT names fields, FROM names the table and WHERE filters the records.')],
      ['wording', mc('Which SQL keyword filters the records?', 'WHERE', ['SELECT', 'FROM', 'TABLE'], 'WHERE gives a condition. Only records that meet it are shown.')],
      ['scenario', mc('A zoo has a table called tblAnimals. Which query shows the names of animals older than 10?', 'SELECT Name FROM tblAnimals WHERE Age > 10', ['SELECT Age FROM tblAnimals WHERE Name > 10', 'SELECT tblAnimals FROM Name WHERE Age > 10', 'SELECT Name WHERE Age > 10 FROM tblAnimals'], 'Field after SELECT, table after FROM, condition after WHERE.', { level: 2 })],
      ['easier', gaps('Complete the query so that it shows every film title.', '[SELECT] Title [FROM] tblFilms', ['WHERE', 'SHOW'], 'SELECT names the field and FROM names the table.')],
      ['misconception', mc('What does this query show? SELECT Title FROM tblFilms WHERE Year = 2020', 'Only the titles of films from 2020', ['Every detail of films from 2020', 'The year of every film', 'Every title in the table'], 'WHERE picks the records. SELECT picks which fields of those records are shown.', { level: 2, misconception: 'WHERE chooses which fields are shown.' })],
      ['harder', mc('Which query shows the product and price of items that cost less than £5?', 'SELECT Product, Price FROM tblProducts WHERE Price < 5', ['SELECT Product AND Price FROM tblProducts WHERE Price < 5', 'SELECT Product, Price FROM tblProducts WHERE Price > 5', "SELECT Product, Price FROM tblProducts WHERE 'Price' < 5"], 'Separate field names with a comma. Less than is <.', { level: 3 })],
      ['wording', gaps('Complete the query so that it finds games with the genre Puzzle.', "SELECT Title FROM tblGames [WHERE] Genre [=] ['Puzzle']", ['SELECT', '>', 'tblGames'], 'Text values go inside quotation marks.', { level: 2 })],
    ],
  },
];

export const families: Family[] = [...os, ...data, ...logic, ...databases];
