import type { Device, DeviceKind, Iface, Link, Topology } from './types';

export type Preset =
  | 'pc'
  | 'laptop'
  | 'server'
  | 'web-server'
  | 'dns-server'
  | 'switch'
  | 'router'
  | 'ap';

export const presets: Record<
  Preset,
  { kind: DeviceKind; label: string; group: string; prefix: string }
> = {
  pc: { kind: 'pc', label: 'Desktop PC', group: 'End devices', prefix: 'PC' },
  laptop: {
    kind: 'laptop',
    label: 'Laptop',
    group: 'End devices',
    prefix: 'Laptop',
  },
  server: {
    kind: 'server',
    label: 'Generic server',
    group: 'Servers',
    prefix: 'Server',
  },
  'web-server': {
    kind: 'server',
    label: 'Web server',
    group: 'Servers',
    prefix: 'Web',
  },
  'dns-server': {
    kind: 'server',
    label: 'DNS server',
    group: 'Servers',
    prefix: 'DNS',
  },
  switch: {
    kind: 'switch',
    label: 'Switch',
    group: 'Network devices',
    prefix: 'Switch',
  },
  router: {
    kind: 'router',
    label: 'Router',
    group: 'Network devices',
    prefix: 'Router',
  },
  ap: {
    kind: 'ap',
    label: 'Wireless access point',
    group: 'Wireless devices',
    prefix: 'AP',
  },
};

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
    case 'pc':
      return {
        ...base,
        ifaces: ports(id, ['Ethernet0']),
        gateway: '',
        dns: '',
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
        },
      };
    case 'switch':
      return {
        ...base,
        ifaces: ports(
          id,
          Array.from({ length: 8 }, (_, i) => `Fa0/${i + 1}`),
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
