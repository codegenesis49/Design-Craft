import type { Context, Qualification, TopicArea } from '../types';

// Qualifications. Only J836 R050 has reviewed content today; the others are
// listed so the selection screen and the data model are ready for them.
export const qualifications: Qualification[] = [
  {
    id: 'j836-r050',
    code: 'J836',
    title: 'OCR Cambridge National in IT',
    unit: 'R050',
    unitTitle: 'IT in the digital world',
    available: true,
    examMinutes: 90,
    examMarks: 70,
    note: 'Written exam: 1 hour 30 minutes, 70 marks.',
  },
  {
    id: 'j277',
    code: 'J277',
    title: 'OCR GCSE Computer Science',
    unit: 'Paper 1 and 2',
    unitTitle: 'Computer systems · Computational thinking',
    available: true,
  },
  {
    id: 'ks3',
    code: 'KS3',
    title: 'KS3 Computing',
    unit: 'Years 7 to 9',
    unitTitle: 'Foundations of computing',
    available: false,
  },
];

// Topic areas and sub-topics use the wording of the OCR J836 specification
// (Unit R050). Topic Area 1 has one sub-topic (1.1 Types of design tools);
// its four tools are listed as focus areas so learners can practise one tool.
export const topics: TopicArea[] = [
  {
    id: 'r050-ta1',
    qualification: 'j836-r050',
    code: 'TA1',
    title: 'Design tools',
    colour: '#9333EA',
    icon: 'design',
    summary: 'Mind maps, flowcharts, visualisation diagrams and wireframes.',
    subtopics: [
      {
        id: 'ta1-mind',
        code: '1.1',
        title: 'Mind maps',
        notes: [
          'A mind map links the central idea to main nodes. Sub-nodes add detail to each main node.',
          'The three types are library (reference), tunnel timeline and presentation.',
          'Use keywords, not sentences. Each sub-node adds detail to the node it hangs from.',
          'Advantage: easy to add ideas and see links. Disadvantage: can become cluttered when there are many branches.',
        ],
      },
      {
        id: 'ta1-flow',
        code: '1.1',
        title: 'Flowcharts',
        notes: [
          'A flowchart shows the steps of a process in order, joined by arrows.',
          'Oval or rounded rectangle: start/end. Rectangle: process. Diamond: decision. Parallelogram: input/output.',
          'A decision has two labelled routes, usually Yes and No.',
          'Advantage: shows order and every route, so errors are found before building.',
        ],
      },
      {
        id: 'ta1-vis',
        code: '1.1',
        title: 'Visualisation diagrams',
        notes: [
          'A visualisation diagram is a sketch of how a static product will look, such as a poster.',
          'It uses real images and text, with annotations about colours, fonts, sizes and positions.',
          'Unclear or missing annotations can lead to a product that does not match the plan.',
        ],
      },
      {
        id: 'ta1-wire',
        code: '1.1',
        title: 'Wireframes',
        notes: [
          'A wireframe plans the layout of a screen or page, without colour or final images.',
          'It uses placeholders (crossed boxes), lines for text, buttons, navigation and annotations.',
          'It shows structure and navigation, not whether the finished system works.',
        ],
      },
    ],
  },
  {
    id: 'r050-ta2',
    qualification: 'j836-r050',
    code: 'TA2',
    title: 'Human Computer Interface (HCI) in everyday life',
    colour: '#4054D8',
    icon: 'hci',
    summary:
      'How people interact with devices, and how hardware and software shape that.',
    subtopics: [
      {
        id: 'ta2-purpose',
        code: '2.1',
        title: 'The purpose, importance and use of HCI in application areas',
        notes: [
          'An HCI is the way a person and a device communicate: what they see, hear and touch.',
          'A good HCI is easy to learn, accessible, consistent and suited to its users and setting.',
          'Application areas include banking, embedded systems, entertainment, fitness, home appliances and retail.',
        ],
      },
      {
        id: 'ta2-hardware',
        code: '2.2',
        title: 'Hardware considerations',
        notes: [
          'Screen size and display type (LCD, OLED, LED) change how much can be shown and how big controls must be.',
          'Input hardware such as touchscreens, microphones and motion sensors decide which interactions are possible.',
          'Small displays need larger, fewer buttons and content stacked vertically.',
        ],
      },
      {
        id: 'ta2-software',
        code: '2.3',
        title: 'Software considerations',
        notes: [
          'Digital platforms: mobile apps, websites, databases and spreadsheets each suit different tasks.',
          'The operating system (Android, iOS, Windows) affects how the HCI looks and behaves.',
          'Consistent layouts across platforms help users, but each design must fit its screen and inputs.',
        ],
      },
      {
        id: 'ta2-interaction',
        code: '2.4',
        title: 'User interaction methods',
        notes: [
          'Methods include touch, gesture, voice, keyboard and mouse (pointing device).',
          'Choose the method that fits the situation: voice when hands are busy, touch on tablets.',
          'Accessibility features such as high contrast and large text help more people use a device.',
        ],
      },
    ],
  },
  {
    id: 'r050-ta3',
    qualification: 'j836-r050',
    code: 'TA3',
    title: 'Data and testing',
    colour: '#059669',
    icon: 'data',
    summary:
      'Data types, validation, verification, collection, storage and testing.',
    subtopics: [
      {
        id: 'ta3-info',
        code: '3.1',
        title: 'Information and data',
        notes: [
          'Data is raw facts and figures without context, such as 18, 22, 19.',
          'Information is data that has been processed and given meaning, such as "average temperature 19 °C".',
        ],
      },
      {
        id: 'ta3-use',
        code: '3.2',
        title: 'Data use',
        notes: [
          'Data types: integer, decimal, real, currency, percentage, date, Boolean, text and alphanumeric.',
          'Validation checks that data is sensible and follows rules. It cannot prove the data is correct.',
          'Validation tools: data type, format, length, lookup, presence and range checks, input masks and limited choice.',
          'Verification checks data was copied or entered accurately: double entry and manual checking.',
        ],
      },
      {
        id: 'ta3-collect',
        code: '3.3',
        title: 'Data collection methods',
        notes: [
          'Primary data is collected first-hand: email, interviews, online questionnaires and surveys.',
          'Secondary data was collected by someone else: books, government statistics, magazines and websites.',
          'Primary data fits the exact need but takes time; secondary data is quick but may be out of date.',
        ],
      },
      {
        id: 'ta3-storage',
        code: '3.4',
        title: 'Storage of collected data',
        notes: [
          'Physical storage: primary hard drives, network drives, portable HDDs and SSDs, NAS devices, USB flash drives and portable wireless drives.',
          'Logical storage such as cloud storage is accessed over a network and managed by a provider.',
          'Backups should be kept separately and tested so data can be restored.',
        ],
      },
      {
        id: 'ta3-testing',
        code: '3.5',
        title: 'Application of testing to a range of contexts',
        notes: [
          'Testing finds errors before release and checks the solution meets its requirements.',
          'Test data: valid (accepted), invalid or erroneous (rejected) and extreme or boundary (at the edge of the range, accepted).',
          'Technical testing checks the system works. User testing checks real people can use it.',
        ],
      },
    ],
  },
  {
    id: 'r050-ta4',
    qualification: 'j836-r050',
    code: 'TA4',
    title: 'Cyber-security and legislation',
    colour: '#E11D48',
    icon: 'security',
    summary: 'Threats, their impacts, prevention measures and the law.',
    subtopics: [
      {
        id: 'ta4-threats',
        code: '4.1',
        title: 'Threats',
        notes: [
          'The four threat groups are denial of service (DoS), hacking, malware and social engineering.',
          'Examples include adware, botnets, ransomware, spyware, Trojan Horses, viruses and worms.',
          'Social engineering tricks people: phishing, pretexting, baiting, quid pro quo, scareware and shoulder surfing.',
          'Hackers: black hat (malicious), grey hat (no permission, may not mean harm), white hat (permission).',
        ],
      },
      {
        id: 'ta4-impacts',
        code: '4.2',
        title:
          'The impacts of a cyber-security attack on individuals and/or organisations',
        notes: [
          'Impacts include data destruction, manipulation, modification, theft in transit or at rest, denial of service to authorised users and identity theft.',
          'Financial loss, fines under the Data Protection Act and damage to reputation and trust.',
        ],
      },
      {
        id: 'ta4-prevent',
        code: '4.3',
        title: 'Prevention measures',
        notes: [
          'Physical safeguards include biometric devices, hardware firewalls, RFID, keypads and physically secured backups.',
          'Logical safeguards include software firewalls, anti-malware, encryption, usernames and passwords, two-factor authentication, access rights and protected backups.',
          'Secure destruction: data erasure, data sanitation, magnetic wipe and physical destruction.',
          'Data at rest is stored on a device; data in transit is being sent across a network.',
        ],
      },
      {
        id: 'ta4-law',
        code: '4.4',
        title: 'Legislation related to the use of IT systems',
        notes: [
          'Computer Misuse Act: unauthorised access to and modification of computer material.',
          'Data Protection Act (UK GDPR): how personal data is collected, stored and used; individuals can ask to see their data.',
          'Copyright, Designs and Patents Act: using creative work without permission.',
        ],
      },
    ],
  },
  {
    id: 'r050-ta5',
    qualification: 'j836-r050',
    code: 'TA5',
    title: 'Digital communications',
    colour: '#0891B2',
    icon: 'comms',
    summary:
      'Communication types, software, devices, distribution channels and audiences.',
    subtopics: [
      {
        id: 'ta5-types',
        code: '5.1',
        title: 'Types',
        notes: [
          'Types of digital communication include audio, collaboration tools, infographics, leaflets, newsletters, presentations, reports, social media, video, VoIP and websites.',
        ],
      },
      {
        id: 'ta5-software',
        code: '5.2',
        title: 'Software',
        notes: [
          'Desktop publishing for leaflets and newsletters; word processing for reports; presentation software for slides; spreadsheets for charts.',
        ],
      },
      {
        id: 'ta5-devices',
        code: '5.3',
        title: 'Digital devices',
        notes: [
          'Laptops, desktops, tablets, smartphones, smartboards and smart TVs each suit different communications and audiences.',
        ],
      },
      {
        id: 'ta5-channels',
        code: '5.4',
        title: 'Distribution channels',
        notes: [
          'Channels include email, messaging, websites, mobile apps, cloud, multimedia and VoIP.',
          'Connectivity: wired, Wi-Fi, Bluetooth, 4G/5G and mobile hotspots.',
          'Wi-Fi gives mobility but signals can be weak or interrupted; wired connections can be stable but restrict movement.',
        ],
      },
      {
        id: 'ta5-audience',
        code: '5.5',
        title: 'Audience demographics',
        notes: [
          'Consider age, location, gender and accessibility needs when choosing a communication and channel.',
        ],
      },
    ],
  },
  {
    id: 'r050-ta6',
    qualification: 'j836-r050',
    code: 'TA6',
    title: 'Internet of Everything (IoE)',
    colour: '#D97706',
    icon: 'ioe',
    summary: 'People, processes, data and things working together.',
    subtopics: [
      {
        id: 'ta6-use',
        code: '6.1',
        title: 'Use of IoE',
        notes: [
          'The four pillars: people, processes, data and things.',
          'Interactions include device to device (D2D) and human to device (H2D).',
          'Sensors collect readings; controllers decide; actuators such as motors act.',
        ],
      },
      {
        id: 'ta6-areas',
        code: '6.2',
        title: 'Application areas in everyday life',
        notes: [
          'Energy management, health, manufacturing, military or emergency services, smart devices and transport.',
          'Benefits: automation, efficiency, real-time data. Drawbacks: privacy, security and reliance on connectivity.',
        ],
      },
    ],
  },
];

