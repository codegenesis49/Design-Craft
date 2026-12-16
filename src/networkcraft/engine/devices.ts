import type { Device, DeviceKind, Iface, Link, Topology } from './types';

import type { HardwareAsset } from '../../shared/assets/hardware';

export type Preset =
  | 'pc'
  | 'laptop'
  | 'phone'
  | 'printer'
  | 'server'
  | 'web-server'
  | 'dns-server'
  | 'file-server'
  | 'email-server'
  | 'ftp-server'
  | 'switch'
  | 'hub'
  | 'router'
  | 'ap';

export type Group =
  | 'End Devices'
  | 'Network Devices'
  | 'Servers'
  | 'Connections'
  | 'Wireless'
  | 'Security'
  | 'WAN Infrastructure';

export type PresetInfo = {
  kind: DeviceKind;
  label: string;
  group: Group;
  prefix: string;
  asset: HardwareAsset;
  /** Contextual explanation shown in the inspector and library tooltips. */
  fullName: string;
  purpose: string;
  use: string;
  configure: string;
  concepts: string;
};

export const presets: Record<Preset, PresetInfo> = {
  pc: {
    kind: 'pc',
    label: 'Desktop',
    group: 'End Devices',
    prefix: 'Desktop',
    asset: 'desktop',
    fullName: 'Desktop computer',
    purpose:
      'An end device that people use to run programs and access network services.',
    use: 'Office and classroom computers connected by Ethernet cable.',
    configure: 'IP address, default gateway and DNS server.',
    concepts: 'Client, IP address, MAC address, wired connection.',
  },
  laptop: {
    kind: 'laptop',
    label: 'Laptop',
    group: 'End Devices',
    prefix: 'Laptop',
    asset: 'laptop',
    fullName: 'Laptop computer',
    purpose: 'A portable end device that usually connects wirelessly.',
    use: 'Staff and students moving around a building on Wi-Fi.',
    configure:
      'Wi-Fi network (SSID) and password, IP address, gateway and DNS.',
    concepts: 'Wireless LAN, SSID, access point.',
  },
  phone: {
    kind: 'phone',
    label: 'Smartphone',
    group: 'End Devices',
    prefix: 'Phone',
    asset: 'phone',
    fullName: 'Smartphone',
    purpose: 'A mobile end device that connects to a wireless access point.',
    use: 'Checking a school website or email on Wi-Fi.',
    configure: 'Wi-Fi network and password, IP address, gateway and DNS.',
    concepts: 'Wireless communication, mobile devices.',
  },
  printer: {
    kind: 'printer',
    label: 'Printer',
    group: 'End Devices',
    prefix: 'Printer',
    asset: 'printer',
    fullName: 'Network printer',
    purpose: 'A shared device that many computers can reach over the network.',
    use: 'One printer shared by a whole office.',
    configure: 'IP address and subnet mask.',
    concepts: 'Shared resources.',
  },
  server: {
    kind: 'server',
    label: 'Server',
    group: 'Servers',
    prefix: 'Server',
    asset: 'server',
    fullName: 'Generic server',
    purpose: 'A computer that provides services to other devices (clients).',
    use: 'Hosting websites, DNS, shared files or email for an organisation.',
    configure: 'IP address, gateway, and which services are switched on.',
    concepts: 'Client-server, services, centralised resources.',
  },
  'web-server': {
    kind: 'server',
    label: 'Web server',
    group: 'Servers',
    prefix: 'Web',
    asset: 'web-server',
    fullName: 'Web server',
    purpose: 'Stores web pages and sends them to browsers using HTTP or HTTPS.',
    use: 'A school intranet or public website.',
    configure: 'IP address, HTTP/HTTPS service and pages.',
    concepts: 'HTTP – Hypertext Transfer Protocol, client-server.',
  },
  'dns-server': {
    kind: 'server',
    label: 'DNS server',
    group: 'Servers',
    prefix: 'DNS',
    asset: 'dns-server',
    fullName: 'Domain Name System server',
    purpose: 'Turns domain names such as www.school.example into IP addresses.',
    use: 'Every device asks it for addresses before visiting a website by name.',
    configure: 'IP address, DNS service and records (name → IP).',
    concepts: 'DNS – Domain Name System, name resolution.',
  },
  'file-server': {
    kind: 'server',
    label: 'File server',
    group: 'Servers',
    prefix: 'Files',
    asset: 'file-server',
    fullName: 'File server',
    purpose:
      'Stores shared folders centrally so many users can open and back up the same files.',
    use: 'Shared coursework or staff documents.',
    configure: 'IP address, file sharing and shared folders.',
    concepts: 'Client-server, centralised storage, backup.',
  },
  'email-server': {
    kind: 'server',
    label: 'Email server',
    group: 'Servers',
    prefix: 'Mail',
    asset: 'email-server',
    fullName: 'Email (mail) server',
    purpose:
      'Accepts outgoing email with SMTP, stores it in mailboxes and lets users read it with IMAP or POP3.',
    use: 'A company email system such as @office.example addresses.',
    configure: 'IP address, email domain, SMTP/IMAP/POP3 and mailboxes.',
    concepts:
      'SMTP – Simple Mail Transfer Protocol, IMAP – Internet Message Access Protocol, POP3 – Post Office Protocol 3.',
  },
  'ftp-server': {
    kind: 'server',
    label: 'FTP server',
    group: 'Servers',
    prefix: 'FTP',
    asset: 'server',
    fullName: 'FTP server',
    purpose:
      'Stores files that users download or upload with FTP after logging in.',
    use: 'Publishing files for many users, such as resources or backups.',
    configure: 'IP address, FTP service, user accounts and upload permission.',
    concepts:
      'FTP – File Transfer Protocol. Conventional FTP does not encrypt, so passwords travel as plain text.',
  },
  switch: {
    kind: 'switch',
    label: 'Switch',
    group: 'Network Devices',
    prefix: 'Switch',
    asset: 'switch',
    fullName: 'Network switch',
    purpose:
      'Connects devices in one LAN and sends each frame only to the port where its destination is.',
    use: 'The centre of a star network in an office or classroom.',
    configure: 'Nothing is required. Ports can be switched off.',
    concepts: 'LAN, MAC addresses, MAC address table, star topology.',
  },
  hub: {
    kind: 'hub',
    label: 'Hub',
    group: 'Network Devices',
    prefix: 'Hub',
    asset: 'hub',
    fullName: 'Network hub',
    purpose:
      'Connects devices in one LAN but repeats every frame to every port.',
    use: 'Older networks. Shows why switches are more efficient and secure.',
    configure: 'Nothing to configure.',
    concepts: 'Broadcasting, collisions, switch vs hub.',
  },
  router: {
    kind: 'router',
    label: 'Router',
    group: 'Network Devices',
    prefix: 'Router',
    asset: 'router',
    fullName: 'Router',
    purpose:
      'Connects different networks and forwards packets between them using IP addresses.',
    use: 'Joining a LAN to another site or to the internet over a WAN.',
    configure: 'An IP address on each interface and routes to other networks.',
    concepts: 'Default gateway, routing table, WAN, IP addressing.',
  },
  ap: {
    kind: 'ap',
    label: 'Access point',
    group: 'Wireless',
    prefix: 'AP',
    asset: 'ap',
    fullName: 'Wireless access point (WAP)',
    purpose: 'Lets wireless devices join a wired LAN using radio waves.',
    use: 'Wi-Fi coverage for laptops and phones in a building.',
    configure: 'Network name (SSID), security type and password.',
    concepts: 'Wi-Fi, SSID, WPA2/WPA3, wireless LAN.',
  },
};

