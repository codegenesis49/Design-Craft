// Writes supabase/migrations/20261231090100_topic_introductions.sql:
//
//   npx vite-node scripts/content/curriculum/topic-introductions.ts
//
// A short introduction for every topic that has none. Each says what the topic
// is, why it matters and where pupils meet it, then what they will learn and
// how the topic divides up. The specification points themselves come from the
// database, so no reference is written here. All of them arrive as drafts.
import fs from 'node:fs';
import path from 'node:path';
import type { TopicBody } from '../../../src/lessons/TopicBody';
import { compare, p, remember, section } from './kit';

type Intro = {
  topic: string; title: string; lead: string; what: string; why: string; where: string[]; learn: string[];
  /** Its main types or parts: a heading row, then one row for each. */
  parts: [string, [string, string], [string, string][]];
  vocab?: [string, string][]; words?: string[]; remember: string[];
};
const list: Intro[] = [
  {
    topic: '1.1', title: 'Introduction to systems architecture', lead: 'Every computer follows instructions. This topic explains the part that does the work: the processor.',
    what: 'Systems architecture is how the parts inside a computer are arranged and how they work together. At the centre is the CPU, which carries out instructions one after another at great speed.',
    why: 'Knowing how a CPU works explains why one computer is faster than another, and why some devices need only a small, simple processor.',
    where: ['Laptops, phones and games consoles', 'Washing machines, ovens and central heating controls', 'Cars, which hold many small computers'],
    learn: ['Describe what happens in the fetch-execute cycle', 'Name the parts of a CPU and say what each one does', 'Explain how clock speed, cache and cores affect performance', 'Recognise an embedded system and say why it is used'],
    parts: ['Three ideas to look out for', ['Idea', 'The question it answers'], [['CPU architecture', 'What is inside the processor?'], ['CPU performance', 'What makes it faster?'], ['Embedded systems', 'What if a computer has only one job?']]],
    vocab: [['CPU', 'Central processing unit. The part of a computer that carries out instructions.'], ['Register', 'A tiny, very fast store inside the CPU.'], ['Embedded system', 'A computer built into a larger device to do one job.']],
    remember: ['The CPU fetches, decodes and executes instructions.', 'Embedded systems are computers built into other devices.'],
  },
  {
    topic: '1.2', title: 'Introduction to memory and storage', lead: 'Computers must keep programs and data somewhere, and turn all of it into 0s and 1s.',
    what: 'Memory holds what the computer is using now. Storage keeps files when the power is off. Everything in both is held as binary, which uses only 0 and 1.',
    why: 'The kind of memory and storage a device has affects its speed, its price and how much it can hold. Knowing how data is represented lets you work out file sizes and choose good settings.',
    where: ['Saving photos on a phone', 'Streaming music, which uses compressed sound', 'Choosing a laptop with enough memory'],
    learn: ['Compare RAM, ROM and virtual memory', 'Choose suitable secondary storage and give reasons', 'Convert between units, binary, denary and hexadecimal', 'Explain how text, images and sound are stored', 'Compare lossy and lossless compression'],
    parts: ['Memory or storage?', ['Type', 'What it is for'], [['Primary storage', 'Programs and data in use now'], ['Secondary storage', 'Files kept for later, with the power off']]],
    vocab: [['Binary', 'A number system that uses only 0 and 1.'], ['Volatile', 'Loses its contents when the power is turned off.'], ['Compression', 'Making a file smaller.']],
    remember: ['RAM is volatile. Secondary storage is not.', 'All data in a computer is stored in binary.'],
  },
  {
    topic: '1.3', title: 'Introduction to computer networks', lead: 'A computer can do far more when it is joined to others.',
    what: 'A network is two or more computers connected so that they can share data. The devices agree on rules, called protocols, so that each one understands the others.',
    why: 'Networks let people share files, printers and an internet connection. They also bring costs and risks, so they must be planned.',
    where: ['School and office networks', 'Home Wi-Fi', 'The internet, which joins networks around the world'],
    learn: ['Tell a LAN from a WAN', 'Compare star and mesh topologies', 'Say what each piece of network hardware does', 'Compare wired and wireless connections', 'Explain what protocols and layers are for'],
    parts: ['Two sizes of network', ['Type', 'What it covers'], [['LAN', 'One site, such as a school'], ['WAN', 'A large area, such as several cities']]],
    vocab: [['Network', 'Computers connected so that they can share data.'], ['Topology', 'The way the devices in a network are arranged.'], ['Protocol', 'A set of rules for sending data.']],
    remember: ['A LAN covers one site. A WAN covers a large area.', 'Protocols are rules that every device follows.'],
  },
  {
    topic: '1.4', title: 'Introduction to network security', lead: 'Anything connected to a network can be attacked. This topic is about the attacks and the defences.',
    what: 'Network security means protecting computers, networks and data from people and programs that try to damage, steal or block them.',
    why: 'An attack can cost money, stop a service or expose private details. Many attacks work because a person was tricked, so knowing the signs protects you too.',
    where: ['Fake emails that ask for a password', 'Online shops that must protect card details', 'Schools that decide who can open which files'],
    learn: ['Describe the main types of attack', 'Explain how each attack works and what it aims to do', 'Match a method of prevention to a threat'],
    parts: ['Attack and defence', ['Part', 'What you study'], [['Threats', 'How attacks happen'], ['Prevention', 'How to reduce the risk']]],
    vocab: [['Malware', 'Software made to cause harm.'], ['Social engineering', 'Tricking a person into giving away information.'], ['Encryption', 'Scrambling data so that only someone with the key can read it.']],
    remember: ['Many attacks target people, not machines.', 'No single defence stops every threat.'],
  },
  {
    topic: '1.5', title: 'Introduction to systems software', lead: 'Before you open an app, other software is already running.',
    what: 'Systems software runs and looks after the computer itself. The operating system controls the hardware. Utility software does housekeeping jobs.',
    why: 'Without an operating system, each program would have to control the hardware on its own. Utilities keep the computer safe, tidy and quick.',
    where: ['Windows, macOS, Android and iOS', 'Tools that compress or encrypt files', 'Logging in to your own account at school'],
    learn: ['Describe what an operating system does', 'Explain why each of its jobs is needed', 'Say what encryption, defragmentation and compression utilities do'],
    parts: ['Two kinds of systems software', ['Type', 'What it does'], [['Operating system', 'Controls the hardware and runs programs'], ['Utility software', 'Does one maintenance job']]],
    vocab: [['Operating system', 'Software that controls the computer and runs other programs.'], ['Utility software', 'A program that helps to look after the computer.'], ['User interface', 'The way a person and a computer communicate.']],
    remember: ['The operating system manages the hardware.', 'A utility does one job to look after the computer.'],
  },
  {
    topic: '1.6', title: 'Introduction to the impacts of digital technology', lead: 'New technology solves problems and creates new ones.',
    what: 'This topic is about how digital technology affects people, the law, culture and the environment. The same product can help one group and harm another.',
    why: 'People who design and use technology have to weigh up its effects. In an exam, a good answer looks at more than one side.',
    where: ['Social media and online privacy', 'Old phones and computers thrown away', 'Copying music, images or software'],
    learn: ['Discuss ethical, legal, cultural, environmental and privacy issues', 'Say what the main laws are for', 'Compare open source and proprietary licences'],
    parts: ['Kinds of issue', ['Kind', 'What it asks'], [['Ethical', 'Is it right?'], ['Legal', 'Is it allowed?'], ['Cultural', 'How does it change the way people live?'], ['Environmental', 'What does it do to the planet?'], ['Privacy', 'Who can see your information?']]],
    vocab: [['Stakeholder', 'A person or group affected by something.'], ['Licence', 'Permission that says how software may be used.'], ['Digital divide', 'The gap between people who have access to technology and people who do not.']],
    remember: ['Think about who gains and who loses.', 'Something can be legal and still be unfair.'],
  },
  {
    topic: '2.1', title: 'Introduction to algorithms', lead: 'Before a computer can solve a problem, a person must plan the steps.',
    what: 'An algorithm is a set of steps, in order, that solves a problem. It is a plan. It is not yet a program.',
    why: 'A clear algorithm is easier to check, to improve and to turn into code. It also lets you compare two ways of solving the same problem.',
    where: ['A route planner finding the quickest way', 'A shop website sorting products by price', 'A recipe, which is an algorithm for a person'],
    learn: ['Use abstraction, decomposition and algorithmic thinking', 'Read and write pseudocode and flowcharts', 'Trace an algorithm to see what it does', 'Explain and carry out standard searches and sorts'],
    parts: ['Two ways to show an algorithm', ['Way', 'What it looks like'], [['Flowchart', 'Shapes joined by arrows'], ['Pseudocode', 'Short lines that read like code']]],
    vocab: [['Algorithm', 'A set of steps, in order, that solves a problem.'], ['Decomposition', 'Breaking a problem into smaller parts.'], ['Abstraction', 'Leaving out details that are not needed.']],
    remember: ['An algorithm is a plan, not a program.', 'Trace an algorithm to check that it works.'],
  },
  {
    topic: '2.2', title: 'Introduction to programming fundamentals', lead: 'Most programs are built from the same few ideas.',
    what: 'Programming means writing instructions that a computer can follow. You store data in variables, make decisions and repeat steps.',
    why: 'Once you know these ideas, you can read and write programs in almost any language.',
    where: ['A game that keeps score', 'A cash machine that checks a PIN', 'A form that adds up the cost of an order'],
    learn: ['Use variables, constants, input and output', 'Use sequence, selection and iteration', 'Choose the right data type', 'Work with strings, files, arrays, records and SQL', 'Write subprograms'],
    parts: ['Three building blocks', ['Block', 'What it does'], [['Sequence', 'Runs steps in order'], ['Selection', 'Chooses between paths'], ['Iteration', 'Repeats steps']]],
    vocab: [['Variable', 'A named store whose value can change.'], ['Selection', 'Choosing what to do next, using a condition.'], ['Iteration', 'Repeating steps.']],
    remember: ['Every program uses sequence, selection or iteration.', 'Choose a data type that fits the data.'],
  },
  {
    topic: '2.3', title: 'Introduction to producing robust programs', lead: 'A program must cope with mistakes, not only with perfect users.',
    what: 'A robust program keeps working when something unexpected happens. You plan for mistakes, then test to find any that are left.',
    why: 'Real users press the wrong key and leave boxes empty. A program that stops or gives a wrong answer can lose data and trust.',
    where: ['A sign-up form that rejects an impossible date', 'A login that allows only three attempts', 'An app that is tested before its release'],
    learn: ['Plan for misuse, using validation and authentication', 'Write programs that are easy to maintain', 'Find syntax and logic errors', 'Choose normal, boundary, invalid and erroneous test data'],
    parts: ['Before and after', ['Part', 'What it does'], [['Defensive design', 'Stops problems before they happen'], ['Testing', 'Finds the problems that remain']]],
    vocab: [['Validation', 'Checking that data is sensible before it is used.'], ['Syntax error', 'Code that breaks the rules of the language.'], ['Logic error', 'Code that runs but gives the wrong result.']],
    remember: ['Design for mistakes, then test for them.', 'A program can run and still be wrong.'],
  },
  {
    topic: '2.4', title: 'Introduction to Boolean logic', lead: 'Every decision a computer makes comes down to true or false.',
    what: 'Boolean logic works with two values, true and false, or 1 and 0. Logic gates combine these values to give one result.',
    why: 'Gates are the building blocks of every processor. The same logic is used in the conditions you write in a program.',
    where: ['A car alarm that sounds if a door OR a window opens', 'A machine that starts only if the guard is down AND the button is pressed', 'A search that uses AND, OR and NOT'],
    learn: ['Draw and recognise AND, OR and NOT gates', 'Complete a truth table', 'Combine gates in a logic diagram', 'Write a logic expression for a problem'],
    parts: ['The three gates', ['Gate', 'When the output is 1'], [['AND', 'Both inputs are 1'], ['OR', 'At least one input is 1'], ['NOT', 'The input is 0']]],
    vocab: [['Logic gate', 'A part of a circuit that gives one output from its inputs.'], ['Truth table', 'A table that shows the output for every set of inputs.']],
    remember: ['AND needs both. OR needs at least one. NOT swaps the value.', 'A truth table must list every combination of inputs.'],
  },
  {
    topic: '2.5', title: 'Introduction to programming languages and IDEs', lead: 'People write code in words. Processors understand only binary.',
    what: 'Programming languages let people write instructions. A translator turns those instructions into machine code. An IDE is the software that programmers use to write and test their code.',
    why: 'The choice of language and translator affects how quickly a program is written, how fast it runs and how it is shared.',
    where: ['Python lessons', 'Games that must run quickly', 'The editor you use to write and run your code'],
    learn: ['Compare high-level and low-level languages', 'Compare compilers and interpreters', 'Describe the tools in an IDE and say how each one helps'],
    parts: ['Two kinds of translator', ['Translator', 'How it works'], [['Compiler', 'Translates the whole program at once'], ['Interpreter', 'Translates and runs one line at a time']]],
    vocab: [['High-level language', 'A language that is close to English, such as Python.'], ['Machine code', 'Binary instructions that a CPU can run.'], ['IDE', 'Integrated development environment. Software with tools for writing and testing programs.']],
    remember: ['A CPU runs only machine code.', 'An IDE brings the tools together in one place.'],
  },
  {
    topic: 'r050-ta2', title: 'Introduction to human computer interfaces', lead: 'Every time you tap, type or speak to a device, you use an interface.',
    what: 'A human computer interface, or HCI, is how a person and a device communicate. It includes what you see, what you hear and how you give instructions.',
    why: 'A good interface is quick to learn and hard to get wrong. A poor one wastes time, and can shut some people out.',
    where: ['Self-service tills in shops', 'Apps on a phone', 'Controls on an oven or a heating system'],
    learn: ['Explain why an application area needs an HCI', 'Describe how hardware limits an interface', 'Describe how the operating system and platform affect it', 'Choose suitable interaction methods for a user'],
    parts: ['What shapes an interface', ['Part', 'What you think about'], [['Purpose', 'Who uses it, and for what?'], ['Hardware', 'Screen size, resolution, memory and power'], ['Software', 'Operating system and platform'], ['Interaction', 'Touch, voice, gesture and other methods']]],
    words: ['hci', 'interface', 'application-area', 'interaction-method', 'display-size', 'digital-platform'], remember: ['An HCI is how a person and a device communicate.', 'Choose the interface to fit the user, the device and the place.'],
  },
  {
    topic: 'r050-ta3', title: 'Introduction to data and testing', lead: 'Good decisions need good data, and good products need testing.',
    what: 'Data is raw facts. It becomes information when it has a meaning. This topic follows data from collection to storage, then looks at how a finished product is tested.',
    why: 'Wrong data leads to wrong decisions. Checking data as it is entered, and testing before release, saves time and money.',
    where: ['Online forms and questionnaires', 'Shop databases', 'Testing an app before it is released'],
    learn: ['Explain the difference between data and information', 'Choose data types, validation tools and verification tools', 'Compare ways to collect and store data', 'Plan tests, using suitable test data'],
    parts: ['The journey of data', ['Stage', 'What happens'], [['Collect', 'Get data from people, devices or other sources'], ['Check', 'Use validation and verification'], ['Store', 'Keep it in a suitable place'], ['Test', 'Check that the product works']]],
    words: ['data', 'information', 'data-type', 'validation', 'verification', 'testing', 'test-data'], remember: ['Information is data with meaning.', 'Validation checks that data is sensible. Verification checks that it was copied correctly.'],
  },
  {
    topic: 'r050-ta4', title: 'Introduction to cyber-security and legislation', lead: 'People, businesses and governments all have data worth stealing.',
    what: 'Cyber-security means protecting devices, networks and data from attack, damage and unauthorised access. Legislation is the set of laws that says what people and organisations must do.',
    why: 'An attack can cost money, reputation and trust. The law protects people and gives organisations duties to follow.',
    where: ['Messages that pretend to be from a bank', 'Fingerprint and face recognition on phones', 'Websites that ask how they may use your data'],
    learn: ['Describe the main threats and who carries them out', 'Explain the impacts on people and organisations', 'Choose physical and logical prevention measures', 'Say what each law is for'],
    parts: ['Four parts', ['Part', 'The question it answers'], [['Threats', 'What could go wrong?'], ['Impacts', 'What harm would it do?'], ['Prevention', 'How can it be stopped?'], ['Legislation', 'What does the law say?']]],
    words: ['cyber-security', 'threat', 'malware', 'social-engineering', 'impact', 'prevention-measure', 'legislation'], remember: ['Match each prevention measure to the threat it reduces.', 'Physical measures protect equipment. Logical measures use software.'],
  },
  {
    topic: 'r050-ta5', title: 'Introduction to digital communications', lead: 'The best message fails if it reaches the wrong people in the wrong way.',
    what: 'Digital communications use technology to share information. Presentations, videos, infographics and social media posts are examples.',
    why: 'Each type suits a different purpose and audience. Choosing well means that people see the message, understand it and act on it.',
    where: ['A charity poster shared online', 'A video call between two offices', 'A shop sending offers to its customers'],
    learn: ['Choose a type of communication for a purpose', 'Choose suitable software and devices', 'Compare distribution channels and connections', 'Explain how the audience affects the design'],
    parts: ['Questions to ask first', ['Question', 'What it decides'], [['Who is it for?', 'Words, images and style'], ['What is it for?', 'The type of communication'], ['How will they get it?', 'The distribution channel'], ['What will they view it on?', 'Size and layout']]],
    words: ['digital-communication', 'multimedia', 'infographic', 'distribution-channel', 'connectivity', 'demographics', 'target-audience'], remember: ['Start with the audience and the purpose.', 'A distribution channel is how the message reaches people.'],
  },
  {
    topic: 'r050-ta6', title: 'Introduction to the Internet of Everything', lead: 'Everyday objects now collect data and talk to each other.',
    what: 'The Internet of Everything, or IoE, connects people, processes, data and things. Sensors collect data, and the connected devices and people act on it.',
    why: 'It can save time, energy and money, and can even save lives. It also raises questions about privacy, cost and what happens if it fails.',
    where: ['Smart heating and lights at home', 'Watches that track health', 'Traffic lights that respond to traffic', 'Factories and farms'],
    learn: ['Describe the four pillars of the IoE', 'Explain how the pillars work together', 'Describe how it is used in everyday life', 'Discuss its advantages and disadvantages'],
    parts: ['The four pillars', ['Pillar', 'What it means'], [['People', 'The users who are connected'], ['Processes', 'How the right information reaches the right place'], ['Data', 'The facts that are collected'], ['Things', 'The connected objects and sensors']]],
    words: ['ioe', 'iot', 'four-pillars', 'pillar-people', 'pillar-processes', 'pillar-data', 'pillar-things', 'sensor'], remember: ['The four pillars are people, processes, data and things.', 'The IoT is about things. The IoE is wider.'],
  },
  {
    topic: 'ks3-data', title: 'Introduction to data and binary', lead: 'Inside a computer, everything is a pattern of 0s and 1s.',
    what: 'Binary is a way of writing numbers with only two digits. We normally use denary, which has ten digits, 0 to 9.',
    why: 'A computer is made of tiny switches that are on or off. Binary matches this exactly, so all data is stored in binary.',
    where: ['Numbers, text, pictures and music on any device'], learn: ['Explain why computers use binary', 'Change a binary number to denary', 'Change a denary number to binary'],
    parts: ['Two number systems', ['System', 'Digits it uses'], [['Binary', '0 and 1'], ['Denary', '0 to 9']]],
    vocab: [['Bit', 'One binary digit, 0 or 1.'], ['Denary', 'The everyday number system, with ten digits.']], remember: ['Binary uses only 0 and 1.', 'Each place in a binary number is worth twice the one to its right.'],
  },
  {
    topic: 'ks3-logic', title: 'Introduction to Boolean logic', lead: 'Computers make decisions with three simple rules.',
    what: 'Boolean logic uses true and false. Logic gates take one or two inputs and give one output.',
    why: 'Millions of gates, joined together, make a processor. You use the same rules when you write IF statements.',
    where: ['A light that turns on when it is dark AND someone moves', 'A bell with a button at the front OR the back'], learn: ['Say what AND, OR and NOT gates do', 'Complete a truth table for each gate'],
    parts: ['The three gates', ['Gate', 'When the output is 1'], [['AND', 'Both inputs are 1'], ['OR', 'At least one input is 1'], ['NOT', 'The input is 0']]],
    vocab: [['Input', 'A value that goes in.'], ['Output', 'The value that comes out.'], ['Truth table', 'A table that shows the output for every set of inputs.']], remember: ['AND needs both inputs. OR needs at least one.', 'NOT swaps the value.'],
  },
  {
    topic: 'ks3-databases', title: 'Introduction to databases and SQL', lead: 'A database keeps a lot of data tidy, so you can find what you need.',
    what: 'A database stores data in tables. Each row is a record about one thing. Each column is a field, which is one fact about it. SQL is a language for asking questions about the data.',
    why: 'Looking through hundreds of rows by eye is slow. One line of SQL can find the right records at once.',
    where: ['School registers', 'Online shops', 'Library catalogues'], learn: ['Name the tables, records and fields in a database', 'Use SELECT, FROM and WHERE to find data'],
    parts: ['Parts of a table', ['Part', 'What it is'], [['Field', 'A column: one fact'], ['Record', 'A row: everything about one thing']]],
    vocab: [['Table', 'Data arranged in rows and columns.'], ['Record', 'All the data about one thing. A row.'], ['Field', 'One fact about each thing. A column.'], ['Query', 'A question that you ask a database.']], remember: ['A row is a record. A column is a field.', 'SELECT says what to show. FROM says which table. WHERE says which records.'],
  },
];

