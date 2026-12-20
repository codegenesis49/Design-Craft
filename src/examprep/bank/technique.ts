import type { CommandWord } from '../types';

// Command-word guidance. Meanings are written in plain English for KS4
// learners and paraphrase OCR's command-word definitions (Cambridge
// Nationals specification, Appendix B); check wording against the current
// specification when it is revised.

export type Technique = {
  word: CommandWord;
  title: string;
  meaning: string;
  requires: string;
  marks: string;
  question: string;
  weak: { text: string; mark: string; why: string };
  model: { text: string; mark: string }; // [[text|label]] spans
  mistakes: string[];
  practice: { prompt: string; options: string[]; answer: number; why: string };
};

export const techniques: Technique[] = [
  {
    word: 'identify',
    title: 'Identify',
    meaning: 'Pick out or name the answer. No explanation is needed.',
    requires: 'One correct term, value or item for each mark.',
    marks: 'Usually 1 mark per item.',
    question: 'Identify one type of malware other than a virus. [1]',
    weak: {
      text: 'Something that harms your computer.',
      mark: '0 / 1',
      why: 'A description, not the name of a type of malware.',
    },
    model: { text: '[[Worm|1 mark]]', mark: '1 / 1' },
    mistakes: [
      'Writing a sentence when one word is enough.',
      'Giving an answer that is already in the question.',
      'Giving two answers when one is asked: only the first counts.',
    ],
    practice: {
      prompt:
        'Identify one physical security measure. Which answer earns the mark?',
      options: [
        'It keeps people out',
        'A locked server room',
        'Strong passwords',
      ],
      answer: 1,
      why: 'It names a physical measure. Strong passwords are logical; “it keeps people out” names nothing.',
    },
  },
  {
    word: 'state',
    title: 'State',
    meaning: 'Give a short, clear fact. Similar to identify.',
    requires: 'A brief, accurate answer with no extra explanation.',
    marks: '1 mark per fact.',
    question:
      'State the data type most suitable for storing “Yes” or “No”. [1]',
    weak: {
      text: 'Text, because it is a word.',
      mark: '0 / 1',
      why: 'Text would work but is not the most suitable type.',
    },
    model: { text: '[[Boolean|1 mark]]', mark: '1 / 1' },
    mistakes: [
      'Hedging with two answers (“Boolean or text”).',
      'Using an everyday word instead of the technical term.',
    ],
    practice: {
      prompt: 'State what is meant by data in transit. Which answer is best?',
      options: [
        'Data that is being sent across a network',
        'Data that is very important',
        'Data on a USB stick',
      ],
      answer: 0,
      why: 'A short, accurate fact. Data on a USB stick is at rest.',
    },
  },
  {
    word: 'describe',
    title: 'Describe',
    meaning:
      'Say what something is like or what happens, step by step. You do not need to say why.',
    requires: 'Relevant features or steps, with enough detail for each mark.',
    marks: 'Usually 1 mark per relevant feature or step.',
    question:
      'Describe how double entry verification checks an email address. [2]',
    weak: {
      text: 'It checks that the email is correct.',
      mark: '0 / 2',
      why: 'Too vague: it does not say how.',
    },
    model: {
      text: '[[The user types the email address twice and the system compares the two entries|1 mark]]. [[If they do not match, an error asks the user to enter it again|1 mark]].',
      mark: '2 / 2',
    },
    mistakes: [
      'Repeating the question’s words.',
      'Leaving out what happens when the check fails.',
    ],
    practice: {
      prompt:
        'Describe one feature of a wireframe. Which answer is a description?',
      options: [
        'Wireframes are good',
        'It uses crossed boxes as placeholders to show where images will go',
        'Wireframe',
      ],
      answer: 1,
      why: 'It says what the feature is and what it shows.',
    },
  },
  {
    word: 'explain',
    title: 'Explain',
    meaning:
      'Give a point and then say why or how, with a consequence. Link it to the scenario.',
    requires:
      'Point + development for each pair of marks. Use “so”, “because” or “which means”.',
    marks:
      'Usually 2 marks per explained point: 1 for the point, 1 for the development.',
    question:
      'Explain one advantage to the volunteers of using Wi-Fi to connect their tablets. [2]',
    weak: {
      text: 'Wi-Fi is wireless so it is better.',
      mark: '0 / 2',
      why: '“Better” is not developed and says nothing about the volunteers or the stock records.',
    },
    model: {
      text: '[[Volunteers can move between the shelves without a cable|Point]], [[so they can update the stock record as soon as a tool is returned|Development in context]].',
      mark: '2 / 2',
    },
    mistakes: [
      'Identifying an advantage without saying why it matters.',
      'Writing “quicker”, “easier” or “cheaper” without explaining.',
      'Not mentioning the people or organisation in the scenario.',
    ],
    practice: {
      prompt:
        'Point: “A wired connection is more stable.” Which development earns the second mark for the festival office?',
      options: [
        'It is wired.',
        'So the office’s live stream will not drop out because of interference from the crowd’s phones.',
        'Wi-Fi is bad.',
      ],
      answer: 1,
      why: 'It gives a consequence and links it to the festival office.',
    },
  },
  {
    word: 'compare',
    title: 'Compare',
    meaning:
      'Give similarities and/or differences between two things, referring to both.',
    requires: 'Each point mentions both items, often with “whereas” or “both”.',
    marks: 'Usually 1 or 2 marks per comparison.',
    question: 'Compare a virus and a worm. [2]',
    weak: {
      text: 'A virus needs a host file.',
      mark: '1 / 2',
      why: 'Only one side of the comparison.',
    },
    model: {
      text: '[[A virus needs a host file and a user to run it|Virus]], [[whereas a worm is standalone and spreads across a network on its own|Worm]].',
      mark: '2 / 2',
    },
    mistakes: [
      'Describing each item in a separate paragraph without linking them.',
      'Only describing one of the two.',
    ],
    practice: {
      prompt: 'Which sentence is a comparison of primary and secondary data?',
      options: [
        'Primary data is collected first-hand.',
        'Primary data is collected first-hand for the exact purpose, whereas secondary data was collected by someone else.',
        'Secondary data is quick.',
      ],
      answer: 1,
      why: 'It refers to both and uses “whereas” to show the difference.',
    },
  },
  {
    word: 'justify',
    title: 'Justify',
    meaning: 'Give reasons that support a choice or decision.',
    requires:
      'A clear choice and a reason that matches it, using evidence from the question.',
    marks: 'Often 1 for the choice and 1 for the justification.',
    question:
      'Justify why Boolean is suitable for the Parent contacted field. [2]',
    weak: {
      text: 'Because it is the best type.',
      mark: '0 / 2',
      why: 'No reason linked to the field.',
    },
    model: {
      text: '[[Boolean stores only two values|Reason]], [[and a parent either has or has not been contacted, so no other value is needed|Linked to the field]].',
      mark: '2 / 2',
    },
    mistakes: [
      'A justification that would fit any choice.',
      'A reason for a different data type than the one chosen.',
    ],
    practice: {
      prompt:
        'Which justification supports “Integer” for Number of days absent?',
      options: [
        'It is a number.',
        'Days absent is always a whole number, so no decimal part is needed.',
        'Integer is common.',
      ],
      answer: 1,
      why: 'It explains why this specific type fits this specific data.',
    },
  },
  {
    word: 'discuss',
    title: 'Discuss',
    meaning:
      'Explore a topic from different sides: advantages and disadvantages, different people affected.',
    requires:
      'Balanced, developed points applied to the scenario, ideally with a conclusion.',
    marks:
      'Levels of response, often 9 marks. Breadth, depth and application decide the level.',
    question:
      'Discuss the suitability of online questionnaires for StudentWell. [9]',
    weak: {
      text: 'Questionnaires are good because they are quick and cheap. They are bad because people lie.',
      mark: 'Level 1 (2 / 9)',
      why: 'Generic points, not developed, not applied to StudentWell, no conclusion.',
    },
    model: {
      text: '[[A link can go to every student at once, so StudentWell gets hundreds of responses in a day|Developed advantage]]. [[However, an interviewer can ask follow-up questions and notice if a student is upset, which a questionnaire cannot|Developed disadvantage]]. [[Overall, questionnaires suit general wellbeing data, but interviews should stay for serious concerns|Conclusion]].',
      mark: 'Level 3 extract',
    },
    mistakes: [
      'Only giving one side.',
      'Listing many points without developing any.',
      'Forgetting the people in the scenario.',
    ],
    practice: {
      prompt: 'Which sentence best starts a counter-argument in a discussion?',
      options: [
        'Also, questionnaires are cheap.',
        'However, students may rush and click random answers, so the data StudentWell analyses could be inaccurate.',
        'In conclusion, questionnaires are good.',
      ],
      answer: 1,
      why: '“However” signals the other side, and the point is developed and applied.',
    },
  },
  {
    word: 'evaluate',
    title: 'Evaluate',
    meaning:
      'Weigh up strengths and weaknesses, then make a supported judgement.',
    requires:
      'Points for and against each option, then a conclusion that follows from them.',
    marks:
      'Levels of response. A justified conclusion is needed for the top level.',
    question:
      'Evaluate the methods Brightsmile could use to protect its data. [9]',
    weak: {
      text: 'They should use anti-virus and a firewall and passwords.',
      mark: 'Level 1 (2 / 9)',
      why: 'A list with no strengths, limitations or judgement.',
    },
    model: {
      text: '[[Staff training is cheap and tackles phishing at its cause|Strength]], [[but staff can still make mistakes|Limitation]]. [[Two-factor authentication means a stolen password alone is not enough, although logging in takes longer|Weighed]]. [[Overall Brightsmile should combine training with 2FA, because together they stop both threats|Supported judgement]].',
      mark: 'Level 3 extract',
    },
    mistakes: [
      'A conclusion that just repeats one point.',
      'Choosing an option without saying why it beats the others.',
    ],
    practice: {
      prompt: 'Which conclusion is best supported?',
      options: [
        'Anti-malware is the best.',
        'I would choose 2FA and training together, because training reduces clicks on phishing links and 2FA protects accounts if a password is still stolen.',
        'All methods are good.',
      ],
      answer: 1,
      why: 'It makes a judgement and gives reasons drawn from the evaluation.',
    },
  },
];

export const extendedGuide = {
  steps: [
    {
      title: 'Plan the factors',
      text: 'List the bullet points in the question. Each one needs at least one advantage and one disadvantage.',
    },
    {
      title: 'Make a point',
      text: 'State one clear advantage or disadvantage.',
    },
    {
      title: 'Develop it',
      text: 'Explain the consequence with “so”, “because” or “which means”.',
    },
    {
      title: 'Apply it',
      text: 'Name the people, organisation or technology in the scenario.',
    },
    { title: 'Balance it', text: 'Use “However” to give the other side.' },
    {
      title: 'Judge',
      text: 'Finish with a recommendation that answers the weaknesses you raised.',
    },
  ],
  connectives: [
    'so',
    'because',
    'which means',
    'as a result',
    'however',
    'on the other hand',
    'overall',
    'therefore',
  ],
};
