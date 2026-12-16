// Template gallery. Every template builds a genuine, fully configured
// virtual network; Build mode starts from a partial copy and Troubleshoot
// mode applies a real configuration fault. Templates are generated fresh
// each time, so a pupil's edits never change the original.

import {
  connect,
  createDevice,
  emptyTopology,
  setIface,
  updateDevice,
  type Preset,
} from './devices';
import { analyse } from './analysis';
import {
  londonManchester,
  pingCheck,
  faultTasks,
  type Check,
  type QuizQuestion,
} from './scenarios';
import { Simulator } from './sim';
import type { Device, Topology, Zone } from './types';

const MASK = '255.255.255.0';

export class Builder {
  t: Topology = emptyTopology();
  add(
    preset: Preset,
    id: string,
    name: string,
    x: number,
    y: number,
    f?: (d: Device) => Device,
  ) {
    const d = createDevice(preset, name, x, y, id);
    this.t = { ...this.t, devices: [...this.t.devices, f ? f(d) : d] };
    return this;
  }
  cable(a: string, b: string, pa?: string, pb?: string) {
    const next = connect(this.t, a, b, pa, pb);
    if (typeof next === 'string') throw new Error(`${a}-${b}: ${next}`);
    this.t = next;
    return this;
  }
  zone(
    id: string,
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    kind: Zone['kind'] = 'lan',
  ) {
    this.t = {
      ...this.t,
      zones: [...this.t.zones, { id, label, x, y, w, h, kind }],
    };
    return this;
  }
  set(id: string, f: (d: Device) => Device) {
    this.t = updateDevice(this.t, id, f);
    return this;
  }
}

export const ip =
  (addr: string, gateway = '', dns = '') =>
  (d: Device): Device => ({
    ...setIface(d, d.ifaces[0].id, { ip: addr, mask: MASK }),
    gateway,
    dns,
  });

const share =
  (folder: string, files: [string, string][]) =>
  (d: Device): Device => ({
    ...d,
    sharing: {
      enabled: true,
      folders: [
        { name: folder, files: files.map(([name, text]) => ({ name, text })) },
      ],
    },
  });

const routerIf = (d: Device, port: string, addr: string, mask = MASK) =>
  setIface(d, port, { ip: addr, mask });

// ---------------------------------------------------------------- checks

function deviceCount(label: string, kinds: Device['kind'][], n: number): Check {
  return {
    id: `count-${kinds.join('-')}`,
    label,
    run: (_, topo) => {
      const found = topo.devices.filter((d) => kinds.includes(d.kind)).length;
      return { pass: found >= n, evidence: `Found ${found} (need ${n}).` };
    },
  };
}

function allReach(
  label: string,
  kinds: Device['kind'][] = ['pc', 'laptop', 'phone', 'printer', 'server'],
  everyPair = false,
): Check {
  return {
    id: 'all-reach',
    label,
    run(sim, topo) {
      const hosts = topo.devices.filter(
        (d) => kinds.includes(d.kind) && d.ifaces.some((i) => i.ip),
      );
      if (hosts.length < 2)
        return {
          pass: false,
          evidence: 'Fewer than two devices have IP addresses.',
        };
      if (everyPair) {
        for (const a of hosts)
          for (const b of hosts) {
            if (a === b) continue;
            const r = sim.ping(a.id, b.ifaces.find((i) => i.ip)!.ip!);
            if (!r.ok)
              return {
                pass: false,
                evidence: `${a.name} → ${b.name}: ${r.message}`,
              };
          }
        return {
          pass: true,
          evidence: `All ${hosts.length} devices reached each other.`,
        };
      }
      const first = hosts[0];
      for (const h of hosts.slice(1)) {
        const r = sim.ping(first.id, h.ifaces.find((i) => i.ip)!.ip!);
        if (!r.ok)
          return {
            pass: false,
            evidence: `${first.name} → ${h.name}: ${r.message}`,
          };
      }
      return {
        pass: true,
        evidence: `${first.name} reached all ${hosts.length - 1} other devices.`,
      };
    },
  };
}

function wirelessClients(n: number): Check {
  return {
    id: 'wireless',
    label: `At least ${n} devices connect wirelessly and reach the network`,
    run(sim, topo) {
      const ok = sim.associations().filter((a) => a.ok);
      const reach = ok.filter((a) => {
        const d = topo.devices.find((x) => x.id === a.client)!;
        const other = topo.devices.find(
          (x) => x.id !== d.id && x.ifaces.some((i) => i.ip && !i.wireless),
        );
        return (
          other &&
          sim.ping(d.id, other.ifaces.find((i) => i.ip && !i.wireless)!.ip!).ok
        );
      });
      return {
        pass: reach.length >= n,
        evidence: `${reach.length} wireless device(s) connected and communicating.${ok.length > reach.length ? ' Some are connected but cannot reach wired devices.' : ''}`,
      };
    },
  };
}

function browseCheck(
  url: string,
  kinds: Device['kind'][] = ['pc', 'laptop', 'phone'],
): Check {
  return {
    id: `browse-${url}`,
    label: `Every client opens ${url}`,
    run(sim, topo) {
      const clients = topo.devices.filter((d) => kinds.includes(d.kind));
      if (!clients.length)
        return { pass: false, evidence: 'No client devices yet.' };
      for (const c of clients) {
        const r = sim.browse(c.id, url);
        if (!r.ok) return { pass: false, evidence: `${c.name}: ${r.message}` };
      }
      return {
        pass: true,
        evidence: `${clients.length} client(s) loaded the page.`,
      };
    },
  };
}

function analysisCheck(
  id: string,
  label: string,
  test: (a: ReturnType<typeof analyse>) => boolean,
  exchanges?: (
    sim: Simulator,
    topo: Topology,
  ) => ReturnType<Simulator['browse']>['exchanges'],
): Check {
  return {
    id,
    label,
    run(sim, topo) {
      const a = analyse(topo, exchanges?.(sim, topo) ?? []);
      const pass = test(a);
      const all = [...a.architecture, ...a.topology, ...a.scope];
      return {
        pass,
        evidence:
          all
            .filter((f) => f.status === 'yes')
            .map((f) => f.label)
            .join(' · ') || 'No classification yet.',
      };
    },
  };
}

