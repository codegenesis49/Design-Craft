// Computer Builder model: component catalogue, slots, compatibility and the
// boot sequence. Pure, so the same rules drive the drag-and-drop UI, the
// diagnostics and the marking of build challenges. Hardware detail is kept
// at the level a GCSE pupil needs: no chipsets, form factors or voltages.

export type PartKind =
  | 'motherboard'
  | 'cpu'
  | 'cooler'
  | 'ram'
  | 'rom'
  | 'hdd'
  | 'ssd'
  | 'optical'
  | 'gpu'
  | 'psu'
  | 'fan'
  | 'nic'
  | 'wifi'
  | 'monitor'
  | 'keyboard'
  | 'mouse'
  | 'printer'
  | 'speakers'
  | 'usb';

export type SlotId =
  | 'board'
  | 'socket'
  | 'cooler'
  | 'ram1'
  | 'ram2'
  | 'rom'
  | 'pcie16'
  | 'pcie1'
  | 'bay1'
  | 'bay2'
  | 'bay3'
  | 'psu'
  | 'fan'
  | 'display'
  | 'usb1'
  | 'usb2'
  | 'usb3'
  | 'audio';

export type Role = 'process' | 'memory' | 'storage' | 'input' | 'output' | 'power' | 'cooling' | 'communication' | 'board';

export type Option = { id: string; label: string; values: { value: number | string; label: string }[] };

export type PartDef = {
  kind: PartKind;
  name: string;
  role: Role;
  /** What it does, written for pupils. */
  fn: string;
  /** Slots it fits. */
  fits: SlotId[];
  /** Searchable words. */
  keywords: string;
  /** Configurable properties with the default first. */
  options: Option[];
};

/** Where each part appears in the specification. Parts with no J277 point are KS3 or wider knowledge. */
export function specOf(kind: PartKind): string {
  if (kind === 'cpu' || kind === 'cooler') return kind === 'cpu' ? 'J277 1.1' : 'KS3';
  if (['ram', 'rom', 'hdd', 'ssd', 'optical', 'usb'].includes(kind)) return 'J277 1.2';
  if (kind === 'nic' || kind === 'wifi') return 'J277 1.3';
  return 'KS3';
}