const bullets = (l: string[]) => l.map((x) => '- ' + x).join('\n');
const bodies = list.map((i) => {
  const body: TopicBody = {
    intro: i.lead,
    sections: [
      section('what', 'What is it about?', [p(i.what)]),
      section('why', 'Why does it matter?', [p(i.why)]),
      section('where', 'Where will you meet it?', [p(bullets(i.where))]),
      section('parts', i.parts[0], [compare(i.parts[1], ...i.parts[2])]),
      section('learn', 'What will you learn?', [p('By the end of this topic you should be able to:\n\n' + bullets(i.learn))]),
      section('remember', 'Remember', [remember(...i.remember)]),
    ],
    vocab: i.vocab ?? [], links: [], ...(i.words ? { words: i.words } : {}),
  };
  return { topic: i.topic, title: i.title, body };
});
const json = JSON.stringify(bodies);
if (json.includes('$seed$')) throw new Error('The text has the quote marker in it');
const sql = `-- A short introduction for every topic that has none: what it is, why it
-- matters, where pupils meet it, its main parts and what they will learn.
-- All of them arrive as DRAFTS: only a content administrator sees them until
-- they are published.
-- NOT APPLIED to production. Needs 20261230090000_teacher_workspace.sql.
-- Written by scripts/content/curriculum/topic-introductions.ts. Only adds what
-- is missing, so running it again never replaces an edit.

do $check$ declare gone text; begin
  select string_agg(x, ', ') into gone from unnest(array[${[...new Set(list.flatMap((i) => i.words ?? []))].map((w) => `'${w}'`).join(', ')}]) x where not exists (select 1 from qbank.terms t where t.id = x);
  if gone is not null then raise exception 'These key words are missing: %', gone; end if;
end $check$;

insert into lessons.topic_overviews (topic_id, title, body, status)
select x ->> 'topic', x ->> 'title', x -> 'body', 'draft'
  from jsonb_array_elements($seed$${json}$seed$::jsonb) x
 where exists (select 1 from qbank.topics t where t.id = x ->> 'topic')
on conflict (topic_id) do nothing;
`;
fs.writeFileSync(path.resolve(import.meta.dirname, '../../../supabase/migrations/20261231090100_topic_introductions.sql'), sql);
console.log(list.length, 'introductions,', Math.round(sql.length / 1024) + ' KB');
