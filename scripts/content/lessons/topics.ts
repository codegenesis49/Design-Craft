// Read and Learn pages for the curriculum library, and the KS3 unit.
import type { TopicPage } from './kit';

export const ks3 = {
  unit: { id: 'ks3-computing', course: 'ks3', code: 'KS3', title: 'Computing' },
  topics: [
    { id: 'ks3-data', code: 'KS3.D', title: 'Data and binary', colour: '#059669', points: [['KS3.1', 'Binary and denary']] },
    { id: 'ks3-logic', code: 'KS3.L', title: 'Boolean logic', colour: '#9333EA', points: [['KS3.2', 'AND, OR and NOT gates'], ['KS3.3', 'Truth tables']] },
    { id: 'ks3-databases', code: 'KS3.B', title: 'Databases and SQL', colour: '#D97706', points: [['KS3.4', 'Tables, records and fields'], ['KS3.5', 'SELECT, FROM and WHERE']] },
  ],
};

export const pages: TopicPage[] = [
  {
    unit: 'j277-p1', spec: '1.5.1', title: 'Operating systems',
    body: {
      intro: 'An operating system is the system software that manages a computer’s hardware and lets you run programs.',
      sections: [
        { heading: 'Between you and the hardware', text: 'Applications do not control the hardware themselves. They ask the operating system, which passes instructions to the processor, memory and devices.', art: 'os-layers' },
        { heading: 'User interface', text: 'The user interface is how you give instructions and see results. A graphical user interface (GUI) uses windows, icons and menus. A command-line interface uses typed commands. Phones use touch, and some devices use voice.' },
        { heading: 'Memory management and multitasking', text: 'Each open program is given its own part of RAM. When a program closes, its memory is freed.\n\nMultitasking means that several programs are open together. The operating system gives each one short turns on the processor and switches so quickly that they seem to run at once.' },
        { heading: 'When RAM is full', text: 'The operating system moves data that is not in use to an area of secondary storage called virtual memory. Programs stay open, but the computer slows down because secondary storage is much slower to access than RAM.', art: 'virtual-memory' },
        { heading: 'Peripherals and drivers', text: 'Peripherals are devices such as printers, mice and webcams. A device driver is a program that translates between the operating system and one kind of device.' },
        { heading: 'User and file management', text: 'User management controls accounts, passwords and access rights. File management names, organises, moves, copies and deletes files.', table: { head: ['File management', 'User management'], rows: [['Create a folder', 'Create an account'], ['Rename a document', 'Check a password'], ['Copy a photo', 'Stop a user opening a folder']] } },
      ],
      vocab: [['Operating system', 'System software that manages hardware and runs programs'], ['Device driver', 'Software that lets the operating system use a device'], ['Multitasking', 'Running several programs by sharing processor time'], ['Peripheral', 'A device connected to the computer, such as a printer'], ['Virtual memory', 'Part of secondary storage used when RAM is full'], ['Access rights', 'What a user is allowed to open or change']],
      links: [{ title: 'Memory lab in SystemsCraft', url: '#/systemscraft/memory' }, { title: 'Operating system lab', url: '#/systemscraft/os' }],
    },
    guidance: { misconceptions: ['The operating system is the desktop.', 'Virtual memory is extra RAM and makes the computer faster.', 'A driver is hardware.', 'One processor core runs several programs at the same instant.'], teaching: ['Use the headings in the specification: user interface, memory management and multitasking, peripheral management and drivers, user management, file management.', 'In exam answers, ask pupils to describe what the operating system does, then say why it matters in the scenario.'] },
  },
  {
    unit: 'j277-p2', spec: '2.4.1', title: 'Boolean logic',
    body: {
      intro: 'Logic gates are the building blocks of a processor. Each one takes inputs of 1 or 0 and gives an output of 1 or 0.',
      sections: [
        { heading: 'AND, OR and NOT', text: 'AND gives 1 only when both inputs are 1. OR gives 1 when at least one input is 1. NOT gives the opposite of its input.', art: 'gates' },
        { heading: 'Truth tables', text: 'A truth table lists every combination of inputs and the output for each one. Two inputs need 4 rows and three inputs need 8.', table: { head: ['A', 'B', 'A AND B', 'A OR B'], rows: [['0', '0', '0', '0'], ['0', '1', '0', '1'], ['1', '0', '0', '1'], ['1', '1', '1', '1']] } },
        { heading: 'Combining gates', text: 'Work out brackets first, and add a column for each step. For A AND (NOT B), fill in NOT B before the final column.', table: { head: ['A', 'B', 'NOT B', 'A AND (NOT B)'], rows: [['0', '0', '1', '0'], ['0', '1', '0', '0'], ['1', '0', '1', '1'], ['1', '1', '0', '0']] } },
      ],
      vocab: [['Logic gate', 'A circuit that gives one output from its inputs'], ['Truth table', 'A table of every input combination and its output'], ['Boolean', 'Having only two values, true or false']],
      links: [{ title: 'Challenges in LogicCraft', url: '#/systemscraft/logic' }],
    },
    guidance: { misconceptions: ['OR gives 0 when both inputs are 1.', 'NOT needs two inputs.'], teaching: ['Insist on counting up in binary to fill in the input columns.'] },
  },
  {
    unit: 'ks3-computing', spec: 'KS3.1', title: 'Binary and denary',
    body: {
      intro: 'Computers store everything as binary: numbers made only from 1s and 0s.',
      sections: [
        { heading: 'Why binary?', text: 'Computer circuits have two states, on and off. We write them as 1 and 0. Each one is called a bit.' },
        { heading: 'Place values', text: 'In denary, places are worth 1, 10 and 100. In binary, each place is worth twice the one to its right: 1, 2, 4, 8.', table: { head: ['8', '4', '2', '1', 'Denary'], rows: [['0', '1', '0', '1', '4 + 1 = 5'], ['1', '0', '1', '0', '8 + 2 = 10'], ['1', '1', '1', '1', '8 + 4 + 2 + 1 = 15']] } },
        { heading: 'Changing denary to binary', text: 'Start with the largest place value that fits. For 13, take 8, which leaves 5. Take 4, which leaves 1. Take 1. So 13 is 1101.' },
      ],
      vocab: [['Binary', 'A number system that uses only 0 and 1'], ['Denary', 'Our everyday number system, with digits 0 to 9'], ['Bit', 'One binary digit, 0 or 1'], ['Byte', '8 bits']], links: [],
    },
    guidance: { misconceptions: ['Place values start with 1 on the left.', '10 in binary is ten.'], teaching: ['Write the place values above every number until pupils no longer need them.'] },
  },
  {
    unit: 'ks3-computing', spec: 'KS3.2', title: 'AND, OR and NOT gates',
    body: {
      intro: 'A logic gate makes a simple decision. Its inputs and output are either 1 (true) or 0 (false).',
      sections: [
        { heading: 'The three gates', text: 'AND: both inputs must be 1.\n\nOR: at least one input must be 1. Both is fine too.\n\nNOT: swaps 1 and 0.', art: 'gates' },
        { heading: 'A smart streetlight', text: 'The light should come on only when it is dark and something moves. Both must be true, so we use an AND gate.', art: 'streetlight' },
      ],
      vocab: [['Input', 'A value that goes into a gate'], ['Output', 'The value that comes out'], ['Logic gate', 'A circuit that decides its output from its inputs'], ['Boolean', 'True or false']],
      links: [{ title: 'Build the streetlight in LogicCraft', url: '#/systemscraft/logic/streetlight' }],
    },
    guidance: { misconceptions: ['OR means one or the other, but not both.'], teaching: ['Act out the gates with pupils as inputs.', 'Ask for everyday examples before showing symbols.'] },
  },
  {
    unit: 'ks3-computing', spec: 'KS3.3', title: 'Truth tables',
    body: {
      intro: 'A truth table shows what a gate or circuit does for every possible input.',
      sections: [
        { heading: 'Every combination', text: 'Two inputs have four combinations. Count up in binary so that you never miss one: 00, 01, 10, 11.', table: { head: ['A', 'B', 'A AND B', 'A OR B'], rows: [['0', '0', '0', '0'], ['0', '1', '0', '1'], ['1', '0', '0', '1'], ['1', '1', '1', '1']] } },
        { heading: 'NOT', text: 'NOT has only one input, so its table has two rows.', table: { head: ['A', 'NOT A'], rows: [['0', '1'], ['1', '0']] } },
      ],
      vocab: [['Truth table', 'A table of every input combination and its output']], links: [{ title: 'Truth table lab', url: '#/systemscraft/logic/truth-tables' }],
    },
    guidance: { misconceptions: ['A truth table only shows what usually happens.'], teaching: ['Link the four rows to counting in binary.'] },
  },
  {
    unit: 'ks3-computing', spec: 'KS3.4', title: 'Tables, records and fields',
    body: {
      intro: 'A database is an organised store of data. Data about one kind of thing is kept in a table.',
      sections: [
        { heading: 'Parts of a table', text: 'A field is a column. It holds one type of data, such as Title.\n\nA record is a row. It holds everything about one item.', art: 'table-anatomy' },
        { heading: 'Primary key', text: 'A primary key is a field that is different for every record, such as an ID number. Names are not good primary keys because two people can share a name.' },
      ],
      vocab: [['Database', 'An organised store of data'], ['Table', 'Data about one kind of thing, in rows and columns'], ['Record', 'All the data about one item: a row'], ['Field', 'One type of data: a column'], ['Primary key', 'A field that is unique for every record']], links: [],
    },
    guidance: { misconceptions: ['Records are columns.', 'The heading row is a record.'], teaching: ['Have pupils point to one field and one record in a real table every lesson.'] },
  },
  {
    unit: 'ks3-computing', spec: 'KS3.5', title: 'SELECT, FROM and WHERE',
    body: {
      intro: 'SQL is a language for asking a database questions. Each question is called a query.',
      sections: [
        { heading: 'Choosing fields', text: 'SELECT names the fields to show. FROM names the table. Put a comma between fields.', code: 'SELECT Title, Genre\nFROM tblGames' },
        { heading: 'Choosing records', text: 'WHERE keeps only the records that match a condition. Text needs quotation marks and numbers do not.', code: "SELECT Title\nFROM tblGames\nWHERE Genre = 'Puzzle'", art: 'sql-anatomy' },
        { heading: 'Comparing', text: 'Use these symbols in a condition.', table: { head: ['Symbol', 'Meaning', 'Example'], rows: [['=', 'equal to', "Genre = 'Puzzle'"], ['<', 'less than', 'Price < 10'], ['>', 'greater than', 'Score > 800'], ['>=', 'greater than or equal to', 'Age >= 12']] } },
      ],
      vocab: [['SQL', 'Structured Query Language'], ['Query', 'A question for a database'], ['Condition', 'A test that is true or false for each record']], links: [{ title: 'Practise in SQLCraft', url: '#/sqlcraft' }],
    },
    guidance: { misconceptions: ['WHERE chooses which columns are shown.', 'Numbers need quotation marks.'], teaching: ['Ask “fields or records?” each time a query changes.'] },
  },
];
