// Network Analysis: classifies a network from its real topology,
// configuration and (optionally) the requests that actually succeeded.
// Architecture (client-server / peer-to-peer) and physical topology
// (star / mesh) are analysed separately, and anything the evidence does not
// support is reported as "not enough information" instead of guessed.

import { Simulator, type Exchange } from './sim';
import type { Device, Topology } from './types';
import { cidr, hostAddressProblem, isIp, isMask } from './ip';

export type Status = 'yes' | 'no' | 'unknown' | 'warn';
export type Finding = { label: string; status: Status; why: string };

export type Lan = {
  id: string;
  name: string;
  hosts: string[];
  infrastructure: string[];
  routers: string[];
  subnets: string[];
};

export type Analysis = {
  counts: {
    devices: number;
    connected: number;
    hosts: number;
    servers: number;
    wired: number;
    wireless: number;
  };
  medium: Finding;
  scope: Finding[];
  topology: Finding[];
  architecture: Finding[];
  services: { device: string; services: string[] }[];
  protocols: string[];
  issues: Finding[];
  routing: Finding[];
  lans: Lan[];
};

const L2 = new Set(['switch', 'hub', 'ap']);
const HOST = new Set(['pc', 'laptop', 'phone', 'printer', 'server']);
const isHost = (d: Device) => HOST.has(d.kind);
const isClientKind = (d: Device) =>
  d.kind === 'pc' || d.kind === 'laptop' || d.kind === 'phone';

function list(names: string[]) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function servicesOf(d: Device): string[] {
  const s = d.services;
  const out: string[] = [];
  if (s?.http?.enabled) out.push('HTTP – Hypertext Transfer Protocol (web)');
  if (s?.https?.enabled && s.http?.enabled)
    out.push('HTTPS – HTTP Secure (web)');
  if (s?.dns?.enabled) out.push('DNS – Domain Name System');
  if (s?.mail?.enabled) {
    if (s.mail.smtp) out.push('SMTP – Simple Mail Transfer Protocol (email)');
    if (s.mail.imap)
      out.push('IMAP – Internet Message Access Protocol (email)');
    if (s.mail.pop3) out.push('POP3 – Post Office Protocol 3 (email)');
  }
  if (s?.ftp?.enabled) out.push('FTP – File Transfer Protocol');
  if (d.sharing?.enabled) out.push('File sharing');
  return out;
}

/** Union-find over device ports, cutting at routers (each router port is its own network). */
function segments(topo: Topology, links: ReturnType<Simulator['activeLinks']>) {
  const parent = new Map<string, string>();
  const node = (device: string, iface: string) => {
    const d = topo.devices.find((x) => x.id === device);
    return d?.kind === 'router' ? `${device}#${iface}` : device;
  };
  const find = (x: string): string => {
    if (!parent.has(x)) parent.set(x, x);
    const p = parent.get(x)!;
    if (p === x) return x;
    const r = find(p);
    parent.set(x, r);
    return r;
  };
  for (const d of topo.devices) if (d.kind !== 'router') find(d.id);
  for (const l of links) {
    const a = node(l.a.device, l.a.iface);
    const b = node(l.b.device, l.b.iface);
    parent.set(find(a), find(b));
  }
  const groups = new Map<string, string[]>();
  for (const key of parent.keys()) {
    const r = find(key);
    groups.set(r, [...(groups.get(r) ?? []), key]);
  }
  return [...groups.values()];
}

