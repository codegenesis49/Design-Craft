// Progressive practical challenges, organised into four educational
// pathways (not professional certifications). Each playable challenge has
// machine-readable requirements that run real simulated tests, can extend
// the network the pupil built in the previous challenge, and has a working
// starter network for pupils who skipped its predecessor.

import { commission } from './commission';
import { Builder, ip } from './templates';
import {
  centralStorage,
  clientsDownloaded,
  ftpServer,
  ftpTransfers,
  hybridUse,
  imapRead,
  mailboxesWork,
  mailDelivered,
  mailServer,
  peerToPeerSharing,
  pop3Read,
  webReachable,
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
import type { Device, Mail, Topology } from './types';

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

// ------------------------------------------------------------ administrator solutions
// Servers join the office LAN at fixed addresses: DNS .2, files .30,
// mail .35, web .40, FTP .45. Pupils may choose any valid addresses.

const received =
  (
    name: string,
    text: string,
    from: { id: string; name: string; via?: 'FTP' | 'File sharing' },
    folder: 'Received Files' | 'Documents' = 'Received Files',
  ) =>
  (d: Device): Device => ({
    ...d,
    files: [...(d.files ?? []), { name, text, folder, from }],
  });

function admin1() {
  const b = office8();
  b.set('pc2', (d) => ({
    ...d,
    sharing: {
      enabled: true,
      folders: [
        {
          name: 'Team',
          access: 'read',
          files: [
            { name: 'Minutes.txt', text: 'Team meeting minutes (fictional).' },
          ],
        },
      ],
    },
  }));
  b.set(
    'pc1',
    received('Minutes.txt', 'Team meeting minutes (fictional).', {
      id: 'pc2',
      name: 'Desktop-2',
    }),
  );
  return b;
}

function admin2() {
  const b = admin1().add(
    'file-server',
    'fs1',
    'Files-1',
    700,
    220,
    ip(NET + '30'),
  );
  b.cable('fs1', 'sw1');
  b.set('fs1', (d) => ({
    ...d,
    sharing: {
      enabled: true,
      folders: [
        {
          name: 'Shared',
          access: 'readwrite',
          files: [
            ...d.sharing!.folders[0].files,
            {
              name: 'Budget.txt',
              text: 'Budget (fictional).',
              from: { id: 'pc1', name: 'Desktop-1' },
            },
            {
              name: 'Rota.txt',
              text: 'Staff rota (fictional).',
              from: { id: 'pc3', name: 'Desktop-3' },
            },
          ],
        },
      ],
    },
  }));
  return b;
}

function admin3() {
  const b = admin2();
  const tt = 'Monday: Computing in room 12.';
  for (const id of ['pc2', 'pc4', 'lap1'])
    b.set(id, received('timetable.txt', tt, { id: 'fs1', name: 'Files-1' }));
  return b;
}

function admin4() {
  const b = admin3();
  b.set(
    'lap1',
    received(
      'Report.txt',
      'Monthly report written on Desktop-1. (Fictional.)',
      { id: 'pc1', name: 'Desktop-1' },
    ),
  );
  b.set('fs1', (d) => ({
    ...d,
    sharing: {
      ...d.sharing!,
      folders: d.sharing!.folders.map((f) => ({
        ...f,
        files: [
          ...f.files,
          {
            name: 'Expenses.txt',
            text: 'Expenses (fictional).',
            from: { id: 'lap1', name: 'Laptop-1' },
          },
        ],
      })),
    },
  }));
  return b;
}

function admin5() {
  const b = admin4().add('web-server', 'web1', 'Web-1', 700, 360, (d) => ({
    ...ip(NET + '40')(d),
    services: {
      ...d.services,
      http: {
        enabled: true,
        pages: [
          {
            path: '/index.html',
            title: 'Office intranet',
            body: 'Welcome to the office intranet. (Fictional.)',
          },
        ],
      },
    },
  }));
  return b.cable('web1', 'sw1');
}

const DNS = NET + '2';
function admin6() {
  const b = admin5().add('dns-server', 'dns1', 'DNS-1', 700, 80, (d) => ({
    ...ip(DNS)(d),
    services: {
      ...d.services,
      dns: {
        enabled: true,
        records: [{ name: 'intranet.office.example', ip: NET + '40' }],
      },
    },
  }));
  b.cable('dns1', 'sw1');
  for (const d of b.t.devices.filter((x) =>
    ['pc', 'laptop', 'phone'].includes(x.kind),
  ))
    b.set(d.id, (x) => ({ ...x, dns: DNS }));
  return b;
}

const MAIL = 'Mail-1';
const mailMsg = (
  id: string,
  from: string,
  to: string,
  subject: string,
): Mail => ({
  id,
  from,
  to,
  subject,
  body: `${subject} (fictional message).`,
});
const account = (
  address: string,
  password: string,
  incoming: 'IMAP' | 'POP3' = 'IMAP',
) => ({
  address,
  password,
  server: MAIL,
  incoming,
  inbox: [] as Mail[],
  sent: [] as Mail[],
});

function admin7() {
  const m1 = mailMsg(
    'm-welcome',
    'amy@office.example',
    'ben@office.example',
    'Welcome to the team',
  );
  const b = admin6().add('email-server', 'mail1', MAIL, 560, 520, (d) => ({
    ...ip(NET + '35')(d),
    services: {
      ...d.services,
      mail: {
        enabled: true,
        domain: 'office.example',
        smtp: true,
        imap: true,
        pop3: true,
        mailboxes: [
          { user: 'amy', password: 'Amy2026', mail: [] },
          { user: 'ben', password: 'Ben2026', mail: [m1] },
          { user: 'cara', password: 'Cara2026', mail: [] },
        ],
      },
    },
  }));
  b.cable('mail1', 'sw1');
  b.set('pc1', (d) => ({
    ...d,
    email: { ...account('amy@office.example', 'Amy2026'), sent: [m1] },
  }));
  return b;
}

function admin8() {
  const b = admin7();
  const m1 = b.t.devices.find((d) => d.id === 'mail1')!.services!.mail!
    .mailboxes[1].mail[0];
  for (const id of ['pc2', 'lap1'])
    b.set(id, (d) => ({
      ...d,
      email: {
        ...account('ben@office.example', 'Ben2026'),
        inbox: [{ ...m1, via: 'IMAP' }],
      },
    }));
  return b;
}

function admin9() {
  const b = admin8();
  const m2 = mailMsg(
    'm-rota',
    'amy@office.example',
    'cara@office.example',
    'Next week’s rota',
  );
  b.set('pc1', (d) => ({
    ...d,
    email: { ...d.email!, sent: [...d.email!.sent, m2] },
  }));
  b.set('pc3', (d) => ({
    ...d,
    email: {
      ...account('cara@office.example', 'Cara2026', 'POP3'),
      inbox: [{ ...m2, via: 'POP3' }],
    },
  }));
  return b;
}

function admin10() {
  const b = admin9().add('ftp-server', 'ftp1', 'FTP-1', 840, 300, (d) => ({
    ...ip(NET + '45')(d),
    services: {
      ...d.services,
      ftp: {
        ...d.services!.ftp!,
        enabled: true,
        allowUpload: true,
        users: [{ user: 'staff', password: 'Staff2026' }],
        files: [
          ...d.services!.ftp!.files,
          {
            name: 'Report.txt',
            text: 'Monthly report (fictional).',
            from: { id: 'pc1', name: 'Desktop-1', via: 'FTP' },
          },
        ],
      },
    },
  }));
  b.cable('ftp1', 'sw1');
  b.set(
    'pc1',
    received(
      'PriceList.txt',
      'Fictional price list: cables £3, switches £40, access points £60.',
      { id: 'ftp1', name: 'FTP-1', via: 'FTP' },
    ),
  );
  return b;
}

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

  // ================================================= Network Administrator
  {
    id: 'admin-11',
    number: 11,
    pathway: 'Network Administrator',
    title: 'Configure peer-to-peer file sharing',
    summary: 'Two desktops share folders with each other, with no server.',
    difficulty: 'Core',
    protocols: ['File sharing (SMB, simplified)', 'TCP', 'IP'],
    xp: 150,
    scenario:
      'The team wants to swap documents directly between their desktops. The company cannot afford a server yet.',
    question:
      'Set up peer-to-peer file sharing so two desktops each share a folder and each receive a file from the other.',
    objectives: [
      'Describe a peer-to-peer network: every computer can both provide and use resources.',
      'Share folders and set permissions.',
      'Transfer files in both directions.',
    ],
    requirements: [
      'Keep the office network working.',
      'Share a folder on at least two desktops.',
      'Each of those desktops must receive a file from the other one.',
      'No server is needed.',
    ],
    guide: [
      'Double-click Desktop-2, open File Manager, choose Documents, click a file and use Share in… → “Shared”.',
      'Do the same on Desktop-1 if it is not sharing already.',
      'On Desktop-1 open File Transfer, connect to Desktop-2 and Download its file.',
      'On Desktop-2 open File Transfer, connect to Desktop-1 and Download its file.',
    ],
    checks: [
      everyPairReaches(['pc'], 'The desktops can communicate'),
      peerToPeerSharing(),
    ],
    hints: [
      'A computer only shows folders it has chosen to share.',
      'Each desktop must be both a provider (sharing) and a user (downloading).',
    ],
    quiz: [
      {
        q: 'In a peer-to-peer network, which devices provide resources?',
        options: [
          'Only a server',
          'Any of the computers',
          'Only the switch',
          'Only the router',
        ],
        answer: 1,
        why: 'Peers are equal: each can share and each can use shared resources.',
      },
      {
        q: 'Which is a disadvantage of peer-to-peer networks?',
        options: [
          'Files are spread across computers, so backups and security are harder to manage',
          'They always need an expensive server',
          'Computers cannot share printers',
          'They cannot use a switch',
        ],
        answer: 0,
        why: 'With no central server, each user manages their own files and security.',
      },
      {
        q: 'Can a peer-to-peer network use a switch in a star topology?',
        options: [
          'Yes: architecture and topology are different things',
          'No, never',
          'Only with Wi-Fi',
          'Only with a router',
        ],
        answer: 0,
        why: 'Peer-to-peer describes who provides services; star describes how cables are laid out.',
      },
    ],
    extends: 'tech-10',
    starter: () => office8().t,
    solution: () => admin1().t,
  },
  {
    id: 'admin-12',
    number: 12,
    pathway: 'Network Administrator',
    title: 'Create centralised file storage',
    summary: 'Add a file server and store files from several computers on it.',
    difficulty: 'Core',
    protocols: ['File sharing (SMB, simplified)', 'TCP', 'IP'],
    xp: 150,
    scenario:
      'Files are scattered across desktops and nobody can find the latest version. The manager wants one central place for shared work.',
    question:
      'Add a file server and get at least two different computers to upload files to its shared folder.',
    objectives: [
      'Explain centralised storage and why it helps backup and security.',
      'Configure a server’s shared folder with read & write permission.',
      'Upload files from client computers.',
    ],
    requirements: [
      'Add a file server to the office LAN and give it a unique IP address (e.g. 192.168.1.30).',
      'Make its shared folder read & write.',
      'Upload a file from at least two different computers.',
    ],
    guide: [
      'Drag a File server onto the canvas, cable it to Switch-1 and set its IP address to 192.168.1.30.',
      'Double-click the file server, open File Manager → Shared and set Permission to Read & write.',
      'On Desktop-1 open File Transfer, connect to 192.168.1.30, choose a local file and press Upload.',
      'Repeat from another computer.',
    ],
    checks: [
      hasDevices('server', 1, 'There is a server'),
      validAddresses(),
      uniqueAddresses(),
      centralStorage(2),
    ],
    hints: [
      'Uploads need the folder to be Read & write.',
      'The server must be cabled to the switch and in the same subnet.',
    ],
    quiz: [
      {
        q: 'Why do organisations use a file server?',
        options: [
          'Files are stored centrally, so they are easier to back up and secure',
          'It makes cables faster',
          'It replaces the switch',
          'It gives out Wi-Fi passwords',
        ],
        answer: 0,
        why: 'Central storage makes backup, permissions and finding the latest version easier.',
      },
      {
        q: 'What does Read & write permission allow?',
        options: [
          'Only viewing files',
          'Viewing and adding or changing files',
          'Nothing',
          'Deleting the server',
        ],
        answer: 1,
        why: 'Read & write lets clients add (upload) files as well as copy them.',
      },
      {
        q: 'What is one disadvantage of centralised storage?',
        options: [
          'If the server fails, nobody can reach the files',
          'Files cannot be shared',
          'Clients need no IP address',
          'It cannot be backed up',
        ],
        answer: 0,
        why: 'The server is a single point of failure unless it is backed up or duplicated.',
      },
    ],
    extends: 'admin-11',
    starter: () => admin1().t,
    solution: () => admin2().t,
  },
  {
    id: 'admin-13',
    number: 13,
    pathway: 'Network Administrator',
    title: 'Build a client-server network',
    summary: 'Three computers download files from the central server.',
    difficulty: 'Core',
    protocols: ['File sharing (SMB, simplified)', 'TCP', 'IP'],
    xp: 150,
    scenario:
      'Staff should now get shared documents from the server instead of from each other’s computers.',
    question:
      'Make the file server the central provider: at least three computers must download a file from it.',
    objectives: [
      'Describe the client and server roles.',
      'Show several clients requesting a service from one server.',
    ],
    requirements: [
      'Keep the file server from challenge 12.',
      'At least three computers (desktops or the laptop) download a file from the server.',
    ],
    guide: [
      'On each of three computers open File Transfer, connect to the file server and press Download.',
      'Check Received Files on each computer.',
    ],
    checks: [
      hasDevices('server', 1, 'There is a server'),
      clientsDownloaded(3),
    ],
    hints: [
      'A client requests; a server responds. Here, each computer is a client of the file server.',
    ],
    quiz: [
      {
        q: 'In a client-server network, what does the client do?',
        options: [
          'Requests services or resources',
          'Stores everyone’s files',
          'Forwards frames',
          'Assigns MAC addresses',
        ],
        answer: 0,
        why: 'Clients send requests; the server provides the service.',
      },
      {
        q: 'Does adding a server icon make a network client-server?',
        options: [
          'No: clients must actually use services the server provides',
          'Yes, always',
          'Only if it is blue',
          'Only with Wi-Fi',
        ],
        answer: 0,
        why: 'The architecture depends on who provides and who uses services, not on the picture.',
      },
      {
        q: 'Which is an advantage of client-server networks?',
        options: [
          'Central management of files, security and backups',
          'No server is needed',
          'Every computer must share its files',
          'They never fail',
        ],
        answer: 0,
        why: 'Resources and security are managed in one place.',
      },
    ],
    extends: 'admin-12',
    starter: () => admin2().t,
    solution: () => admin3().t,
  },
  {
    id: 'admin-14',
    number: 14,
    pathway: 'Network Administrator',
    title: 'Compare client-server and peer-to-peer',
    summary: 'Use both models from one laptop and compare them.',
    difficulty: 'Core',
    protocols: ['File sharing (SMB, simplified)', 'TCP'],
    xp: 140,
    scenario:
      'The manager asks: should we keep sharing between desktops, or put everything on the server? Show both working, then compare.',
    question:
      'From one computer, receive a file directly from another computer (peer-to-peer) and upload a file to the server (client-server).',
    objectives: [
      'Compare peer-to-peer and client-server architectures.',
      'Recognise a hybrid network that uses both.',
    ],
    requirements: [
      'Use the laptop.',
      'Download a file from another computer’s shared folder.',
      'Upload a file to the file server.',
      'Open Network Intelligence and read how it describes the network.',
    ],
    guide: [
      'On Laptop-1 open File Transfer, connect to Desktop-1 and download a file.',
      'Still on Laptop-1, connect to the file server and upload a file.',
      'Open Network Intelligence (right panel) and read the architecture findings.',
    ],
    checks: [
      hasDevices('server', 1, 'The file server is still there'),
      hybridUse(['laptop']),
    ],
    hints: [
      'A network that uses both models at once is called hybrid.',
      'Download from Desktop-1’s shared folder (peer-to-peer), then upload to the file server (client-server).',
    ],
    quiz: [
      {
        q: 'Which model is easier to back up?',
        options: [
          'Client-server',
          'Peer-to-peer',
          'Both are the same',
          'Neither can be backed up',
        ],
        answer: 0,
        why: 'Files are in one place on the server.',
      },
      {
        q: 'Which model is cheaper to set up for a very small office?',
        options: ['Peer-to-peer', 'Client-server', 'A WAN', 'A mesh'],
        answer: 0,
        why: 'No dedicated server is needed.',
      },
      {
        q: 'What is a network that uses both models called?',
        options: ['Hybrid', 'Mesh', 'WAN', 'Star'],
        answer: 0,
        why: 'Hybrid networks mix peer-to-peer and client-server.',
      },
    ],
    extends: 'admin-13',
    starter: () => admin3().t,
    solution: () => admin4().t,
  },
  {
    id: 'admin-15',
    number: 15,
    pathway: 'Network Administrator',
    title: 'Configure a web server',
    summary: 'Host the office intranet and open it from every computer.',
    difficulty: 'Core',
    protocols: ['HTTP', 'TCP', 'IP'],
    xp: 150,
    scenario: 'The company wants an intranet page with news for staff.',
    question:
      'Add a web server with a home page and open it from every computer’s web browser using the server’s IP address.',
    objectives: [
      'Explain what HTTP – Hypertext Transfer Protocol does.',
      'Configure a web server and a page.',
      'Test with a browser.',
    ],
    requirements: [
      'Add a web server with a unique IP address (e.g. 192.168.1.40).',
      'Turn on HTTP and give the home page a title and text.',
      'Every desktop and laptop opens http://<server IP>.',
    ],
    guide: [
      'Drag a Web server, cable it to Switch-1 and set its IP address to 192.168.1.40.',
      'In the Inspector check HTTP is ticked and edit the page title, e.g. Office intranet.',
      'Double-click a desktop, open Web Browser and go to http://192.168.1.40.',
    ],
    checks: [uniqueAddresses(), webReachable(false)],
    hints: [
      'If the browser says the connection was refused, HTTP is not switched on at the server.',
    ],
    quiz: [
      {
        q: 'What does HTTP stand for?',
        options: [
          'Hypertext Transfer Protocol',
          'High Transfer Text Process',
          'Home Text Transfer Program',
          'Hyperlink Tool Protocol',
        ],
        answer: 0,
        why: 'HTTP transfers web pages between web servers and browsers.',
      },
      {
        q: 'In this challenge, which device is the client?',
        options: [
          'The computer running the browser',
          'The web server',
          'The switch',
          'The access point',
        ],
        answer: 0,
        why: 'The browser requests the page; the server responds.',
      },
      {
        q: 'Which transport protocol carries HTTP here?',
        options: ['TCP', 'ARP', 'Wi-Fi', 'DNS'],
        answer: 0,
        why: 'The browser opens a TCP connection to the server before sending GET.',
      },
    ],
    extends: 'admin-14',
    starter: () => admin4().t,
    solution: () => admin5().t,
  },
  {
    id: 'admin-16',
    number: 16,
    pathway: 'Network Administrator',
    title: 'Configure DNS name resolution',
    summary: 'Let staff type a name instead of an IP address.',
    difficulty: 'Core',
    protocols: ['DNS', 'UDP', 'HTTP'],
    xp: 160,
    scenario:
      'Nobody can remember 192.168.1.40. Staff want to type intranet.office.example instead.',
    question:
      'Add a DNS server so every computer opens the intranet by its domain name.',
    objectives: [
      'Explain DNS – Domain Name System.',
      'Create a DNS record that maps a name to an IP address.',
      'Configure clients to use the DNS server.',
    ],
    requirements: [
      'Add a DNS server with a unique IP address (e.g. 192.168.1.2).',
      'Add a record: intranet.office.example → the web server’s IP address.',
      'Set each computer’s DNS server to the DNS server’s IP address.',
      'Every desktop and laptop opens http://intranet.office.example.',
    ],
    guide: [
      'Drag a DNS server, cable it and set its IP to 192.168.1.2.',
      'In its Inspector add a record: intranet.office.example and 192.168.1.40.',
      'Click each desktop and the laptop and type 192.168.1.2 in DNS server.',
      'Open the Web Browser on a desktop and go to http://intranet.office.example.',
    ],
    checks: [uniqueAddresses(), webReachable(true)],
    hints: [
      'A computer with no DNS server set cannot turn names into addresses.',
      'The record must point at the web server’s IP address exactly.',
    ],
    quiz: [
      {
        q: 'What does DNS do?',
        options: [
          'Turns domain names into IP addresses',
          'Encrypts web pages',
          'Gives out Wi-Fi passwords',
          'Learns MAC addresses',
        ],
        answer: 0,
        why: 'DNS resolves names such as intranet.office.example to IP addresses.',
      },
      {
        q: 'What happens first when you type a name into the browser?',
        options: [
          'The computer asks the DNS server for the IP address',
          'The switch floods the page',
          'The router deletes the name',
          'Nothing',
        ],
        answer: 0,
        why: 'Only after resolving the name can the browser connect to the IP address.',
      },
      {
        q: 'Which is a different table from the DNS table?',
        options: [
          'The switch MAC address table',
          'The list of domain names',
          'Name → IP records',
          'A DNS cache',
        ],
        answer: 0,
        why: 'Switches map MAC addresses to ports; DNS maps names to IP addresses.',
      },
    ],
    extends: 'admin-15',
    starter: () => admin5().t,
    solution: () => admin6().t,
  },
  {
    id: 'admin-17',
    number: 17,
    pathway: 'Network Administrator',
    title: 'Configure SMTP',
    summary: 'Set up an email server and send the first email.',
    difficulty: 'Core',
    protocols: ['SMTP', 'TCP', 'IP'],
    xp: 170,
    scenario:
      'The company wants its own email addresses, such as amy@office.example.',
    question:
      'Set up an email server with mailboxes, configure an email client and send an email that is delivered.',
    objectives: [
      'Explain SMTP – Simple Mail Transfer Protocol: used to send email.',
      'Configure a mail server domain and mailboxes.',
      'Configure an email client account.',
    ],
    requirements: [
      'Add an email server (e.g. 192.168.1.35) with domain office.example and SMTP on.',
      'Create at least two mailboxes with passwords (e.g. amy and ben).',
      'On a desktop, set up the Email Client with one account.',
      'Send an email to the other mailbox.',
    ],
    guide: [
      'Drag an Email server, cable it and set its IP to 192.168.1.35.',
      'In its Inspector set the domain to office.example and add mailboxes amy and ben with passwords.',
      'Double-click Desktop-1, open Email Client → Account settings: amy@office.example, amy’s password, mail server Mail-1.',
      'Go to New email, send to ben@office.example.',
    ],
    checks: [mailServer(2), mailDelivered()],
    hints: [
      'The password in the Email Client must match the mailbox password on the server.',
      'An email to a mailbox that does not exist bounces and is not stored.',
    ],
    quiz: [
      {
        q: 'What is SMTP used for?',
        options: [
          'Sending email',
          'Reading email on several devices',
          'Turning names into addresses',
          'Transferring web pages',
        ],
        answer: 0,
        why: 'SMTP sends email from a client to a mail server and between mail servers.',
      },
      {
        q: 'Where is an email stored after it is sent?',
        options: [
          'In the recipient’s mailbox on the mail server',
          'In the switch',
          'In the sender’s ARP cache',
          'Nowhere',
        ],
        answer: 0,
        why: 'The mail server keeps it until the recipient reads it.',
      },
      {
        q: 'Why did the email client need the mail server’s name or address?',
        options: [
          'So it knows where to send outgoing email',
          'To choose a Wi-Fi channel',
          'To set the subnet mask',
          'It does not need it',
        ],
        answer: 0,
        why: 'The client hands outgoing mail to that SMTP server.',
      },
    ],
    extends: 'admin-16',
    starter: () => admin6().t,
    solution: () => admin7().t,
  },
  {
    id: 'admin-18',
    number: 18,
    pathway: 'Network Administrator',
    title: 'Configure IMAP',
    summary: 'Read the same mailbox on two devices.',
    difficulty: 'Core',
    protocols: ['IMAP', 'TCP'],
    xp: 160,
    scenario:
      'Ben reads email at his desk and on his laptop. Both must show the same messages.',
    question:
      'Use IMAP so the same email can be read on two devices while it stays on the server.',
    objectives: [
      'Explain IMAP – Internet Message Access Protocol.',
      'Show that IMAP keeps mail on the server.',
    ],
    requirements: [
      'Set up the same mailbox (e.g. ben) on two devices with Incoming mail = IMAP.',
      'Press Check mail on both devices.',
      'The email must still be on the server.',
    ],
    guide: [
      'On Desktop-2 open Email Client → Account settings: ben@office.example, ben’s password, Mail-1, IMAP.',
      'Do the same on Laptop-1.',
      'Press Check mail on both.',
    ],
    checks: [mailboxesWork(), imapRead(2)],
    hints: [
      'IMAP shows the server’s copy, so every device sees the same messages.',
    ],
    quiz: [
      {
        q: 'What does IMAP do with messages?',
        options: [
          'Keeps them on the server and shows them on each device',
          'Deletes them after one download',
          'Sends them',
          'Encrypts the network',
        ],
        answer: 0,
        why: 'IMAP synchronises: devices read the server’s copy.',
      },
      {
        q: 'Why is IMAP useful for someone with a phone and a laptop?',
        options: [
          'Both show the same messages',
          'It is faster than Ethernet',
          'It needs no password',
          'It stops spam',
        ],
        answer: 0,
        why: 'Messages stay on the server, so every device sees them.',
      },
      {
        q: 'Which protocol sends email, and which reads it here?',
        options: [
          'SMTP sends; IMAP reads',
          'IMAP sends; SMTP reads',
          'DNS sends; HTTP reads',
          'Both are SMTP',
        ],
        answer: 0,
        why: 'SMTP delivers mail to the server; IMAP lets clients read it.',
      },
    ],
    extends: 'admin-17',
    starter: () => admin7().t,
    solution: () => admin8().t,
  },
  {
    id: 'admin-19',
    number: 19,
    pathway: 'Network Administrator',
    title: 'Configure POP3 and compare it with IMAP',
    summary: 'Download email with POP3 and see it leave the server.',
    difficulty: 'Core',
    protocols: ['POP3', 'SMTP', 'TCP'],
    xp: 160,
    scenario:
      'Cara works on one desktop only and wants her email stored on that computer.',
    question:
      'Use POP3 to download an email to one device, then check that it has been removed from the server.',
    objectives: [
      'Explain POP3 – Post Office Protocol 3.',
      'Compare POP3 with IMAP.',
    ],
    requirements: [
      'Create a mailbox for Cara (if needed) and set up her account on a desktop with Incoming mail = POP3.',
      'Send Cara an email from another account.',
      'Press Check mail on Cara’s desktop.',
      'Look at the server: the message has gone from Cara’s mailbox.',
    ],
    guide: [
      'Add mailbox cara on Mail-1 if it is missing.',
      'On Desktop-3 open Email Client → Account settings: cara@office.example, her password, Mail-1, POP3.',
      'On Desktop-1 send an email to cara@office.example.',
      'On Desktop-3 press Check mail. Then click Mail-1 in the Inspector: Cara’s mailbox shows 0 messages.',
    ],
    checks: [mailboxesWork(), pop3Read()],
    hints: [
      'POP3 downloads and deletes. If Cara checked from another device later, the message would not be there.',
    ],
    quiz: [
      {
        q: 'What does POP3 normally do after downloading a message?',
        options: [
          'Deletes it from the server',
          'Keeps it on the server',
          'Sends it on',
          'Prints it',
        ],
        answer: 0,
        why: 'POP3 moves mail to one device.',
      },
      {
        q: 'Who is POP3 better suited to?',
        options: [
          'Someone who reads email on one computer only',
          'Someone with three devices',
          'A web server',
          'A switch',
        ],
        answer: 0,
        why: 'Messages end up on one device.',
      },
      {
        q: 'Which statement compares IMAP and POP3 correctly?',
        options: [
          'IMAP keeps messages on the server; POP3 downloads and removes them',
          'POP3 sends email; IMAP receives it',
          'They are identical',
          'IMAP is only for Wi-Fi',
        ],
        answer: 0,
        why: 'That is the key difference.',
      },
    ],
    extends: 'admin-18',
    starter: () => admin8().t,
    solution: () => admin9().t,
  },
  {
    id: 'admin-20',
    number: 20,
    pathway: 'Network Administrator',
    title: 'Configure virtual FTP file transfer',
    summary: 'Run an FTP server and move files with an FTP client.',
    difficulty: 'Core',
    protocols: ['FTP', 'TCP', 'IP'],
    xp: 180,
    scenario:
      'A supplier publishes price lists on an FTP server, and staff must upload their monthly report to it.',
    question:
      'Set up an FTP server with a login, then use FTP to download a file and upload a file.',
    objectives: [
      'Explain FTP – File Transfer Protocol: used to transfer files between devices.',
      'Know that conventional FTP does not encrypt, so passwords can be read on the network.',
      'Use an FTP client to download and upload.',
    ],
    requirements: [
      'Add an FTP server with a unique IP address (e.g. 192.168.1.45).',
      'Add an FTP user name and password and allow uploads.',
      'From a desktop, log in with FTP and download a file.',
      'Upload a file to the FTP server.',
      'Open the Packet Inspector and find the password travelling as plain text.',
    ],
    guide: [
      'Drag an FTP server, cable it and set its IP to 192.168.1.45.',
      'In its Inspector add user staff with a password and tick Allow uploads.',
      'On Desktop-1 open File Transfer, choose Protocol FTP, type the user and password, remote computer 192.168.1.45, Connect.',
      'Download PriceList.txt, then upload Report.txt.',
    ],
    checks: [ftpServer(), ftpTransfers()],
    hints: [
      '530 Login incorrect means the user name or password does not match the server.',
      'Uploads fail if Allow uploads is not ticked.',
    ],
    quiz: [
      {
        q: 'What does FTP stand for?',
        options: [
          'File Transfer Protocol',
          'Fast Text Program',
          'File Tracking Process',
          'Folder Transfer Port',
        ],
        answer: 0,
        why: 'FTP transfers files between a client and a server.',
      },
      {
        q: 'Why is conventional FTP a security risk?',
        options: [
          'It does not encrypt, so passwords and files can be read on the network',
          'It deletes files',
          'It only works on Wi-Fi',
          'It needs DNS',
        ],
        answer: 0,
        why: 'You saw the password in plain text in the Packet Inspector.',
      },
      {
        q: 'Why is a file divided into smaller units (packets) for transmission?',
        options: [
          'So the network can be shared and lost pieces resent',
          'To make the file bigger',
          'Because FTP needs Wi-Fi',
          'So the switch can read the file',
        ],
        answer: 0,
        why: 'Packets share links fairly and only lost parts need resending.',
      },
    ],
    extends: 'admin-19',
    starter: () => admin9().t,
    solution: () => admin10().t,
  },
];

