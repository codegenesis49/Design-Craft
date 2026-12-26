// New questions for TA2. The lesson also uses the first Quick Marks set (qm-*).
import { maker, type Where } from './kit';

const { one, sort, write, essay } = maker('ITCraft Lab original, TA2 lesson');
const at = (spec: string, sub: string) => (section: string, element?: string): Where => ({ topic: 'r050-ta2', sub, spec, section, element });
const use = at('2.1', 'ta2-purpose');
const hard = at('2.2', 'ta2-hardware');
const soft = at('2.3', 'ta2-software');
const act = at('2.4', 'ta2-interaction');

export const questions = [
  write('ta2-exam-parking', use('purpose', 'Purpose of HCI'),
    'A driver pays for parking at a machine. After the driver pays, the screen says “Payment complete. Take your ticket.”\n\nExplain why this message is useful to the driver.', 2,
    '[[The driver knows that the payment has worked|Point]], [[so they do not pay twice or leave without a ticket|Development]].',
    [['P', 'The message gives feedback, e.g. it confirms that the payment has worked'], ['D', 'The result for the driver, e.g. they do not pay again or forget the ticket']],
    { hint: 'What might the driver do if there was no message?', mistake: 'Only repeating what the message says. Say how it helps the driver.', improve: 'Use “so” to say what the driver does or avoids.', define: ['hci'] }),
  write('ta2-exam-checkout', use('advantages-disadvantages', 'Retail'),
    'A small food shop wants to add two self-checkouts.\n\nExplain one advantage and one disadvantage of the self-checkouts for customers.', 4,
    'Advantage: [[More customers can pay at the same time|Point]], [[so they spend less time waiting in a queue|Development]]. Disadvantage: [[Some customers may find the screen hard to use|Point]], [[so they need to wait for a member of staff to help|Development]].',
    [['P', 'Advantage for customers, e.g. more tills are open'], ['D', 'So queues are shorter / shopping is quicker'], ['P', 'Disadvantage for customers, e.g. the screen is hard to use or can go wrong'], ['D', 'So they need help / it takes longer']],
    { hint: 'Both answers must be about customers, not about the owner.', mistake: 'Writing that the shop saves money on staff. That is an advantage for the owner.', improve: 'Check that each part says what happens to the customer.', parts: ['Advantage', 'Disadvantage'] }),

  write('ta2-exam-kiosk', hard('display-type', 'Display type'),
    'A zoo wants an outdoor kiosk where visitors choose and buy tickets. The kiosk will stand in bright sunlight.\n\nExplain two hardware considerations for the kiosk’s display.', 4,
    '[[The display must be bright|Point]], [[so visitors can read it in sunlight|Development]]. [[It should be a large touch screen|Point]], [[so families can see the choices and tap the tickets they want|Development]].',
    [['P', 'A suitable consideration, e.g. a bright display'], ['D', 'Linked to the place or user, e.g. so it can be read in sunlight'], ['P', 'A second consideration, e.g. a large touch screen'], ['D', 'Linked to the task, e.g. so visitors can see and tap the choices']],
    { hint: 'Use the place, the user and the task. Each one gives you an idea.', mistake: 'Writing about the menu or the colours. The question asks about hardware.', improve: 'Link each choice to a detail from the question, such as the sunlight.' }),
  write('ta2-exam-memory', hard('memory', 'Memory'),
    'A receptionist uses an old tablet with very little memory. Four apps are open. The booking screen takes a long time to respond.\n\nExplain why the booking screen is slow.', 2,
    '[[Memory holds the apps that are being used, and four open apps have filled it|Point]], [[so the tablet has less room for the booking app and takes longer to respond|Development]].',
    [['P', 'The open apps are using most or all of the memory'], ['D', 'So there is not enough left for the booking app to work quickly']],
    { hint: 'What does memory hold?', mistake: 'Saying that the tablet has run out of storage for files.', improve: 'Use the word “memory” and mention the four open apps.', define: ['memory'] }),

  sort('ta2-os-or-platform', soft('digital-platforms', 'Operating system'),
    'Decide whether each one is an operating system or a digital platform. Tick one box in each row.',
    ['Operating system', 'Digital platform'],
    [['Android', 0, 'Android controls a phone or tablet and runs its apps.'], ['Mobile app', 1, 'A mobile app is one way to give people a service. It runs on an operating system.'],
      ['Spreadsheet', 1, 'A spreadsheet is one of the four digital platforms.'], ['Ubuntu', 0, 'Ubuntu is one version of Linux.'], ['Website', 1, 'A website is one of the four digital platforms.'], ['macOS', 0, 'macOS controls Apple computers.']],
    { hint: 'An operating system controls the whole device.', mistake: 'Choosing operating system for anything that is software.', grid: true, define: ['operating-system', 'digital-platform'] }),
  write('ta2-exam-library', soft('digital-platforms', 'Database'),
    'Library staff use a database to find books. The search screen has one box, labelled “Title or author”.\n\nExplain one way that this design helps the staff.', 2,
    '[[The label tells staff exactly what to type|Point]], [[so they can find a book quickly without training|Development]].',
    [['P', 'A feature of the design, e.g. a clear label or only one box'], ['D', 'How it helps staff, e.g. they search quickly or make fewer mistakes']],
    { hint: 'Look at the label and the number of boxes.', mistake: 'Saying what a database is. The question asks about the design of the screen.', improve: 'Name one part of the screen, then say what staff can do because of it.' }),
  write('ta2-exam-app-web', soft('compare-platforms', 'Mobile app'),
    'A theatre sells tickets on a website and in a mobile app. On the website, all the shows are in one large table.\n\nExplain one way that the HCI of the mobile app should be different.', 2,
    '[[The app should show one show at a time with a large button|Point]], [[because a phone has a small screen and people tap it with a thumb|Development]].',
    [['P', 'A suitable change, e.g. fewer shows on each screen or larger buttons'], ['D', 'Reason linked to a phone, e.g. small screen or touch']],
    { hint: 'How is a phone different from a laptop?', mistake: 'Giving a difference in what is sold. Only the HCI should change.', improve: 'Finish with “because” and a fact about phones.' }),

  one('ta2-gesture-touch', act('gesture', 'Gesture'),
    'Which of these is an example of gesture interaction?',
    'Waving a hand in front of a sensor to open a door',
    [['Swiping a phone screen to see the next photo', 'The finger is on the screen, so this is touch.'], ['Pressing the Enter key to open a file', 'Pressing a key is using a keyboard.'], ['Telling a speaker to stop the music', 'The user speaks, so this is voice.']],
    'A sensor sees the movement and nothing is touched.',
    { hint: 'Which one needs no contact and no speech?', mistake: 'Mixing up gesture and touch. Ask whether the finger is on the screen.', define: ['gesture'] }),
  write('ta2-exam-warehouse', act('compare-methods', 'Voice'),
    'Workers in a noisy warehouse carry boxes with both hands. The manager is thinking about voice control for the stock system.\n\nExplain one advantage and one disadvantage of voice control for the workers.', 4,
    'Advantage: [[The workers can speak while they carry a box|Point]], [[so they do not have to stop and put it down|Development]]. Disadvantage: [[The noise may stop the system from understanding them|Point]], [[so they have to repeat the command, which wastes time|Development]].',
    [['P', 'Advantage: hands are free'], ['D', 'So workers can keep carrying boxes / work faster'], ['P', 'Disadvantage: noise makes speech hard to recognise'], ['D', 'So commands are repeated or misunderstood / time is lost']],
    { hint: 'The question gives you two clues: “noisy” and “both hands”.', mistake: 'Giving a general answer that does not use the warehouse.', improve: 'Use both clues from the question.', parts: ['Advantage', 'Disadvantage'] }),
  essay('ta2-exam-surgery', act('choosing', 'Touch'),
    'Hillview Surgery is a doctor’s surgery. Patients tell a receptionist when they arrive. The manager wants to replace this with a touch screen where patients check in by themselves.\n\nDiscuss whether the surgery should use the touch screen. In your answer, consider:\n- the benefits to patients and staff\n- problems that some patients may have\n- how the HCI could be designed to help.',
    'A touch screen would help patients at busy times, because several people would not have to wait for one receptionist. It would also help staff. They would spend less time checking people in, so they could answer the phone more quickly.\n\nHowever, some patients may find the screen hard to use. An older patient may not be used to touch screens, and somebody with poor eyesight may not be able to read small text. The screen could also spread germs, because many ill people would touch it.\n\nThe HCI could be designed to help. It could use large text, clear buttons and more than one language. It should only ask for what is needed, such as a date of birth, because other patients may be standing close by. The surgery could put hand gel next to it.\n\nOverall, I think the surgery should use the touch screen but keep a receptionist as well. This makes check-in faster for most people, and nobody is left without help.',
    ['A thorough discussion of benefits and problems for patients and staff. Design ideas are linked to real needs. There is a clear conclusion with reasons.', 'A sound discussion with some developed points about the surgery. The conclusion may be simple.', 'Simple points, mostly listed. There is little about the surgery and no real conclusion.'],
    ['Shorter queues at the desk', 'Staff have more time for phone calls and patients', 'Some patients are not confident with touch screens', 'Poor eyesight, language or movement could make it hard to use', 'Germs could be spread by touch', 'Privacy: other people may see the screen', 'Large text, clear buttons and a choice of language', 'A fault would stop check-in if there was no receptionist', 'A supported conclusion, e.g. use the screen and keep a receptionist'],
    { hint: 'Plan two benefits and two problems. Then suggest a design idea for each problem.', mistake: 'Listing points without saying who is affected.', improve: 'After each point, write “This matters because…”. Finish with your decision and your main reason.' }),
];
