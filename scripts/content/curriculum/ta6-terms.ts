// Definitions for TA6. The wording of the first two is the owner's approved text.
import type { Card, Term } from './kit';

const use = ['6.1'];
const areas = ['6.1', '6.2'];
export const terms: Term[] = [
  { id: 'iot', term: 'Internet of Things (IoT)', aliases: ['IoT', 'Internet of Things'], specs: use,
    definition: 'A network of physical devices that collect and exchange data over the internet, either independently or through another device.',
    example: 'A wrist monitor that sends heart-rate readings over the internet.' },
  { id: 'ioe', term: 'Internet of Everything (IoE)', aliases: ['IoE', 'Internet of Everything'], specs: use,
    definition: 'The connection of people, processes, data and things through networks to share information, make decisions and perform actions.',
    example: 'A hospital system that checks heart-rate readings and alerts a nurse.' },
  { id: 'four-pillars', term: 'Four pillars', aliases: ['pillars', 'four pillars of the IoE'], specs: use,
    definition: 'The four parts that make up the Internet of Everything: people, processes, data and things.' },
  { id: 'pillar-people', term: 'People (a pillar of the IoE)', specs: use, definition: 'Individuals who use the information or benefit from the system.', example: 'Nurses and patients.' },
  { id: 'pillar-processes', term: 'Processes (a pillar of the IoE)', specs: use, definition: 'Rules and instructions that determine how data is used.', example: 'Comparing readings against a specified range and generating alerts.' },
  { id: 'pillar-data', term: 'Data (a pillar of the IoE)', specs: use, definition: 'Facts and measurements collected and exchanged.', example: 'Heart-rate readings in beats per minute.' },
  { id: 'pillar-things', term: 'Things (a pillar of the IoE)', specs: use, definition: 'Physical devices that collect, transmit or receive data.', example: 'Wearable monitor and tablet.' },
  { id: 'd2d', term: 'Device to device (D2D)', aliases: ['D2D', 'device-to-device', 'device to device'], specs: use,
    definition: 'Interaction where devices send data to each other and respond without a person giving an instruction.', example: 'A temperature sensor tells a heating system to switch on.' },
  { id: 'h2d', term: 'Human to device (H2D)', aliases: ['H2D', 'human-to-device', 'human to device'], specs: use,
    definition: 'Interaction where a person gives an instruction or information to a device and the device responds.', example: 'A person asks a smart speaker to turn on a lamp.' },
  { id: 'internet', term: 'Internet', aliases: ['the internet'], specs: use, definition: 'A worldwide network of connected computers and devices that carries data between them.', example: 'It carries a reading from a home to a hospital.' },
  { id: 'www', term: 'World Wide Web (WWW)', aliases: ['World Wide Web', 'WWW'], specs: use, definition: 'A collection of web pages that people open in a browser. It is one of the services that uses the internet.', example: 'A page where a nurse can look at a patient’s readings.' },
  { id: 'tailored', term: 'Tailored', specs: use, definition: 'Changed to suit the needs of a particular person.', example: 'Making the text larger on a phone.' },
  { id: 'application-area', term: 'Application area', aliases: ['application areas'], specs: ['2.1', '6.2'], definition: 'A part of everyday life where technology is used for a particular purpose.', example: 'Health or transport.' },
  // General advantages
  { id: 'adv-productivity', term: 'Improved productivity', specs: areas, definition: 'People complete more work in the same amount of time.', example: 'Readings are recorded automatically, so nurses spend less time writing them down and can care for more patients.' },
  { id: 'adv-automation', term: 'Automation of tasks', aliases: ['automation'], specs: areas, definition: 'Devices carry out routine jobs without a person doing each step.', example: 'A smart meter sends a reading to the energy supplier every day.' },
  { id: 'adv-accessibility', term: 'Improved accessibility', specs: areas, definition: 'More people can use a service or device, including people with disabilities.', example: 'A video doorbell makes a phone vibrate, so a deaf resident knows that somebody is at the door.' },
  { id: 'adv-decisions', term: 'Improved decision-making', specs: areas, definition: 'People choose what to do using accurate, up-to-date information.', example: 'A bus company sees where queues are building and sends an extra bus.' },
  { id: 'adv-costs', term: 'Reduced operational costs', specs: areas, definition: 'It costs less money to run a home, a service or a business each day.', example: 'A system turns down the heating in empty rooms, so less energy is paid for.' },
  { id: 'adv-remote', term: 'Remote monitoring and control', aliases: ['remote monitoring'], specs: areas, definition: 'People can check or change a device when they are somewhere else.', example: 'An engineer checks a pump from the office and switches it off.' },
  { id: 'adv-efficiency', term: 'Improved efficiency', specs: areas, definition: 'A job is done with less waste of time, energy or materials.', example: 'Traffic lights give more time to the road with the longest queue.' },
  { id: 'adv-response', term: 'Faster response to problems', specs: areas, definition: 'People or devices act sooner because a problem is detected and reported straight away.', example: 'A smoke detector alerts the fire service as soon as it senses smoke.' },
  // General disadvantages
  { id: 'dis-privacy', term: 'Privacy concerns', aliases: ['privacy'], specs: areas, definition: 'Devices may collect personal information that people do not know about or have not agreed to share.', example: 'A doorbell camera records neighbours as they walk past.' },
  { id: 'dis-hacking', term: 'Hacking and unauthorised access', aliases: ['unauthorised access'], specs: areas, definition: 'Somebody without permission gets into a device or its data.', example: 'A hacker watches live video from a home camera.' },
  { id: 'dis-barriers', term: 'Accessibility barriers', specs: areas, definition: 'Some people cannot use a device because of how it is designed or because they do not have the skills or equipment.', example: 'A warning that is only spoken is missed by a person who cannot hear it.' },
  { id: 'dis-connection', term: 'Dependence on internet connectivity', aliases: ['reliance on connectivity'], specs: areas, definition: 'Some features stop working when the internet connection is slow or lost.', example: 'The latest heart-rate reading does not reach the nurse’s tablet.' },
  { id: 'dis-install', term: 'Installation and maintenance costs', specs: areas, definition: 'Money is needed to buy, fit, repair and update the devices.', example: 'A small shop pays for sensors and then for new batteries and repairs.' },
  { id: 'dis-failure', term: 'Device and sensor failure', specs: areas, definition: 'A device or sensor breaks or stops working.', example: 'A sensor on a factory machine loses power, so nobody is warned about a fault.' },
  { id: 'dis-inaccurate', term: 'Inaccurate data', specs: areas, definition: 'The data collected is wrong, so it does not show what is really happening.', example: 'A loose wrist monitor records a heart rate that is too low.' },
  { id: 'dis-reliance', term: 'Over-reliance on technology', specs: areas, definition: 'People depend on a system so much that they stop checking things for themselves or cannot manage without it.', example: 'Staff wait for an alert and do not notice that a patient looks unwell.' },
];