/** Connection tools in the library (they create links, not devices). */
export const cableTools = [
  {
    id: 'ethernet',
    label: 'Ethernet cable',
    group: 'Connections' as Group,
    asset: 'ethernet' as HardwareAsset,
    help: 'Click two devices to join them with a copper Ethernet cable. Use it inside a LAN: device to switch, switch to router.',
  },
  {
    id: 'wan',
    label: 'WAN link',
    group: 'WAN Infrastructure' as Group,
    asset: 'wan' as HardwareAsset,
    help: 'Click two routers to join their WAN (serial) ports. A WAN connects networks in different places.',
  },
];

function hash(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Locally administered MAC derived from the device id, so saves stay stable. */
export function macFor(deviceId: string, port: number) {
  const h = hash(deviceId);
  const bytes = [
    0x02,
    (h >>> 24) & 255,
    (h >>> 16) & 255,
    (h >>> 8) & 255,
    h & 255,
    port & 255,
  ];
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join(':');
}

function ports(
  id: string,
  names: string[],
  extra: (name: string, i: number) => Partial<Iface> = () => ({}),
): Iface[] {
  return names.map((name, i) => ({
    id: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
    name,
    mac: macFor(id, i + 1),
    enabled: true,
    ...extra(name, i),
  }));
}

/** Synthetic starter files for a computer's own file system. */
function personalFiles(name: string) {
  return {
    files: [
      {
        name: 'Report.txt',
        folder: 'Documents' as const,
        text: `Monthly report written on ${name}. Sales were steady and the new office opens next month. (Fictional.)`,
      },
      {
        name: 'ProjectNotes.txt',
        folder: 'Documents' as const,
        text: `Project notes on ${name}: order cables, label the switch ports, test every desk.`,
      },
      {
        name: 'EmployeeGuide.txt',
        folder: 'Desktop' as const,
        text: 'Welcome to the company. Save your work in Documents and lock your screen when you leave your desk.',
      },
    ],
    sharing: { enabled: false, folders: [] },
  };
}

export function newId(kind: string) {
  return `${kind}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDevice(
  preset: Preset,
  name: string,
  x = 0,
  y = 0,
  id = newId(presets[preset].kind),
): Device {
  const kind = presets[preset].kind;
  const base = { id, kind, name, x, y, powered: true };
  switch (kind) {
    case 'printer':
      return {
        ...base,
        ifaces: ports(id, ['Ethernet0']),
        gateway: '',
        dns: '',
      };
    case 'phone':
      return {
        ...base,
        ifaces: ports(id, ['Wi-Fi'], () => ({ wireless: true })),
        gateway: '',
        dns: '',
        wifi: { ssid: '', password: '' },
      };
    case 'hub':
      return {
        ...base,
        ifaces: ports(id, [
          'Port1',
          'Port2',
          'Port3',
          'Port4',
          'Port5',
          'Port6',
        ]),
      };
    case 'pc':
      return {
        ...base,
        ifaces: ports(id, ['Ethernet0']),
        gateway: '',
        dns: '',
        ...personalFiles(name),
      };
    case 'laptop':
      return {
        ...base,
        ifaces: ports(id, ['Wi-Fi', 'Ethernet0'], (_, i) =>
          i === 0 ? { wireless: true } : {},
        ),
        gateway: '',
        dns: '',
        wifi: { ssid: '', password: '' },
        ...personalFiles(name),
      };
    case 'server':
      return {
        ...base,
        ifaces: ports(id, ['Ethernet0']),
        gateway: '',
        dns: '',
        services: {
          http: {
            enabled: preset === 'web-server',
            pages: [
              {
                path: '/index.html',
                title: 'Welcome',
                body: `This page is served by ${name}.`,
              },
            ],
          },
          https: { enabled: false },
          dns: { enabled: preset === 'dns-server', records: [] },
          mail: {
            enabled: preset === 'email-server',
            domain: 'office.example',
            smtp: true,
            imap: true,
            pop3: true,
            mailboxes: [],
          },
          ftp: {
            enabled: preset === 'ftp-server',
            users: [],
            allowUpload: false,
            files:
              preset === 'ftp-server'
                ? [
                    {
                      name: 'PriceList.txt',
                      text: 'Fictional price list: cables £3, switches £40, access points £60.',
                    },
                  ]
                : [],
          },
        },
        files: [],
        sharing: {
          enabled: preset === 'file-server',
          folders:
            preset === 'file-server'
              ? [
                  {
                    name: 'Shared',
                    files: [
                      {
                        name: 'timetable.txt',
                        text: 'Monday: Computing in room 12.',
                      },
                    ],
                  },
                ]
              : [],
        },
      };
    case 'switch':
      return {
        ...base,
        ifaces: ports(
          id,
          Array.from({ length: 16 }, (_, i) => `Fa0/${i + 1}`),
        ),
      };
    case 'router':
      return {
        ...base,
        ifaces: ports(id, ['Gi0/0', 'Gi0/1', 'Se0/0/0', 'Se0/0/1'], (n) =>
          n.startsWith('Se') ? { wan: true } : {},
        ),
        routes: [],
      };
    case 'ap':
      return {
        ...base,
        ifaces: ports(id, ['Radio0', 'Gi0', 'Fa0/1', 'Fa0/2'], (_, i) =>
          i === 0 ? { wireless: true } : {},
        ),
        ap: { ssid: '', security: 'wpa2', password: '', enabled: true },
        mgmt: { ip: '', mask: '', gateway: '', mac: macFor(id, 0) },
      };
  }
}

export const emptyTopology = (): Topology => ({
  version: 1,
  devices: [],
  links: [],
  zones: [],
});

export function usedPorts(topo: Topology, deviceId: string) {
  return new Set(
    topo.links
      .flatMap((l) => [l.a, l.b])
      .filter((e) => e.device === deviceId)
      .map((e) => e.iface),
  );
}

/** First wired port that is free on each device, or null with a reason. */
export function freePort(
  topo: Topology,
  device: Device,
  wan = false,
): Iface | null {
  const used = usedPorts(topo, device.id);
  const wired = device.ifaces.filter((i) => !i.wireless && !used.has(i.id));
  if (device.kind === 'router')
    return wired.find((i) => !!i.wan === wan) ?? wired[0] ?? null;
  return wired[0] ?? null;
}

export function connect(
  topo: Topology,
  aId: string,
  bId: string,
  aPort?: string,
  bPort?: string,
): Topology | string {
  if (aId === bId) return 'A device cannot be cabled to itself.';
  const a = topo.devices.find((d) => d.id === aId);
  const b = topo.devices.find((d) => d.id === bId);
  if (!a || !b) return 'Device not found.';
  const wan = a.kind === 'router' && b.kind === 'router';
  const pa = aPort
    ? a.ifaces.find((i) => i.id === aPort)
    : freePort(topo, a, wan);
  const pb = bPort
    ? b.ifaces.find((i) => i.id === bPort)
    : freePort(topo, b, wan);
  if (!pa) return `${a.name} has no free wired ports.`;
  if (!pb) return `${b.name} has no free wired ports.`;
  const link: Link = {
    id: `link-${a.id}-${pa.id}-${b.id}-${pb.id}`,
    a: { device: a.id, iface: pa.id },
    b: { device: b.id, iface: pb.id },
    up: true,
  };
  return { ...topo, links: [...topo.links, link] };
}

export function updateDevice(
  topo: Topology,
  id: string,
  change: (d: Device) => Device,
): Topology {
  return {
    ...topo,
    devices: topo.devices.map((d) => (d.id === id ? change(d) : d)),
  };
}

export function removeDevice(topo: Topology, id: string): Topology {
  return {
    ...topo,
    devices: topo.devices.filter((d) => d.id !== id),
    links: topo.links.filter((l) => l.a.device !== id && l.b.device !== id),
  };
}

export function setIface(
  d: Device,
  ifaceId: string,
  change: Partial<Iface>,
): Device {
  return {
    ...d,
    ifaces: d.ifaces.map((i) => (i.id === ifaceId ? { ...i, ...change } : i)),
  };
}

/** Basic shape check for loaded files so a bad save cannot crash the lab. */
export function isTopology(value: unknown): value is Topology {
  const t = value as Topology;
  return (
    !!t &&
    t.version === 1 &&
    Array.isArray(t.devices) &&
    Array.isArray(t.links) &&
    Array.isArray(t.zones) &&
    t.devices.every(
      (d) => typeof d.id === 'string' && Array.isArray(d.ifaces),
    ) &&
    t.links.every((l) => !!l.a && !!l.b)
  );
}
