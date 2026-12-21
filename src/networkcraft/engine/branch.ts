// The two-site commission has a supplied address plan. Positions, device names,
// extra hosts and the pupil's saved files survive changes between stages.
import { Builder, ip } from './templates';
import { setIface, updateDevice } from './devices';
import { emptyAccount, sendMail } from './mail';
import { ftpDownload } from './files';
import { Simulator, type Outcome } from './sim';
import type { Device, Topology } from './types';

export const portal = '10.2.0.10',
  site = 'atlas.example',
  mask = '255.255.255.0';
export const message = {
  to: 'east@atlas.example',
  subject: 'Opening day',
  body: 'Please confirm the East office is ready.',
};
export const login = { user: 'staff', password: 'atlas' };
export const ports = [80, 443, 21, 25, 143, 53];
export const routerRoute = (network: string, nextHop: string) => ({
  network,
  mask,
  nextHop,
});
const addr = (d: Device, index: number, value: string) =>
  setIface(d, d.ifaces[index].id, { ip: value, mask });
export function offices() {
  return new Builder()
    .zone('west', 'West · 10.1.0.0/24', 30, 60, 330, 410)
    .zone('east', 'East · 10.2.0.0/24', 500, 60, 330, 410)
    .add('pc', 'desk', 'West PC', 100, 150, (d) => ({
      ...ip('10.1.0.10', '', portal)(d),
      email: {
        ...emptyAccount(),
        address: 'west@atlas.example',
        server: portal,
        password: 'atlas',
      },
    }))
    .add('pc', 'print', 'West studio', 100, 345, ip('10.1.0.11'))
    .add('switch', 'ws', 'West switch', 230, 245)
    .add('switch', 'es', 'East switch', 630, 245)
    .add('pc', 'east', 'East PC', 755, 345, (d) => ({
      ...ip('10.2.0.11', '', portal)(d),
      email: {
        ...emptyAccount(),
        address: message.to,
        server: portal,
        password: 'atlas',
      },
    }))
    .add('server', 'hub', 'Atlas services', 755, 150, (d) => ({
      ...ip(portal)(d),
      services: {
        dns: { enabled: true, records: [{ name: site, ip: portal }] },
        https: { enabled: true },
        http: {
          enabled: true,
          pages: [{ path: '/', title: 'Atlas', body: 'Atlas opening day' }],
        },
        ftp: {
          enabled: true,
          users: [{ ...login }],
          allowUpload: false,
          files: [{ name: 'Plan.txt', text: 'Open at noon' }],
        },
        mail: {
          enabled: true,
          domain: site,
          smtp: true,
          imap: true,
          pop3: true,
          mailboxes: ['west', 'east'].map((user) => ({
            user,
            password: 'atlas',
            mail: [],
          })),
        },
      },
    }))
    .cable('print', 'ws')
    .cable('east', 'es').t;
}
const edit = (t: Topology) => Object.assign(new Builder(), { t });
export function addGateway(t: Topology) {
  return edit(t)
    .add('router', 'westR', 'West router', 425, 245, (d) =>
      addr(addr(d, 0, '10.1.0.1'), 1, '10.2.0.1'),
    )
    .cable('ws', 'westR')
    .cable('es', 'westR').t;
}
export function expandWan(t: Topology) {
  const b = edit(t);
  // The second LAN interface moves onto a new branch router.
  b.t = {
    ...t,
    links: t.links.filter(
      (l) =>
        ![l.a, l.b].some((e) => e.device === 'westR' && e.iface === 'gi01'),
    ),
  };
  return b
    .set('westR', (d) => ({
      ...addr(
        setIface(d, 'gi01', { ip: undefined, mask: undefined }),
        2,
        '172.16.0.1',
      ),
      x: 330,
      routes: [],
    }))
    .add('router', 'eastR', 'East router', 530, 245, (d) =>
      addr(addr(d, 0, '10.2.0.1'), 2, '172.16.0.2'),
    )
    .cable('eastR', 'es')
    .cable('westR', 'eastR').t;
}
export function addReserve(t: Topology) {
  return edit(t)
    .set('westR', (d) => addr(d, 3, '172.17.0.1'))
    .set('eastR', (d) => addr(d, 3, '172.18.0.1'))
    .add('router', 'relay', 'Relay', 430, 95, (d) => ({
      ...addr(addr(d, 2, '172.17.0.2'), 3, '172.18.0.2'),
      routes: [
        routerRoute('10.1.0.0', '172.17.0.1'),
        routerRoute('10.2.0.0', '172.18.0.1'),
      ],
    }))
    .cable('westR', 'relay')
    .cable('eastR', 'relay').t;
}
export function routeVia(t: Topology, id: string, hop: string) {
  const network = id === 'westR' ? '10.2.0.0' : '10.1.0.0';
  return updateDevice(t, id, (d) => ({
    ...d,
    routes: [
      ...(d.routes ?? []).filter((r) => r.network !== network),
      routerRoute(network, hop),
    ],
  }));
}
export function gateways(t: Topology, west: string, east: string) {
  return {
    ...t,
    devices: t.devices.map((d) =>
      ['desk', 'print'].includes(d.id)
        ? { ...d, gateway: west }
        : ['hub', 'east'].includes(d.id)
          ? { ...d, gateway: east }
          : d,
    ),
  };
}
export function direct(t: Topology, up: boolean) {
  return {
    ...t,
    links: t.links.map((l) =>
      [l.a.device, l.b.device].sort().join('/') === 'eastR/westR'
        ? { ...l, up }
        : l,
    ),
  };
}
export function block(t: Topology, blockedPorts: number[]) {
  return updateDevice(t, 'westR', (d) => ({ ...d, blockedPorts }));
}

