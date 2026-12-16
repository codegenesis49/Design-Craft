// Challenges and troubleshooting tasks. Every check runs the real
// simulation on a copy of the pupil's network, so any working design
// passes, not just one memorised answer.

import {
  connect,
  createDevice,
  emptyTopology,
  setIface,
  updateDevice,
} from './devices';
import { Simulator } from './sim';
import type { Device, Topology } from './types';

/** What the pupil has actually done in the live lab (not the test copy). */
export type CheckContext = { live?: Simulator };

export type Check = {
  id: string;
  label: string;
  /** Where to look when this check fails (shown after Test Network). */
  investigate?: string;
  run: (
    sim: Simulator,
    topo: Topology,
    ctx: CheckContext,
  ) => { pass: boolean; evidence: string };
};

export type QuizQuestion = {
  q: string;
  options: string[];
  answer: number;
  why: string;
};

export type Challenge = {
  id: string;
  /** Plain step-by-step task list shown above the canvas. */
  steps: string[];
  /** Tests the pupil should run themselves before pressing Check. */
  tests: string[];
  quiz: QuizQuestion[];
  title: string;
  question: string;
  scenario: string;
  requirements: string[];
  xp: number;
  checks: Check[];
  later?: string[];
  hints: string[];
  start: () => Topology;
  support?: () => Topology;
  solution: () => Topology;
};

export const byIp = (topo: Topology, ip: string) =>
  topo.devices.find(
    (d) => d.ifaces.some((i) => i.ip === ip) || d.mgmt?.ip === ip,
  );

export function pingCheck(
  id: string,
  label: string,
  from: string,
  to: string,
): Check {
  return {
    id,
    label,
    run(sim, topo) {
      const src = byIp(topo, from);
      if (!src)
        return {
          pass: false,
          evidence: `No device has the address ${from} yet.`,
        };
      const r = sim.ping(src.id, to);
      return { pass: r.ok, evidence: `Ping ${from} → ${to}: ${r.message}` };
    },
  };
}

// --------------------------------------------------------------------
// London and Manchester offices

const LONDON = { x: 40, y: 60 };
const MANCHESTER = { x: 760, y: 60 };

function place(d: Device, origin: { x: number }, x: number, y: number): Device {
  return { ...d, x: origin.x + x, y };
}

function officeDevices(): Topology {
  let t = emptyTopology();
  const add = (d: Device) => (t = { ...t, devices: [...t.devices, d] });
  add(
    place(
      createDevice('router', 'London-Router', 0, 0, 'lon-r'),
      LONDON,
      420,
      260,
    ),
  );
  add(
    place(
      createDevice('switch', 'London-Switch', 0, 0, 'lon-sw'),
      LONDON,
      220,
      260,
    ),
  );
  add(
    place(
      createDevice('pc', 'London-Desktop-1', 0, 0, 'lon-pc1'),
      LONDON,
      40,
      120,
    ),
  );
  add(
    place(
      createDevice('pc', 'London-Desktop-2', 0, 0, 'lon-pc2'),
      LONDON,
      40,
      260,
    ),
  );
  add(place(createDevice('ap', 'London-AP', 0, 0, 'lon-ap'), LONDON, 220, 420));
  add(
    place(
      createDevice('laptop', 'London-Laptop', 0, 0, 'lon-lap'),
      LONDON,
      40,
      440,
    ),
  );
  add(
    place(
      createDevice('router', 'Manchester-Router', 0, 0, 'man-r'),
      MANCHESTER,
      0,
      260,
    ),
  );
  add(
    place(
      createDevice('switch', 'Manchester-Switch', 0, 0, 'man-sw'),
      MANCHESTER,
      200,
      260,
    ),
  );
  add(
    place(
      createDevice('pc', 'Manchester-Desktop', 0, 0, 'man-pc'),
      MANCHESTER,
      400,
      100,
    ),
  );
  add(
    place(
      createDevice('dns-server', 'DNS-Server', 0, 0, 'man-dns'),
      MANCHESTER,
      400,
      220,
    ),
  );
  add(
    place(
      createDevice('web-server', 'Web-Server', 0, 0, 'man-web'),
      MANCHESTER,
      400,
      340,
    ),
  );
  add(
    place(
      createDevice('server', 'Email-Server', 0, 0, 'man-mail'),
      MANCHESTER,
      400,
      460,
    ),
  );
  t.zones = [
    {
      id: 'z-lon',
      label: 'London LAN',
      kind: 'lan',
      x: 10,
      y: 40,
      w: 520,
      h: 500,
    },
    { id: 'z-wan', label: 'WAN', kind: 'wan', x: 540, y: 200, w: 210, h: 130 },
    {
      id: 'z-man',
      label: 'Manchester LAN',
      kind: 'lan',
      x: 740,
      y: 40,
      w: 540,
      h: 540,
    },
  ];
  return t;
}