export const PARTS: PartDef[] = [
  {
    kind: 'motherboard', name: 'Motherboard', role: 'board',
    fn: 'The main circuit board. Every other component plugs into it, and it carries power and data between them along its buses.',
    fits: ['board'], keywords: 'mainboard circuit board buses', options: [],
  },
  {
    kind: 'cpu', name: 'Processor (CPU)', role: 'process',
    fn: 'Fetches, decodes and executes instructions. Its clock speed, number of cores and cache size affect how fast it works.',
    fits: ['socket'], keywords: 'cpu processor central processing unit chip cores clock cache',
    options: [
      { id: 'clock', label: 'Clock speed', values: [{ value: 3.2, label: '3.2 GHz' }, { value: 2.0, label: '2.0 GHz' }, { value: 4.5, label: '4.5 GHz' }] },
      { id: 'cores', label: 'Cores', values: [{ value: 4, label: '4 cores' }, { value: 2, label: '2 cores' }, { value: 8, label: '8 cores' }] },
      { id: 'cache', label: 'Cache', values: [{ value: 8, label: '8 MB' }, { value: 4, label: '4 MB' }, { value: 32, label: '32 MB' }] },
    ],
  },
  {
    kind: 'cooler', name: 'CPU cooler', role: 'cooling',
    fn: 'A heat sink and fan that carry heat away from the processor. Without it the CPU overheats and the computer shuts down.',
    fits: ['cooler'], keywords: 'heatsink fan cooling temperature', options: [],
  },
  {
    kind: 'ram', name: 'RAM module', role: 'memory',
    fn: 'Main memory. Holds the operating system, programs and data currently in use. It is volatile: everything is lost when the power goes off.',
    fits: ['ram1', 'ram2'], keywords: 'ram memory primary main volatile stick dimm',
    options: [{ id: 'gb', label: 'Capacity', values: [{ value: 8, label: '8 GB' }, { value: 4, label: '4 GB' }, { value: 16, label: '16 GB' }, { value: 32, label: '32 GB' }] }],
  },
  {
    kind: 'rom', name: 'Firmware chip (ROM)', role: 'memory',
    fn: 'Read only memory holding the firmware (BIOS or UEFI). It is non-volatile, so the start-up instructions are there every time the computer is switched on.',
    fits: ['rom'], keywords: 'rom bios uefi firmware boot startup non-volatile',
    options: [{ id: 'boot', label: 'Boot order', values: [{ value: 'ssd-first', label: 'Internal drive first' }, { value: 'usb-first', label: 'USB first' }, { value: 'optical-first', label: 'Optical first' }] }],
  },
  {
    kind: 'hdd', name: 'Hard disk drive', role: 'storage',
    fn: 'Magnetic secondary storage. Spinning platters give large capacity at low cost, but it is slower and less durable than an SSD.',
    fits: ['bay1', 'bay2', 'bay3'], keywords: 'hdd hard disk magnetic secondary storage platter',
    options: [
      { id: 'tb', label: 'Capacity', values: [{ value: 2, label: '2 TB' }, { value: 1, label: '1 TB' }, { value: 4, label: '4 TB' }] },
      { id: 'os', label: 'Contents', values: [{ value: 'empty', label: 'Empty' }, { value: 'os', label: 'Operating system installed' }] },
    ],
  },
  {
    kind: 'ssd', name: 'Solid state drive', role: 'storage',
    fn: 'Solid state secondary storage using flash memory. No moving parts, so it is fast, quiet and durable.',
    fits: ['bay1', 'bay2', 'bay3'], keywords: 'ssd solid state flash secondary storage nvme',
    options: [
      { id: 'tb', label: 'Capacity', values: [{ value: 0.5, label: '500 GB' }, { value: 0.25, label: '250 GB' }, { value: 1, label: '1 TB' }] },
      { id: 'os', label: 'Contents', values: [{ value: 'os', label: 'Operating system installed' }, { value: 'empty', label: 'Empty' }] },
    ],
  },
  {
    kind: 'optical', name: 'Optical drive', role: 'storage',
    fn: 'Reads and writes optical discs with a laser. Discs are cheap to distribute but hold less than other storage.',
    fits: ['bay1', 'bay2', 'bay3'], keywords: 'optical cd dvd blu-ray disc laser drive',
    options: [{ id: 'media', label: 'Reads', values: [{ value: 'dvd', label: 'CD and DVD' }, { value: 'cd', label: 'CD only' }, { value: 'bluray', label: 'CD, DVD and Blu-ray' }] }],
  },
  {
    kind: 'gpu', name: 'Graphics card (GPU)', role: 'output',
    fn: 'A graphics processing unit with many simple cores that draw images, video and games quickly. Uses a lot of power.',
    fits: ['pcie16'], keywords: 'gpu graphics card video display gaming',
    options: [{ id: 'tier', label: 'Graphics', values: [{ value: 'mid', label: 'Mid-range (180 W)' }, { value: 'basic', label: 'Basic (75 W)' }, { value: 'high', label: 'High-end (320 W)' }] }],
  },
  {
    kind: 'psu', name: 'Power supply (PSU)', role: 'power',
    fn: 'Converts mains electricity into the low voltages the components need. Its wattage must cover everything installed.',
    fits: ['psu'], keywords: 'psu power supply watts electricity',
    options: [{ id: 'watts', label: 'Wattage', values: [{ value: 450, label: '450 W' }, { value: 250, label: '250 W' }, { value: 650, label: '650 W' }, { value: 850, label: '850 W' }] }],
  },
  {
    kind: 'fan', name: 'Case fan', role: 'cooling',
    fn: 'Moves cool air through the case and pushes warm air out.',
    fits: ['fan'], keywords: 'fan airflow cooling case', options: [],
  },
  {
    kind: 'nic', name: 'Network interface card', role: 'communication',
    fn: 'Connects the computer to a wired network with an Ethernet cable. Every NIC has a unique MAC address.',
    fits: ['pcie1'], keywords: 'nic network ethernet card lan mac', options: [],
  },
  {
    kind: 'wifi', name: 'Wireless adapter', role: 'communication',
    fn: 'Connects the computer to a wireless network (Wi-Fi) using radio waves.',
    fits: ['pcie1', 'usb1', 'usb2', 'usb3'], keywords: 'wifi wireless adapter radio network', options: [],
  },
  {
    kind: 'monitor', name: 'Monitor', role: 'output',
    fn: 'An output device that shows images from the graphics output.',
    fits: ['display'], keywords: 'monitor screen display output',
    options: [{ id: 'res', label: 'Resolution', values: [{ value: '1920x1080', label: '1920 × 1080 (Full HD)' }, { value: '1366x768', label: '1366 × 768' }, { value: '3840x2160', label: '3840 × 2160 (4K)' }] }],
  },
  {
    kind: 'keyboard', name: 'Keyboard', role: 'input',
    fn: 'An input device for typing text and commands.',
    fits: ['usb1', 'usb2', 'usb3'], keywords: 'keyboard input typing usb', options: [],
  },
  {
    kind: 'mouse', name: 'Mouse', role: 'input',
    fn: 'An input device that moves a pointer and clicks on screen.',
    fits: ['usb1', 'usb2', 'usb3'], keywords: 'mouse pointer input usb', options: [],
  },
  {
    kind: 'printer', name: 'Printer', role: 'output',
    fn: 'An output device that puts text and images on paper. The operating system needs a driver to talk to it.',
    fits: ['usb1', 'usb2', 'usb3'], keywords: 'printer output paper driver usb', options: [],
  },
  {
    kind: 'speakers', name: 'Speakers', role: 'output',
    fn: 'An output device that plays sound.',
    fits: ['audio', 'usb1', 'usb2', 'usb3'], keywords: 'speakers sound audio output', options: [],
  },
  {
    kind: 'usb', name: 'USB flash drive', role: 'storage',
    fn: 'Small, portable solid state storage that plugs into a USB port.',
    fits: ['usb1', 'usb2', 'usb3'], keywords: 'usb flash drive memory stick pen drive portable removable',
    options: [
      { id: 'gb', label: 'Capacity', values: [{ value: 64, label: '64 GB' }, { value: 16, label: '16 GB' }, { value: 256, label: '256 GB' }] },
      { id: 'os', label: 'Contents', values: [{ value: 'files', label: 'Files' }, { value: 'os', label: 'Operating system installer' }] },
    ],
  },
];