export function prepare(n: number, t: Topology): Topology {
  t = { ...t, study: { runs: [] } };
  const b = edit(t);
  switch (n) {
    case 22:
      return addGateway(t);
    case 23:
      return expandWan(t);
    case 30:
      return direct(t, false);
    case 31:
      return b.set('desk', (d) => ({ ...d, dns: '10.2.0.99' })).t;
    case 32:
    case 33:
      return b.set('hub', (d) => ({
        ...d,
        services: {
          ...d.services,
          mail: { ...d.services!.mail!, [n === 32 ? 'smtp' : 'imap']: false },
        },
      })).t;
    case 34:
      return b.set('desk', (d) => ({ ...d, gateway: '10.1.0.99' })).t;
    case 35:
      return b
        .add('ap', 'radio', 'West Wi-Fi', 210, 420, (d) => ({
          ...d,
          ap: {
            enabled: true,
            ssid: 'Atlas',
            security: 'wpa2',
            password: 'atlas-lab',
          },
        }))
        .cable('radio', 'ws')
        .add('phone', 'mobile', 'Visitor phone', 340, 420, (d) => ({
          ...ip('10.1.0.22', '10.1.0.1')(d),
          wifi: { ssid: 'Atlas', password: 'old' },
        })).t;
    case 39:
      return block(t, [80, 443]);
    case 40:
      return block(
        b.set('hub', (d) => ({
          ...d,
          services: { ...d.services, https: { enabled: false } },
        })).t,
        [],
      );
    default:
      return t;
  }
}

export const trials: Record<
  number,
  { runs: string[]; prompt: string; choices: string[]; correct: string }
> = {
  26: {
    runs: ['TCP 16', 'Inspect frame'],
    prompt: 'Which pair changes when the router rebuilds a frame?',
    choices: ['IP addresses', 'MAC addresses', 'TCP ports'],
    correct: 'MAC addresses',
  },
  27: {
    runs: ['TCP 8', 'TCP 4'],
    prompt: 'How many original segments carry 16 bytes at four bytes each?',
    choices: ['Two', 'Sixteen', 'Four'],
    correct: 'Four',
  },
  28: {
    runs: ['TCP loss'],
    prompt:
      'Which byte offset does the receiver keep requesting after part 2 goes missing?',
    choices: ['4', '8', '12'],
    correct: '4',
  },
  29: {
    runs: ['TCP loss', 'UDP loss'],
    prompt: 'Which trace left a gap in the message?',
    choices: ['Both', 'UDP', 'TCP'],
    correct: 'UDP',
  },
  36: {
    runs: ['HTTP', 'HTTPS'],
    prompt: 'Which trace conceals the page body in transit?',
    choices: ['HTTP', 'Neither', 'HTTPS'],
    correct: 'HTTPS',
  },
  37: {
    runs: ['HTTPS', 'FTP'],
    prompt:
      'Policy permits web access but forbids file downloads. Which successful request violates it?',
    choices: ['HTTPS', 'FTP', 'Neither'],
    correct: 'FTP',
  },
  39: {
    runs: ['HTTPS blocked', 'HTTPS', 'HTTP blocked', 'FTP blocked'],
    prompt: 'What caused the secure portal outage?',
    choices: ['Stopped DNS', 'Loose cable', 'Port 443 denied'],
    correct: 'Port 443 denied',
  },
};

