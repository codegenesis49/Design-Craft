// Progressive practical challenges, organised into four educational
// pathways (not professional certifications). Each playable challenge has
// machine-readable requirements that run real simulated tests, can extend
// the network the pupil built in the previous challenge, and has a working
// starter network for pupils who skipped its predecessor.

import { Builder, ip } from './templates';
import {
  allCablesPlugged,
  cabledToSwitch,
  everyPairReaches,
  fileTransferred,
  hasDevices,
  joinedWifi,
  sameSubnet,
  starTopology,
  switchLearned,
  uniqueAddresses,
  validAddresses,
  wapOnWiredLan,
  wapSecured,
} from './requirements';
import type { Check, QuizQuestion } from './scenarios';
import { setIface } from './devices';
import type { Device, Topology } from './types';

export type Pathway =
  | 'Network Technician'
  | 'Network Administrator'
  | 'Network Engineer'
  | 'Network Specialist';

export const pathways: { id: Pathway; summary: string; range: string }[] = [
  {
    id: 'Network Technician',
    summary:
      'Build and repair small wired and wireless LANs, share files and watch switches learn.',
    range: '1–10',
  },
  {
    id: 'Network Administrator',
    summary:
      'Run services: peer-to-peer and client-server, web, DNS, email and FTP.',
    range: '11–20',
  },
  {
    id: 'Network Engineer',
    summary:
      'Join networks with routers and WANs, and look inside TCP/IP layers and packets.',
    range: '21–30',
  },
  {
    id: 'Network Specialist',
    summary:
      'Troubleshoot services and routing, and secure a network with CyberCraft.',
    range: '31–40',
  },
];

export type PathChallenge = {
  id: string;
  number: number;
  pathway: Pathway;
  title: string;
  summary: string;
  difficulty: 'Foundation' | 'Core' | 'Advanced';
  protocols: string[];
  xp: number;
  scenario: string;
  /** The main question, always visible while pupils build. */
  question: string;
  objectives: string[];
  /** Client requirements, in the client's words. */
  requirements: string[];
  /** Optional step-by-step guide for pupils who need support. */
  guide: string[];
  /** Machine-run success criteria (the same engine pupils use). */
  checks: Check[];
  hints: string[];
  quiz: QuizQuestion[];
  /** Load a copy of the pupil's submission for this challenge first. */
  extends?: string;
  /** Applied to the loaded network (e.g. a fault for troubleshooting). */
  prepare?: (t: Topology) => Topology;
  /** Starting network when there is nothing to extend. */
  starter: () => Topology;
  /** A working answer (used for tests and as the next starter). */
  solution: () => Topology;
};

export type PlannedChallenge = {
  number: number;
  pathway: Pathway;
  title: string;
  phase: number;
};

const NET = '192.168.1.';
const MASK = '255.255.255.0';

// ------------------------------------------------------------ solutions
// Each solution builds on the previous one, mirroring what pupils do.

function office1() {
  return new Builder()
    .zone('office', 'Office LAN', 60, 40, 620, 420)
    .add('switch', 'sw1', 'Switch-1', 340, 220)
    .add('pc', 'pc1', 'Desktop-1', 140, 100, ip(NET + '10'))
    .add('pc', 'pc2', 'Desktop-2', 540, 100, ip(NET + '11'))
    .cable('pc1', 'sw1')
    .cable('pc2', 'sw1');
}

const WIFI = { ssid: 'OfficeWiFi', password: 'Office2026' };

function office2() {
  return office1()
    .add('ap', 'wap1', 'Office-WAP', 340, 360, (d) => ({
      ...d,
      ap: {
        ...d.ap!,
        ssid: WIFI.ssid,
        security: 'wpa2',
        password: WIFI.password,
      },
    }))
    .cable('wap1', 'sw1')
    .add('laptop', 'lap1', 'Laptop-1', 540, 380, (d) => ({
      ...ip(NET + '20')(d),
      wifi: { ...WIFI },
    }));
}

function office3() {
  const b = office2();
  b.set('pc1', (d) => ({
    ...d,
    sharing: {
      enabled: true,
      folders: [
        {
          name: 'Shared',
          access: 'readwrite',
          files: [
            {
              name: 'Report.txt',
              text: 'Monthly report written on Desktop-1. Sales were steady and the new office opens next month. (Fictional.)',
            },
          ],
        },
      ],
    },
  }));
  b.set('pc2', (d) => ({
    ...d,
    files: [
      ...(d.files ?? []),
      {
        name: 'Report.txt',
        folder: 'Received Files',
        text: 'Monthly report written on Desktop-1. Sales were steady and the new office opens next month. (Fictional.)',
        from: { id: 'pc1', name: 'Desktop-1' },
      },
    ],
  }));
  return b;
}

