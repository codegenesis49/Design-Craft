// Troubleshooting cases. Each case is a computer with one fault. Pupils run
// tests (each reveals evidence), then choose a cause and a fix. Marking
// rewards the right diagnosis and fix, and checking evidence before guessing.

export type Test = { id: string; label: string; result: string };
export type Fault = {
  id: string;
  title: string;
  report: string;
  /** What the simulated monitor shows. */
  screen: string;
  /** What you hear or see on the case. */
  signs: string;
  tests: Test[];
  causes: string[];
  cause: number;
  fixes: string[];
  fix: number;
  /** Tests that give the key evidence. */
  key: string[];
  explain: string;
  spec: string;
  level: 'ks3' | 'core' | 'challenge';
};

const T = {
  power: (r: string): Test => ({ id: 'power', label: 'Check the power light and fans', result: r }),
  beeps: (r: string): Test => ({ id: 'beeps', label: 'Listen to the start-up beeps', result: r }),
  inside: (r: string): Test => ({ id: 'inside', label: 'Open the case and look inside', result: r }),
  temps: (r: string): Test => ({ id: 'temps', label: 'Check temperatures in the firmware settings', result: r }),
  task: (r: string): Test => ({ id: 'task', label: 'Open the task manager', result: r }),
  disk: (r: string): Test => ({ id: 'disk', label: 'Run a disk check', result: r }),
  devices: (r: string): Test => ({ id: 'devices', label: 'Open the device manager', result: r }),
  bootmenu: (r: string): Test => ({ id: 'bootmenu', label: 'Open the boot menu', result: r }),
};