export function trial(t: Topology, sim: Simulator, kind: string) {
  const outcome: Outcome =
    kind === 'FTP'
      ? sim.ftpGet('desk', portal, login.user, login.password, 'Plan.txt')
      : kind === 'HTTP' || kind === 'HTTPS'
        ? sim.browse('desk', kind.toLowerCase() + '://' + site)
        : sim.experiment(
            'desk',
            portal,
            kind.startsWith('UDP') ? 'UDP' : 'TCP',
            kind.endsWith('16') ? 16 : kind.endsWith('8') ? 8 : 4,
            kind.endsWith('loss'),
          );
  const denied = outcome.events.some(
    (e) => e.protocol === 'Firewall' && e.kind === 'packet-dropped',
  );
  const recorded = outcome.ok
    ? kind
    : denied
      ? kind + ' blocked'
      : kind === 'UDP loss' && outcome.message.startsWith('UDP left')
        ? kind
        : '';
  const runs = new Set(t.study?.runs ?? []);
  if (recorded) runs.add(recorded);
  return {
    outcome,
    topology: { ...t, study: { ...t.study, runs: [...runs] } },
  };
}

export function starter(n: number): Topology {
  return n === 21 ? offices() : prepare(n, solution(n - 1));
}
// Gallery previews and direct starts share immutable reference fixtures.
// Always clone before handing a topology to the editor or another stage.
const references = new Map<number, Topology>();
export function solution(n: number): Topology {
  let reference = references.get(n);
  if (!reference) {
    reference = buildSolution(n);
    references.set(n, reference);
  }
  return structuredClone(reference);
}
function buildSolution(n: number): Topology {
  const t = starter(n);
  const b = edit(t);
  switch (n) {
    case 21:
      return b.cable('desk', 'ws').cable('hub', 'es').t;
    case 22:
      return gateways(t, '10.1.0.1', '10.2.0.1');
    case 23:
      return routeVia(
        routeVia(t, 'westR', '172.16.0.2'),
        'eastR',
        '172.16.0.1',
      );
    case 24:
      return sendMail(t, new Simulator(t), 'desk', message).topology;
    case 25:
      return ftpDownload(t, new Simulator(t), 'desk', portal, login, 'Plan.txt')
        .topology;
    case 30:
      return routeVia(
        routeVia(addReserve(t), 'westR', '172.17.0.2'),
        'eastR',
        '172.18.0.2',
      );
    case 31:
      return b.set('desk', (d) => ({ ...d, dns: portal })).t;
    case 32:
    case 33:
      return b.set('hub', (d) => ({
        ...d,
        services: {
          ...d.services,
          mail: { ...d.services!.mail!, [n === 32 ? 'smtp' : 'imap']: true },
        },
      })).t;
    case 34:
      return gateways(t, '10.1.0.1', '10.2.0.1');
    case 35:
      return b.set('mobile', (d) => ({
        ...d,
        wifi: { ssid: 'Atlas', password: 'atlas-lab' },
      })).t;
    case 38:
      return block(t, [80, 21]);
    case 40:
      return block(
        b
          .add(
            'pc',
            'sales',
            'Sales',
            140,
            70,
            ip('10.1.0.30', '10.1.0.1', portal),
          )
          .cable('sales', 'ws')
          .set('hub', (d) => ({
            ...d,
            services: { ...d.services, https: { enabled: true } },
          })).t,
        [21, 80],
      );
    default: {
      const spec = trials[n];
      let solved = t;
      for (const run of spec.runs) {
        if (run === 'Inspect frame') {
          solved = { ...solved, study: { runs: [...solved.study!.runs, run] } };
          continue;
        }
        if (n === 39 && run === 'HTTPS') solved = block(solved, [21, 80]);
        solved = trial(
          solved,
          new Simulator(solved),
          run.split(' ')[1] === 'blocked' ? run.split(' ')[0] : run,
        ).topology;
      }
      return {
        ...solved,
        study: { runs: solved.study!.runs, answer: spec.correct },
      };
    }
  }
}