export const part = (k: PartKind) => PARTS.find((p) => p.kind === k)!;

export type SlotDef = { id: SlotId; label: string; needs?: SlotId; area: 'case' | 'board' | 'ports'; accepts: string };

export const SLOTS: SlotDef[] = [
  { id: 'board', label: 'Motherboard tray', area: 'case', accepts: 'motherboard' },
  { id: 'socket', label: 'CPU socket', needs: 'board', area: 'board', accepts: 'a processor' },
  { id: 'cooler', label: 'Cooler mount', needs: 'socket', area: 'board', accepts: 'a CPU cooler' },
  { id: 'ram1', label: 'RAM slot 1', needs: 'board', area: 'board', accepts: 'a RAM module' },
  { id: 'ram2', label: 'RAM slot 2', needs: 'board', area: 'board', accepts: 'a RAM module' },
  { id: 'rom', label: 'Firmware chip', needs: 'board', area: 'board', accepts: 'the firmware ROM chip' },
  { id: 'pcie16', label: 'Graphics slot (PCIe x16)', needs: 'board', area: 'board', accepts: 'a graphics card' },
  { id: 'pcie1', label: 'Expansion slot (PCIe x1)', needs: 'board', area: 'board', accepts: 'a network or wireless card' },
  { id: 'bay1', label: 'Drive bay 1', area: 'case', accepts: 'a hard disk, SSD or optical drive' },
  { id: 'bay2', label: 'Drive bay 2', area: 'case', accepts: 'a hard disk, SSD or optical drive' },
  { id: 'bay3', label: 'Drive bay 3', area: 'case', accepts: 'a hard disk, SSD or optical drive' },
  { id: 'psu', label: 'Power supply bay', area: 'case', accepts: 'a power supply' },
  { id: 'fan', label: 'Case fan mount', area: 'case', accepts: 'a case fan' },
  { id: 'display', label: 'Display port', needs: 'board', area: 'ports', accepts: 'a monitor' },
  { id: 'usb1', label: 'USB port 1', needs: 'board', area: 'ports', accepts: 'a USB device' },
  { id: 'usb2', label: 'USB port 2', needs: 'board', area: 'ports', accepts: 'a USB device' },
  { id: 'usb3', label: 'USB port 3', needs: 'board', area: 'ports', accepts: 'a USB device' },
  { id: 'audio', label: 'Audio socket', needs: 'board', area: 'ports', accepts: 'speakers' },
];
export const slot = (id: SlotId) => SLOTS.find((s) => s.id === id)!;