function office4() {
  return office3()
    .add('pc', 'pc3', 'Desktop-3', 140, 300, ip(NET + '12'))
    .add('pc', 'pc4', 'Desktop-4', 140, 420, ip(NET + '13'))
    .add('printer', 'prn1', 'Printer-1', 560, 240, ip(NET + '50'))
    .cable('pc3', 'sw1')
    .cable('pc4', 'sw1')
    .cable('prn1', 'sw1');
}

function office5() {
  return office4().add('phone', 'ph1', 'Phone-1', 420, 460, (d) => ({
    ...ip(NET + '21')(d),
    wifi: { ...WIFI },
  }));
}

const STRONG = 'Office2026Secure';
function office8() {
  const b = office5();
  b.set('wap1', (d) => ({
    ...d,
    ap: { ...d.ap!, security: 'wpa3', password: STRONG },
  }));
  for (const id of ['lap1', 'ph1'])
    b.set(id, (d) => ({ ...d, wifi: { ssid: WIFI.ssid, password: STRONG } }));
  return b;
}

/** Branch office for the star challenge: wired as a mess, not a star. */
function branchStart() {
  const b = new Builder()
    .zone('branch', 'Branch office', 60, 40, 640, 420)
    .add('switch', 'bsw', 'Branch-Switch', 360, 220)
    .add('pc', 'b1', 'Branch-PC-1', 140, 100, ip('192.168.5.10'))
    .add('pc', 'b2', 'Branch-PC-2', 580, 100, ip('192.168.5.11'))
    .add('pc', 'b3', 'Branch-PC-3', 140, 360, ip('192.168.5.12'))
    .add('pc', 'b4', 'Branch-PC-4', 360, 420, ip('192.168.5.13'))
    .add('printer', 'bp', 'Branch-Printer', 580, 360, ip('192.168.5.50'))
    .cable('b1', 'bsw')
    .cable('b2', 'bsw')
    .cable('b3', 'b4');
  return b.t;
}
function branchStar() {
  const t = branchStart();
  const b = new Builder();
  b.t = { ...t, links: t.links.filter((l) => l.a.device !== 'b3') };
  return b.cable('b3', 'bsw').cable('b4', 'bsw').cable('bp', 'bsw').t;
}

// ------------------------------------------------------------ faults

/** Unplug the cable of one wired desktop (prefers Desktop-2). */
export function unplugOne(t: Topology): Topology {
  const pcs = t.devices.filter((d) => d.kind === 'pc');
  const target = pcs.find((d) => d.name === 'Desktop-2') ?? pcs[1] ?? pcs[0];
  const link = target
    ? t.links.find(
        (l) => l.up && (l.a.device === target.id || l.b.device === target.id),
      )
    : undefined;
  if (!link) return t;
  return {
    ...t,
    links: t.links.map((l) => (l === link ? { ...l, up: false } : l)),
  };
}

/** Give a second desktop the same IP address as the first. */
export function duplicateIp(t: Topology): Topology {
  const pcs = t.devices.filter(
    (d) => d.kind === 'pc' && d.ifaces.some((i) => i.ip),
  );
  if (pcs.length < 2) return t;
  const [a] = pcs;
  const b = pcs.find((d) => d.name === 'Desktop-3') ?? pcs[pcs.length - 1];
  const addr = a.ifaces.find((i) => i.ip)!.ip!;
  return {
    ...t,
    devices: t.devices.map((d) =>
      d.id === b.id
        ? setIface(d, d.ifaces.find((i) => i.ip)!.id, { ip: addr })
        : d,
    ),
  };
}

const plugAll = (t: Topology): Topology => ({
  ...t,
  links: t.links.map((l) => ({ ...l, up: true })),
});

// ------------------------------------------------------------ challenges

const wired: Device['kind'][] = ['pc', 'printer'];