function peerShare(every = false): Check {
  return {
    id: every ? 'p2p-all' : 'p2p',
    label: every
      ? 'Every computer shares a folder, and they fetch files from each other directly'
      : 'Two computers share files with each other directly (no server)',
    run(sim, topo) {
      const computers = topo.devices.filter(
        (d) => d.kind === 'pc' || d.kind === 'laptop',
      );
      const peers = computers.filter(
        (d) =>
          d.sharing?.enabled && d.sharing.folders.some((f) => f.files.length),
      );
      if (every && peers.length < computers.length)
        return {
          pass: false,
          evidence: `${computers.length - peers.length} computer(s) are not sharing a folder with files.`,
        };
      if (every) {
        for (const [i, p] of peers.entries()) {
          const q = peers[(i + 1) % peers.length];
          const f = q.sharing!.folders.find((x) => x.files.length)!;
          const r = sim.fetchFile(
            p.id,
            q.ifaces.find((x) => x.ip)?.ip ?? q.name,
            f.name,
            f.files[0].name,
          );
          if (!r.ok)
            return {
              pass: false,
              evidence: `${p.name} → ${q.name}: ${r.message}`,
            };
        }
        return {
          pass: true,
          evidence: `Each of the ${peers.length} computers fetched a file from another.`,
        };
      }
      if (peers.length < 2)
        return {
          pass: false,
          evidence: `${peers.length} computer(s) share a folder with files. Need at least 2.`,
        };
      const [a, b] = peers;
      const pull = (from: Device, to: Device) => {
        const f = to.sharing!.folders.find((x) => x.files.length)!;
        return sim.fetchFile(
          from.id,
          to.ifaces.find((i) => i.ip)?.ip ?? to.name,
          f.name,
          f.files[0].name,
        );
      };
      const r1 = pull(a, b);
      if (!r1.ok)
        return {
          pass: false,
          evidence: `${a.name} → ${b.name}: ${r1.message}`,
        };
      const r2 = pull(b, a);
      if (!r2.ok)
        return {
          pass: false,
          evidence: `${b.name} → ${a.name}: ${r2.message}`,
        };
      return {
        pass: true,
        evidence: `${a.name} and ${b.name} each fetched a file from the other.`,
      };
    },
  };
}

// ---------------------------------------------------------------- templates

export type Fault = {
  id: string;
  title: string;
  incident: string;
  apply: (t: Topology) => Topology;
  hints: string[];
  explanation: string;
};

export type Template = {
  id: string;
  title: string;
  description: string;
  objectives: string[];
  protocols: string[];
  difficulty: 'Foundation' | 'Core' | 'Advanced';
  minutes: number;
  explore: string[];
  scenario: string;
  requirements: string[];
  hints: string[];
  build: () => Topology;
  scaffold: () => Topology;
  checks: Check[];
  faults: Fault[];
  quiz: QuizQuestion[];
  tryThis?: string[];
};

/** Keep devices, drop cables and configuration: the Build-mode starting point. */
function devicesOnly(t: Topology): Topology {
  return {
    ...t,
    links: [],
    devices: t.devices.map((d) => {
      const fresh = createDevice(
        d.kind === 'server'
          ? d.services?.dns?.enabled
            ? 'dns-server'
            : d.services?.http?.enabled
              ? 'web-server'
              : d.sharing?.enabled
                ? 'file-server'
                : 'server'
          : (d.kind as Preset),
        d.name,
        d.x,
        d.y,
        d.id,
      );
      return fresh;
    }),
  };
}

function basicLan() {
  const b = new Builder().zone('z1', 'Office LAN', 20, 20, 640, 360);
  b.add('switch', 'sw', 'Office-Switch', 320, 180);
  [
    ['pc1', 'PC-1', 80, 60],
    ['pc2', 'PC-2', 80, 280],
    ['pc3', 'PC-3', 540, 60],
    ['pc4', 'PC-4', 540, 280],
  ].forEach(([id, name, x, y], i) =>
    b
      .add(
        'pc',
        id as string,
        name as string,
        x as number,
        y as number,
        ip(`192.168.10.${11 + i}`),
      )
      .cable(id as string, 'sw'),
  );
  return b.t;
}

function wirelessLan() {
  const b = new Builder().zone(
    'z1',
    'Classroom wireless LAN',
    20,
    20,
    660,
    380,
  );
  b.add('switch', 'sw', 'Class-Switch', 320, 60)
    .add('pc', 'pc1', 'Teacher-PC', 80, 60, ip('192.168.30.10'))
    .add('ap', 'ap', 'Class-AP', 320, 220, (d) => ({
      ...d,
      ap: {
        ssid: 'Classroom',
        security: 'wpa2',
        password: 'Learn2026',
        enabled: true,
      },
    }))
    .add('laptop', 'l1', 'Laptop-1', 100, 320, (d) => ({
      ...ip('192.168.30.21')(d),
      wifi: { ssid: 'Classroom', password: 'Learn2026' },
    }))
    .add('laptop', 'l2', 'Laptop-2', 320, 330, (d) => ({
      ...ip('192.168.30.22')(d),
      wifi: { ssid: 'Classroom', password: 'Learn2026' },
    }))
    .add('phone', 'ph', 'Phone-1', 540, 320, (d) => ({
      ...ip('192.168.30.23')(d),
      wifi: { ssid: 'Classroom', password: 'Learn2026' },
    }))
    .cable('pc1', 'sw')
    .cable('ap', 'sw', 'gi0');
  return b.t;
}

function clientServer() {
  const b = new Builder().zone('z1', 'School LAN', 20, 20, 700, 400);
  b.add('switch', 'sw', 'Core-Switch', 340, 200).add(
    'server',
    'srv',
    'School-Server',
    340,
    50,
    (d) => ({
      ...ip('192.168.20.10')(d),
      services: {
        http: {
          enabled: true,
          pages: [
            {
              path: '/index.html',
              title: 'School intranet',
              body: 'Homework, timetables and notices, stored centrally on School-Server.',
            },
          ],
        },
        https: { enabled: false },
        dns: {
          enabled: true,
          records: [{ name: 'intranet.school.example', ip: '192.168.20.10' }],
        },
      },
      sharing: {
        enabled: true,
        folders: [
          {
            name: 'Coursework',
            files: [{ name: 'brief.txt', text: 'Year 10 project brief.' }],
          },
        ],
      },
    }),
  );
  [
    ['c1', 'Client-1', 80, 330],
    ['c2', 'Client-2', 340, 350],
    ['c3', 'Client-3', 600, 330],
  ].forEach(([id, name, x, y], i) =>
    b
      .add(
        'pc',
        id as string,
        name as string,
        x as number,
        y as number,
        ip(`192.168.20.${21 + i}`, '', '192.168.20.10'),
      )
      .cable(id as string, 'sw'),
  );
  b.cable('srv', 'sw');
  return b.t;
}

