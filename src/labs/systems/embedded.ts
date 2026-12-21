// Embedded systems (J277 1.1.3): which devices have a computer built in to
// do one dedicated job, and what makes them embedded.

export type Gadget = {
  id: string;
  name: string;
  icon: string;
  embedded: boolean;
  why: string;
  inputs: string[];
  outputs: string[];
};

export const GADGETS: Gadget[] = [
  { id: 'washer', name: 'Washing machine', icon: '🧺', embedded: true, why: 'A dedicated controller runs the wash programmes and nothing else.', inputs: ['Programme dial', 'Water level sensor', 'Temperature sensor'], outputs: ['Drum motor', 'Heater', 'Display'] },
  { id: 'microwave', name: 'Microwave oven', icon: '🍲', embedded: true, why: 'It only times and controls cooking. Its program is in ROM and cannot be changed by the user.', inputs: ['Keypad', 'Door switch'], outputs: ['Magnetron', 'Turntable motor', 'Display', 'Beeper'] },
  { id: 'thermostat', name: 'Smart thermostat', icon: '🌡️', embedded: true, why: 'It does one job: keep the temperature at the target by switching the boiler.', inputs: ['Temperature sensor', 'Buttons'], outputs: ['Boiler relay', 'Display'] },
  { id: 'traffic', name: 'Traffic light controller', icon: '🚦', embedded: true, why: 'A small computer runs the light sequence and reads the road sensors, all day, every day.', inputs: ['Vehicle sensor', 'Pedestrian button'], outputs: ['Lights', 'Beeper'] },
  { id: 'fitness', name: 'Fitness tracker', icon: '⌚', embedded: true, why: 'Built to count steps and heart rate. It is small, uses little power and its software is fixed.', inputs: ['Accelerometer', 'Heart rate sensor'], outputs: ['Small screen', 'Vibration motor'] },
  { id: 'car', name: 'Car engine management unit', icon: '🚗', embedded: true, why: 'Controls fuel and ignition for the engine only, reacting in real time to sensors.', inputs: ['Oxygen sensor', 'Throttle position'], outputs: ['Fuel injectors', 'Spark plugs'] },
  { id: 'laptop', name: 'Laptop', icon: '💻', embedded: false, why: 'A general purpose computer: users install and run many different programs.', inputs: [], outputs: [] },
  { id: 'desktop', name: 'Desktop PC', icon: '🖥️', embedded: false, why: 'General purpose: it can be used for games, documents, programming and more.', inputs: [], outputs: [] },
  { id: 'phone', name: 'Smartphone', icon: '📱', embedded: false, why: 'Although small, it is general purpose: users install apps to do almost anything.', inputs: [], outputs: [] },
];

export const CHARACTERISTICS = [
  { id: 'dedicated', text: 'Has one dedicated job (a single purpose)', correct: true },
  { id: 'inside', text: 'Built into (embedded in) a larger device', correct: true },
  { id: 'small', text: 'Usually small, low power and low cost', correct: true },
  { id: 'rom', text: 'Its program is usually stored in ROM and rarely changed', correct: true },
  { id: 'apps', text: 'Users install lots of different apps on it', correct: false },
  { id: 'keyboard', text: 'Always has a keyboard and a mouse', correct: false },
];