export const pathChallenges: PathChallenge[] = [
  {
    id: 'tech-01',
    number: 1,
    pathway: 'Network Technician',
    title: 'Connect the office',
    summary: 'Two desktops and a switch: your first wired LAN.',
    difficulty: 'Foundation',
    protocols: ['Ethernet', 'IP', 'ARP', 'ICMP (ping)'],
    xp: 100,
    scenario:
      'A small business has two desktop computers. Employees need to communicate using a wired local area network (LAN).',
    question:
      'Build a wired LAN so Desktop 1 and Desktop 2 can communicate through a switch.',
    objectives: [
      'Use a switch to connect devices in a LAN.',
      'Give each device a valid, unique IP address in the same subnet.',
      'Test communication with ping.',
    ],
    requirements: [
      'Add two desktop computers.',
      'Add a network switch.',
      'Connect both desktops to the switch using Ethernet cables.',
      'Configure valid IP addresses, e.g. Desktop 1: 192.168.1.10 and Desktop 2: 192.168.1.11 (subnet mask 255.255.255.0).',
      'Make sure both devices belong to the same subnet.',
      'Test communication: open Desktop 1, Command Prompt, ping 192.168.1.11.',
    ],
    guide: [
      'From the library, drag two Desktops and one Switch onto the canvas.',
      'Click Ethernet cable in the library, then click Desktop 1 and the switch. Do the same for Desktop 2.',
      'Click Desktop 1. In the Inspector type IP address 192.168.1.10. Click Desktop 2 and type 192.168.1.11.',
      'Double-click Desktop 1, open Command Prompt and type: ping 192.168.1.11',
      'Watch the packets move in the canvas, then press Test Network.',
    ],
    checks: [
      hasDevices('pc', 2, 'There are at least two desktop computers'),
      hasDevices('switch', 1, 'There is a switch'),
      cabledToSwitch(['pc'], 2),
      validAddresses(['pc']),
      uniqueAddresses(),
      sameSubnet(['pc']),
      everyPairReaches(['pc'], 'The desktops can ping each other'),
    ],
    hints: [
      'Every desktop needs its own Ethernet cable to the switch.',
      'Use addresses that start the same, e.g. 192.168.1.10 and 192.168.1.11.',
      'A router is not needed: devices in the same LAN talk through the switch.',
    ],
    quiz: [
      {
        q: 'What does the switch do in this LAN?',
        options: [
          'Gives each computer an IP address',
          'Forwards frames between devices on the same network',
          'Connects the office to the internet',
          'Stores files',
        ],
        answer: 1,
        why: 'A switch joins devices in a LAN and forwards Ethernet frames to the right port.',
      },
      {
        q: 'Why must 192.168.1.10 and 192.168.1.11 use different last numbers?',
        options: [
          'So they are in different subnets',
          'Each device on a network needs a unique IP address',
          'Switches only accept odd numbers',
          'It makes the cable faster',
        ],
        answer: 1,
        why: 'Two devices with the same IP address cause conflicts: replies go to the wrong device.',
      },
      {
        q: 'Why was no router needed?',
        options: [
          'Both computers are in the same subnet, so they communicate directly through the switch',
          'Routers only work with Wi-Fi',
          'The switch is a router',
          'Ping does not use the network',
        ],
        answer: 0,
        why: 'Routers join different networks. Devices in one LAN reach each other through the switch.',
      },
    ],
    starter: () =>
      new Builder().zone('office', 'Office LAN', 60, 40, 620, 420).t,
    solution: () => office1().t,
  },
  {
    id: 'tech-02',
    number: 2,
    pathway: 'Network Technician',
    title: 'Going wireless',
    summary: 'Add a wireless access point and connect a laptop.',
    difficulty: 'Foundation',
    protocols: ['Wi-Fi (802.11)', 'WPA2/WPA3', 'Ethernet', 'IP'],
    xp: 120,
    scenario:
      'A new employee has joined the company and needs to connect a laptop without an Ethernet cable.',
    question:
      'Extend your LAN with a wireless access point (WAP) so the new laptop can communicate with the wired desktops.',
    objectives: [
      'Explain what a wireless access point (WAP) does.',
      'Configure an SSID and wireless security.',
      'Show that wired and wireless devices can be in the same LAN.',
    ],
    requirements: [
      'Keep the existing wired network.',
      'Add a laptop.',
      'Choose the right device to provide wireless connectivity.',
      'Connect the WAP to the existing switch using Ethernet.',
      'Configure an SSID (network name).',
      'Configure fictional wireless security (WPA2 or WPA3 and a password of 8+ characters).',
      'Connect the laptop to the wireless network.',
      'Give the laptop valid IP settings, e.g. 192.168.1.20.',
      'Test communication between the laptop and the wired computers.',
    ],
    guide: [
      'Drag a Wireless access point and a Laptop onto the canvas.',
      'Use the Ethernet cable tool to join the access point to the switch (not to a desktop).',
      'Click the access point. Set Network name (SSID) to OfficeWiFi, security WPA2 and a password such as Office2026.',
      'Click the laptop and set its IP address to 192.168.1.20.',
      'Double-click the laptop, open Wi-Fi, choose OfficeWiFi and type the same password.',
      'In the laptop Command Prompt, ping 192.168.1.10. Watch the dashed wireless line carry the packet.',
    ],
    checks: [
      hasDevices('pc', 2, 'The two wired desktops are still there'),
      hasDevices('laptop', 1, 'There is a laptop'),
      wapOnWiredLan(),
      wapSecured('basic'),
      joinedWifi(['laptop'], 1),
      validAddresses(['pc', 'laptop']),
      uniqueAddresses(),
      everyPairReaches(
        ['pc', 'laptop'],
        'The laptop and the wired desktops can all communicate',
      ),
    ],
    hints: [
      'A WAP (wireless access point) lets wireless devices join a wired LAN. A switch on its own has no radio.',
      'The SSID and password on the laptop must match the WAP exactly (capital letters matter).',
      'The laptop needs an IP address in the same subnet as the desktops.',
    ],
    quiz: [
      {
        q: 'What is the purpose of a wireless access point (WAP)?',
        options: [
          'To route packets between different networks',
          'To let wireless devices connect to a wired network',
          'To store web pages',
          'To give out domain names',
        ],
        answer: 1,
        why: 'A WAP bridges Wi-Fi devices into the wired LAN through its Ethernet port.',
      },
      {
        q: 'Can wired and wireless devices belong to the same LAN?',
        options: [
          'No, they need separate networks',
          'Yes, the WAP connects them to the same LAN',
          'Only if they use the same cable',
          'Only through the internet',
        ],
        answer: 1,
        why: 'The laptop and desktops share one subnet; the WAP and switch join them.',
      },
      {
        q: 'Why might a wireless device fail to connect?',
        options: [
          'Wrong SSID or password',
          'The switch has too many ports',
          'The desktop is turned on',
          'The IP address is too short',
        ],
        answer: 0,
        why: 'The device must choose the right network name and give the correct password to associate.',
      },
      {
        q: 'Which setting is the wireless network’s name?',
        options: ['MAC address', 'SSID', 'Subnet mask', 'Gateway'],
        answer: 1,
        why: 'SSID stands for Service Set Identifier: the name devices see when they search for Wi-Fi.',
      },
    ],
    extends: 'tech-01',
    starter: () => office1().t,
    solution: () => office2().t,
  },
  {
    id: 'tech-03',
    number: 3,
    pathway: 'Network Technician',
    title: 'Share a document',
    summary: 'Transfer a real file from Desktop 1 to Desktop 2.',
    difficulty: 'Foundation',
    protocols: ['File sharing (SMB, simplified)', 'TCP', 'IP', 'Ethernet'],
    xp: 140,
    scenario:
      'Employees need to exchange a document between two computers on the office network.',
    question:
      'Transfer a document from Desktop 1 to Desktop 2 over the network, then check it has arrived.',
    objectives: [
      'Share a folder so another device can use it.',
      'Transfer a file over the network and verify it arrived.',
      'See that data travels as packets through the switch.',
    ],
    requirements: [
      'Open Desktop 1 (double-click it).',
      'Create or choose a fictional file, e.g. Report.txt.',
      'Set up file sharing: share a folder on Desktop 1, or allow changes to a shared folder on Desktop 2.',
      'Choose the destination device.',
      'Transfer the file (File Transfer app: Download or Upload).',
      'Open Desktop 2.',
      'Check the file is there (Received Files or its shared folder).',
    ],
    guide: [
      'Double-click Desktop 1 and open File Manager. In Documents, click Report.txt, then choose Share in… → Shared folder “Shared”. This turns file sharing on.',
      'Close Desktop 1. Double-click Desktop 2 and open File Transfer.',
      'Type Desktop-1 (or its IP address) as the remote device and press Connect.',
      'Choose Report.txt in the remote list and press Download. Watch the packets travel through the switch.',
      'Open File Manager on Desktop 2: Report.txt is in Received Files.',
    ],
    checks: [
      everyPairReaches(['pc'], 'The two desktops can still communicate'),
      fileTransferred(['pc', 'laptop'], ['pc', 'laptop']),
    ],
    hints: [
      'Another computer can only open folders that have been shared, and sharing must be turned on.',
      'To upload into someone else’s folder, that folder must allow changes (read & write).',
      'If the transfer fails, read the message and the Simulation console: is the other device on, cabled and addressed?',
    ],
    quiz: [
      {
        q: 'Why must Desktop 1 share a folder before Desktop 2 can copy from it?',
        options: [
          'Computers only allow access to resources they have chosen to share',
          'Sharing makes the cable faster',
          'It gives Desktop 1 an IP address',
          'It turns on Wi-Fi',
        ],
        answer: 0,
        why: 'Shared folders (with permissions) control what other devices may read or change.',
      },
      {
        q: 'Why is data divided into smaller units (packets) for transmission?',
        options: [
          'So many devices can share the network and lost pieces can be resent',
          'Because files are always tiny',
          'To make files bigger',
          'Packets are only used for email',
        ],
        answer: 0,
        why: 'Packets let traffic from many devices share links, take routes and be re-sent if lost.',
      },
      {
        q: 'In this network, which device sent the file to which?',
        options: [
          'The switch sent it to both desktops',
          'One desktop provided the file and the other requested it',
          'A server stored it',
          'The WAP created it',
        ],
        answer: 1,
        why: 'Two equal computers shared directly: this is peer-to-peer file sharing.',
      },
    ],
    extends: 'tech-02',
    starter: () => office2().t,
    solution: () => office3().t,
  },
  {
    id: 'tech-04',
    number: 4,
    pathway: 'Network Technician',
    title: 'Expand the office network',
    summary: 'Add two more desktops and a network printer.',
    difficulty: 'Foundation',
    protocols: ['Ethernet', 'IP', 'ICMP (ping)'],
    xp: 120,
    scenario:
      'The business is hiring. Two more desktops and a shared network printer must join the office LAN.',
    question:
      'Grow the LAN to at least four desktops and a printer, all communicating, without any address conflicts.',
    objectives: [
      'Scale a LAN by adding devices to the switch.',
      'Plan unique addresses in one subnet.',
      'Connect a network printer.',
    ],
    requirements: [
      'Keep everything that already works.',
      'Add two more desktops (at least four in total).',
      'Add a network printer.',
      'Cable all new devices to the switch.',
      'Give each new device a unique address in the same subnet (e.g. .12, .13 and .50 for the printer).',
      'Test that every device can reach every other device.',
    ],
    guide: [
      'Drag two Desktops and a Printer onto the canvas.',
      'Cable each one to the switch.',
      'Give them 192.168.1.12, 192.168.1.13 and 192.168.1.50.',
      'Ping the printer from a desktop, then press Test Network.',
    ],
    checks: [
      hasDevices('pc', 4, 'There are at least four desktop computers'),
      hasDevices('printer', 1, 'There is a network printer'),
      cabledToSwitch(wired, 5),
      validAddresses(),
      uniqueAddresses(),
      sameSubnet(),
      everyPairReaches(),
    ],
    hints: [
      'A switch has many ports, so you can keep adding devices to it.',
      'Write down the addresses already used before choosing new ones.',
    ],
    quiz: [
      {
        q: 'What happens if two devices are given the same IP address?',
        options: [
          'Nothing',
          'Communication fails or goes to the wrong device',
          'The network becomes faster',
          'The switch gives one a new address automatically',
        ],
        answer: 1,
        why: 'IP addresses must be unique so replies reach the right device.',
      },
      {
        q: 'How is a network printer like a computer on the LAN?',
        options: [
          'It needs its own IP address and a connection to the switch',
          'It does not need an address',
          'It must be a router',
          'It only works with Wi-Fi',
        ],
        answer: 0,
        why: 'Any device that communicates on the network needs a unique address and a link.',
      },
      {
        q: 'Which device lets more computers join this wired LAN?',
        options: ['Router', 'Switch', 'DNS server', 'Firewall'],
        answer: 1,
        why: 'Each wired device plugs into a port on the switch.',
      },
    ],
    extends: 'tech-03',
    starter: () => office3().t,
    solution: () => office4().t,
  },
  {
    id: 'tech-05',
    number: 5,
    pathway: 'Network Technician',
    title: 'Connect a smartphone',
    summary: 'A manager wants their phone on the office Wi-Fi.',
    difficulty: 'Foundation',
    protocols: ['Wi-Fi (802.11)', 'IP'],
    xp: 100,
    scenario:
      'The office manager wants to use a smartphone on the office Wi-Fi to reach the shared printer.',
    question:
      'Connect a smartphone to the office WAP so it can communicate with the printer and the desktops.',
    objectives: [
      'Connect a mobile device to a wireless network.',
      'Recognise that phones are hosts that need IP settings too.',
    ],
    requirements: [
      'Keep the existing network working.',
      'Add a smartphone.',
      'Connect it to the existing wireless network.',
      'Give it a unique IP address in the office subnet.',
      'Test that it can reach the printer.',
    ],
    guide: [
      'Drag a Smartphone onto the canvas.',
      'Click it and set an IP address such as 192.168.1.21.',
      'Double-click it, open Wi-Fi and join the office network with the WAP password.',
      'Open Command Prompt on the phone and ping the printer.',
    ],
    checks: [
      hasDevices('phone', 1, 'There is a smartphone'),
      joinedWifi(['phone'], 1),
      validAddresses(),
      uniqueAddresses(),
      everyPairReaches(),
    ],
    hints: [
      'Phones have no Ethernet port: they must use Wi-Fi.',
      'Use the same SSID and password as the laptop.',
    ],
    quiz: [
      {
        q: 'How does the smartphone reach the wired printer?',
        options: [
          'Through the WAP and the switch',
          'Through a USB cable',
          'It cannot',
          'Through the DNS server',
        ],
        answer: 0,
        why: 'The WAP forwards the phone’s frames onto the wired LAN through the switch.',
      },
      {
        q: 'Does a smartphone need an IP address on this LAN?',
        options: [
          'No, phones use their phone number',
          'Yes, like every host on an IP network',
          'Only for calls',
          'Only for email',
        ],
        answer: 1,
        why: 'Every device that sends IP packets needs an IP address.',
      },
      {
        q: 'Which line style shows a wireless connection on the canvas?',
        options: ['Solid line', 'Dashed line', 'No line', 'Red line'],
        answer: 1,
        why: 'Wired cables are solid; wireless associations are dashed.',
      },
    ],
    extends: 'tech-04',
    starter: () => office4().t,
    solution: () => office5().t,
  },
  {
    id: 'tech-06',
    number: 6,
    pathway: 'Network Technician',
    title: 'Build a star topology',
    summary: 'Rewire a messy branch office into a proper star.',
    difficulty: 'Foundation',
    protocols: ['Ethernet'],
    xp: 120,
    scenario:
      'The branch office was cabled in a hurry. Two PCs are joined directly to each other and the printer has no cable. The manager wants a tidy star network.',
    question:
      'Rewire the branch office into a star topology so every device can reach every other device.',
    objectives: [
      'Describe a star topology.',
      'Explain why a star isolates cable faults.',
    ],
    requirements: [
      'Every wired device must have its own cable to the central switch.',
      'Remove cables that join two computers directly.',
      'Every device must be able to reach every other device.',
    ],
    guide: [
      'Select the cable between Branch-PC-3 and Branch-PC-4 and press Delete.',
      'Use the Ethernet cable tool to join PC-3, PC-4 and the printer to Branch-Switch.',
      'Open Network Intelligence to see whether it now says Star.',
    ],
    checks: [cabledToSwitch(wired, 5), starTopology(), everyPairReaches()],
    hints: [
      'A computer has one Ethernet port. If it is cabled to another computer, it is not cabled to the switch.',
      'In a star, the switch is in the middle and every device has its own link to it.',
    ],
    quiz: [
      {
        q: 'In a star topology, what is at the centre?',
        options: ['A switch', 'A printer', 'A laptop', 'A web server'],
        answer: 0,
        why: 'Every device connects to the central switch.',
      },
      {
        q: 'One cable in a star network breaks. What is affected?',
        options: [
          'Every device',
          'Only the device on that cable',
          'Only the switch',
          'Nothing',
        ],
        answer: 1,
        why: 'Each device has its own cable, so a fault is isolated.',
      },
      {
        q: 'What is a disadvantage of a star?',
        options: [
          'If the central switch fails, the whole network stops',
          'It needs no cables',
          'Devices cannot be added',
          'It only works wirelessly',
        ],
        answer: 0,
        why: 'The central switch is a single point of failure.',
      },
    ],
    starter: branchStart,
    solution: branchStar,
  },
  {
    id: 'tech-07',
    number: 7,
    pathway: 'Network Technician',
    title: 'Investigate switch MAC learning',
    summary: 'Watch a switch build its MAC address table.',
    difficulty: 'Core',
    protocols: ['Ethernet', 'ARP', 'ICMP (ping)'],
    xp: 150,
    scenario:
      'The technician wants to prove the switch only sends frames where they need to go. Investigate how the switch learns.',
    question:
      'Clear the switch’s MAC address table, send traffic between devices and explain how the table fills.',
    objectives: [
      'Explain how a switch learns source MAC addresses.',
      'Tell apart the switch MAC table, the ARP cache and DNS.',
      'Explain flooding and forwarding.',
    ],
    requirements: [
      'Double-click the switch and open the MAC Address Table tab.',
      'Clear the table.',
      'Ping between at least two pairs of devices.',
      'Watch the table fill and the forwarding decisions in the Activity Log.',
      'The switch must learn at least 4 MAC addresses from your traffic.',
    ],
    guide: [
      'Double-click the switch. In MAC Address Table press Clear table.',
      'Set the console Mode to Simulation (step by step).',
      'From Desktop-1 ping Desktop-2. Step through: the first frame is flooded, the reply is forwarded.',
      'Ping from another pair of devices, then look at the table again.',
    ],
    checks: [everyPairReaches(), switchLearned(4)],
    hints: [
      'The switch learns the SOURCE MAC address of every frame it receives, and which port it came in on.',
      'It uses the DESTINATION MAC address to decide where to send a frame. Unknown destinations are flooded.',
    ],
    quiz: [
      {
        q: 'What is the purpose of a switch?',
        options: [
          'To forward frames only to the port where the destination device is',
          'To translate names into IP addresses',
          'To join different networks',
          'To provide Wi-Fi',
        ],
        answer: 0,
        why: 'A switch forwards frames within a LAN using its MAC address table.',
      },
      {
        q: 'Which address is used for forwarding Ethernet frames?',
        options: ['IP address', 'MAC address', 'Domain name', 'Port number'],
        answer: 1,
        why: 'Switches forward frames using destination MAC addresses.',
      },
      {
        q: 'How does a switch learn MAC addresses?',
        options: [
          'From the source MAC address of frames arriving on each port',
          'From the DNS server',
          'A technician types them all in',
          'From the router',
        ],
        answer: 0,
        why: 'Every incoming frame teaches the switch which port its sender is on.',
      },
      {
        q: 'What does a device’s ARP cache store?',
        options: [
          'MAC addresses mapped to switch ports',
          'IP addresses mapped to MAC addresses on the local network',
          'Domain names mapped to IP addresses',
          'Passwords',
        ],
        answer: 1,
        why: 'ARP maps IP to MAC; the switch table maps MAC to port; DNS maps names to IP.',
      },
    ],
    extends: 'tech-05',
    starter: () => office5().t,
    solution: () => office5().t,
  },
  {
    id: 'tech-08',
    number: 8,
    pathway: 'Network Technician',
    title: 'Configure wireless security',
    summary: 'Upgrade the Wi-Fi to WPA3 with a strong password.',
    difficulty: 'Core',
    protocols: ['Wi-Fi (802.11)', 'WPA3'],
    xp: 130,
    scenario:
      'A security review found the office Wi-Fi password is too short. The business wants the strongest wireless security available, and every wireless device must still work.',
    question:
      'Upgrade the WAP to WPA3 with a strong password and reconnect every wireless device.',
    objectives: [
      'Compare open, WPA2 and WPA3 wireless security.',
      'Choose a strong password.',
      'See how wrong credentials prevent association.',
    ],
    requirements: [
      'Set the WAP security to WPA3.',
      'Use a password of at least 12 characters with letters and numbers (fictional).',
      'Reconnect the laptop and the smartphone with the new password.',
      'Every device must still communicate.',
    ],
    guide: [
      'Click the WAP. Change Wireless security to WPA3 and set a 12+ character password such as Office2026Secure.',
      'Notice the laptop and phone drop off: their old password is wrong now.',
      'Open each one’s Wi-Fi app and connect again with the new password.',
    ],
    checks: [
      wapSecured('strong'),
      joinedWifi(['laptop', 'phone'], 2),
      everyPairReaches(),
    ],
    hints: [
      'Changing the WAP password disconnects every device until it uses the new password.',
      'Longer passwords with a mix of characters take far longer to guess.',
    ],
    quiz: [
      {
        q: 'Why is an open Wi-Fi network risky?',
        options: [
          'Anyone nearby can join and intercept traffic',
          'It is slower',
          'It uses more cables',
          'It stops the switch working',
        ],
        answer: 0,
        why: 'Without encryption and a password, outsiders can connect and read traffic.',
      },
      {
        q: 'What happened to the laptop when the WAP password changed?',
        options: [
          'Nothing',
          'It could no longer associate until given the new password',
          'It got a new IP address',
          'It became a server',
        ],
        answer: 1,
        why: 'Association needs the correct credentials.',
      },
      {
        q: 'Which is the strongest of these Wi-Fi security options?',
        options: ['Open', 'WPA2', 'WPA3', 'No password'],
        answer: 2,
        why: 'WPA3 is the newest standard with stronger protection.',
      },
    ],
    extends: 'tech-07',
    starter: () => office5().t,
    solution: () => office8().t,
  },
  {
    id: 'tech-09',
    number: 9,
    pathway: 'Network Technician',
    title: 'Repair a disconnected cable',
    summary: 'A desktop has gone offline. Find and fix it.',
    difficulty: 'Core',
    protocols: ['Ethernet', 'ICMP (ping)'],
    xp: 130,
    scenario:
      'Monday morning: one employee says their desktop “can’t see anything on the network”. Everyone else is fine.',
    question:
      'Find out why one desktop cannot communicate, fix it and prove every device works.',
    objectives: [
      'Use ping to isolate a fault.',
      'Recognise a physical-layer fault.',
    ],
    requirements: [
      'Test which device has lost its connection.',
      'Find the cause on the canvas or in the Inspector.',
      'Fix it.',
      'Show every device can communicate again.',
    ],
    guide: [
      'From any working desktop, ping each other device. One fails.',
      'Look at that device’s cable: a dashed red line means unplugged.',
      'Select the cable and tick “Cable plugged in”, then test again.',
    ],
    checks: [allCablesPlugged(), everyPairReaches()],
    hints: [
      'If only one device fails, the fault is probably near that device.',
      'Check the physical layer first: cables and power.',
    ],
    quiz: [
      {
        q: 'Only one device fails a ping test. Where should you look first?',
        options: [
          'At that device and its cable',
          'At the internet',
          'At every device',
          'At the DNS server',
        ],
        answer: 0,
        why: 'A single failing device points to a local fault, such as its cable.',
      },
      {
        q: 'Which TCP/IP layer does an unplugged cable affect first?',
        options: ['Application', 'Transport', 'Internet', 'Link'],
        answer: 3,
        why: 'Cables and frames are the link layer.',
      },
      {
        q: 'Why did the other devices keep working?',
        options: [
          'In a star, each device has its own cable',
          'They used Wi-Fi',
          'The switch was turned off',
          'They had no IP address',
        ],
        answer: 0,
        why: 'A star isolates a single cable fault.',
      },
    ],
    extends: 'tech-08',
    prepare: (t) => unplugOne(plugAll(t)),
    starter: () => unplugOne(office8().t),
    solution: () => office8().t,
  },
  {
    id: 'tech-10',
    number: 10,
    pathway: 'Network Technician',
    title: 'Resolve duplicate IP addresses',
    summary: 'Two desktops are fighting over one address.',
    difficulty: 'Core',
    protocols: ['IP', 'ARP'],
    xp: 150,
    scenario:
      'Someone set up a desktop by copying another one’s settings. Now pings sometimes reach the wrong computer and one person can’t work.',
    question:
      'Find the address conflict, fix it, and prove every device communicates with the right device.',
    objectives: [
      'Explain why IP addresses must be unique.',
      'Use the ARP cache and ping evidence to find a conflict.',
    ],
    requirements: [
      'Find the two devices with the same IP address.',
      'Give one of them a new, unused address in the same subnet.',
      'Show every device can reach every other device.',
    ],
    guide: [
      'Open Network Intelligence: it lists configuration problems.',
      'Or ping the address from another computer and run arp -a: which MAC answered?',
      'Change one desktop to an unused address, e.g. 192.168.1.14.',
    ],
    checks: [validAddresses(), uniqueAddresses(), everyPairReaches()],
    hints: [
      'ARP asks “who has this IP?”. If two devices answer, traffic goes to whichever answered last.',
      'Pick an address no other device uses.',
    ],
    quiz: [
      {
        q: 'Why must every device have a unique IP address?',
        options: [
          'So packets are delivered to the right device',
          'To make the cable work',
          'So the switch can learn ports',
          'IP addresses do not need to be unique',
        ],
        answer: 0,
        why: 'An IP address identifies one device on the network.',
      },
      {
        q: 'Which tool shows the MAC address a device has stored for an IP address?',
        options: ['arp -a', 'nslookup', 'tracert', 'a web browser'],
        answer: 0,
        why: 'arp -a shows the ARP cache (IP to MAC).',
      },
      {
        q: 'What is a good fix for a duplicate address?',
        options: [
          'Give one device an unused address in the same subnet',
          'Unplug the switch',
          'Give both devices the same MAC address',
          'Change the subnet mask on one only',
        ],
        answer: 0,
        why: 'The address must be unique and still in the same network.',
      },
    ],
    extends: 'tech-09',
    prepare: (t) => duplicateIp(plugAll(t)),
    starter: () => duplicateIp(office8().t),
    solution: () => office8().t,
  },
];