export type Installed = { kind: PartKind; props: Record<string, number | string> };
export type Build = Partial<Record<SlotId, Installed>>;

export function defaults(kind: PartKind): Installed {
  const p = part(kind);
  return { kind, props: Object.fromEntries(p.options.map((o) => [o.id, o.values[0].value])) };
}

/** Can `kind` go in `slot` given what is already installed? */
export function canPlace(build: Build, kind: PartKind, at: SlotId): { ok: true } | { ok: false; reason: string } {
  const p = part(kind);
  const s = slot(at);
  if (!p.fits.includes(at)) {
    const where = p.fits.map((f) => slot(f).label.replace(/ \d$/, '')).filter((v, i, a) => a.indexOf(v) === i).join(' or ');
    return { ok: false, reason: `${p.name} does not fit the ${s.label.toLowerCase()}. The ${s.label.toLowerCase()} takes ${s.accepts}. Try the ${where.toLowerCase()}.` };
  }
  if (s.needs && !build[s.needs]) {
    return { ok: false, reason: s.needs === 'board' ? `Install the motherboard first: the ${s.label.toLowerCase()} is part of it.` : `Install the ${slot(s.needs).label.toLowerCase()} part first.` };
  }
  if (build[at]) return { ok: false, reason: `The ${s.label.toLowerCase()} already has ${part(build[at]!.kind).name.toLowerCase()} in it. Remove it first.` };
  return { ok: true };
}

/** Removing a part also removes anything that depended on it. */
export function remove(build: Build, at: SlotId): Build {
  const next: Build = { ...build };
  delete next[at];
  let changed = true;
  while (changed) {
    changed = false;
    for (const s of SLOTS) if (next[s.id] && s.needs && !next[s.needs]) {
      delete next[s.id];
      changed = true;
    }
  }
  return next;
}

export function draw(i: Installed): number {
  switch (i.kind) {
    case 'motherboard': return 40;
    case 'cpu': return Math.round(Number(i.props.cores) * 9 + Number(i.props.clock) * 12);
    case 'cooler': return 3;
    case 'ram': return 4;
    case 'rom': return 0;
    case 'hdd': return 9;
    case 'ssd': return 4;
    case 'optical': return 15;
    case 'gpu': return i.props.tier === 'high' ? 320 : i.props.tier === 'mid' ? 180 : 75;
    case 'fan': return 3;
    case 'nic': return 3;
    case 'wifi': return 3;
    case 'usb': return 1;
    case 'keyboard': return 1;
    case 'mouse': return 1;
    default: return 0; // monitor, printer and speakers have their own mains power
  }
}

