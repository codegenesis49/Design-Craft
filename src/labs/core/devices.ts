// Shared sensor and actuator catalogue.
//
// One description of each input device (what it senses and what its 0 and 1
// mean) and each output device (what it does when it receives 1). LogicCraft
// builds its components from these; SystemsCraft (embedded systems) and
// IoTCraft can import the same definitions so a "motion sensor" means the
// same thing in every lab. Pure data, no DOM.

export type SensorCategory = 'inputs' | 'sensors';

export type SensorDef = {
  type: string;
  label: string;
  category: SensorCategory;
  /** Environment key the device reads when a scene drives it. */
  senses: string;
  /** What a 1 means, written for pupils: "1 when it is dark". */
  meaning: string;
  /** What a 0 means. */
  zero: string;
  description: string;
  /**
   * Threshold devices turn a reading into 1 or 0. When the environment gives
   * a number for `senses`, the device outputs 1 when the reading is above
   * (or below) its threshold. Pupils can change the threshold.
   */
  reading?: { unit: string; threshold: number; above: boolean; min: number; max: number };
  /** Push button: 1 only while held. */
  momentary?: boolean;
  /** Not on the J277 specification: shown as enrichment. */
  enrichment?: boolean;
};

export type ActuatorDef = {
  type: string;
  label: string;
  /** Words for the two states, e.g. "on"/"off", "open"/"closed". */
  on: string;
  off: string;
  description: string;
};

export const SENSORS: SensorDef[] = [
  { type: 'switch', label: 'Toggle switch', category: 'inputs', senses: 'switch', meaning: '1 when the switch is on', zero: '0 when the switch is off', description: 'Stays on or off until it is clicked again.' },
  { type: 'button', label: 'Push button', category: 'inputs', senses: 'button', meaning: '1 while the button is held down', zero: '0 when it is released', description: 'Only gives 1 while it is pressed.', momentary: true },
  { type: 'armed', label: 'Alarm set switch', category: 'inputs', senses: 'armed', meaning: '1 when the alarm is set', zero: '0 when the alarm is not set', description: 'The owner sets or unsets the alarm system.' },
  { type: 'keypad', label: 'Keypad', category: 'inputs', senses: 'code', meaning: '1 when the correct code has been entered', zero: '0 when no code or a wrong code is entered', description: 'Gives 1 after the correct simulated code is typed.' },
  { type: 'rfid', label: 'RFID reader', category: 'inputs', senses: 'card', meaning: '1 when an authorised card is held near it', zero: '0 when there is no card or the card is not authorised', description: 'Reads a simulated contactless card.' },
  { type: 'timer', label: 'Timer', category: 'inputs', senses: 'time', meaning: '1 during the set time period', zero: '0 outside the set time period', description: 'Gives 1 between its start and end times.' },
  { type: 'ldr', label: 'Darkness sensor', category: 'sensors', senses: 'dark', meaning: '1 when it is dark', zero: '0 in daylight', description: 'A light-dependent resistor set to give 1 when the light level falls below its threshold.', reading: { unit: '% light', threshold: 30, above: false, min: 0, max: 100 } },
  { type: 'light', label: 'Light sensor', category: 'sensors', senses: 'bright', meaning: '1 when it is bright', zero: '0 when it is dim or dark', description: 'Gives 1 when the light level is above its threshold.', reading: { unit: '% light', threshold: 60, above: true, min: 0, max: 100 } },
  { type: 'pir', label: 'Motion sensor', category: 'sensors', senses: 'motion', meaning: '1 when movement is detected', zero: '0 when nothing is moving', description: 'A passive infrared (PIR) sensor that detects warm moving bodies.' },
  { type: 'proximity', label: 'Proximity sensor', category: 'sensors', senses: 'near', meaning: '1 when someone is close', zero: '0 when nobody is close', description: 'Detects a person approaching.' },
  { type: 'sound', label: 'Sound sensor', category: 'sensors', senses: 'sound', meaning: '1 when it hears a loud noise', zero: '0 when it is quiet', description: 'A microphone that gives 1 above a loudness threshold.', reading: { unit: 'dB', threshold: 60, above: true, min: 20, max: 110 } },
  { type: 'thermo', label: 'Temperature sensor', category: 'sensors', senses: 'hot', meaning: '1 when the temperature is above the set value', zero: '0 when it is at or below the set value', description: 'A thermistor that compares the temperature with a set value. It can be set to give 1 above or below the value.', reading: { unit: '°C', threshold: 25, above: true, min: -10, max: 45 } },
  { type: 'pressure', label: 'Pressure sensor', category: 'sensors', senses: 'weight', meaning: '1 when weight is detected', zero: '0 when nothing is pressing on it', description: 'A pressure pad that detects weight.' },
  { type: 'doorsensor', label: 'Door sensor', category: 'sensors', senses: 'doorOpen', meaning: '1 when the door is open', zero: '0 when the door is closed', description: 'A magnetic reed contact on a door frame.' },
  { type: 'window', label: 'Window sensor', category: 'sensors', senses: 'open', meaning: '1 when the window is open', zero: '0 when the window is closed', description: 'A magnetic contact on a window frame.' },
  { type: 'smoke', label: 'Smoke sensor', category: 'sensors', senses: 'smoke', meaning: '1 when smoke is detected', zero: '0 when the air is clear', description: 'Detects smoke particles in the air.' },
  { type: 'rain', label: 'Rain sensor', category: 'sensors', senses: 'rain', meaning: '1 when it is raining', zero: '0 when it is dry', description: 'Detects water on its surface.' },
  { type: 'water', label: 'Water level sensor', category: 'sensors', senses: 'water', meaning: '1 when the water is above the set level', zero: '0 when the water is below the set level', description: 'A float switch at a set height in a tank.', reading: { unit: '%', threshold: 20, above: true, min: 0, max: 100 } },
  { type: 'moisture', label: 'Soil moisture sensor', category: 'sensors', senses: 'dry', meaning: '1 when the soil is dry', zero: '0 when the soil is moist', description: 'Measures water in the soil and gives 1 below its threshold.', reading: { unit: '% moisture', threshold: 35, above: false, min: 0, max: 100 } },
  { type: 'beam', label: 'Light beam sensor', category: 'sensors', senses: 'beam', meaning: '1 when the beam is broken', zero: '0 when the beam is unbroken', description: 'An infrared beam across a gap. Something passing through interrupts it.' },
  { type: 'seatbelt', label: 'Seat belt sensor', category: 'sensors', senses: 'belt', meaning: '1 when the seat belt is fastened', zero: '0 when the seat belt is not fastened', description: 'A switch inside the buckle.' },
  { type: 'occupancy', label: 'Occupancy sensor', category: 'sensors', senses: 'occupied', meaning: '1 when people are in the room', zero: '0 when the room is empty', description: 'Counts people in and out of a room.' },
];