function peerToPeer() {
  const b = new Builder().zone(
    'z1',
    'Home office (peer-to-peer)',
    20,
    20,
    660,
    380,
  );
  b.add('switch', 'sw', 'Home-Switch', 330, 200);
  [
    [
      'p1',
      'Peer-A',
      90,
      60,
      'Photos',
      'holiday.txt',
      'A list of holiday photos.',
    ],
    [
      'p2',
      'Peer-B',
      570,
      60,
      'Music',
      'playlist.txt',
      'Track list for the party.',
    ],
    [
      'p3',
      'Peer-C',
      330,
      340,
      'Homework',
      'essay.txt',
      'Draft essay on networks.',
    ],
  ].forEach(([id, name, x, y, folder, file, text], i) =>
    b
      .add('pc', id as string, name as string, x as number, y as number, (d) =>
        share(folder as string, [[file as string, text as string]])(
          ip(`192.168.40.${11 + i}`)(d),
        ),
      )
      .cable(id as string, 'sw'),
  );
  return b.t;
}

function starTopology() {
  const b = new Builder().zone('z1', 'Star network', 20, 20, 700, 420);
  b.add('switch', 'sw', 'Central-Switch', 350, 220);
  const ring = [
    ['s1', 'pc', 'PC-1', 350, 50],
    ['s2', 'pc', 'PC-2', 620, 130],
    ['s3', 'laptop', 'Laptop-1', 620, 330],
    ['s4', 'printer', 'Printer', 350, 380],
    ['s5', 'pc', 'PC-3', 80, 330],
    ['s6', 'pc', 'PC-4', 80, 130],
  ] as const;
  ring.forEach(([id, kind, name, x, y], i) =>
    b
      .add(kind as Preset, id, name, x, y, (d) =>
        setIface(
          { ...d, gateway: '', dns: '' },
          d.ifaces.find((f) => !f.wireless)!.id,
          { ip: `192.168.50.${11 + i}`, mask: MASK },
        ),
      )
      .cable(id, 'sw'),
  );
  return b.t;
}

/** Four routers fully meshed, each with one PC. Static routes use the direct links. */
function meshTopology() {
  const b = new Builder();
  const sites = [
    ['r1', 'Router-A', 200, 120, 'pa', 'PC-A', 40, 40],
    ['r2', 'Router-B', 560, 120, 'pb', 'PC-B', 720, 40],
    ['r3', 'Router-C', 560, 400, 'pc', 'PC-C', 720, 480],
    ['r4', 'Router-D', 200, 400, 'pd', 'PC-D', 40, 480],
  ] as const;
  sites.forEach(([r, rn, rx, ry, p, pn, px, py], i) => {
    b.add('router', r, rn, rx, ry, (d) =>
      routerIf(d, 'gi00', `192.168.${61 + i}.1`),
    );
    b.add(
      'pc',
      p,
      pn,
      px,
      py,
      ip(`192.168.${61 + i}.10`, `192.168.${61 + i}.1`),
    );
    b.cable(p, r, undefined, 'gi00');
  });
  // Links: AB, BC, CD, DA (serial) and the diagonals AC, BD (Gi0/1 + serial).
  const links: [number, number, string, string][] = [
    [0, 1, 'se000', 'se000'],
    [1, 2, 'se001', 'se000'],
    [2, 3, 'se001', 'se000'],
    [3, 0, 'se001', 'se001'],
    [0, 2, 'gi01', 'gi01'],
    [1, 3, 'gi01', 'gi01'],
  ];
  links.forEach(([a, c, pa, pc], k) => {
    const net = `10.0.${k + 1}`;
    b.cable(sites[a][0], sites[c][0], pa, pc);
    b.set(sites[a][0], (d) => routerIf(d, pa, `${net}.1`, '255.255.255.252'));
    b.set(sites[c][0], (d) => routerIf(d, pc, `${net}.2`, '255.255.255.252'));
  });
  // Each router reaches every other site's LAN over the direct link.
  sites.forEach(([r], i) => {
    const routes = sites
      .map((_, j) => j)
      .filter((j) => j !== i)
      .map((j) => {
        const k = links.findIndex(
          ([a, c]) => (a === i && c === j) || (a === j && c === i),
        );
        const [a] = links[k];
        return {
          network: `192.168.${61 + j}.0`,
          mask: MASK,
          nextHop: `10.0.${k + 1}.${a === i ? 2 : 1}`,
        };
      });
    b.set(r, (d) => ({ ...d, routes }));
  });
  b.zone('zw', 'WAN mesh', 170, 90, 470, 390, 'wan');
  return b.t;
}

function hybrid() {
  const t = clientServer();
  return {
    ...updateDevice(
      updateDevice(
        t,
        'c1',
        share('Shared', [['slides.txt', 'Revision slides made by Client-1.']]),
      ),
      'c2',
      share('Shared', [['quiz.txt', 'Practice quiz written by Client-2.']]),
    ),
    zones: [
      {
        id: 'z1',
        label: 'School LAN (hybrid)',
        x: 20,
        y: 20,
        w: 700,
        h: 400,
        kind: 'lan' as const,
      },
    ],
  };
}