export const contexts: Record<string, Context> = {
  'community-centre': {
    id: 'community-centre',
    title: 'Community centre tool loans',
    paragraphs: [
      'A local community centre lends tools such as drills, hammers and saws to residents.',
      'Volunteers issue tools, receive returned equipment and maintain stock records.',
      'The tools are stored on shelves in a large storeroom. Volunteers use tablets connected to the centre’s network through Wi-Fi to check tool availability and update stock records while moving around the storeroom.',
    ],
    facts: [
      [
        'People',
        'Residents who borrow tools; volunteers who run the storeroom',
      ],
      ['Technology', 'Tablets connected to the centre’s network by Wi-Fi'],
      ['Purpose', 'Keep stock records accurate while volunteers move around'],
    ],
  },
  'tool-library': {
    id: 'tool-library',
    title: 'The community tool library',
    paragraphs: [
      'A community tool library lends equipment to residents.',
      'Residents reserve tools online and collect them from volunteers or from secure smart lockers.',
    ],
    facts: [
      ['People', 'Residents, volunteers'],
      [
        'Technology',
        'Online booking on phones, volunteer tablets, smart lockers',
      ],
      ['Purpose', 'Lend tools fairly and keep them safe'],
    ],
  },
  riverside: {
    id: 'riverside',
    title: 'Riverside Leisure Centre',
    paragraphs: [
      'Riverside Leisure Centre is developing a mobile app that members will use to book fitness classes.',
      'It will also print a poster to advertise its new spin classes. The design team has produced four planning documents, shown as Figures A to D.',
    ],
  },
  studentwell: {
    id: 'studentwell',
    title: 'StudentWell',
    paragraphs: [
      'StudentWell is a company that works with secondary schools to help monitor and improve student welfare.',
      'It collects information about students’ wellbeing, attendance and experiences at school. Students complete surveys using a mobile app, a website or a touchscreen kiosk in school.',
      'StudentWell analyses the data and sends reports to schools. It communicates with students, parents and school staff using different digital communication methods.',
    ],
    facts: [
      ['People', 'Students, parents, school staff, StudentWell analysts'],
      ['Technology', 'Mobile app, website, touchscreen kiosk'],
      ['Purpose', 'Monitor and improve student welfare'],
    ],
  },
  cinema: {
    id: 'cinema',
    title: 'Cinema bookings',
    paragraphs: [
      'A cinema uses an online system to book tickets. A customer can book between 1 and 8 tickets.',
    ],
  },
  gym: {
    id: 'gym',
    title: 'The gym',
    paragraphs: [
      'A gym has a mobile app and a website. Staff also use a database and a spreadsheet to run the business.',
    ],
  },
  festival: {
    id: 'festival',
    title: 'Music festival',
    paragraphs: [
      'A music festival is held in a large field. There is no Wi-Fi in the field, but there is a good mobile signal.',
    ],
  },
  'smart-fridge': {
    id: 'smart-fridge',
    title: 'The smart fridge',
    paragraphs: [
      'A family uses a smart fridge that can reorder food automatically. A parent checks the shopping list on an app.',
    ],
  },
  brightsmile: {
    id: 'brightsmile',
    title: 'Brightsmile dental practice',
    paragraphs: [
      'Brightsmile is a small dental practice. It stores patient records on a network in the practice.',
      'Last month, staff received phishing emails and a worm was found on one of the computers.',
    ],
    facts: [
      ['People', 'Dentists, receptionists, patients'],
      ['Technology', 'Networked computers storing patient records'],
      ['Purpose', 'Book appointments and keep medical records safe'],
    ],
  },
  'school-laptops': {
    id: 'school-laptops',
    title: 'School laptops',
    paragraphs: [
      'A school is replacing its old laptops. The hard drives store students’ personal data.',
    ],
  },
};