function cable(t: Topology, pairs: [string, string, string?, string?][]) {
  for (const [a, b, pa, pb] of pairs) {
    const next = connect(t, a, b, pa, pb);
    if (typeof next === 'string') throw new Error(next);
    t = next;
  }
  return t;
}

function scaffold(): Topology {
  return cable(officeDevices(), [
    ['lon-pc1', 'lon-sw'],
    ['lon-pc2', 'lon-sw'],
    ['lon-ap', 'lon-sw', 'gi0'],
    ['lon-r', 'lon-sw', 'gi00'],
    ['lon-r', 'man-r', 'se000', 'se000'],
    ['man-r', 'man-sw', 'gi00'],
    ['man-pc', 'man-sw'],
    ['man-dns', 'man-sw'],
    ['man-web', 'man-sw'],
    ['man-mail', 'man-sw'],
  ]);
}

const host =
  (ip: string, gateway: string, dns = '192.168.2.20') =>
  (d: Device) => ({
    ...setIface(d, d.ifaces[0].id, { ip, mask: '255.255.255.0' }),
    gateway,
    dns,
  });

function solution(): Topology {
  let t = scaffold();
  const set = (id: string, f: (d: Device) => Device) =>
    (t = updateDevice(t, id, f));
  set('lon-r', (d) => ({
    ...setIface(
      setIface(d, 'gi00', { ip: '192.168.1.1', mask: '255.255.255.0' }),
      'se000',
      {
        ip: '10.0.0.1',
        mask: '255.255.255.252',
      },
    ),
    routes: [
      { network: '192.168.2.0', mask: '255.255.255.0', nextHop: '10.0.0.2' },
    ],
  }));
  set('man-r', (d) => ({
    ...setIface(
      setIface(d, 'gi00', { ip: '192.168.2.1', mask: '255.255.255.0' }),
      'se000',
      {
        ip: '10.0.0.2',
        mask: '255.255.255.252',
      },
    ),
    routes: [
      { network: '192.168.1.0', mask: '255.255.255.0', nextHop: '10.0.0.1' },
    ],
  }));
  set('lon-pc1', host('192.168.1.10', '192.168.1.1'));
  set('lon-pc2', host('192.168.1.11', '192.168.1.1'));
  set('lon-lap', (d) => ({
    ...host('192.168.1.30', '192.168.1.1')(d),
    wifi: { ssid: 'LondonOffice', password: 'Network2026' },
  }));
  set('lon-ap', (d) => ({
    ...d,
    ap: {
      ssid: 'LondonOffice',
      security: 'wpa2',
      password: 'Network2026',
      enabled: true,
    },
    mgmt: {
      ...d.mgmt!,
      ip: '192.168.1.20',
      mask: '255.255.255.0',
      gateway: '192.168.1.1',
    },
  }));
  set('man-pc', host('192.168.2.10', '192.168.2.1'));
  set('man-dns', (d) => ({
    ...host('192.168.2.20', '192.168.2.1')(d),
    services: {
      ...d.services,
      dns: {
        enabled: true,
        records: [
          { name: 'www.school.example', ip: '192.168.2.30' },
          { name: 'mail.school.example', ip: '192.168.2.40' },
        ],
      },
    },
  }));
  set('man-web', (d) => ({
    ...host('192.168.2.30', '192.168.2.1')(d),
    services: {
      ...d.services,
      http: {
        enabled: true,
        pages: [
          {
            path: '/index.html',
            title: 'Manchester Office Intranet',
            body: 'Welcome to the Manchester office. If you can read this from London, your WAN and routes work!',
          },
        ],
      },
    },
  }));
  set('man-mail', host('192.168.2.40', '192.168.2.1'));
  return t;
}