const branchTitles = [
  'Build two separate LANs',
  'Connect different networks using routers',
  'Connect remote offices through a WAN',
  'Send email between separate LANs',
  'Transfer files across a WAN',
  'Inspect all four TCP/IP layers',
  'Investigate segmentation and encapsulation',
  'Investigate TCP reassembly',
  'Compare TCP and UDP under simulated packet loss',
  'Investigate mesh connectivity and alternative routes',
  'Troubleshoot DNS',
  'Repair SMTP communication',
  'Repair IMAP or POP3 communication',
  'Repair an incorrect gateway or routing configuration',
  'Repair wireless connectivity',
  'Compare HTTP and HTTPS',
  'Investigate fictional security events',
  'Configure a virtual firewall',
  'Complete a simulated security investigation',
  'Construct, configure, test and secure a complete business network',
];
pathChallenges.push(
  ...branchTitles.map((title, i) => commission(i + 21, title)),
);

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
    if (c.number > 21) {
      // A pupil may have replaced the supplied site hardware or used every
      // switch port. Keep their saved layout intact and offer a fresh start
      // if the next supplied equipment cannot be connected.
      const required = ['ws', 'es', 'desk', 'print', 'hub', 'east'];
      if (c.number > 22) required.push('westR');
      if (c.number > 23) required.push('eastR');
      if (c.number > 35) required.push('mobile', 'radio');
      const hub = copy.devices.find((d) => d.id === 'hub');
      if (
        required.some((id) => !copy.devices.some((d) => d.id === id)) ||
        !hub?.services?.mail
      )
        return { topology: c.starter(), from: 'starter' };
      for (const id of c.number === 22
        ? ['ws', 'es']
        : c.number === 35
          ? ['ws']
          : []) {
        const sw = copy.devices.find((d) => d.id === id)!;
        if (
          !sw.ifaces.some(
            (port) =>
              !copy.links.some((l) =>
                [l.a, l.b].some((e) => e.device === id && e.iface === port.id),
              ),
          )
        )
          return { topology: c.starter(), from: 'starter' };
      }
    }
    return {
      topology: c.prepare ? c.prepare(copy) : copy,
      from: 'previous',
    };
  }
  return { topology: c.starter(), from: 'starter' };
}