export function totals(build: Build) {
  const items = (Object.values(build) as (Installed | undefined)[]).filter((i): i is Installed => !!i);
  const ram = items.filter((i) => i.kind === 'ram').reduce((s, i) => s + Number(i.props.gb), 0);
  const power = items.reduce((s, i) => s + draw(i), 0);
  const psu = items.find((i) => i.kind === 'psu');
  return { ram, power, capacity: psu ? Number(psu.props.watts) : 0 };
}

export type BootStage = 'power' | 'firmware' | 'post' | 'boot-device' | 'load-os' | 'desktop';
export type BootStep = {
  stage: BootStage;
  title: string;
  detail: string;
  ok: boolean;
  /** Warnings do not stop the boot. */
  warning?: boolean;
  /** What appears on the monitor. */
  screen?: string;
  /** What the pupil hears (beep codes, fans). */
  sound?: string;
  /** Diagnostic id used by marking and troubleshooting. */
  code?: Diagnostic;
};

export type Diagnostic =
  | 'no-psu'
  | 'no-board'
  | 'no-power'
  | 'no-cpu'
  | 'no-rom'
  | 'no-ram'
  | 'overheat'
  | 'no-display'
  | 'no-storage'
  | 'no-os'
  | 'low-ram'
  | 'no-keyboard'
  | 'no-network';

export type BootResult = { steps: BootStep[]; booted: boolean; bootDevice?: SlotId; loadSeconds?: number; failure?: Diagnostic };

const DRIVES: SlotId[] = ['bay1', 'bay2', 'bay3'];
const USBS: SlotId[] = ['usb1', 'usb2', 'usb3'];