function threeSite() {
  const b = new Builder();
  const sites = [
    ['lon', 'London', 160, 120, '192.168.1'],
    ['man', 'Manchester', 820, 120, '192.168.2'],
    ['bir', 'Birmingham', 490, 500, '192.168.3'],
  ] as const;
  sites.forEach(([id, name, x, y, net]) => {
    b.add('router', `${id}-r`, `${name}-Router`, x + 120, y + 60, (d) =>
      routerIf(d, 'gi00', `${net}.1`),
    );
    b.add('switch', `${id}-sw`, `${name}-Switch`, x, y + 60);
    b.add(
      'pc',
      `${id}-pc`,
      `${name}-PC`,
      x - 120,
      y,
      ip(`${net}.10`, `${net}.1`, '192.168.2.20'),
    );
    b.cable(`${id}-pc`, `${id}-sw`).cable(`${id}-r`, `${id}-sw`, 'gi00');
    b.zone(`z-${id}`, `${name} LAN`, x - 160, y - 30, 380, 200);
  });
  b.add('dns-server', 'man-dns', 'DNS-Server', 700, 260, (d) => ({
    ...ip('192.168.2.20', '192.168.2.1')(d),
    services: {
      ...d.services,
      dns: {
        enabled: true,
        records: [{ name: 'www.school.example', ip: '192.168.2.30' }],
      },
    },
  }));
  b.add(
    'web-server',
    'man-web',
    'Web-Server',
    840,
    260,
    ip('192.168.2.30', '192.168.2.1'),
  );
  b.cable('man-dns', 'man-sw').cable('man-web', 'man-sw');
  // Triangle of WAN links.
  const wan: [string, string, string, string, string][] = [
    ['lon-r', 'man-r', 'se000', 'se000', '10.0.12'],
    ['man-r', 'bir-r', 'se001', 'se000', '10.0.23'],
    ['bir-r', 'lon-r', 'se001', 'se001', '10.0.31'],
  ];
  for (const [a, c, pa, pc, net] of wan) {
    b.cable(a, c, pa, pc);
    b.set(a, (d) => routerIf(d, pa, `${net}.1`, '255.255.255.252'));
    b.set(c, (d) => routerIf(d, pc, `${net}.2`, '255.255.255.252'));
  }
  b.set('lon-r', (d) => ({
    ...d,
    routes: [
      { network: '192.168.2.0', mask: MASK, nextHop: '10.0.12.2' },
      { network: '192.168.3.0', mask: MASK, nextHop: '10.0.31.1' },
    ],
  }));
  b.set('man-r', (d) => ({
    ...d,
    routes: [
      { network: '192.168.1.0', mask: MASK, nextHop: '10.0.12.1' },
      { network: '192.168.3.0', mask: MASK, nextHop: '10.0.23.2' },
    ],
  }));
  b.set('bir-r', (d) => ({
    ...d,
    routes: [
      { network: '192.168.1.0', mask: MASK, nextHop: '10.0.31.2' },
      { network: '192.168.2.0', mask: MASK, nextHop: '10.0.23.1' },
    ],
  }));
  return b.t;
}

function dnsWeb() {
  const b = new Builder().zone('z1', 'Web LAN', 20, 20, 700, 380);
  b.add('switch', 'sw', 'Switch', 340, 200)
    .add(
      'pc',
      'pc1',
      'Student-PC',
      80,
      200,
      ip('192.168.70.11', '', '192.168.70.53'),
    )
    .add('laptop', 'lap', 'Student-Laptop', 80, 340, (d) =>
      setIface({ ...d, dns: '192.168.70.53' }, 'ethernet0', {
        ip: '192.168.70.12',
        mask: MASK,
      }),
    )
    .add('dns-server', 'dns', 'DNS-Server', 600, 80, (d) => ({
      ...ip('192.168.70.53')(d),
      services: {
        ...d.services,
        dns: {
          enabled: true,
          records: [
            { name: 'www.school.example', ip: '192.168.70.80' },
            { name: 'news.school.example', ip: '192.168.70.80' },
          ],
        },
      },
    }))
    .add('web-server', 'web', 'Web-Server', 600, 320, (d) => ({
      ...ip('192.168.70.80')(d),
      services: {
        ...d.services,
        http: {
          enabled: true,
          pages: [
            {
              path: '/index.html',
              title: 'School website',
              body: 'Welcome! Try /news.html too.',
            },
            {
              path: '/news.html',
              title: 'School news',
              body: 'Sports day is on Friday.',
            },
          ],
        },
        https: { enabled: true },
      },
    }))
    .cable('pc1', 'sw')
    .cable('lap', 'sw')
    .cable('dns', 'sw')
    .cable('web', 'sw');
  return b.t;
}

const lmFaults = (): Fault[] =>
  faultTasks.map((f) => ({
    id: f.id,
    title: f.title,
    incident: f.incident,
    apply: () => f.start(),
    hints: f.hints,
    explanation: f.explanation,
  }));

