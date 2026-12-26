// TA5 Digital communications. One story runs through it: Green Street Youth
// Club is telling different people about its summer fair.
import { activity, check, compare, define, diagram, exam, grid, h, myth, p, remember, section, story, worked, type Page } from './kit';

const no = { nav: false } as const;
const base = { continuous: true, vocab: [], links: [] };

export const pages: Page[] = [
  {
    spec: '5.1', title: 'Types of digital communication',
    body: {
      ...base, intro: 'A digital communication shares a message by using digital technology.', words: ['digital-communication', 'infographic', 'collaboration-tool', 'voip'],
      sections: [
        section('what', 'What a digital communication is', [
          story('Green Street Youth Club is planning a summer fair. It needs to tell local families, plan with its volunteers and thank the people who gave money.\n\nShould it use the same message for everyone?'),
          define('digital-communication'),
          diagram('communication-chain'),
          p('This topic follows the four steps in the picture.\n\n- **What** will we make? (5.1)\n- **How** will we make it? (5.2 and 5.3)\n- **How** will we send it? (5.4)\n- **Who** is it for? (5.5)'),
        ], no),
        section('listen-watch', 'Audio, video and VoIP', [
          grid(['Type', 'What it is for', 'Advantage', 'Disadvantage'],
            ['Audio', 'Sharing sound, such as a podcast', 'People can listen while they do something else.', 'It cannot show pictures.'],
            ['Video', 'Showing how to do something, or telling a story', 'Movement and sound make it easy to follow.', 'It takes time to make, and the file is large.'],
            ['VoIP (Voice over Internet Protocol)', 'Talking live over the internet', 'People in different places can speak and get an answer straight away.', 'It needs a good internet connection.']),
          p('**At the fair:** a short video could show people how much fun last year was.'),
        ]),
        section('read-look', 'Leaflets, infographics, newsletters and reports', [
          grid(['Type', 'What it is for', 'Advantage', 'Disadvantage'],
            ['Leaflet', 'Giving short facts', 'It is quick to read and can also be printed.', 'There is only room for a few details.'],
            ['Infographic', 'term:infographic', 'Pictures and charts make facts easy to understand.', 'It leaves out detail.'],
            ['Newsletter', 'Giving regular news to a group', 'One newsletter can hold several stories.', 'People may not read all of it.'],
            ['Report', 'Giving full details and results', 'It has all the facts needed to make a decision.', 'It is long and takes time to read.']),
          p('**At the fair:** a leaflet could give the date, time and place. A report could show the council how the money was spent.'),
          myth('An infographic is any picture.', 'An infographic uses pictures, charts and a few words to **explain facts**. A photo of the fair is not an infographic.'),
          check('ta5-infographic', 'Find the infographic'),
        ]),
        section('present-share', 'Presentations, websites, social media and collaboration tools', [
          grid(['Type', 'What it is for', 'Advantage', 'Disadvantage'],
            ['Presentation', 'Speaking to a group with slides', 'The speaker can explain and answer questions.', 'Too much text on a slide is hard to follow.'],
            ['Website', 'Giving information at any time', 'Anyone with the internet can see it, day or night.', 'It must be kept up to date.'],
            ['Social media', 'Reaching many people quickly', 'People can share it with their friends.', 'False information can spread, and some people do not use it.'],
            ['Collaboration tool', 'term:collaboration-tool', 'Several people can change one document at the same time.', 'Everyone needs an account and the internet.']),
          p('**At the fair:** volunteers could plan in a shared online document. Everyone would see the latest version.'),
          activity('ta5-types-match', 'Match each task to a type'),
        ]),
        section('choosing', 'Choosing a type', [
          p('Ask three questions.\n\n- What is the **purpose**? Is it to teach, to sell, to warn or to report?\n- Who is the **audience**?\n- How **quickly** do they need it?'),
          worked('Worked example: choose and justify', 'Question: A gym wants to show new members how to use a rowing machine. Identify a suitable type of digital communication and justify your choice. [3]\n\n**Name it:** “Video.”\n\n**Give a reason:** “It shows each movement.”\n\n**Link it to the audience:** “New members can copy what they see and pause it, so they are less likely to get hurt.”'),
          check('ta5-choose-type', 'Choose a type for a charity'),
        ], no),
        section('exam-practice', 'Exam-style questions', [
          remember('OCR names 11 types: audio, collaboration tools, leaflet, infographics, newsletters, presentations, reports, social media, video, VoIP and websites.', 'Match the type to the purpose and the audience.', 'Give a reason that uses the situation.'),
          exam('ta5-exam-recycling', 'Recycling facts'),
          exam('ta5-exam-social', 'A new café'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['An infographic is any picture.', 'Social media reaches everybody.'], teaching: ['Turn one message into two different types and compare them.', 'Ask “purpose, audience, speed?” before every answer.'] },
  },
  {
    spec: '5.2', title: 'Software used to create digital communications',
    body: {
      ...base, intro: 'OCR names two groups of software: desktop publishing and standard office applications.', words: ['dtp', 'office-applications'],
      sections: [
        section('dtp', 'Desktop publishing (DTP)', [
          story('The youth club makes a leaflet in a word processor. Each time somebody adds a photo, all the text jumps to a new place.\n\nIs there a better program for this job?'),
          define('dtp'),
          p('**Good for:** leaflets, posters, newsletters and magazines.'),
          grid(['Feature', 'How it helps'],
            ['Templates', 'You start with a finished layout and change the words.'],
            ['Text boxes and picture boxes', 'You can put each part exactly where you want it.'],
            ['Columns', 'Text looks like a newspaper and is easy to read.'],
            ['Layers', 'Text can be placed on top of a picture.']),
          diagram('dtp-layout'),
        ]),
        section('office', 'Standard office applications', [
          define('office-applications'),
          grid(['Application', 'Good for', 'Useful feature'],
            ['Word processor', 'Letters and reports', 'Spell check and headings'],
            ['Presentation software', 'Slides for a talk', 'Animations, sound and video'],
            ['Spreadsheet', 'Numbers and costs', 'Formulas and charts'],
            ['Email software', 'Messages and attachments', 'Sending to a group of people']),
          p('These programs run on **PCs**, **Macs** and **mobile devices**. A person can start a document on a laptop and finish it on a phone.'),
          activity('ta5-software-match', 'Match each job to the software'),
        ]),
        section('compare', 'Which should you choose?', [
          compare(['', 'Desktop publishing', 'Word processor'],
            ['Best for', 'Pages with many pictures', 'Pages with a lot of text'],
            ['Advantage', 'Full control of the layout', 'Most people already know how to use it'],
            ['Disadvantage', 'Takes time to learn, and may cost money', 'Pictures and text can be hard to line up']),
          myth('A word processor is always the best choice, because everyone has one.', 'Think about the **job**. For a leaflet with photos and columns, DTP software gives a better result.'),
          p('To justify your choice, **name a feature** and say **how it helps** with this job.'),
          check('ta5-poster-software', 'Software for a school magazine'),
        ], no),
        section('exam-practice', 'Exam-style question', [
          remember('DTP stands for desktop publishing.', 'DTP gives control over where text and pictures go.', 'Office applications include word processors, presentation software and spreadsheets.'),
          exam('ta5-exam-dtp', 'A theatre programme'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['A word processor is always the best choice.', 'DTP software is only for professionals.'], teaching: ['Give the same leaflet to two groups: one uses DTP, one uses a word processor. Compare the results.', 'Ask for the feature, not just the name of the program.'] },
  },
  {
    spec: '5.3', title: 'Devices used to create and view digital communications',
    body: {
      ...base, intro: 'A device should suit the person, the task and the place.', words: ['smartboard'],
      sections: [
        section('devices', 'Five devices', [
          story('A volunteer takes photos at the fair and wants to post them straight away. Another volunteer needs to write a ten-page report.\n\nShould they use the same device?'),
          p('The first volunteer needs something light with a camera and the internet. A **smartphone** is best.\n\nThe second volunteer needs a big screen and a real keyboard. A **laptop** is best.'),
          diagram('devices-create-view'),
        ], no),
        section('smartphone', 'Smartphone', [p('**What it is like:** small, light, has a camera and is nearly always connected.\n\n**Advantage:** you can use it anywhere.\n\n**Disadvantage:** the small screen makes long work hard.')], { half: true }),
        section('tablet', 'Tablet', [p('**What it is like:** a touch screen that is larger than a phone.\n\n**Advantage:** it is easy to carry, and good for reading and drawing.\n\n**Disadvantage:** typing a lot of text is slow.')], { half: true }),
        section('pc-laptop', 'PC or laptop', [p('**What it is like:** a large screen, a keyboard and a mouse or touchpad.\n\n**Advantage:** it can run powerful programs, such as DTP software.\n\n**Disadvantage:** a PC cannot be carried, and a laptop is heavier than a tablet.')], { half: true }),
        section('smart-tv', 'Smart TV', [p('**What it is like:** a very large screen that connects to the internet.\n\n**Advantage:** a group can watch a video together.\n\n**Disadvantage:** it is not made for creating work, and it stays in one room.')], { half: true }),
        section('smartboard', 'Smartboard', [p('**What it is like:** a large touch screen on a wall.\n\n**Advantage:** a teacher can write on it and the whole class can see.\n\n**Disadvantage:** it costs a lot and is fixed to one room.')], { half: true }),
        section('choosing', 'Create or view?', [
          p('First decide if the person is **creating** or **viewing**.\n\n- **Creating** means making something. It often needs a keyboard, a large screen or a camera.\n- **Viewing** means reading, watching or listening. It needs a screen that suits the place.'),
          myth('If a device is good for viewing, it is good for creating.', 'A smart TV is great for watching a video. You would not want to edit the video on it.'),
          activity('ta5-devices-table', 'Choose the best device'),
        ], no),
        section('exam-practice', 'Exam-style question', [
          remember('The five devices are smartphone, smart TV, PC/laptop, tablet and smartboard.', 'Say if the person is creating or viewing.', 'Link the device to the task and the place.'),
          exam('ta5-exam-reporter', 'A travelling reporter'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['A device is good for creating because it is good for viewing.'], teaching: ['Separate “create” from “view” in every answer.', 'Give a person and a place, and ask pupils to rule out devices first.'] },
  },
  {
    spec: '5.4.1', title: 'Distribution channels',
    body: {
      ...base, intro: 'You have made your message. How will it reach people?', words: ['distribution-channel', 'cloud-storage', 'multimedia', 'voip'],
      sections: [
        section('what', 'What a distribution channel is', [
          story('The youth club has made a video about the fair. It is still on the laptop. Nobody has seen it.'),
          define('distribution-channel'),
          p('The **video** is the type of communication. The **website** where people watch it is the channel.'),
          myth('A channel is the same as a type of communication.', 'The type is **what** you made. The channel is **how** it gets to people. Think of a letter and the post van.'),
        ], no),
        section('channels', 'The seven channels', [
          grid(['Channel', 'What it is like', 'Advantage', 'Disadvantage'],
            ['Cloud', 'Files are shared with a link', 'Very large files can be shared, and everyone sees the same version.', 'People need the internet to open them.'],
            ['Email', 'A message with files attached', 'It can go to many people at once.', 'It may go to the junk folder, and large files may be refused.'],
            ['Messaging', 'Short messages to a phone', 'They are usually read within minutes.', 'It is not good for long messages.'],
            ['Mobile apps', 'A program on a phone', 'It can send an alert, even when the app is closed.', 'People must install it first.'],
            ['Multimedia', 'Text, sound, pictures and video together', 'It suits people who prefer to watch, read or listen.', 'Files are large, so they can be slow to open.'],
            ['VoIP', 'Live calls over the internet', 'People can ask questions straight away.', 'The sound can break up on a slow connection.'],
            ['Websites', 'Pages that anyone can open', 'They can be seen from anywhere at any time.', 'People have to visit. The website does not come to them.']),
          activity('ta5-channels-match', 'Choose a channel for each task'),
        ]),
        section('choosing', 'Choosing a channel', [
          p('Ask these questions.\n\n- Is it **urgent**? Use messaging or an app alert.\n- Is the file **very large**? Use the cloud.\n- Is it for **everyone**? Use a website.\n- Do people need to **talk**? Use VoIP.'),
          worked('Worked example: identify and explain', 'Question: A school must close because of snow. Identify a suitable distribution channel for telling parents and explain why it is suitable. [3]\n\n**Name it:** “Messaging.”\n\n**Give a reason:** “Parents get the message on their phone straight away.”\n\n**Link it to the situation:** “They read it before they leave home, so nobody travels in the snow for nothing.”'),
          check('ta5-large-file', 'Sending a very large file'),
        ], no),
        section('exam-practice', 'Exam-style question', [
          remember('The seven channels are cloud, email, messaging, mobile apps, multimedia, VoIP and websites.', 'The type is what you make. The channel is how you send it.', 'Think about size, speed and audience.'),
          exam('ta5-exam-dentist', 'Reminders from a dentist'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['A channel is the same as a type of communication.', 'A website sends messages to people.'], teaching: ['Keep “what it is” (5.1) apart from “how it is sent” (5.4).', 'VoIP and websites are in both lists. Ask pupils to say how each one is being used.'] },
  },
  {
    spec: '5.4.2', title: 'Connectivity',
    body: {
      ...base, intro: 'Devices need a connection to send and receive data. OCR names five kinds.', words: ['connectivity', 'bluetooth', 'hotspot'],
      sections: [
        section('what', 'What connectivity means', [
          story('The fair is in a park. There is no Wi-Fi. The volunteers need to take card payments.\n\nHow can the card machine connect to the internet?'),
          define('connectivity'),
          diagram('connection-range'),
          p('The volunteers could use a **mobile Wi-Fi hotspot**. A phone shares its 4G or 5G connection with the card machine.'),
        ], no),
        section('methods', 'Five ways to connect', [
          grid(['Method', 'What it is like', 'Advantage', 'Disadvantage'],
            ['4G / 5G', 'Uses the mobile phone network', 'Works in many places, even on the move.', 'Signal can be weak, and data may cost money.'],
            ['Bluetooth', 'Joins two devices that are close together', 'No cable or internet is needed.', 'It has a short range, usually about 10 metres.'],
            ['Mobile Wi-Fi hotspot', 'A phone shares its mobile internet', 'A laptop can go online almost anywhere.', 'It uses the phone’s battery and data.'],
            ['Wi-Fi', 'Many devices share a wireless network in a building', 'People can move around without cables.', 'Walls can weaken the signal.'],
            ['Wired', 'A cable joins the device to the network', 'Fast and steady, and harder for others to intercept.', 'The device must stay near the cable.']),
          myth('Wi-Fi and the internet are the same.', 'Wi-Fi joins your device to a **nearby network**. That network may then connect to the internet. If the internet is down, your Wi-Fi can still show as connected.'),
          activity('ta5-connect-match', 'Match each clue to the connection'),
        ]),
        section('choosing', 'Choosing a connection', [
          p('Look for clues in the question.\n\n- **Moving** between towns: 4G / 5G\n- **Close together:** Bluetooth\n- **No Wi-Fi**, but a phone has signal: hotspot\n- **Moving around a building:** Wi-Fi\n- **Stays on a desk** and must be fast: wired'),
          worked('Worked example: explain an advantage', 'Question: A games designer sends very large files from a desk. Explain one advantage of a wired connection for the designer. [2]\n\n**Give the advantage:** “A wired connection is fast and steady.”\n\n**Link it to the designer:** “This means that large files are sent quickly and the upload is less likely to fail.”'),
          check('ta5-connect-choose', 'Choose a connection for a delivery driver'),
        ], no),
        section('exam-practice', 'Exam-style question', [
          remember('The five methods are 4G / 5G, Bluetooth, mobile Wi-Fi hotspots, Wi-Fi and wired.', 'Bluetooth is for short distances.', 'A hotspot shares a phone’s mobile internet.'),
          exam('ta5-exam-hotspot', 'Working on a train'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['Wi-Fi and the internet are the same.', 'A hotspot needs Wi-Fi to work.'], teaching: ['Ask pupils to find the clue in the scenario before they name the connection.'] },
  },
  {
    spec: '5.5', title: 'Audience demographics',
    body: {
      ...base, intro: 'The best message in the world does not work if the audience cannot use it.', words: ['demographics', 'accessibility'],
      sections: [
        section('what', 'What demographics are', [
          story('The youth club puts all its news about the fair on social media.\n\nMr Lee is 78 and lives next to the park. He would love to go. He does not use social media, so he never hears about it.'),
          define('demographics'),
          p('OCR names four: **accessibility**, **age**, **gender** and **location**. Each one can change the type of communication, the channel and the connection.'),
        ], no),
        section('accessibility', 'Accessibility', [
          define('accessibility'),
          grid(['A person who…', 'What helps'],
            ['cannot see well', 'Large text, strong contrast and audio'],
            ['is deaf or cannot hear well', 'Captions on videos'],
            ['finds reading hard, for example because of dyslexia', 'Short sentences, clear headings, pictures and a plain background'],
            ['finds it hard to use a mouse', 'Voice control and large buttons'],
            ['is learning English', 'Simple words, pictures and a choice of language']),
          check('ta5-access-match', 'Match each need to what helps'),
        ]),
        section('age', 'Age', [
          p('People of different ages may use different devices and channels.\n\n- **Young children** may not read well. Use pictures, sound and simple words.\n- **Teenagers** often use social media and video.\n- **Some older people** prefer a phone call, an email or a printed leaflet.'),
          myth('Older people cannot use technology.', 'Many use it every day. Write “**some** older people may…” and give a reason. Offer more than one channel.'),
        ]),
        section('gender', 'Gender', [
          p('Some messages are for one group. A men’s health clinic would show men in its pictures.\n\nMost messages are for **everyone**. Use pictures and words that include all people. Do not guess what somebody likes because of their gender.'),
        ]),
        section('location', 'Location', [
          p('Where people live changes how you can reach them.'),
          grid(['Location', 'What to think about', 'What could work'],
            ['The countryside, with slow internet', 'Large videos may not load', 'Text messages and small web pages'],
            ['A busy city', 'Most people have good 4G or 5G', 'Video and mobile apps'],
            ['Another country', 'Different language and time', 'A website or email that people can read at any time']),
          check('ta5-location', 'Reaching a mountain village'),
        ]),
        section('choosing', 'Putting it all together', [
          p('To reach everyone, the youth club could use **three** channels.\n\n- Social media with a video for teenagers\n- An email newsletter for parents\n- A leaflet for people who are not online'),
          worked('Worked example: link the audience to the choice', 'Question: A museum is making a video for all visitors. Explain one way to make it suitable for people who are deaf. [2]\n\n**Say what you would do:** “Add captions to the video.”\n\n**Say how it helps this audience:** “People who are deaf can read what is being said.”'),
          activity('ta5-audience-plan', 'Choose what suits each audience'),
        ], no),
        section('exam-practice', 'Exam-style questions', [
          remember('The four demographics are accessibility, age, gender and location.', 'Do not guess. Write “some people may…” and give a reason.', 'More than one channel reaches more people.'),
          exam('ta5-exam-gp', 'A health message for the countryside'),
          exam('ta5-exam-council', 'A council that wants to go online only'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['Older people cannot use technology.', 'Accessibility is only about people who use wheelchairs.'], teaching: ['Avoid stereotypes. Ask for the evidence behind each choice.', 'Give each group one audience and the same message, then compare their plans.'] },
  },
];