/** Simulates switching on. Stops at the first fault, like a real computer. */
export function boot(build: Build): BootResult {
  const steps: BootStep[] = [];
  const fail = (s: Omit<BootStep, 'ok'> & { code: Diagnostic }): BootResult => {
    steps.push({ ...s, ok: false });
    return { steps, booted: false, failure: s.code };
  };
  const t = totals(build);
  // 1. Power
  if (!build.psu) return fail({ stage: 'power', title: 'No power', detail: 'Nothing happens when the power button is pressed. There is no power supply to convert mains electricity for the components.', code: 'no-psu' });
  if (!build.board) return fail({ stage: 'power', title: 'Nothing to power', detail: 'The power supply works, but there is no motherboard to carry power and signals to the components.', code: 'no-board' });
  if (t.power > t.capacity)
    return fail({
      stage: 'power',
      title: 'Insufficient power',
      detail: `The components need about ${t.power} W but the power supply only provides ${t.capacity} W. The computer switches itself off straight away to protect the parts.`,
      sound: 'Click, then silence',
      code: 'no-power',
    });
  steps.push({ stage: 'power', title: 'Power supplied', detail: `The power supply provides ${t.capacity} W; the components need about ${t.power} W. Fans start to spin and the power light comes on.`, ok: true, sound: 'Fans whirr' });
  // 2. Firmware
  if (!build.socket) return fail({ stage: 'firmware', title: 'Missing processor', detail: 'The fans spin but nothing appears on screen. Without a CPU there is nothing to fetch and execute the firmware instructions.', code: 'no-cpu' });
  if (!build.rom) return fail({ stage: 'firmware', title: 'No firmware', detail: 'The CPU starts but finds no start-up instructions. The firmware (BIOS/UEFI) is stored in ROM so it survives with the power off.', code: 'no-rom' });
  steps.push({ stage: 'firmware', title: 'Firmware starts', detail: 'The CPU fetches its first instructions from the firmware in ROM. ROM is non-volatile, so these start-up instructions are always there.', ok: true, screen: 'ITCraft UEFI v2.4' });
  // 3. POST
  if (!build.ram1 && !build.ram2)
    return fail({ stage: 'post', title: 'No RAM installed', detail: 'The hardware check finds no main memory. The CPU has nowhere to hold the operating system and programs it needs to run, so the computer beeps and stops.', sound: 'Beep beep beep (long)', code: 'no-ram' });
  if (!build.cooler)
    return fail({ stage: 'post', title: 'CPU overheating', detail: 'There is no cooler on the processor. Its temperature climbs past 100 °C within seconds and the computer shuts down to protect it.', screen: 'CPU over temperature error!', code: 'overheat' });
  if (!build.display) return fail({ stage: 'post', title: 'No display', detail: 'The computer seems to start but there is no monitor connected, so there is no output to see.', code: 'no-display' });
  steps.push({ stage: 'post', title: 'Hardware checks passed', detail: `The power-on self-test finds the CPU, ${t.ram} GB of RAM and the display.`, ok: true, sound: 'One short beep', screen: `CPU OK · Memory ${t.ram} GB OK` });
  if (!USBS.some((u) => build[u]?.kind === 'keyboard'))
    steps.push({ stage: 'post', title: 'No keyboard detected', detail: 'Start-up carries on, but the user will not be able to type a password.', ok: true, warning: true, code: 'no-keyboard' });
  // 4. Boot device
  const order = String(build.rom!.props.boot ?? 'ssd-first');
  const candidates: SlotId[] = [];
  const usb = USBS.filter((u) => build[u]?.kind === 'usb');
  const internal = DRIVES.filter((d) => build[d] && build[d]!.kind !== 'optical');
  if (order === 'usb-first') candidates.push(...usb, ...internal);
  else candidates.push(...internal, ...usb);
  const anyStorage = DRIVES.some((d) => build[d]) || usb.length > 0;
  if (!anyStorage)
    return fail({ stage: 'boot-device', title: 'No bootable storage device', detail: 'The firmware looks for a storage device to load the operating system from, but there is no secondary storage installed.', screen: 'No bootable device. Insert boot disk and press any key.', code: 'no-storage' });
  const bootable = candidates.find((c) => build[c]!.props.os === 'os');
  if (!bootable)
    return fail({ stage: 'boot-device', title: 'Missing operating system', detail: 'The firmware found storage, but none of it contains an operating system to load.', screen: 'Operating system not found', code: 'no-os' });
  const dev = build[bootable]!;
  steps.push({ stage: 'boot-device', title: 'Boot device selected', detail: `Following the boot order, the firmware chooses the ${part(dev.kind).name.toLowerCase()} in ${slot(bootable).label.toLowerCase()}, which holds an operating system.`, ok: true });
  // 5. Load OS into RAM
  const speed = dev.kind === 'ssd' ? 1 : dev.kind === 'usb' ? 2.5 : 3;
  const ramFactor = t.ram < 4 ? 2 : t.ram < 8 ? 1.3 : 1;
  const seconds = Math.round(8 * speed * ramFactor);
  steps.push({ stage: 'load-os', title: 'Loading the operating system into RAM', detail: `Parts of the operating system are copied from secondary storage into RAM, because the CPU can only run instructions that are in main memory. From ${dev.kind === 'ssd' ? 'an SSD' : dev.kind === 'hdd' ? 'a hard disk' : 'a USB drive'} this takes about ${seconds} seconds.`, ok: true, screen: 'Starting ITCraft OS…' });
  if (t.ram < 4) steps.push({ stage: 'load-os', title: 'Low memory', detail: `Only ${t.ram} GB of RAM. The operating system will rely on virtual memory and feel slow.`, ok: true, warning: true, code: 'low-ram' });
  if (!build.pcie1 && !USBS.some((u) => build[u]?.kind === 'wifi'))
    steps.push({ stage: 'load-os', title: 'No network', detail: 'There is no network card or wireless adapter, so the computer cannot reach the internet.', ok: true, warning: true, code: 'no-network' });
  steps.push({ stage: 'desktop', title: 'Desktop ready', detail: 'The operating system has loaded, starts its services and shows the user interface.', ok: true });
  return { steps, booted: true, bootDevice: bootable, loadSeconds: seconds };
}