export const plannedChallenges: PlannedChallenge[] = [
  ['Configure peer-to-peer file sharing', 3],
  ['Create centralised file storage', 3],
  ['Build a client-server network', 3],
  ['Compare client-server and peer-to-peer communication', 3],
  ['Configure a web server', 3],
  ['Configure DNS name resolution', 3],
  ['Configure SMTP', 3],
  ['Configure IMAP', 3],
  ['Configure POP3 and compare it with IMAP', 3],
  ['Configure virtual FTP file transfer', 3],
  ['Build two separate LANs', 4],
  ['Connect different networks using routers', 4],
  ['Connect remote offices through a WAN', 4],
  ['Send email between separate LANs', 4],
  ['Transfer files across a WAN', 4],
  ['Inspect all four TCP/IP layers', 4],
  ['Investigate segmentation and encapsulation', 4],
  ['Investigate TCP reassembly', 4],
  ['Compare TCP and UDP under simulated packet loss', 4],
  ['Investigate mesh connectivity and alternative routes', 4],
  ['Troubleshoot DNS', 5],
  ['Repair SMTP communication', 5],
  ['Repair IMAP or POP3 communication', 5],
  ['Repair an incorrect gateway or routing configuration', 5],
  ['Repair wireless connectivity', 5],
  ['Compare HTTP and HTTPS', 5],
  ['Investigate fictional security events', 5],
  ['Configure a virtual firewall', 5],
  ['Complete a simulated security investigation', 5],
  ['Construct, configure, test and secure a complete business network', 5],
].map(([title, phase], i) => ({
  number: 11 + i,
  title: title as string,
  phase: phase as number,
  pathway: pathways[Math.floor((10 + i) / 10)].id,
}));

/** Pupil progress and saved versions (never overwritten). */
export type Attempt = {
  at: string;
  passed: number;
  total: number;
  /** Saved only for submissions. */
  topology?: Topology;
};
export type PathProgress = {
  attempts: Attempt[];
  /** Work in progress, so the pupil can resume. */
  draft?: Topology;
  submitted?: Attempt;
  quiz?: { score: number; total: number; at: string };
  hints: number;
};

/** The network a challenge starts from: a copy of the pupil's submission of its predecessor, or the starter. */
export function startingNetwork(
  c: PathChallenge,
  progress: Record<string, PathProgress | undefined>,
): { topology: Topology; from: 'previous' | 'starter' } {
  const prev = c.extends ? progress[c.extends]?.submitted : undefined;
  if (prev?.topology) {
    const copy = structuredClone(prev.topology);
    return {
      topology: c.prepare ? c.prepare(copy) : copy,
      from: 'previous',
    };
  }
  return { topology: c.starter(), from: 'starter' };
}