export const londonManchester: Challenge = {
  id: 'london-manchester',
  title: 'London and Manchester offices',
  question:
    'Connect the London and Manchester offices so London staff can open www.school.example.',
  scenario:
    'A school trust has two offices. London staff use two desktops and a wireless laptop. The website, DNS and email servers are in Manchester. The two routers are joined by a WAN link.',
  steps: [
    'Add the devices for each office (or press "Use the starter layout").',
    'Cable each office: devices to a switch, the switch to its router. Join the two routers with a WAN cable.',
    'Give every device its IP address and default gateway (the router address on its own LAN). The subnet mask fills in as 255.255.255.0.',
    'Set the London access point SSID and password, then connect the laptop to it from its Wi-Fi app.',
    'Give each router a static route to the other office’s LAN.',
    'Add a DNS record on the DNS server for www.school.example and set every device’s DNS server to 192.168.2.20.',
  ],
  tests: [
    'From London Desktop 1, open Command Prompt and run: ping 192.168.1.1',
    'Then: ping 192.168.2.10 (across the WAN)',
    'Then: nslookup www.school.example',
    'On the laptop, open the Web Browser and go to http://www.school.example',
  ],
  quiz: [
    {
      q: 'Why does a London PC need a default gateway to reach Manchester?',
      options: [
        'To get an IP address',
        'To send packets for other networks to the router',
        'To find a website’s name',
        'To connect to Wi-Fi',
      ],
      answer: 1,
      why: 'Packets for a different network are sent to the default gateway (the router), which forwards them.',
    },
    {
      q: 'What does the DNS server do in this network?',
      options: [
        'Turns domain names into IP addresses',
        'Stores web pages',
        'Connects the two offices',
        'Encrypts data',
      ],
      answer: 0,
      why: 'DNS resolves names such as www.school.example to an IP address such as 192.168.2.30.',
    },
    {
      q: 'A switch connects devices within…',
      options: ['a WAN', 'a LAN', 'the internet', 'a DNS server'],
      answer: 1,
      why: 'Switches join devices on the same local area network; routers join different networks.',
    },
    {
      q: 'What changes at each router: the IP addresses or the MAC addresses?',
      options: ['IP addresses', 'MAC addresses', 'Both', 'Neither'],
      answer: 1,
      why: 'Each router builds a new frame, so MAC addresses change hop by hop; source and destination IP stay the same.',
    },
  ],
  requirements: [
    'London LAN 192.168.1.0/24: router 192.168.1.1, Desktop 1 .10, Desktop 2 .11, access point .20, laptop .30.',
    'Manchester LAN 192.168.2.0/24: router 192.168.2.1, desktop .10, DNS server .20, web server .30, email server .40.',
    'WAN link: London router 10.0.0.1, Manchester router 10.0.0.2. (Advanced: real WAN links often use a /30 mask, 255.255.255.252.)',
    'The laptop must connect to the access point wirelessly.',
    'The DNS server must resolve www.school.example to the web server.',
  ],
  xp: 300,
  checks: [
    pingCheck(
      'lon-gw',
      'London Desktop 1 reaches its default gateway',
      '192.168.1.10',
      '192.168.1.1',
    ),
    pingCheck(
      'wan',
      'The WAN link works between the routers',
      '10.0.0.1',
      '10.0.0.2',
    ),
    pingCheck(
      'lon-man',
      'London Desktop 1 reaches the Manchester desktop',
      '192.168.1.10',
      '192.168.2.10',
    ),
    pingCheck(
      'man-lon',
      'The Manchester desktop reaches London Desktop 2',
      '192.168.2.10',
      '192.168.1.11',
    ),
    {
      id: 'wifi',
      label: 'The laptop (192.168.1.30) is connected wirelessly',
      run(sim, topo) {
        const laptop = byIp(topo, '192.168.1.30');
        if (!laptop)
          return { pass: false, evidence: 'No device has 192.168.1.30 yet.' };
        const radio = laptop.ifaces.find((i) => i.ip === '192.168.1.30');
        if (!radio?.wireless)
          return {
            pass: false,
            evidence: `${laptop.name} uses 192.168.1.30 on a wired port. Use Wi-Fi.`,
          };
        const a = sim.associations().find((x) => x.client === laptop.id);
        if (!a?.ok)
          return {
            pass: false,
            evidence: a?.reason ?? 'Not connected to any wireless network.',
          };
        const r = sim.ping(laptop.id, '192.168.1.1');
        return {
          pass: r.ok,
          evidence: `${a.reason} Ping gateway: ${r.message}`,
        };
      },
    },
    {
      id: 'dns',
      label: 'DNS resolves www.school.example to 192.168.2.30',
      run(sim, topo) {
        const src = byIp(topo, '192.168.1.10');
        if (!src)
          return { pass: false, evidence: 'No device has 192.168.1.10 yet.' };
        const r = sim.nslookup(src.id, 'www.school.example');
        return {
          pass: r.ok && r.address === '192.168.2.30',
          evidence: r.message,
        };
      },
    },
    {
      id: 'web',
      label: 'The London laptop opens http://www.school.example',
      run(sim, topo) {
        const src = byIp(topo, '192.168.1.30');
        if (!src)
          return { pass: false, evidence: 'No device has 192.168.1.30 yet.' };
        const r = sim.browse(src.id, 'http://www.school.example');
        return { pass: r.ok && r.status === 200, evidence: r.message };
      },
    },
  ],
  later: [
    'Send an email between the offices (email services arrive in the next phase).',
  ],
  hints: [
    'Start with one office. Give each device an IP address and subnet mask, then ping the router.',
    'A device can only reach another network through its default gateway: the router address on its own LAN.',
    'Each router only knows the networks it is directly connected to. Add a static route to the other office’s LAN, using the other router’s WAN address as the next hop.',
    'Replies must travel back too. If London can reach Manchester but gets no reply, check the Manchester router’s routes.',
    'Use nslookup on a London desktop to test DNS before trying the browser.',
  ],
  start: () => officeDevices(),
  support: scaffold,
  solution,
};

