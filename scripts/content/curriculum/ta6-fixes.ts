// The audit of the 38 TA6 questions that were in the bank before this lesson.
// IDs, types and marks stay the same, because papers and pupils' attempts use
// them. A change makes a new version; the old wording stays in the history.
import type { Fix, Unit } from './kit';

export const fixes: Fix[] = [
  {
    id: 'og-6.2-link', note: 'Agriculture, Smart home and Banking are not OCR application areas. Uses the official areas, in an order that does not match the examples, with reasons.',
    prompt: 'Draw a line to link each example of the Internet of Everything (IoE) to its application area. One area is not used.',
    content: { left: ['A sensor in a factory warns an engineer that a machine is too hot', 'Traffic lights stay green for longer when sensors count more cars', 'A smart meter sends a home’s electricity readings to the energy supplier'], right: ['Energy management', 'Health', 'Manufacturing', 'Transport'] },
    answer: { pairs: [2, 3, 0], whys: ['Manufacturing means making goods in a factory. The sensor keeps a machine working.', 'The lights help vehicles to move with fewer delays.', 'The readings show how much energy the home uses.'] },
    hints: ['Ask what each example is for. All three use a sensor or a meter, so that does not help you to choose.'], misconceptions: ['Choosing Health because something is being measured. Look at who or what is being measured.'],
  },
  {
    id: 'og-6.2-tick', note: 'Gave no situation, used “healthcare” for the OCR area “Health”, and the medicine dispenser did not share any data.',
    prompt: 'A health service wants to use the Internet of Everything (IoE) to support patients in their own homes. Which two devices would help? Tick (✓) two boxes.',
    content: { element: 'Health', options: ['A wearable sensor that alerts a nurse when a patient falls', 'A smart speaker that plays music', 'A pill dispenser that messages a carer when medicine is missed', 'A barcode scanner at a supermarket till'] },
    answer: { why: 'Both devices collect data about a patient’s health and tell a person who can help.', whys: ['', 'It is a smart device, but playing music does not check or support a patient’s health.', '', 'This is used for selling goods. It has nothing to do with a patient’s health.'] },
    hints: ['Look for devices that share information about a patient with somebody who can help.'],
  },
  {
    id: 'og-6.2-explain', note: '“For the city” was unclear: the answers were about passengers and about cost. Now asks about one group.',
    prompt: 'A bus company connects its buses to the Internet of Everything (IoE) so that passengers can see live arrival times in an app. Explain one advantage and one disadvantage of this for the bus company.',
    model: 'Advantage: [[Passengers can see exactly when the next bus arrives|Point]], [[so more people choose the bus and the company sells more tickets|Developed]]. Disadvantage: [[The company has to pay for a tracker on every bus|Point]], [[and must keep paying to repair and update them, which reduces its profit|Developed]].',
    points: [['P', 'Advantage: passengers get accurate arrival times / the company knows where every bus is'], ['D', 'So more people use the bus / a late bus can be dealt with sooner'], ['P', 'Disadvantage: cost / reliance on connectivity / security risk'], ['D', 'So profit is lower / times are wrong when the connection fails / data could be stolen']],
    hints: ['Both parts must be about the bus company, not the passengers.'], improve: 'Say what each point means for the company, for example more income or higher costs.',
  },
  {
    id: 'gep1-8', note: 'The explanation referred to options A and C, but options can appear in a different order.',
    answer: { why: 'The fridge and the supermarket’s system exchange data without a person giving an instruction.', whys: ['A person gives the instruction, so this is human to device (H2D).', '', 'Only one device is involved, and it gives information to a person.', 'A person types the search, so this is human to device (H2D).'] },
    hints: ['Look for an example where no person starts the action.'],
  },
  {
    id: 'pp-15a', note: 'A courier closes the door, so human to device could be argued. The sensor now starts the message.',
    prompt: 'A sensor in a locker detects that the door is closed. The locker then tells the central server that the parcel has arrived. Which type of interactivity is this? Tick (✓) one box.',
    answer: { why: 'One device sends data to another. No person gives an instruction or receives the message.', whys: ['No person gives an instruction. The sensor starts the message.', '', 'No people are communicating here.', 'The message goes to a server, not to a person.'] },
    hints: ['What sends the message, and what receives it?'],
  },
  {
    id: 'os-18a', note: '“None” was not a clear option, and wrong choices had no feedback.',
    content: { options: ['Device to device (D2D)', 'Human to device (H2D)', 'Human to human', 'None of these'] },
    answer: { why: 'The sensor sends data to the heating system, and the heating responds. No person gives an instruction.', whys: ['', 'No person gives an instruction. The sensor starts the action.', 'No people are communicating here.', 'Two devices are exchanging data, so one of the types does fit.'] },
    hints: ['Who or what tells the heating to switch on?'],
  },
  {
    id: 'tl-a20', note: '“Machine-to-machine” is not the OCR term.',
    prompt: 'A greenhouse has a connected watering system. Which action is device-to-device (D2D) interaction?',
    answer: { why: 'The sensor and the controller exchange data without a person passing it on.', whys: ['The gardener is reading information from a device. No data goes to another device.', '', 'Two people are communicating, not two devices.'] },
    hints: ['Both sides must be devices.'],
  },
  {
    id: 'rev-12a', note: 'Accepted “devices” and “humans”. OCR names the pillars people, processes, data and things.',
    accepted: [['people', 'person'], ['processes', 'process'], ['data'], ['things', 'thing']],
    answer: { why: 'The four pillars are people, processes, data and things, in any order. “Devices” describes what things are, but it is not the name of the pillar.' },
  },
  {
    id: 'rev-12c', note: 'The model answer did not match the approved definitions.',
    model: '[[The IoT is a network of physical devices that collect and exchange data over the internet|Point]]. [[The IoE also includes people and processes, so the data is used to make decisions and perform actions|Point]].',
    points: [['P', 'IoT: physical devices that collect and exchange data over the internet'], ['P', 'IoE: connects people, processes, data and things, so that information can be used to make decisions or perform actions']],
    hints: ['Write one sentence about each. Which one includes people?'], improve: 'Name what the IoE adds: people and processes.',
  },
  {
    id: 'rev-13ab', note: 'Accepted “device to human”. OCR names two types only: D2D and H2D.',
    points: [['P', 'Human to device (H2D)'], ['P', 'A person gives an instruction to a device, e.g. by voice or touch'], ['D', 'The device responds by carrying out the action']],
    hints: ['The other type begins with a person.'],
  },
  {
    id: 'rev-13d', note: '“Smart home” is not an OCR area. OCR lists home use under Smart devices.',
    prompt: 'Smart devices in a home can share data with each other. Explain one advantage of this device-to-device (D2D) communication to the people who live there.',
    content: { element: 'Smart devices: home' }, hints: ['What no longer has to be done by a person?'], improve: 'Use “so” to say what the people gain, such as time or money.',
  },
  { id: 'bg-9b', note: 'Label only: “Smart homes” is not an OCR area.', content: { element: 'Energy management' } },
  { id: 'os-18b', note: 'Label only: “Smart cities” is not an OCR area.', content: { element: 'Smart devices: personal' } },
  {
    id: 'qr-ioe', note: 'Wording now matches the approved definition of the IoE.',
    prompt: 'What is the name for the connection of people, processes, data and things through networks?',
    answer: { why: 'The Internet of Everything (IoE). The Internet of Things (IoT) is only the network of devices. The IoE also includes people and processes.' }, hints: ['It is more than the Internet of Things.'],
  },
  { id: 'qr-interactivity', note: 'Accepted “machine to machine” and “person to device”, which are not the OCR terms.', accepted: [['device to device', 'D2D', 'device-to-device'], ['human to device', 'H2D', 'human-to-device']], hints: ['Both end with “device”.'] },
  {
    id: 'qr-ioe-area-link', note: 'Uses the approved name for the area, and gives a reason for each answer.',
    content: { right: ['Energy management', 'Health', 'Manufacturing', 'Military / Emergency Services', 'Transport'] },
    answer: { whys: ['The readings show how much energy is used.', 'Robot arms are used to make goods in a factory.', 'Traffic lights control the movement of vehicles.', 'Blood pressure is a sign of a patient’s health.'] }, hints: ['Look for the main purpose of each example.'],
  },
  {
    id: 'qr-ioe-areas', note: '“Smart home”, “home” and “smart meter” were accepted as areas. They are not.',
    content: { element: 'Energy management; Health; Manufacturing; Military / Emergency Services; Smart devices; Transport' },
    accepted: [['energy management', 'energy', 'smart energy'], ['health', 'healthcare', 'health care'], ['manufacturing', 'factories'], ['military / emergency services', 'military', 'emergency services', 'military and emergency services', 'military/emergency services'], ['smart devices', 'smart device'], ['transport', 'transportation', 'public transport']],
    answer: { why: 'The six areas are energy management, health, manufacturing, military / emergency services, smart devices and transport.' }, hints: ['Think of a home, a hospital, a factory and a road.'],
  },
  { id: 'qr-emergency', note: 'Hint added.', hints: ['Who would you call for a fire, an injury or a crime? Two more help at sea and on mountains.'] },
  {
    id: 'qr-pillar-link', note: '“Process” is now “Processes”, and each answer has a reason.',
    content: { right: ['Data', 'People', 'Processes', 'Things'] },
    answer: { whys: ['It is a physical device that collects data.', 'They are measurements.', 'They use the information or benefit from it.', 'It is a rule that decides what happens to the data.'] }, hints: ['A reading is not the same as the device that takes it.'],
  },
  { id: 'qr-pillars', note: 'Explains why “devices” is not accepted.', answer: { why: 'People, processes, data and things. “Devices” describes what things are, but the pillar is called things.' }, hints: ['Two of them begin with P.'] },
  { id: 'qr-tailoring', note: 'Feedback for each wrong choice.', answer: { why: 'Tailoring means changing a device to suit the person who uses it.', whys: ['', 'Plugging in a router connects it. It does not change it for a person.', '', 'This is a repair. It does not change the device for a person.', 'A cable connects devices. It does not change them for a person.'] }, hints: ['Look for a change that suits a particular person.'] },
  { id: 'nm-08', note: 'Uses the approved pillar names.', answer: { why: 'The four pillars are people, processes, data and things.' }, hints: ['One is a fact or a number. One is something you can touch.'] },
  { id: 'gc-16', note: '“Process” is now “Processes”.', content: { bank: ['Data', 'People', 'Processes', 'Things'] }, answer: { rows: [[{ given: 'The soil sensors and water valves' }, { bank: ['Things'] }], [{ given: 'Moisture readings sent every ten minutes' }, { bank: ['Data'] }], [{ given: 'The gardener who gets an alert' }, { bank: ['People'] }], [{ given: 'The steps that turn a low reading into watering at the right time' }, { bank: ['Processes'] }]] } },
];

