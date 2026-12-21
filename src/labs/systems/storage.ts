// Storage Lab data (J277 1.2.2). Figures are typical consumer values in
// 2026, rounded for pupils; the lab compares devices on the six
// characteristics the specification names.

export type Characteristic = 'capacity' | 'speed' | 'portability' | 'durability' | 'reliability' | 'cost';
export const CHARACTERISTICS: { id: Characteristic; label: string; question: string }[] = [
  { id: 'capacity', label: 'Capacity', question: 'How much data it can hold' },
  { id: 'speed', label: 'Speed', question: 'How quickly data can be read and written' },
  { id: 'portability', label: 'Portability', question: 'How easy it is to carry (size and weight)' },
  { id: 'durability', label: 'Durability', question: 'How well it survives knocks, drops, heat and water' },
  { id: 'reliability', label: 'Reliability', question: 'How consistently it works over a long life without losing data' },
  { id: 'cost', label: 'Cost', question: 'Price for each gigabyte stored (higher rating = cheaper)' },
];

export type Technology = 'magnetic' | 'solid state' | 'optical';
export type Device = {
  id: string;
  name: string;
  tech: Technology;
  /** Typical capacity text and read speed (MB/s). */
  capacity: string;
  readMBs: number;
  costPerGB: string;
  /** 1 (poor) to 5 (excellent) for each characteristic. */
  rating: Record<Characteristic, number>;
  moving: boolean;
  notes: string;
};

export const DEVICES: Device[] = [
  { id: 'hdd', name: 'Hard disk drive', tech: 'magnetic', capacity: '1–20 TB', readMBs: 160, costPerGB: '≈ 2p', moving: true, rating: { capacity: 5, speed: 2, portability: 2, durability: 2, reliability: 3, cost: 5 }, notes: 'Spinning platters and a moving read/write head. Cheap per gigabyte but can be damaged if dropped while running.' },
  { id: 'tape', name: 'Magnetic tape', tech: 'magnetic', capacity: '12–45 TB per cartridge', readMBs: 300, costPerGB: '≈ 0.5p', moving: true, rating: { capacity: 5, speed: 1, portability: 3, durability: 4, reliability: 4, cost: 5 }, notes: 'Data is read in order (serial access), so finding one file is slow. Used by organisations for large archives and backups.' },
  { id: 'ssd', name: 'Solid state drive', tech: 'solid state', capacity: '250 GB–8 TB', readMBs: 3500, costPerGB: '≈ 6p', moving: false, rating: { capacity: 4, speed: 5, portability: 4, durability: 5, reliability: 4, cost: 3 }, notes: 'Flash memory with no moving parts. Very fast and shock resistant, but more expensive per gigabyte than a hard disk.' },
  { id: 'usb', name: 'USB flash drive', tech: 'solid state', capacity: '16–512 GB', readMBs: 150, costPerGB: '≈ 10p', moving: false, rating: { capacity: 2, speed: 3, portability: 5, durability: 4, reliability: 3, cost: 3 }, notes: 'Small enough for a keyring. Easy to lose, and cheap ones wear out after many writes.' },
  { id: 'sd', name: 'SD card', tech: 'solid state', capacity: '32 GB–1 TB', readMBs: 90, costPerGB: '≈ 12p', moving: false, rating: { capacity: 2, speed: 3, portability: 5, durability: 4, reliability: 3, cost: 3 }, notes: 'Tiny flash card used in cameras, drones and games consoles.' },
  { id: 'dvd', name: 'DVD', tech: 'optical', capacity: '4.7 GB', readMBs: 20, costPerGB: '≈ 5p', moving: true, rating: { capacity: 1, speed: 1, portability: 4, durability: 2, reliability: 2, cost: 4 }, notes: 'A laser reads pits and lands on the disc. Scratches cause errors. Cheap to make in large numbers.' },
  { id: 'bluray', name: 'Blu-ray disc', tech: 'optical', capacity: '25–100 GB', readMBs: 50, costPerGB: '≈ 2p', moving: true, rating: { capacity: 2, speed: 1, portability: 4, durability: 2, reliability: 3, cost: 4 }, notes: 'A shorter-wavelength laser fits more data than a DVD. Used to sell films and games.' },
];

export type Scenario = {
  id: string;
  story: string;
  /** Devices that are a good answer. */
  accept: string[];
  /** Characteristics that justify the choice. */
  because: Characteristic[];
  explain: string;
};

export const SCENARIOS: Scenario[] = [
  { id: 'camera', story: 'A wildlife photographer needs storage inside their camera for thousands of photos while hiking.', accept: ['sd'], because: ['portability', 'durability'], explain: 'An SD card is tiny and light, and with no moving parts it survives being knocked about outdoors.' },
  { id: 'laptop', story: 'A student wants a laptop that starts quickly and survives being carried in a school bag every day.', accept: ['ssd'], because: ['speed', 'durability'], explain: 'An SSD is fast and has no moving parts, so it copes with bumps and loads programs quickly.' },
  { id: 'cctv', story: 'A shop records CCTV from 16 cameras all day and must keep 10 TB of video as cheaply as possible.', accept: ['hdd'], because: ['capacity', 'cost'], explain: 'Hard disks give large capacity at the lowest cost per gigabyte for data that is written and read often.' },
  { id: 'archive', story: 'A bank must keep a monthly backup of 200 TB for seven years. It is rarely read back.', accept: ['tape', 'hdd'], because: ['capacity', 'cost', 'reliability'], explain: 'Magnetic tape stores huge amounts very cheaply and lasts for years; slow access does not matter for rarely used archives.' },
  { id: 'film', story: 'A studio wants to sell a high-definition film in shops so people can play it on a home player.', accept: ['bluray'], because: ['cost', 'capacity'], explain: 'Blu-ray discs are cheap to mass-produce and hold a full HD film.' },
  { id: 'homework', story: 'A pupil needs to carry 5 GB of coursework between home and school every day.', accept: ['usb'], because: ['portability', 'cost'], explain: 'A USB flash drive is small, cheap and plugs into any computer.' },
];

/** Seconds to copy a file of `gb` gigabytes. */
export const copySeconds = (d: Device, gb: number) => (gb * 1000) / d.readMBs;