/** Briefs used by the build challenges. */
export type Brief = {
  id: string;
  title: string;
  story: string;
  needs: { id: string; label: string; test: (b: Build, r: BootResult) => boolean; hint: string; misconception?: string }[];
};

const has = (b: Build, k: PartKind) => (Object.values(b) as (Installed | undefined)[]).some((i) => i?.kind === k);
const bootFrom = (b: Build, r: BootResult, k: PartKind) => !!r.bootDevice && b[r.bootDevice]?.kind === k;

export const BRIEFS: Brief[] = [
  {
    id: 'office',
    title: 'Office computer',
    story: 'A school office needs a computer that starts quickly, prints letters and connects to the school network by cable.',
    needs: [
      { id: 'boots', label: 'The computer switches on and reaches the desktop', test: (_b, r) => r.booted, hint: 'Press the power button and read the diagnostic message.' },
      { id: 'fast', label: 'It boots from a solid state drive', test: (b, r) => bootFrom(b, r, 'ssd'), hint: 'An SSD has no moving parts, so the operating system loads faster than from a hard disk.', misconception: 'storage-speed' },
      { id: 'ram', label: 'At least 8 GB of RAM', test: (b) => totals(b).ram >= 8, hint: 'Check the capacity of the RAM modules.' },
      { id: 'print', label: 'A printer is connected', test: (b) => has(b, 'printer'), hint: 'The printer plugs into a USB port.' },
      { id: 'wired', label: 'Wired network connection', test: (b) => has(b, 'nic'), hint: 'A cable connection needs a network interface card.' },
      { id: 'io', label: 'Keyboard, mouse and monitor connected', test: (b) => has(b, 'keyboard') && has(b, 'mouse') && has(b, 'monitor'), hint: 'Users need input devices and an output device.' },
    ],
  },
  {
    id: 'video',
    title: 'Video editing workstation',
    story: 'A media student edits 4K video. They need lots of storage for footage, fast graphics and a power supply that copes.',
    needs: [
      { id: 'boots', label: 'The computer switches on and reaches the desktop', test: (_b, r) => r.booted, hint: 'Press the power button and read the diagnostic message.' },
      { id: 'gpu', label: 'A graphics card is installed', test: (b) => has(b, 'gpu'), hint: 'The graphics card goes in the PCIe x16 slot.' },
      { id: 'cores', label: 'A processor with 8 cores', test: (b) => Number(b.socket?.props.cores) >= 8, hint: 'Video export can be split between cores. Select the processor and change its cores.' },
      { id: 'ram', label: 'At least 32 GB of RAM', test: (b) => totals(b).ram >= 32, hint: 'Use two modules or bigger modules.' },
      { id: 'space', label: 'At least 4 TB of hard disk storage for footage', test: (b) => (Object.values(b) as (Installed | undefined)[]).filter((i): i is Installed => i?.kind === 'hdd').reduce((s, i) => s + Number(i.props.tb), 0) >= 4, hint: 'Hard disks give the most capacity for the money.', misconception: 'storage-capacity' },
      { id: 'monitor4k', label: 'A 4K monitor', test: (b) => b.display?.props.res === '3840x2160', hint: 'Select the monitor and change its resolution.' },
    ],
  },
];

export function markBrief(brief: Brief, build: Build) {
  const r = boot(build);
  return brief.needs.map((n) => ({ ...n, met: n.test(build, r), result: r }));
}

/** A complete starter build used by demonstrations and tests. */
export function exampleBuild(): Build {
  const b: Build = {};
  b.board = defaults('motherboard');
  b.socket = defaults('cpu');
  b.cooler = defaults('cooler');
  b.ram1 = defaults('ram');
  b.rom = defaults('rom');
  b.bay1 = defaults('ssd');
  b.psu = defaults('psu');
  b.fan = defaults('fan');
  b.display = defaults('monitor');
  b.usb1 = defaults('keyboard');
  b.usb2 = defaults('mouse');
  return b;
}