export const FAULTS: Fault[] = [
  {
    id: 'ram-seated',
    title: 'Beeps and a blank screen',
    report: 'After the computer was moved to a new room it beeps three times and the screen stays black.',
    screen: '',
    signs: 'Fans spin. Three long beeps.',
    tests: [
      T.power('The power light is on and all fans spin.'),
      T.beeps('Three long beeps: on this motherboard that means "memory not detected".'),
      T.inside('One RAM module has come half out of its slot.'),
      T.bootmenu('The computer never gets as far as the boot menu.'),
    ],
    causes: ['The monitor is broken', 'The RAM module is not seated properly', 'The hard disk has no operating system', 'The power supply is too weak'],
    cause: 1,
    fixes: ['Buy a new monitor', 'Push the RAM module firmly back into its slot', 'Reinstall the operating system', 'Fit a bigger power supply'],
    fix: 1,
    key: ['beeps', 'inside'],
    explain: 'The power-on self-test checks memory before anything appears on screen. With no RAM detected, the CPU cannot load anything, so the firmware beeps an error code.',
    spec: 'J277 1.2.1',
    level: 'ks3',
  },
  {
    id: 'thrashing',
    title: 'Slow when lots is open',
    report: 'The laptop is fine with one program, but with a game, a browser and a video call open everything freezes for seconds at a time. The disk light is on all the time.',
    screen: 'Everything responds slowly',
    signs: 'Disk activity light constantly on.',
    tests: [
      T.task('RAM: 3.9 GB of 4 GB used (98%). Disk: 100% busy. CPU: 35%.'),
      T.disk('The SSD is healthy and has plenty of free space.'),
      T.temps('CPU 54 °C, normal.'),
      T.devices('All devices are working properly.'),
    ],
    causes: ['The CPU is overheating', 'RAM is full, so virtual memory is constantly swapping data to and from the disk', 'The disk is fragmented', 'A driver is missing'],
    cause: 1,
    fixes: ['Add a better cooler', 'Install more RAM (or close programs)', 'Defragment the disk', 'Install the driver'],
    fix: 1,
    key: ['task'],
    explain: 'When RAM is full the operating system moves data to virtual memory on secondary storage. Swapping it back and forth is far slower than RAM, so the computer freezes. More RAM means less swapping.',
    spec: 'J277 1.2.1',
    level: 'core',
  },
  {
    id: 'overheat',
    title: 'Switches off during exams revision videos',
    report: 'The desktop switches itself off after about ten minutes of watching videos. It is very loud before it turns off.',
    screen: 'Shuts down without warning',
    signs: 'Fan noise gets louder, then the computer switches off.',
    tests: [
      T.temps('CPU 99 °C and rising. The CPU fan reads 0 RPM.'),
      T.inside('The CPU cooler fan is clogged with dust and does not spin.'),
      T.task('CPU use is normal for video (40%).'),
      T.power('The power supply works and the case fan spins.'),
    ],
    causes: ['The CPU fan has failed so the CPU overheats', 'RAM is full', 'The operating system is missing', 'The monitor cable is loose'],
    cause: 0,
    fixes: ['Clean or replace the CPU cooler', 'Install more RAM', 'Reinstall the operating system', 'Replace the monitor cable'],
    fix: 0,
    key: ['temps', 'inside'],
    explain: 'Processors produce heat. Without a working cooler, the CPU passes its safe temperature and the computer shuts down to protect it.',
    spec: 'KS3',
    level: 'ks3',
  },
  {
    id: 'no-boot',
    title: '"No bootable device"',
    report: 'After a technician replaced the case fans, the computer shows "No bootable device" instead of starting.',
    screen: 'No bootable device. Insert boot disk and press any key.',
    signs: 'One short beep, then the message.',
    tests: [
      T.bootmenu('The boot menu lists: USB (empty). The SSD is not listed.'),
      T.inside('The SSD\'s data cable is unplugged from the motherboard.'),
      T.beeps('One short beep: the hardware checks passed.'),
      T.power('The power light is on.'),
    ],
    causes: ['There is no RAM', 'The firmware cannot see the SSD because its cable is unplugged', 'The CPU is missing', 'The printer driver is missing'],
    cause: 1,
    fixes: ['Fit more RAM', 'Reconnect the SSD data cable', 'Fit a CPU', 'Install the printer driver'],
    fix: 1,
    key: ['bootmenu', 'inside'],
    explain: 'The firmware looks for a storage device that holds an operating system. If it cannot see one, it cannot load the operating system into RAM.',
    spec: 'J277 1.2.2',
    level: 'core',
  },
  {
    id: 'driver',
    title: 'New printer does nothing',
    report: 'A new printer is plugged in. Documents sit in the print queue and never print.',
    screen: 'Print queue: 3 documents waiting',
    signs: 'Printer is switched on with paper loaded.',
    tests: [
      T.devices('"Unknown device" with a warning sign: no driver installed.'),
      T.power('The printer\'s power light is on.'),
      T.task('RAM 40% used, CPU 5%.'),
      T.disk('The disk is healthy.'),
    ],
    causes: ['The printer has no driver, so the OS cannot communicate with it', 'The disk is fragmented', 'RAM is full', 'The CPU is too slow'],
    cause: 0,
    fixes: ['Install the printer\'s driver', 'Defragment the disk', 'Add RAM', 'Buy a faster CPU'],
    fix: 0,
    key: ['devices'],
    explain: 'Peripheral management in the operating system uses device drivers to translate between the OS and each device. Without the driver the OS cannot send the print job.',
    spec: 'J277 1.5.1',
    level: 'core',
  },
  {
    id: 'fragmented',
    title: 'Old hard disk opens files slowly',
    report: 'A five-year-old computer with a hard disk takes ages to open large files, even with nothing else running.',
    screen: 'Opening holiday-video.mp4…',
    signs: 'The hard disk clicks constantly while opening files.',
    tests: [
      T.disk('Drive C: hard disk drive, 47% fragmented. No errors.'),
      T.task('RAM 30% used, CPU 8%.'),
      T.temps('CPU 45 °C, normal.'),
      T.devices('All devices are working properly.'),
    ],
    causes: ['Files are split into many fragments so the read/write head keeps moving', 'The printer driver is missing', 'RAM is full', 'The CPU is overheating'],
    cause: 0,
    fixes: ['Run the defragmentation utility', 'Install a driver', 'Add more RAM', 'Replace the cooler'],
    fix: 0,
    key: ['disk'],
    explain: 'Defragmentation utility software rearranges the pieces of each file next to each other on a magnetic hard disk so it can be read with less head movement.',
    spec: 'J277 1.5.2',
    level: 'core',
  },
  {
    id: 'psu',
    title: 'Turns off when a game starts',
    report: 'After fitting a powerful new graphics card, the computer switches off the moment a game starts.',
    screen: 'Switches off instantly',
    signs: 'A click from the power supply, then silence.',
    tests: [
      T.inside('Power supply label: 300 W. New graphics card needs 320 W on its own.'),
      T.temps('CPU 42 °C, graphics 40 °C before the crash.'),
      T.task('RAM 35% used.'),
      T.devices('The graphics card is detected with its driver.'),
    ],
    causes: ['The power supply cannot provide enough power for the new card', 'The graphics card has no driver', 'RAM is full', 'The disk is fragmented'],
    cause: 0,
    fixes: ['Fit a power supply with a higher wattage', 'Install the graphics driver', 'Add RAM', 'Defragment the disk'],
    fix: 0,
    key: ['inside'],
    explain: 'Every component draws power. When the total is more than the power supply provides, it protects itself by switching off.',
    spec: 'KS3',
    level: 'challenge',
  },
];

export type Diagnosis = { tests: string[]; cause: number | null; fix: number | null };

export function markFault(f: Fault, d: Diagnosis) {
  const evidence = f.key.some((k) => d.tests.includes(k));
  return { cause: d.cause === f.cause, fix: d.fix === f.fix, evidence, efficient: d.tests.length <= 3 };
}