export const ACTUATORS: ActuatorDef[] = [
  { type: 'lamp', label: 'Light bulb', on: 'on', off: 'off', description: 'Glows when it receives 1.' },
  { type: 'led', label: 'LED', on: 'lit', off: 'unlit', description: 'A small indicator light.' },
  { type: 'streetlight', label: 'Streetlight', on: 'on', off: 'off', description: 'Lights the pavement when it receives 1.' },
  { type: 'buzzer', label: 'Buzzer', on: 'sounding', off: 'silent', description: 'Sounds when it receives 1.' },
  { type: 'siren', label: 'Alarm siren', on: 'sounding', off: 'silent', description: 'Flashes and sounds when it receives 1.' },
  { type: 'fan', label: 'Ceiling fan', on: 'spinning', off: 'stopped', description: 'Turns when it receives 1.' },
  { type: 'motor', label: 'Motor', on: 'running', off: 'stopped', description: 'Turns when it receives 1.' },
  { type: 'door', label: 'Door motor', on: 'open', off: 'closed', description: 'Opens a door when it receives 1.' },
  { type: 'autodoor', label: 'Automatic door', on: 'open', off: 'closed', description: 'Slides open when it receives 1.' },
  { type: 'vent', label: 'Vent motor', on: 'open', off: 'closed', description: 'Opens a vent when it receives 1.' },
  { type: 'smartwindow', label: 'Smart window', on: 'open', off: 'closed', description: 'Opens the window when it receives 1 and closes it on 0.' },
  { type: 'pump', label: 'Water pump', on: 'pumping', off: 'stopped', description: 'Moves water when it receives 1.' },
  { type: 'sprinkler', label: 'Sprinkler', on: 'spraying', off: 'off', description: 'Sprays water when it receives 1.' },
  { type: 'heater', label: 'Heating element', on: 'heating', off: 'off', description: 'Heats up when it receives 1.' },
  { type: 'traffic', label: 'Traffic lights', on: 'green', off: 'red', description: 'Shows green on 1 and red on 0.' },
  { type: 'crossing', label: 'Pedestrian crossing light', on: 'green figure', off: 'red figure', description: 'Shows the green walking figure on 1.' },
  { type: 'garage', label: 'Garage door', on: 'open', off: 'closed', description: 'Rolls up when it receives 1.' },
  { type: 'conveyor', label: 'Conveyor belt', on: 'moving', off: 'stopped', description: 'Moves packages when it receives 1.' },
  { type: 'display', label: 'Warning display', on: 'showing a warning', off: 'blank', description: 'Shows a warning message on 1.' },
  { type: 'lock', label: 'Electronic lock', on: 'unlocked', off: 'locked', description: 'Unlocks when it receives 1.' },
  { type: 'tv', label: 'Television', on: 'on', off: 'off', description: 'Switches on when it receives 1.' },
  { type: 'camera', label: 'Security camera light', on: 'recording', off: 'standby', description: 'The recording indicator lights on 1.' },
  { type: 'dispenser', label: 'Product dispenser', on: 'dispensing', off: 'idle', description: 'Releases a product when it receives 1.' },
  { type: 'ride', label: 'Ride motor', on: 'running', off: 'stopped', description: 'Starts the ride when it receives 1.' },
  { type: 'warning', label: 'Warning light', on: 'lit', off: 'unlit', description: 'A dashboard warning light.' },
];

export const sensorByType = new Map(SENSORS.map((s) => [s.type, s]));
export const actuatorByType = new Map(ACTUATORS.map((a) => [a.type, a]));

/**
 * Converts what a device reads into a Boolean. A number is compared with the
 * device's threshold (or the threshold set on the placed component), a
 * Boolean passes through.
 */
export function readDevice(
  def: SensorDef | undefined,
  value: boolean | number | undefined,
  props: { threshold?: unknown; above?: unknown } = {},
): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'number') return false;
  if (!def?.reading) return value !== 0;
  const t = typeof props.threshold === 'number' ? props.threshold : def.reading.threshold;
  const above = typeof props.above === 'boolean' ? props.above : def.reading.above;
  return above ? value > t : value < t;
}