export const templates: Template[] = [
  {
    id: 'basic-lan',
    title: 'Basic wired LAN',
    description: 'Four desktops connected by Ethernet cables to one switch.',
    objectives: [
      'Explain what a LAN is',
      'Describe what a switch does',
      'Test communication with ping',
    ],
    protocols: ['Ethernet', 'IP', 'ARP', 'ICMP'],
    difficulty: 'Foundation',
    minutes: 15,
    explore: [
      'A LAN (local area network) covers one site, such as an office.',
      'The switch learns which port each computer is on (see its MAC address table) and sends frames only where they need to go.',
      'Every device has an IP address in the same network, 192.168.10.x.',
    ],
    scenario:
      'A small office needs four wired computers that can share data with each other.',
    requirements: [
      'Four desktop computers.',
      'All four computers can communicate with each other.',
      'Use suitable hardware to connect them.',
    ],
    hints: [
      'A switch connects devices in one LAN.',
      'Give each computer an IP address in the same network, e.g. 192.168.10.11 to .14.',
      'Test with ping from one PC to the others.',
    ],
    build: basicLan,
    scaffold: () => ({
      ...devicesOnly(basicLan()),
      devices: devicesOnly(basicLan()).devices.filter((d) => d.kind === 'pc'),
    }),
    checks: [
      deviceCount('Four desktop computers', ['pc'], 4),
      allReach('All computers can reach each other'),
      analysisCheck(
        'star',
        'The computers are connected in a star through a switch or hub',
        (a) =>
          a.topology.some(
            (f) =>
              f.label.startsWith('Star') || f.label.startsWith('Extended star'),
          ),
      ),
    ],
    faults: [
      {
        id: 'unplugged',
        title: 'One PC is offline',
        incident: 'PC-3 cannot reach anyone, but the other PCs are fine.',
        apply: (t) => ({
          ...t,
          links: t.links.map((l) =>
            l.a.device === 'pc3' ? { ...l, up: false } : l,
          ),
        }),
        hints: [
          'Does PC-3 have a working connection?',
          'Look at the cables on the canvas.',
        ],
        explanation: 'PC-3’s cable was unplugged.',
      },
      {
        id: 'wrong-subnet',
        title: 'Wrong network',
        incident:
          'PC-4 cannot reach the others, although its cable is plugged in.',
        apply: (t) =>
          updateDevice(t, 'pc4', (d) =>
            setIface(d, d.ifaces[0].id, { ip: '192.168.11.14' }),
          ),
        hints: [
          'Compare the IP addresses of the PCs.',
          'Devices in one LAN need addresses in the same network.',
        ],
        explanation: 'PC-4 was in 192.168.11.x instead of 192.168.10.x.',
      },
    ],
    quiz: [
      {
        q: 'Which device connects computers inside one LAN?',
        options: ['Router', 'Switch', 'DNS server', 'Modem'],
        answer: 1,
        why: 'A switch joins devices in the same LAN and forwards frames using MAC addresses.',
      },
    ],
    tryThis: [
      'Ping from PC-1 to PC-4, then open Office-Switch: its MAC table has learned two addresses.',
      'Clear the MAC table and ping again to watch it flood and then learn.',
    ],
  },
  {
    id: 'wireless-lan',
    title: 'Wireless LAN',
    description:
      'Laptops and a phone join a classroom Wi-Fi network through an access point.',
    objectives: [
      'Explain what an access point does',
      'Describe SSIDs and wireless passwords',
      'Compare wired and wireless connections',
    ],
    protocols: ['Wi-Fi', 'Ethernet', 'IP'],
    difficulty: 'Foundation',
    minutes: 20,
    explore: [
      'The access point broadcasts the SSID “Classroom” and checks the password before letting a device join.',
      'Wireless connections are shown as dashed lines. The access point is cabled to the switch, so wireless and wired devices are on one LAN.',
      'Try changing the password on the access point: every wireless device disconnects.',
    ],
    scenario:
      'A teacher wants pupils’ laptops and phones to use the classroom network without cables, while the teacher’s PC stays wired.',
    requirements: [
      'A wired teacher computer.',
      'At least three wireless devices.',
      'Wireless devices can reach the teacher computer.',
      'The wireless network is protected with a password.',
    ],
    hints: [
      'Wireless devices need an access point.',
      'Give the access point an SSID and a password, then connect each laptop from its Wi-Fi app.',
      'Connect the access point to the switch with a cable.',
    ],
    build: wirelessLan,
    scaffold: () => devicesOnly(wirelessLan()),
    checks: [
      wirelessClients(3),
      {
        id: 'secure',
        label: 'The wireless network uses a password',
        run: (_, t) => ({
          pass: t.devices.some(
            (d) =>
              d.kind === 'ap' && d.ap?.security !== 'open' && !!d.ap?.password,
          ),
          evidence: 'Checks the access point security setting.',
        }),
      },
    ],
    faults: [
      {
        id: 'password',
        title: 'Phone cannot join Wi-Fi',
        incident:
          'Phone-1 says it cannot connect to Classroom. The laptops are fine.',
        apply: (t) =>
          updateDevice(t, 'ph', (d) => ({
            ...d,
            wifi: { ssid: 'Classroom', password: 'learn2026' },
          })),
        hints: [
          'Open the phone’s Wi-Fi app and read the message.',
          'Passwords are case-sensitive.',
        ],
        explanation: 'The phone’s Wi-Fi password used a lower-case l.',
      },
      {
        id: 'ap-off',
        title: 'No Wi-Fi at all',
        incident: 'None of the laptops or the phone can connect.',
        apply: (t) =>
          updateDevice(t, 'ap', (d) => ({
            ...d,
            ap: { ...d.ap!, enabled: false },
          })),
        hints: [
          'What do all the wireless devices depend on?',
          'Inspect the access point.',
        ],
        explanation: 'The access point’s radio was switched off.',
      },
    ],
    quiz: [
      {
        q: 'What is an SSID?',
        options: [
          'A password',
          'The name of a wireless network',
          'An IP address',
          'A type of cable',
        ],
        answer: 1,
        why: 'The SSID is the network name an access point broadcasts.',
      },
    ],
  },
  {
    id: 'client-server',
    title: 'Client-server network',
    description:
      'Three clients use a central server for the intranet, DNS and shared coursework.',
    objectives: [
      'Define a client-server network',
      'Explain centralised resources, management and backup',
      'Predict what happens when the server fails',
    ],
    protocols: ['HTTP', 'DNS', 'File sharing', 'TCP', 'IP'],
    difficulty: 'Core',
    minutes: 25,
    explore: [
      'Clients send requests; the server responds. Open Client-1’s browser and go to http://intranet.school.example.',
      'Resources are centralised: the intranet and the Coursework folder live on School-Server, so they are managed and backed up in one place.',
      'Security is easier to manage centrally, but the server is a single point of failure: switch it off and try again.',
    ],
    scenario:
      'A school wants every classroom computer to open the school intranet by name and to store coursework centrally so it can be backed up.',
    requirements: [
      'At least three client computers.',
      'Clients open http://intranet.school.example.',
      'Coursework is stored in a shared folder on a central server.',
    ],
    hints: [
      'One server can run DNS, web and file sharing at the same time.',
      'Add a DNS record: intranet.school.example → the server’s IP address.',
      'Set every client’s DNS server to the server’s address.',
    ],
    build: clientServer,
    scaffold: () => devicesOnly(clientServer()),
    checks: [
      deviceCount('At least three clients', ['pc', 'laptop'], 3),
      browseCheck('http://intranet.school.example'),
      analysisCheck(
        'cs',
        'The network works as client-server',
        (a) =>
          a.architecture.some(
            (f) =>
              f.status === 'yes' &&
              f.label.startsWith('Client-server') &&
              f.label.includes('observed'),
          ),
        (sim, topo) => {
          const clients = topo.devices.filter(
            (d) => d.kind === 'pc' || d.kind === 'laptop',
          );
          return clients.flatMap(
            (c) => sim.browse(c.id, 'http://intranet.school.example').exchanges,
          );
        },
      ),
    ],
    faults: [
      {
        id: 'http-off',
        title: 'Intranet down',
        incident: 'Nobody can open the intranet, but file sharing still works.',
        apply: (t) =>
          updateDevice(t, 'srv', (d) => ({
            ...d,
            services: {
              ...d.services,
              http: { ...d.services!.http!, enabled: false },
            },
          })),
        hints: [
          'Can the clients still reach the server with ping?',
          'Which service provides web pages?',
        ],
        explanation: 'The HTTP service on School-Server was switched off.',
      },
      {
        id: 'dns-record',
        title: 'Intranet not found',
        incident:
          'Staff get an error typing intranet.school.example, but http://192.168.20.10 works.',
        apply: (t) =>
          updateDevice(t, 'srv', (d) => ({
            ...d,
            services: {
              ...d.services,
              dns: {
                enabled: true,
                records: [
                  { name: 'intranet.school.example', ip: '192.168.20.99' },
                ],
              },
            },
          })),
        hints: [
          'If the IP works but the name does not, what turns names into addresses?',
          'Run nslookup intranet.school.example.',
        ],
        explanation:
          'The DNS record pointed at 192.168.20.99 instead of the server.',
      },
    ],
    quiz: [
      {
        q: 'In a client-server network, where are shared files usually stored?',
        options: [
          'On every client',
          'On a central server',
          'On the switch',
          'On the router',
        ],
        answer: 1,
        why: 'Central storage makes management and backup easier.',
      },
      {
        q: 'What happens to the intranet if the server is switched off?',
        options: [
          'Nothing',
          'Clients can still open it from the switch',
          'Nobody can open it',
          'Only wireless clients lose it',
        ],
        answer: 2,
        why: 'The server is a single point of failure for its services.',
      },
    ],
    tryThis: [
      'Untick “Powered on” for School-Server, then refresh the browser on a client.',
      'Open the Network Intelligence panel after requesting the page from two clients.',
    ],
  },
  {
    id: 'p2p',
    title: 'Peer-to-peer network',
    description:
      'Three computers share folders directly with each other through a switch. No server.',
    objectives: [
      'Define a peer-to-peer network',
      'Explain that peers both provide and request resources',
      'Compare P2P with client-server',
    ],
    protocols: ['File sharing', 'TCP', 'IP', 'Ethernet'],
    difficulty: 'Core',
    minutes: 25,
    explore: [
      'Each peer shares its own folder. Open Peer-A, then File Manager, and browse \\\\Peer-B.',
      'Peers act as both providers and requesters: Peer-B can fetch from Peer-A too.',
      'Peer-to-peer does not need a cable between every pair of computers: here all traffic goes through the switch.',
      'If a peer is switched off, only its files disappear. There is no central backup.',
    ],
    scenario:
      'Three friends in a home office want to swap files between their computers without buying a server.',
    requirements: [
      'At least three computers.',
      'Every computer shares a folder.',
      'Computers fetch files directly from each other.',
    ],
    hints: [
      'Turn on file sharing in each computer’s File Manager and create a shared folder.',
      'Browse another computer by its name or IP address, e.g. \\\\Peer-B.',
    ],
    build: peerToPeer,
    scaffold: () => devicesOnly(peerToPeer()),
    checks: [
      deviceCount('At least three computers', ['pc', 'laptop'], 3),
      peerShare(true),
    ],
    faults: [
      {
        id: 'sharing-off',
        title: 'Music folder missing',
        incident:
          'Peer-A and Peer-C cannot see Peer-B’s files any more, but they can still ping it.',
        apply: (t) =>
          updateDevice(t, 'p2', (d) => ({
            ...d,
            sharing: { ...d.sharing!, enabled: false },
          })),
        hints: [
          'Ping works, so the network path is fine.',
          'Check Peer-B’s File Manager settings.',
        ],
        explanation: 'File sharing was turned off on Peer-B.',
      },
      {
        id: 'cable',
        title: 'Peer offline',
        incident: 'Nobody can reach Peer-C’s homework folder.',
        apply: (t) => ({
          ...t,
          links: t.links.map((l) =>
            l.a.device === 'p3' ? { ...l, up: false } : l,
          ),
        }),
        hints: ['Can you ping Peer-C?', 'Check its connection on the canvas.'],
        explanation: 'Peer-C’s cable was unplugged.',
      },
    ],
    quiz: [
      {
        q: 'In a peer-to-peer network, each computer can…',
        options: [
          'only request files',
          'only provide files',
          'both provide and request resources',
          'only print',
        ],
        answer: 2,
        why: 'Peers are equal: each can be a provider and a requester.',
      },
      {
        q: 'Which is a disadvantage of peer-to-peer compared with client-server?',
        options: [
          'Needs an expensive server',
          'Files are not backed up centrally',
          'Cannot use a switch',
          'Cannot share files',
        ],
        answer: 1,
        why: 'Each user manages their own files, so backup and security are harder.',
      },
    ],
  },
  {
    id: 'star',
    title: 'Star topology',
    description:
      'Six devices, including a printer, each with its own cable to a central switch.',
    objectives: [
      'Identify a star topology',
      'Explain the effect of one cable failing',
      'Explain the effect of the central switch failing',
    ],
    protocols: ['Ethernet', 'IP'],
    difficulty: 'Foundation',
    minutes: 15,
    explore: [
      'Every device has its own cable to Central-Switch: that is a star topology.',
      'Unplug one cable (select it and untick “Cable plugged in”): only that device loses connection.',
      'Switch off Central-Switch: every device loses connection. The centre is a single point of failure.',
      'Topology is the physical layout. A star network could still be client-server or peer-to-peer.',
    ],
    scenario:
      'An office wants a network where one faulty cable only affects one desk.',
    requirements: [
      'At least five devices.',
      'Each device has its own connection to a central device.',
      'All devices can communicate.',
    ],
    hints: ['Connect every device to one switch.'],
    build: starTopology,
    scaffold: () => devicesOnly(starTopology()),
    checks: [
      deviceCount('At least five end devices', ['pc', 'laptop', 'printer'], 5),
      allReach('All devices can communicate'),
      analysisCheck('star', 'Recognised as a star topology', (a) =>
        a.topology.some((f) => f.label.startsWith('Star')),
      ),
    ],
    faults: [
      {
        id: 'switch-off',
        title: 'Whole office offline',
        incident: 'Nobody in the office can print or share files.',
        apply: (t) => updateDevice(t, 'sw', (d) => ({ ...d, powered: false })),
        hints: ['What do all the devices have in common?'],
        explanation: 'The central switch was switched off.',
      },
    ],
    quiz: [
      {
        q: 'In a star topology, what happens if the central switch fails?',
        options: [
          'Only one device stops',
          'All devices lose connection',
          'Nothing',
          'Devices connect wirelessly instead',
        ],
        answer: 1,
        why: 'Every device depends on the centre.',
      },
    ],
  },
  {
    id: 'mesh',
    title: 'Mesh topology',
    description: 'Four routers, each linked directly to every other router.',
    objectives: [
      'Identify a full mesh',
      'Explain why mesh networks are reliable but costly',
      'Investigate a failed link',
    ],
    protocols: ['IP', 'Routing'],
    difficulty: 'Core',
    minutes: 25,
    explore: [
      'Each of the four routers has a direct link to the other three: 6 links in total. That is a full mesh.',
      'Mesh gives alternative physical paths, which is why it is reliable, but it needs many links and ports, so it is expensive.',
      'Try it: unplug the Router-A to Router-B link and ping PC-B from PC-A. It fails, because these routers use fixed (static) routes.',
      'Now change Router-A’s route to 192.168.62.0 so it goes via Router-C (next hop 10.0.5.2), and give Router-B a matching route back. The alternative path works. Real networks use routing protocols to do this automatically.',
    ],
    scenario: 'Four sites need a network that keeps working if one link fails.',
    requirements: [
      'Four sites, each with a router and a computer.',
      'Every router has a direct link to every other router.',
      'Every computer can reach every other computer.',
    ],
    hints: [
      'A full mesh of 4 routers needs 6 links.',
      'Each router needs a route to every other site’s LAN.',
    ],
    build: meshTopology,
    scaffold: () => devicesOnly(meshTopology()),
    checks: [
      allReach('Every computer can reach every other computer', ['pc'], true),
      analysisCheck('mesh', 'Recognised as a full mesh between routers', (a) =>
        a.topology.some((f) => f.label.startsWith('Full mesh')),
      ),
    ],
    faults: [
      {
        id: 'route',
        title: 'Site D isolated from Site B',
        incident: 'PC-B cannot reach PC-D, but everyone else is fine.',
        apply: (t) =>
          updateDevice(t, 'r2', (d) => ({
            ...d,
            routes: d.routes!.filter((r) => r.network !== '192.168.64.0'),
          })),
        hints: [
          'Use tracert from PC-B to PC-D.',
          'Inspect Router-B’s routing table.',
        ],
        explanation: 'Router-B was missing its route to 192.168.64.0.',
      },
    ],
    quiz: [
      {
        q: 'Why is a full mesh expensive?',
        options: [
          'It needs a server',
          'It needs many links and ports',
          'It only works wirelessly',
          'It needs DNS',
        ],
        answer: 1,
        why: 'n devices need n(n−1)/2 links.',
      },
    ],
  },
  {
    id: 'hybrid',
    title: 'Hybrid network',
    description:
      'A school server provides central services while two clients also share folders directly.',
    objectives: [
      'Recognise when a network uses both client-server and peer-to-peer',
      'Explain why the architecture depends on how devices are used',
    ],
    protocols: ['HTTP', 'DNS', 'File sharing'],
    difficulty: 'Core',
    minutes: 20,
    explore: [
      'Clients request the intranet from School-Server (client-server).',
      'Client-1 and Client-2 also share folders with each other directly (peer-to-peer).',
      'Open the Network Intelligence panel: the network is classified as hybrid, and it explains why.',
    ],
    scenario:
      'A school uses a central server, but two teachers also share revision files straight from their own computers.',
    requirements: [
      'A central server that clients use.',
      'Two clients sharing files directly.',
    ],
    hints: [
      'Start from the client-server network, then turn on sharing on two clients.',
    ],
    build: hybrid,
    scaffold: () => devicesOnly(hybrid()),
    checks: [browseCheck('http://intranet.school.example'), peerShare()],
    faults: [],
    quiz: [
      {
        q: 'A network has a web server that clients use and two PCs that share files directly. What is its architecture?',
        options: ['Client-server only', 'Peer-to-peer only', 'Hybrid', 'Star'],
        answer: 2,
        why: 'It combines both. Star is a topology, not an architecture.',
      },
    ],
  },
  {
    id: 'two-lans',
    title: 'Two LANs connected through a WAN',
    description:
      'The London and Manchester offices joined by routers over a WAN link.',
    objectives: [
      'Explain the difference between a LAN and a WAN',
      'Explain default gateways and routes',
      'Trace a packet across routers',
    ],
    protocols: ['IP', 'ARP', 'DNS', 'HTTP', 'Wi-Fi'],
    difficulty: 'Core',
    minutes: 40,
    explore: [
      'Each office is a LAN. The routers join them over a WAN link (10.0.0.0/30).',
      'Run tracert 192.168.2.30 from London-Desktop-1: the packet passes both routers.',
      'In the packet inspector, the MAC addresses change at each router but the IP addresses stay the same.',
    ],
    scenario: londonManchester.scenario,
    requirements: londonManchester.requirements,
    hints: londonManchester.hints,
    build: londonManchester.solution,
    scaffold: londonManchester.support!,
    checks: londonManchester.checks,
    faults: lmFaults(),
    quiz: londonManchester.quiz,
  },
  {
    id: 'three-site',
    title: 'Three-site network',
    description:
      'London, Manchester and Birmingham joined in a triangle of WAN links.',
    objectives: [
      'Build routes between three sites',
      'Explain redundancy',
      'Investigate what happens when a WAN link fails',
    ],
    protocols: ['IP', 'Routing', 'DNS', 'HTTP'],
    difficulty: 'Advanced',
    minutes: 45,
    explore: [
      'Each router has a direct WAN link to the other two, so there is a second path between any two sites.',
      'Unplug the London–Manchester link. London can no longer reach Manchester because its static route points at that link.',
      'Change London’s route to 192.168.2.0 to go via Birmingham (next hop 10.0.31.1) and give Manchester a route back via Birmingham. Communication returns: that is redundancy.',
    ],
    scenario:
      'The trust opens a Birmingham office and wants the three sites connected so that one broken link does not cut off a site.',
    requirements: [
      'Three sites, each with its own LAN.',
      'WAN links between every pair of sites.',
      'Every site can open www.school.example.',
    ],
    hints: [
      'Each router needs a route to the two other LANs.',
      'Use the WAN address of the neighbouring router as the next hop.',
    ],
    build: threeSite,
    scaffold: () => devicesOnly(threeSite()),
    checks: [
      pingCheck(
        'lon-bir',
        'London reaches Birmingham',
        '192.168.1.10',
        '192.168.3.10',
      ),
      pingCheck(
        'bir-man',
        'Birmingham reaches Manchester',
        '192.168.3.10',
        '192.168.2.10',
      ),
      browseCheck('http://www.school.example', ['pc']),
    ],
    faults: [
      {
        id: 'bir-route',
        title: 'Birmingham cannot reach the website',
        incident:
          'Birmingham staff cannot open www.school.example. London is fine.',
        apply: (t) =>
          updateDevice(t, 'bir-r', (d) => ({
            ...d,
            routes: d.routes!.filter((r) => r.network !== '192.168.2.0'),
          })),
        hints: [
          'Where is the web server?',
          'Look at Birmingham-Router’s routing table.',
        ],
        explanation: 'Birmingham-Router had no route to Manchester’s LAN.',
      },
    ],
    quiz: [
      {
        q: 'Why do the three WAN links make the network more reliable?',
        options: [
          'They make it faster',
          'There is an alternative path if one link fails',
          'They remove the need for routers',
          'They encrypt traffic',
        ],
        answer: 1,
        why: 'Redundant links give a second route.',
      },
    ],
  },
  {
    id: 'dns-web',
    title: 'DNS and web server',
    description:
      'Clients look up a domain name on a DNS server, then load pages from a web server.',
    objectives: [
      'Explain what DNS does',
      'Describe the steps of loading a web page',
      'Compare HTTP and HTTPS',
    ],
    protocols: ['DNS', 'HTTP', 'HTTPS', 'TCP', 'UDP'],
    difficulty: 'Foundation',
    minutes: 20,
    explore: [
      'Open Student-PC’s browser and go to http://www.school.example. Watch the DNS query happen first, then the TCP handshake and HTTP request.',
      'Try https://www.school.example: the padlock shows the simulated secure connection.',
      'Try http://www.school.example/missing.html to see a 404 Not Found.',
    ],
    scenario:
      'The school wants pupils to reach its website by typing a name instead of an IP address.',
    requirements: [
      'A web server with at least one page.',
      'A DNS server with a record for www.school.example.',
      'Clients open http://www.school.example.',
    ],
    hints: [
      'Add a DNS record pointing www.school.example to the web server’s IP address.',
      'Set each client’s DNS server address.',
    ],
    build: dnsWeb,
    scaffold: () => devicesOnly(dnsWeb()),
    checks: [browseCheck('http://www.school.example')],
    faults: [
      {
        id: 'client-dns',
        title: 'Website not found on one PC',
        incident:
          'Student-PC cannot open www.school.example, but Student-Laptop can.',
        apply: (t) =>
          updateDevice(t, 'pc1', (d) => ({ ...d, dns: '192.168.70.35' })),
        hints: ['Compare the two devices’ network settings.'],
        explanation:
          'Student-PC’s DNS server address was wrong (192.168.70.35).',
      },
      {
        id: 'web-off',
        title: 'Website refuses connections',
        incident:
          'Everyone gets an error when opening the website, even by IP address.',
        apply: (t) =>
          updateDevice(t, 'web', (d) => ({
            ...d,
            services: {
              ...d.services,
              http: { ...d.services!.http!, enabled: false },
            },
          })),
        hints: ['Can you ping the web server?', 'Is the web service running?'],
        explanation: 'The HTTP service on Web-Server was off.',
      },
    ],
    quiz: [
      {
        q: 'What happens first when you type www.school.example into a browser?',
        options: ['HTTP GET', 'DNS lookup', 'The page loads', 'TCP closes'],
        answer: 1,
        why: 'The computer needs the IP address before it can connect.',
      },
    ],
  },
  {
    id: 'faulty-lab',
    title: 'Faulty network troubleshooting lab',
    description:
      'The London and Manchester network with three faults hidden in it.',
    objectives: [
      'Use ping, nslookup and tracert to diagnose faults',
      'Repair the real configuration',
      'Retest after each fix',
    ],
    protocols: ['IP', 'DNS', 'HTTP', 'ARP'],
    difficulty: 'Advanced',
    minutes: 40,
    explore: ['This template is for Troubleshoot mode.'],
    scenario:
      'After a weekend of maintenance, several London staff report network problems.',
    requirements: ['Every check passes again.'],
    hints: [
      'Work one device at a time. Start with London-Desktop-2.',
      'Then check name resolution from London.',
      'Finally, check the laptop.',
    ],
    build: londonManchester.solution,
    scaffold: londonManchester.support!,
    checks: londonManchester.checks,
    faults: [
      {
        id: 'three-faults',
        title: 'Three hidden faults',
        incident:
          'Desktop 2 cannot reach Manchester, nobody can open www.school.example by name, and the laptop has no network.',
        apply: (t) => {
          let x = updateDevice(t, 'lon-pc2', (d) => ({
            ...d,
            gateway: '192.168.1.254',
          }));
          x = updateDevice(x, 'man-dns', (d) => ({
            ...d,
            services: {
              ...d.services,
              dns: {
                enabled: true,
                records: [{ name: 'mail.school.example', ip: '192.168.2.40' }],
              },
            },
          }));
          x = updateDevice(x, 'lon-lap', (d) => ({
            ...d,
            wifi: { ssid: 'LondonOfice', password: 'Network2026' },
          }));
          return x;
        },
        hints: [
          'Desktop 2: compare its gateway with Desktop 1.',
          'DNS: run nslookup www.school.example.',
          'Laptop: read the message in its Wi-Fi app.',
        ],
        explanation:
          'Desktop 2 had the wrong gateway, the DNS server was missing the www record, and the laptop had a misspelt SSID.',
      },
    ],
    quiz: [
      {
        q: 'Which tool checks whether a domain name resolves?',
        options: ['ping', 'nslookup', 'ipconfig', 'arp'],
        answer: 1,
        why: 'nslookup asks the DNS server for a name.',
      },
    ],
  },
];

/** Templates the gallery lists but cannot load yet, because their services are not built. */
export const plannedTemplates = [
  {
    title: 'Email network',
    note: 'Needs SMTP, IMAP and POP3 services (next phase).',
  },
  {
    title: 'FTP file transfer network',
    note: 'Needs the FTP service and client (next phase).',
  },
  { title: 'TCP/IP layering laboratory', note: 'Needs the encapsulation lab.' },
  {
    title: 'Packet switching laboratory',
    note: 'Needs segmentation, loss and retransmission.',
  },
  {
    title: 'Secure network',
    note: 'Needs firewall devices and rules (CyberCraft integration).',
  },
];
