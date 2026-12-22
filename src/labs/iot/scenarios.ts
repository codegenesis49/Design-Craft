// The IoTCraft scenarios, each described in the shared engine's terms.
import { GREENHOUSE, GREENHOUSE_DEVICES, GREENHOUSE_LEGACY, GREENHOUSE_ROOMS, GREENHOUSE_SPOTS, PILLAR_ITEMS, running, simulate, sun, type Air } from './greenhouse';
import { HOME_DEVICES, HOME_LEGACY, HOME_PILLARS, HOME_ROOMS, HOME_SPOTS, SMART_HOME, effects, simulateHome, type HomeState } from './smarthome';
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
  catalogue: GREENHOUSE_DEVICES,
  spots: GREENHOUSE_SPOTS,
  rooms: GREENHOUSE_ROOMS,
  legacy: GREENHOUSE_LEGACY,
  pillars: PILLAR_ITEMS,
  hub: [-3, 1.0, 1.6],
  online: { dashboard: [4.5, 6, -3] },
  camera: { position: [9, 7, 11], target: [0, 1, 0], min: 6, max: 26 },
  daylight: [6, 20],
  simulate: (d) => simulate(d),
  readings: (s, _sensors, a, d, t) => {
    const r = running(d, a);
    return [
      { id: 'temp', label: 'Air', value: `${s.temp.toFixed(1)} °C`, icon: 'temp' },
      { id: 'soil', label: 'Soil', value: `${s.soil.toFixed(0)} %`, icon: 'water' },
      { id: 'light', label: 'Sun', value: `${Math.round(sun(t) * 100)} %`, icon: 'light' },
      { id: 'vent', label: 'Roof vent', value: r.vent ? 'Open' : 'Closed', icon: 'power' },
      { id: 'pump', label: 'Pump', value: r.pump ? 'On' : 'Off', icon: 'power' },
      { id: 'water', label: 'Water used', value: `${Math.round(s.water)} L`, icon: 'water' },
    ];
  },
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
    'Make the house look after itself, and tell Sam when the parcel arrives.',
  ],
  catalogue: HOME_DEVICES,
  spots: HOME_SPOTS,
  rooms: HOME_ROOMS,
  legacy: HOME_LEGACY,
  pillars: HOME_PILLARS,
  hub: [-6.12, 0.8, 2.3],
  online: { cloud: [3.5, 5.5, -7.8], 'phone-app': [5.6, 3.2, 7.6] },
  camera: { position: [-0.6, 18.5, 12.5], target: [-2.6, 0, 0.9], min: 4, max: 40 },
  daylight: [7.8, 16.2],
  simulate: simulateHome,
  readings: (s, _sensors, a, d) => {
    const { lit, heated } = effects(d, a);
    const phone = d.devices.find((p) => p.type === 'phone-app');
    return [
      { id: 'temp', label: 'Living room', value: `${s.temps.living.toFixed(1)} °C`, icon: 'temp' },
      { id: 'motion', label: 'Hall', value: s.room === 'hall' ? 'Sam is here' : 'Empty', icon: 'motion' },
      { id: 'door', label: 'Front door', value: s.doorOpen ? 'Open' : 'Shut', icon: 'door' },
      { id: 'lamp', label: 'Hall light', value: lit.has('hall') ? 'On' : 'Off', icon: 'light' },
      { id: 'heater', label: 'Living room heat', value: heated.has('living') ? 'On' : 'Off', icon: 'power' },
      { id: 'phone', label: 'Phone', value: phone && a[phone.id] ? 'New alert!' : 'No new alerts', icon: 'alert' },
    ];
  },
  restTime: 13 * 3600,
};

export const SCENARIOS = [GREENHOUSE_SCENARIO, HOME_SCENARIO];
export { sun };
