// The IoTCraft scenarios, each described in the shared engine's terms.
import { GREENHOUSE, PILLAR_ITEMS, simulate, sun, type Air, type GreenhouseDesign } from './greenhouse';
import { HOME_ASSETS, HOME_PILLARS, SMART_HOME, simulateHome, type HomeState } from './smarthome';
import type { IoTScenario } from './engine';

export const GREENHOUSE_SCENARIO: IoTScenario<Air> = {
  id: 'greenhouse',
  title: 'Smart greenhouse',
  scene: 'greenhouse',
  activity: GREENHOUSE,
  story: [
    'It is a hot summer day.',
    'The plants need fresh air and water.',
    'Nobody is there to help them.',
    'Build a smart system that looks after the greenhouse on its own.',
  ],
  assets: [
    { id: 'temp', label: 'Temperature sensor', kind: 'sensor', what: 'Measures how warm the air is.', at: [-0.8, 1.7, 0], connects: true },
    { id: 'soil', label: 'Soil moisture sensor', kind: 'sensor', what: 'Measures how wet the soil is.', at: [1.6, 0.75, 1.25], connects: true },
    { id: 'light', label: 'Light sensor', kind: 'sensor', what: 'Measures how bright the sun is.', at: [3.2, 2.4, -2.35], connects: true },
    { id: 'vent', label: 'Roof vent motor', kind: 'actuator', what: 'Opens the roof to let hot air out.', at: [0, 3.55, -0.9], connects: true },
    { id: 'pump', label: 'Water pump', kind: 'actuator', what: 'Waters the plants through pipes.', at: [-3.3, 0.4, -1.6], connects: true },
    { id: 'gateway', label: 'Wi-Fi gateway', kind: 'network', what: 'Connects the hub to the internet.', at: [5.6, 1.6, 2.6], connects: true },
    { id: 'dashboard', label: 'Cloud dashboard', kind: 'cloud', what: 'Keeps readings online and shows them on a phone.', at: [4.5, 6, -3], connects: false },
  ],
  sensors: [
    { id: 'temp', label: 'Temperature sensor', type: 'number', unit: ' °C', min: 10, max: 40 },
    { id: 'soil', label: 'Soil moisture sensor', type: 'number', unit: ' %', min: 0, max: 100 },
    { id: 'light', label: 'Light sensor', type: 'number', unit: ' %', min: 0, max: 100 },
  ],
  actuators: [
    { id: 'vent', label: 'Roof vent', on: 'open the roof vent', off: 'close the roof vent' },
    { id: 'pump', label: 'Water pump', on: 'start the water pump', off: 'stop the water pump' },
  ],
  pillars: PILLAR_ITEMS,
  hub: [-3, 1.0, 1.6],
  simulate: (d) => simulate(d as GreenhouseDesign) as any,
  readings: (s, sensors, a) => [
    { id: 'temp', label: 'Air', value: `${s.temp.toFixed(1)} °C`, icon: 'temp' },
    { id: 'soil', label: 'Soil', value: `${s.soil.toFixed(0)} %`, icon: 'water' },
    { id: 'light', label: 'Sun', value: `${sensors.light ?? 0} %`, icon: 'light' },
    { id: 'vent', label: 'Roof vent', value: a.vent ? 'Open' : 'Closed', icon: 'power' },
    { id: 'pump', label: 'Pump', value: a.pump ? 'On' : 'Off', icon: 'power' },
    { id: 'water', label: 'Water used', value: `${Math.round(s.water)} L`, icon: 'water' },
  ],
  label: (id, s) => (id === 'temp' ? `${(s.temp as number).toFixed(1)} °C` : id === 'soil' ? `${s.soil} %` : id === 'light' ? `${s.light} %` : ''),
  starter: { sensor: 'temp', op: '>', value: 26, actuator: 'vent', action: 'on' },
  restTime: 10 * 3600,
};

export const HOME_SCENARIO: IoTScenario<HomeState> = {
  id: 'smart-home',
  title: 'Smart home',
  scene: 'home',
  activity: SMART_HOME,
  story: [
    'It is a cold winter day.',
    'Sam leaves for work at 8 o’clock and comes home at half past 5.',
    'A parcel is delivered at 1 o’clock, when nobody is in.',
    'Make the house look after itself, and tell Sam when the door opens.',
  ],
  assets: HOME_ASSETS,
  sensors: [
    { id: 'motion', label: 'Motion sensor', type: 'yesno', yes: 'detects motion', no: 'detects nothing' },
    { id: 'door', label: 'Door sensor', type: 'yesno', yes: 'detects the door open', no: 'detects the door shut' },
    { id: 'temp', label: 'Temperature sensor', type: 'number', unit: ' °C', min: 5, max: 30 },
  ],
  actuators: [
    { id: 'lamp', label: 'Hall light', on: 'switch the hall light on', off: 'switch the hall light off' },
    { id: 'heater', label: 'Radiator', on: 'switch the radiator on', off: 'switch the radiator off' },
    { id: 'phone', label: 'Phone alert', on: 'send a phone alert', off: 'send no alert' },
  ],
  pillars: HOME_PILLARS,
  hub: [-3.3, 0.9, -0.8],
  simulate: simulateHome,
  readings: (s, sensors, a) => [
    { id: 'temp', label: 'Living room', value: `${s.temp.toFixed(1)} °C`, icon: 'temp' },
    { id: 'motion', label: 'Hall', value: sensors.motion ? 'Someone there' : 'Empty', icon: 'motion' },
    { id: 'door', label: 'Front door', value: s.doorOpen ? 'Open' : 'Shut', icon: 'door' },
    { id: 'lamp', label: 'Hall light', value: a.lamp ? 'On' : 'Off', icon: 'light' },
    { id: 'heater', label: 'Radiator', value: a.heater ? 'On' : 'Off', icon: 'power' },
    { id: 'phone', label: 'Phone', value: a.phone ? 'Door opened!' : 'No new alerts', icon: 'alert' },
  ],
  label: (id, s) => (id === 'temp' ? `${(s.temp as number).toFixed(1)} °C` : id === 'motion' ? (s.motion ? 'Motion' : 'Still') : id === 'door' ? (s.door ? 'Open' : 'Shut') : ''),
  starter: { sensor: 'motion', op: 'is', value: 1, actuator: 'lamp', action: 'on' },
  restTime: 17.5 * 3600,
};

export const SCENARIOS = [GREENHOUSE_SCENARIO, HOME_SCENARIO];
export { sun };