// --------------------------------------------------------------------
// Fix the Network

export type FaultTask = {
  id: string;
  quiz: QuizQuestion[];
  title: string;
  incident: string;
  question: string;
  start: () => Topology;
  checks: Check[];
  hints: string[];
  explanation: string;
};

export const faultTasks: FaultTask[] = [
  {
    id: 'remote-office',
    title: 'Remote office unavailable',
    incident:
      'Manchester staff say they can reach their own servers, but nobody in London can open the Manchester intranet. Nothing changed in London.',
    question: 'Find out why London cannot reach Manchester, fix it and retest.',
    start: () =>
      updateDevice(solution(), 'man-r', (d) => ({ ...d, routes: [] })),
    checks: [
      pingCheck(
        'lon-man',
        'London Desktop 1 reaches the Manchester desktop',
        '192.168.1.10',
        '192.168.2.10',
      ),
      londonManchester.checks[6],
    ],
    hints: [
      'Ping from London to a Manchester device. Does the request fail, or does the reply fail to come back?',
      'Open the Packet timeline. Which router is the last one to handle the reply?',
      'Compare the routing tables of the two routers.',
    ],
    quiz: [
      {
        q: 'London could send to Manchester but got no replies. What was missing?',
        options: [
          'A DNS record',
          'A route back on the Manchester router',
          'A Wi-Fi password',
          'A web page',
        ],
        answer: 1,
        why: 'Replies need a route back too. Routing works in both directions.',
      },
    ],
    explanation:
      'The Manchester router had no route back to 192.168.1.0/24. Requests arrived, but replies were dropped. Routing must work in both directions.',
  },
  {
    id: 'website-name',
    title: 'Website unavailable by name',
    incident:
      'London staff can open the intranet by typing http://192.168.2.30, but http://www.school.example says it cannot be found.',
    question: 'Investigate name resolution and repair it.',
    start: () =>
      updateDevice(solution(), 'man-dns', (d) => ({
        ...d,
        services: {
          ...d.services,
          dns: {
            enabled: true,
            records: [{ name: 'mail.school.example', ip: '192.168.2.40' }],
          },
        },
      })),
    checks: [londonManchester.checks[5], londonManchester.checks[6]],
    hints: [
      'If the IP address works but the name does not, the network path is fine. What turns names into addresses?',
      'Run nslookup www.school.example from a London desktop.',
      'Open the DNS server and look at its records.',
    ],
    quiz: [
      {
        q: 'The site works by IP address but not by name. Which service is at fault?',
        options: ['HTTP', 'DNS', 'The switch', 'The default gateway'],
        answer: 1,
        why: 'Reaching the IP proves the path works; turning the name into that IP is DNS’s job.',
      },
    ],
    explanation:
      'The DNS server was missing the A record for www.school.example, so clients could not find the web server’s IP address.',
  },
  {
    id: 'wrong-gateway',
    title: 'One desktop cannot leave the LAN',
    incident:
      'London Desktop 2 can print to and share files with Desktop 1, but cannot reach anything in Manchester. Desktop 1 is fine.',
    question: 'Find the configuration mistake on Desktop 2 and fix it.',
    start: () =>
      updateDevice(solution(), 'lon-pc2', (d) => ({
        ...d,
        gateway: '192.168.1.254',
      })),
    checks: [
      pingCheck(
        'pc2-man',
        'London Desktop 2 reaches the Manchester web server',
        '192.168.1.11',
        '192.168.2.30',
      ),
    ],
    hints: [
      'Local traffic works, so the cable and IP address are probably fine.',
      'Where does a device send packets for other networks?',
      'Compare Desktop 2’s settings with Desktop 1’s.',
    ],
    quiz: [
      {
        q: 'A PC can reach its own LAN but no other network. What should you check first?',
        options: [
          'Its default gateway',
          'The DNS records',
          'The web server',
          'The monitor cable',
        ],
        answer: 0,
        why: 'Local traffic does not use the gateway; traffic to other networks does.',
      },
    ],
    explanation:
      'Desktop 2’s default gateway was 192.168.1.254, but the router is 192.168.1.1. No device answered ARP for the wrong gateway.',
  },
];

export type CheckResult = {
  id: string;
  label: string;
  pass: boolean;
  evidence: string;
  investigate?: string;
};

/** Run checks on a private simulator so the pupil's log and tables are untouched. */
export function assess(
  topo: Topology,
  checks: Check[],
  ctx: CheckContext = {},
): CheckResult[] {
  const sim = new Simulator(structuredClone(topo));
  return checks.map((c) => ({
    id: c.id,
    label: c.label,
    investigate: c.investigate,
    ...c.run(sim, sim.topology, ctx),
  }));
}