export function analyse(
  topo: Topology,
  exchanges: Exchange[] = [],
  observedProtocols: string[] = [],
): Analysis {
  const sim = new Simulator(structuredClone(topo));
  const links = sim.activeLinks();
  const byId = new Map(topo.devices.map((d) => [d.id, d]));
  const name = (id: string) => byId.get(id)?.name ?? id;
  const degree = new Map<string, number>();
  const neighbours = new Map<string, Set<string>>();
  for (const l of links) {
    for (const [x, y] of [
      [l.a.device, l.b.device],
      [l.b.device, l.a.device],
    ]) {
      degree.set(x, (degree.get(x) ?? 0) + 1);
      neighbours.set(x, (neighbours.get(x) ?? new Set()).add(y));
    }
  }
  const wired = links.filter((l) => !l.wireless).length;
  const wireless = links.filter((l) => l.wireless).length;
  const hosts = topo.devices.filter(isHost);
  const servers = topo.devices.filter((d) => d.kind === 'server');
  const connected = topo.devices.filter((d) => (degree.get(d.id) ?? 0) > 0);

  // ---------------- Scope: LANs and WANs
  const segs = segments(topo, links);
  const lans: Lan[] = [];
  const wanLinks: string[][] = [];
  for (const seg of segs) {
    const devs = [...new Set(seg.map((n) => n.split('#')[0]))];
    const segHosts = devs.filter((id) => isHost(byId.get(id)!));
    const routers = devs.filter((id) => byId.get(id)?.kind === 'router');
    if (!segHosts.length) {
      if (
        routers.length >= 2 &&
        devs.every((id) => byId.get(id)?.kind === 'router')
      )
        wanLinks.push(routers);
      continue;
    }
    const subnets = new Set<string>();
    for (const id of segHosts) {
      const d = byId.get(id)!;
      for (const i of d.ifaces)
        if (i.ip && i.mask && isIp(i.ip) && isMask(i.mask))
          subnets.add(cidr(i.ip, i.mask));
    }
    lans.push({
      id: seg[0],
      name: '',
      hosts: segHosts,
      infrastructure: devs.filter((id) => L2.has(byId.get(id)!.kind)),
      routers,
      subnets: [...subnets],
    });
  }
  // Name each LAN from a network label that covers most of its devices, else by number.
  lans.forEach((lan, i) => {
    const zone = topo.zones.find(
      (z) =>
        z.kind === 'lan' &&
        lan.hosts.filter((id) => {
          const d = byId.get(id)!;
          return (
            d.x >= z.x && d.x <= z.x + z.w && d.y >= z.y && d.y <= z.y + z.h
          );
        }).length >
          lan.hosts.length / 2,
    );
    lan.name = zone?.label ?? `LAN ${i + 1}`;
  });

  const scope: Finding[] = [];
  const routedLans = lans.filter((l) => l.routers.length);
  if (!lans.length)
    scope.push({
      label: 'Not a network yet',
      status: 'unknown',
      why: 'Connect at least two devices to form a network.',
    });
  else if (wanLinks.length && routedLans.length >= 2)
    scope.push({
      label: 'WAN connecting LANs',
      status: 'yes',
      why: `This network connects ${lans.length} separate LANs (${list(lans.map((l) => l.name))}) through ${wanLinks.length} WAN link${wanLinks.length > 1 ? 's' : ''} between routers (${list([...new Set(wanLinks.flat())].map(name))}).`,
    });
  else if (lans.length >= 2 && routedLans.length >= 2)
    scope.push({
      label: 'Several LANs joined by a router',
      status: 'yes',
      why: `${list(lans.map((l) => l.name))} are separate LANs joined by a router, without a WAN link between sites.`,
    });
  else if (lans.length === 1)
    scope.push({
      label: 'LAN',
      status: 'yes',
      why: `All ${lans[0].hosts.length} connected end devices are in one local area network${lans[0].subnets.length === 1 ? ` (${lans[0].subnets[0]})` : ''}.`,
    });
  else
    scope.push({
      label: 'Separate LANs (not connected)',
      status: 'warn',
      why: `There are ${lans.length} LANs but no router joins them, so they cannot communicate.`,
    });

  // ---------------- Medium
  const medium: Finding = !links.length
    ? {
        label: 'No connections',
        status: 'unknown',
        why: 'Add cables or wireless connections.',
      }
    : wired && wireless
      ? {
          label: 'Mixed (wired and wireless)',
          status: 'yes',
          why: `${wired} cable${wired > 1 ? 's' : ''} and ${wireless} wireless connection${wireless > 1 ? 's' : ''}.`,
        }
      : wireless
        ? {
            label: 'Wireless',
            status: 'yes',
            why: `All ${wireless} connections use Wi-Fi.`,
          }
        : {
            label: 'Wired',
            status: 'yes',
            why: `All ${wired} connections are Ethernet or WAN cables.`,
          };

  // ---------------- Physical topology (per LAN, then between routers)
  const topology: Finding[] = [];
  for (const lan of lans) {
    if (lan.hosts.length < 2 && !lan.routers.length) continue;
    const centres = lan.infrastructure;
    const members = [...lan.hosts, ...lan.routers];
    if (centres.length === 1) {
      const c = byId.get(centres[0])!;
      const direct = members.filter(
        (id) => neighbours.get(id)?.has(c.id) && (degree.get(id) ?? 0) === 1,
      );
      if (direct.length === members.length)
        topology.push({
          label: `Star (${lan.name})`,
          status: 'yes',
          why: `${lan.name} uses a star topology because ${list(lan.hosts.map(name))} each connect ${c.kind === 'ap' ? 'wirelessly ' : ''}to the central ${c.kind === 'hub' ? 'hub' : c.kind === 'ap' ? 'access point' : 'switch'} ${c.name}.`,
        });
      else
        topology.push({
          label: `Unclear (${lan.name})`,
          status: 'unknown',
          why: `Some devices in ${lan.name} are not connected only through ${c.name}, so this is not a simple star.`,
        });
    } else if (centres.length > 1) {
      const l2Links = links.filter(
        (l) => centres.includes(l.a.device) && centres.includes(l.b.device),
      ).length;
      if (l2Links === centres.length - 1)
        topology.push({
          label: `Extended star (${lan.name})`,
          status: 'yes',
          why: `${lan.name} is an extended star (tree): end devices connect to ${list(centres.map(name))}, which are linked to each other in a chain without loops.`,
        });
      else
        topology.push({
          label: `Switched loop (${lan.name})`,
          status: 'warn',
          why: `The switches in ${lan.name} form a loop. Real networks need STP for this; NetworkCraft forwards each frame through a switch once.`,
        });
    } else if (
      lan.hosts.length === 2 &&
      links.some(
        (l) => lan.hosts.includes(l.a.device) && lan.hosts.includes(l.b.device),
      )
    )
      topology.push({
        label: `Point-to-point (${lan.name})`,
        status: 'yes',
        why: `${list(lan.hosts.map(name))} are joined by a single direct cable.`,
      });
    else if (lan.hosts.length >= 3) {
      const pairs = (lan.hosts.length * (lan.hosts.length - 1)) / 2;
      const direct = links.filter(
        (l) => lan.hosts.includes(l.a.device) && lan.hosts.includes(l.b.device),
      ).length;
      topology.push(
        direct >= pairs
          ? {
              label: `Full mesh (${lan.name})`,
              status: 'yes',
              why: `Every device in ${lan.name} has a direct cable to every other device.`,
            }
          : {
              label: `Unclear (${lan.name})`,
              status: 'unknown',
              why: `${lan.name} has no central switch and is not fully meshed.`,
            },
      );
    }
  }
  const routers = topo.devices.filter((d) => d.kind === 'router');
  if (routers.length >= 3) {
    const rLinks = new Set(
      links
        .filter(
          (l) =>
            byId.get(l.a.device)?.kind === 'router' &&
            byId.get(l.b.device)?.kind === 'router',
        )
        .map((l) => [l.a.device, l.b.device].sort().join('|')),
    );
    const connectedRouters = routers.filter((r) =>
      [...rLinks].some((k) => k.includes(r.id)),
    );
    const n = connectedRouters.length;
    if (n >= 3 && rLinks.size >= (n * (n - 1)) / 2)
      topology.push({
        label: 'Full mesh (between routers)',
        status: 'yes',
        why: `Every router (${list(connectedRouters.map((r) => r.name))}) has a direct link to every other router, so there are alternative paths.`,
      });
    else if (n >= 3 && rLinks.size >= n)
      topology.push({
        label: 'Partial mesh (between routers)',
        status: 'yes',
        why: `The routers have more links than a simple chain (${rLinks.size} links for ${n} routers), giving some alternative paths, but not every pair is directly linked.`,
      });
    else if (n >= 3)
      topology.push({
        label: 'Chain of routers',
        status: 'yes',
        why: `The ${n} routers are linked in a line, so there is only one path between sites.`,
      });
  }
  if (!topology.length)
    topology.push({
      label: 'Not enough information',
      status: 'unknown',
      why: 'Connect more devices to identify a topology.',
    });

  // ---------------- Architecture (from configuration, then observed requests)
  const architecture: Finding[] = [];
  const offering = servers.filter((s) => servicesOf(s).length);
  const peers = hosts.filter(
    (d) => isClientKind(d) && d.sharing?.enabled && d.sharing.folders.length,
  );
  const dnsUsers = hosts.filter(
    (h) =>
      h.dns &&
      offering.some(
        (s) => s.services?.dns?.enabled && s.ifaces.some((i) => i.ip === h.dns),
      ),
  );
  const live = exchanges.filter(
    (e) => byId.has(e.client) && byId.has(e.server),
  );
  const central = live.filter((e) => byId.get(e.server)!.kind === 'server');
  const p2p = live.filter(
    (e) =>
      e.service === 'File sharing' &&
      isClientKind(byId.get(e.server)!) &&
      isClientKind(byId.get(e.client)!),
  );

  // Configuration analysis
  if (offering.length && dnsUsers.length)
    architecture.push({
      label: 'Client-server (configuration)',
      status: 'yes',
      why: `${list(offering.map((s) => s.name))} provide${offering.length === 1 ? 's' : ''} central services, and ${list(dnsUsers.map((h) => h.name))} ${dnsUsers.length === 1 ? 'is' : 'are'} configured to use the DNS server.`,
    });
  else if (offering.length)
    architecture.push({
      label: 'Possibly client-server',
      status: 'unknown',
      why: `${list(offering.map((s) => s.name))} offer${offering.length === 1 ? 's' : ''} services, but nothing in the configuration shows clients using them yet. Request a service from a client to confirm.`,
    });
  if (peers.length >= 2)
    architecture.push({
      label: 'Peer-to-peer (configuration)',
      status: 'yes',
      why: `${list(peers.map((p) => p.name))} each share folders directly, so they can act as both providers and requesters of resources.`,
    });
  else if (peers.length === 1)
    architecture.push({
      label: 'Possibly peer-to-peer',
      status: 'unknown',
      why: `${peers[0].name} shares a folder with other computers. Peer-to-peer needs peers that both provide and request resources.`,
    });

  // Observed behaviour analysis
  if (central.length) {
    const byServer = new Map<string, Set<string>>();
    for (const e of central)
      byServer.set(
        e.server,
        (byServer.get(e.server) ?? new Set()).add(e.client),
      );
    const parts = [...byServer].map(
      ([s, clients]) =>
        `${list([...clients].map(name))} requested resources from the central ${name(s)}`,
    );
    architecture.push({
      label: 'Client-server (observed)',
      status: 'yes',
      why: `This is a client-server network because ${parts.join('; ')}.`,
    });
  }
  if (p2p.length) {
    const providers = new Set(p2p.map((e) => e.server));
    const requesters = new Set(p2p.map((e) => e.client));
    const both = [...providers].filter((p) => requesters.has(p));
    architecture.push({
      label: 'Peer-to-peer (observed)',
      status: 'yes',
      why: `${p2p
        .map(
          (e) =>
            `${name(e.client)} fetched files directly from ${name(e.server)}`,
        )
        .filter((v, i, a) => a.indexOf(v) === i)
        .join(
          '; ',
        )}.${both.length ? ` ${list(both.map(name))} both provided and requested files.` : ''}`,
    });
  }
  const cs = architecture.some(
    (f) => f.status === 'yes' && f.label.startsWith('Client-server'),
  );
  const pp = architecture.some(
    (f) => f.status === 'yes' && f.label.startsWith('Peer-to-peer'),
  );
  if (cs && pp)
    architecture.unshift({
      label: 'Hybrid',
      status: 'yes',
      why: 'The network uses central servers and also has peers sharing resources directly.',
    });
  if (!architecture.length)
    architecture.push({
      label: 'Not enough information',
      status: 'unknown',
      why: 'No device offers a central service and no peers share resources. A server icon on its own does not make a network client-server.',
    });

  // ---------------- Services and protocols
  const services = topo.devices
    .filter((d) => servicesOf(d).length)
    .map((d) => ({ device: d.name, services: servicesOf(d) }));
  const protocols = new Set<string>(['IP – Internet Protocol']);
  if (wired) protocols.add('Ethernet');
  if (wireless || topo.devices.some((d) => d.kind === 'ap'))
    protocols.add('Wi-Fi (IEEE 802.11)');
  if (routers.length) protocols.add('IP routing');
  for (const s of services) for (const x of s.services) protocols.add(x);
  for (const p of observedProtocols)
    if (p !== 'System') protocols.add(`${p} (seen in traffic)`);

  // ---------------- Configuration issues
  const issues: Finding[] = [];
  const owners = new Map<string, string[]>();
  for (const d of topo.devices) {
    const ips =
      d.kind === 'switch' || d.kind === 'ap'
        ? d.mgmt?.ip
          ? [d.mgmt.ip]
          : []
        : d.ifaces.map((i) => i.ip).filter(Boolean);
    for (const ip of ips as string[])
      owners.set(ip, [...(owners.get(ip) ?? []), d.name]);
  }
  for (const [ip, who] of owners)
    if (who.length > 1)
      issues.push({
        label: 'Duplicate IP address',
        status: 'warn',
        why: `${list(who)} all use ${ip}.`,
      });
  for (const d of hosts) {
    if (!d.powered) {
      issues.push({
        label: 'Device switched off',
        status: 'warn',
        why: `${d.name} is switched off.`,
      });
      continue;
    }
    if (!(degree.get(d.id) ?? 0))
      issues.push({
        label: 'Not connected',
        status: 'warn',
        why: `${d.name} has no cable or wireless connection.`,
      });
    const i = d.ifaces.find((x) => x.ip || x.mask);
    if (!i?.ip) {
      issues.push({
        label: 'No IP address',
        status: 'warn',
        why: `${d.name} has no IP address.`,
      });
      continue;
    }
    const p = hostAddressProblem(i.ip, i.mask ?? '');
    if (p)
      issues.push({
        label: 'Invalid IP settings',
        status: 'warn',
        why: `${d.name}: ${p}`,
      });
    if (d.gateway && !owners.has(d.gateway))
      issues.push({
        label: 'Gateway not found',
        status: 'warn',
        why: `${d.name}'s default gateway ${d.gateway} does not belong to any device.`,
      });
    if (d.dns && !owners.has(d.dns))
      issues.push({
        label: 'DNS server not found',
        status: 'warn',
        why: `${d.name}'s DNS server ${d.dns} does not belong to any device.`,
      });
  }
  for (const lan of lans)
    if (lan.subnets.length > 1)
      issues.push({
        label: 'Mixed subnets in one LAN',
        status: 'warn',
        why: `Devices in ${lan.name} use different networks (${lan.subnets.join(', ')}). They cannot talk to each other directly.`,
      });
  for (const a of sim.associations())
    if (!a.ok)
      issues.push({
        label: 'Wireless not connected',
        status: 'warn',
        why: `${name(a.client)}: ${a.reason}`,
      });
  for (const ap of topo.devices.filter((d) => d.kind === 'ap'))
    if (!ap.ap?.ssid)
      issues.push({
        label: 'Access point has no SSID',
        status: 'warn',
        why: `${ap.name} is not broadcasting a network name.`,
      });

  // ---------------- Routing availability (real pings on a private copy)
  const routing: Finding[] = [];
  const addressed = (lan: Lan) =>
    lan.hosts
      .map((id) => byId.get(id)!)
      .find((d) => d.powered && d.ifaces.some((i) => i.ip && isIp(i.ip)));
  const reps = lans
    .slice(0, 5)
    .map((lan) => ({ lan, host: addressed(lan) }))
    .filter((x) => x.host);
  for (const a of reps)
    for (const b of reps) {
      if (a === b) continue;
      const target = b.host!.ifaces.find((i) => i.ip && isIp(i.ip))!.ip!;
      const r = sim.ping(a.host!.id, target);
      routing.push({
        label: `${a.lan.name} → ${b.lan.name}`,
        status: r.ok ? 'yes' : 'no',
        why: r.ok ? `${a.host!.name} can reach ${b.host!.name}.` : r.message,
      });
    }

  return {
    counts: {
      devices: topo.devices.length,
      connected: connected.length,
      hosts: hosts.length,
      servers: servers.length,
      wired,
      wireless,
    },
    medium,
    scope,
    topology,
    architecture,
    services,
    protocols: [...protocols],
    issues,
    routing,
    lans,
  };
}