const t = (id: string) => terms.find((x) => x.id === id)!;
const use61 = { topic: 'r050-ta6', subtopic: 'ta6-use', spec: '6.1' };
const kind = (id: string) => (id.startsWith('adv-') ? 'an advantage' : 'a disadvantage');
export const cards: Card[] = [
  // Cards that are already in use: the same IDs, now with the approved wording.
  { id: 'fc-ioe', ...use61, kind: 'definition', front: 'What is the Internet of Everything (IoE)?', back: t('ioe').definition, term: 'ioe', side: 'back' },
  { id: 'fc-ioe-r', ...use61, kind: 'reverse', front: t('ioe').definition, back: 'Internet of Everything (IoE)', answers: ['IoE', 'internet of everything'], term: 'ioe', side: 'front' },
  { id: 'fc-pillars', ...use61, kind: 'vocab', front: 'Name the four pillars of the Internet of Everything (IoE).', back: 'People, processes, data and things. In a hospital: the nurse and patient are people, checking a reading is a process, the reading is data and the wrist monitor is a thing.' },
  { id: 'fc-d2d', ...use61, kind: 'definition', front: 'What is meant by “device to device (D2D)”?', back: t('d2d').definition, term: 'd2d', side: 'back' },
  { id: 'fc-d2d-r', ...use61, kind: 'reverse', front: t('d2d').definition, back: 'device to device (D2D)', answers: ['device to device (D2D)', 'd2d', 'device to device'], term: 'd2d', side: 'front' },
  { id: 'fc-h2d', ...use61, kind: 'definition', front: 'What is meant by “human to device (H2D)”?', back: t('h2d').definition, term: 'h2d', side: 'back' },
  { id: 'fc-h2d-r', ...use61, kind: 'reverse', front: t('h2d').definition, back: 'human to device (H2D)', answers: ['human to device (H2D)', 'h2d', 'human to device'], term: 'h2d', side: 'front' },
  { id: 'fc-cmp-iot', ...use61, kind: 'compare', front: 'How do the internet and the World Wide Web support the IoE?', back: 'The internet carries data between connected devices. The World Wide Web lets people open web pages that show the data, such as a dashboard of readings.' },
  { id: 'fc-ioe-areas', topic: 'r050-ta6', subtopic: 'ta6-areas', spec: '6.2', kind: 'vocab', front: 'Name the six application areas of the IoE.', back: 'Energy management, health, manufacturing, military / emergency services, smart devices (business, home and personal) and transport.' },
  // New cards
  { id: 'fc-iot', ...use61, kind: 'definition', front: 'What is the Internet of Things (IoT)?', back: t('iot').definition, term: 'iot', side: 'back' },
  { id: 'fc-iot-r', ...use61, kind: 'reverse', front: t('iot').definition, back: 'Internet of Things (IoT)', answers: ['IoT', 'internet of things'], term: 'iot', side: 'front' },
  ...['people', 'processes', 'data', 'things'].map((x): Card => ({ id: 'fc-pillar-' + x, ...use61, kind: 'definition', front: `In the four pillars of the IoE, what is meant by “${x}”?`, back: t('pillar-' + x).definition, term: 'pillar-' + x, side: 'back' })),
  ...terms.filter((x) => /^(adv|dis)-/.test(x.id)).map((x): Card => ({ id: 'fc-' + x.id, topic: 'r050-ta6', subtopic: 'ta6-areas', spec: '6.2', kind: 'advdis', front: `“${x.term}” is ${kind(x.id)} of the IoE. What does it mean?`, back: x.definition, term: x.id, side: 'back' })),
];