/** Where “Read the lesson” opens for each older question. */
export const reading: Unit['reading'] = {
  'bg-9a': ['6.1', 'd2d'], 'bg-9b': ['6.2', 'disadvantages'], 'fm-17': ['6.1', 'pillars-together'], 'gc-16': ['6.1', 'four-pillars'], 'gc-17': ['6.2', 'compare-areas'],
  'gep1-8': ['6.1', 'd2d'], 'hw-14a': ['6.1', 'four-pillars'], 'hw-14b': ['6.1', 'h2d'], 'nm-08': ['6.1', 'four-pillars'], 'nm-18a': ['6.1', 'h2d'], 'nm-18b': ['6.2', 'advantages'],
  'og-6.2-explain': ['6.2', 'transport'], 'og-6.2-link': ['6.2', 'compare-areas'], 'og-6.2-tick': ['6.2', 'health'], 'og-ioe-health': ['6.2', 'health'], 'os-18a': ['6.1', 'd2d'], 'os-18b': ['6.2', 'smart-devices'],
  'pp-15a': ['6.1', 'd2d'], 'pp-15b': ['6.1', 'pillars-together'], 'qr-emergency': ['6.2', 'military-emergency'], 'qr-interactivity': ['6.1', 'd2d'], 'qr-ioe': ['6.1', 'what-is-ioe'], 'qr-ioe-area-link': ['6.2', 'compare-areas'],
  'qr-ioe-areas': ['6.2', 'compare-areas'], 'qr-pillar-link': ['6.1', 'four-pillars'], 'qr-pillars': ['6.1', 'four-pillars'], 'qr-tailoring': ['6.1', 'tailoring'], 'rev-12a': ['6.1', 'four-pillars'], 'rev-12b': ['6.1', 'four-pillars'],
  'rev-12c': ['6.1', 'what-is-ioe'], 'rev-13ab': ['6.1', 'h2d'], 'rev-13c': ['6.1', 'h2d'], 'rev-13d': ['6.1', 'd2d'], 'sr-8': ['6.1', 'h2d'], 'tl-a19': ['6.1', 'four-pillars'], 'tl-a20': ['6.1', 'd2d'], 'tl-b08': ['6.2', 'advantages'], 'tl-b10': ['6.2', 'compare-areas'],
};
