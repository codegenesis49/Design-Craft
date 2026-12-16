// NetworkCraft simulation engine.
//
// Every outcome here comes from walking the configured topology: frames
// cross real links, switches learn and forward by MAC address, hosts and
// routers decide next hops from their own IP settings and routing tables,
// and services answer only when enabled. The renderer only replays the
// SimEvents this engine records; it never decides whether something worked.
//
// Documented simplifications (shown to pupils in the Protocol Library):
// - A frame visits each switch or access point at most once, so Layer 2
//   loops cannot cause broadcast storms (real networks use STP for this).
// - ARP caches are cleared whenever the topology or configuration changes.
// - Service TCP is a handshake plus one exchange. Packet lab models
//   segmentation, loss and a single retransmission. There is no congestion
//   control or windowing.

import type {
  Device,
  EventKind,
  Iface,
  Layers,
  Link,
  SimEvent,
  Topology,
  VFile,
  WebPage,
  Mail,
} from './types';
import { inSubnet, isIp, isMask, maskBits, networkOf, parseIp } from './ip';

export const BROADCAST = 'ff:ff:ff:ff:ff:ff';
const MAX_EVENTS = 4000;
const MAX_HOPS = 16;

export type Failure =
  | 'powered-off'
  | 'no-ip'
  | 'invalid-config'
  | 'interface-down'
  | 'no-gateway'
  | 'gateway-unreachable'
  | 'host-unreachable'
  | 'no-route'
  | 'ttl-expired'
  | 'reply-lost'
  | 'dns-not-configured'
  | 'dns-unreachable'
  | 'dns-disabled'
  | 'name-not-found'
  | 'service-disabled'
  | 'not-found'
  | 'access-denied'
  | 'bad-url'
  | 'unknown-device'
  | 'limit';

type IcmpType = 'echo-request' | 'echo-reply' | 'port-unreachable';

type Packet =
  | {
      kind: 'arp';
      op: 'request' | 'reply';
      senderIp: string;
      senderMac: string;
      targetIp: string;
    }
  | {
      kind: 'ip';
      src: string;
      dst: string;
      ttl: number;
      proto: 'ICMP' | 'UDP' | 'TCP';
      icmp?: IcmpType;
      srcPort?: number;
      dstPort?: number;
      flags?: string;
      seq?: number;
      ack?: number;
      app?: { protocol: string; summary: string; data?: string };
    };

type Frame = { src: string; dst: string; packet: Packet };

/** Where a device sits on a link: a real interface or a switch/AP management address. */
type Endpoint = { device: Device; iface: Iface };

type Peer = { device: Device; iface: Iface; link: Link; wireless: boolean };

/** A completed application request: who asked whom for which service. */
export type Exchange = {
  client: string;
  server: string;
  service:
    | 'DNS'
    | 'HTTP'
    | 'HTTPS'
    | 'File sharing'
    | 'SMTP'
    | 'IMAP'
    | 'POP3'
    | 'FTP';
};

export type Outcome = {
  ok: boolean;
  message: string;
  failure?: Failure;
  events: SimEvent[];
  exchanges: Exchange[];
};

export type PingOutcome = Outcome & { target?: string; hops?: string[] };
export type DnsOutcome = Outcome & { name: string; address?: string };
export type BrowseOutcome = Outcome & {
  url: string;
  host?: string;
  address?: string;
  status?: 200 | 403 | 404;
  page?: WebPage;
  secure?: boolean;
};

export type MacRow = { mac: string; port: string; learnedAt: number };
export type RouteRow = {
  type: 'C' | 'S';
  network: string;
  prefix: number | null;
  nextHop: string;
  iface: string;
  status: 'usable' | 'unusable';
  note?: string;
};

export type Association = {
  client: string;
  ap?: string;
  ok: boolean;
  reason: string;
};

class Abort extends Error {
  constructor(
    public failure: Failure,
    message: string,
  ) {
    super(message);
  }
}

const isL2 = (d: Device) =>
  d.kind === 'switch' || d.kind === 'ap' || d.kind === 'hub';
const lower = (s: string) => s.trim().toLowerCase().replace(/\.$/, '');

function addressed(i: Iface) {
  return !!i.ip && !!i.mask && isIp(i.ip) && isMask(i.mask);
}

export class Simulator {
  topology: Topology;
  private macTables = new Map<
    string,
    Map<string, { port: string; t: number }>
  >();
  private arpCaches = new Map<string, Map<string, string>>();
  private events: SimEvent[] = [];
  private exchanges: Exchange[] = [];
  private clock = 0;
  private nextId = 1;

  constructor(topology: Topology) {
    this.topology = topology;
  }

  /** Swap in edited configuration, keeping learned MAC entries that still make sense. */
  setTopology(topology: Topology) {
    this.topology = topology;
    this.linkCache = null;
    this.arpCaches.clear();
    for (const [id, table] of this.macTables) {
      const device = this.device(id);
      if (!device || !device.powered) {
        this.macTables.delete(id);
        continue;
      }
      for (const [mac, entry] of table) {
        const port = device.ifaces.find((i) => i.id === entry.port);
        if (!port || !port.enabled || !this.peer(device, port))
          table.delete(mac);
      }
    }
  }

  device(id: string) {
    return this.topology.devices.find((d) => d.id === id);
  }

  private named(id: string) {
    return this.device(id)?.name ?? id;
  }

  // ------------------------------------------------------------------
  // Events

  private emit(
    kind: EventKind,
    at: Device | string,
    message: string,
    extra: Partial<SimEvent> = {},
  ) {
    if (this.events.length >= MAX_EVENTS)
      throw new Abort('limit', 'The simulation stopped: too many events.');
    const event: SimEvent = {
      id: this.nextId++,
      t: this.clock,
      kind,
      at: typeof at === 'string' ? at : at.id,
      protocol: extra.protocol ?? 'System',
      status: extra.status ?? 'ok',
      message,
      ...extra,
    };
    this.events.push(event);
    return event;
  }

  private run<T extends Omit<Outcome, 'events' | 'exchanges'>>(
    action: () => T,
  ): T & { events: SimEvent[]; exchanges: Exchange[] } {
    this.events = [];
    this.exchanges = [];
    this.clock = 0;
    let result: T;
    try {
      this.linkCache = null;
      this.associate();
      result = action();
    } catch (error) {
      if (!(error instanceof Abort)) throw error;
      result = {
        ok: false,
        failure: error.failure,
        message: error.message,
      } as T;
      if (this.events.length < MAX_EVENTS)
        this.emit(
          'error',
          this.events[this.events.length - 1]?.at ?? 'system',
          error.message,
          {
            status: 'fail',
          },
        );
    }
    this.events.push({
      id: this.nextId++,
      t: this.clock,
      kind: 'complete',
      at: this.events[this.events.length - 1]?.at ?? 'system',
      protocol: 'System',
      status: result.ok ? 'ok' : 'fail',
      message: result.message,
    });
    return { ...result, events: this.events, exchanges: this.exchanges };
  }

  // ------------------------------------------------------------------
  // Links and wireless association

  private assocCache: Association[] = [];

  /** Work out which wireless clients are associated with which access point. */
  associations(): Association[] {
    const result: Association[] = [];
    const aps = this.topology.devices.filter((d) => d.kind === 'ap');
    for (const client of this.topology.devices) {
      const radio = client.ifaces.find((i) => i.wireless);
      if (!radio || isL2(client) || !client.wifi) continue;
      const ssid = client.wifi.ssid.trim();
      if (!ssid) {
        result.push({
          client: client.id,
          ok: false,
          reason: 'No network selected.',
        });
        continue;
      }
      if (!client.powered || !radio.enabled) {
        result.push({
          client: client.id,
          ok: false,
          reason: 'Wi-Fi adapter is off.',
        });
        continue;
      }
      const matching = aps.filter((ap) => ap.ap?.ssid === ssid);
      const live = matching.filter((ap) => ap.powered && ap.ap?.enabled);
      if (!live.length) {
        result.push({
          client: client.id,
          ok: false,
          reason: matching.length
            ? `The access point broadcasting "${ssid}" is switched off.`
            : `No access point is broadcasting "${ssid}".`,
        });
        continue;
      }
      const ap = live[0];
      const settings = ap.ap!;
      if (
        settings.security !== 'open' &&
        settings.password !== client.wifi.password
      ) {
        result.push({
          client: client.id,
          ap: ap.id,
          ok: false,
          reason: `Wrong password for "${ssid}". The access point rejected the connection.`,
        });
        continue;
      }
      result.push({
        client: client.id,
        ap: ap.id,
        ok: true,
        reason: `Connected to "${ssid}" via ${ap.name}.`,
      });
    }
    return result;
  }

  private associate() {
    const now = this.associations();
    for (const a of now) {
      const before = this.assocCache.find((b) => b.client === a.client);
      if (before && before.ok === a.ok && before.ap === a.ap) continue;
      if (!a.ok && !before) continue;
      this.emit(
        a.ok ? 'wireless-accepted' : 'wireless-rejected',
        a.client,
        a.reason,
        {
          protocol: 'Wi-Fi',
          status: a.ok ? 'ok' : 'fail',
        },
      );
    }
    this.assocCache = now;
  }

  private linkCache: (Link & { wireless?: boolean })[] | null = null;

  /** Links including current wireless associations (as virtual links). */
  activeLinks(): (Link & { wireless?: boolean })[] {
    if (this.linkCache) return this.linkCache;
    const links: (Link & { wireless?: boolean })[] = this.topology.links.filter(
      (l) => l.up,
    );
    for (const a of this.associations()) {
      if (!a.ok || !a.ap) continue;
      const client = this.device(a.client)!;
      const ap = this.device(a.ap)!;
      const radio = client.ifaces.find((i) => i.wireless)!;
      const apRadio = ap.ifaces.find((i) => i.wireless);
      if (!apRadio) continue;
      links.push({
        id: `wifi:${client.id}`,
        a: { device: client.id, iface: radio.id },
        b: { device: ap.id, iface: apRadio.id },
        up: true,
        wireless: true,
      });
    }
    this.linkCache = links;
    return links;
  }

  private peer(device: Device, iface: Iface): Peer | null {
    return this.peersOf(device, iface)[0] ?? null;
  }

  private peersOf(device: Device, iface: Iface): Peer[] {
    const out: Peer[] = [];
    for (const link of this.activeLinks()) {
      const [near, far] =
        link.a.device === device.id && link.a.iface === iface.id
          ? [link.a, link.b]
          : link.b.device === device.id && link.b.iface === iface.id
            ? [link.b, link.a]
            : [null, null];
      if (!near || !far) continue;
      const other = this.device(far.device);
      const port = other?.ifaces.find((i) => i.id === far.iface);
      if (other && port)
        out.push({
          device: other,
          iface: port,
          link,
          wireless: !!link.wireless,
        });
    }
    return out;
  }

  // ------------------------------------------------------------------
  // Layer 2: frames, switches and access points

  private layers(frame: Frame, wireless: boolean): Layers {
    const p = frame.packet;
    const link = {
      src: frame.src,
      dst: frame.dst,
      medium: wireless ? 'Wi-Fi' : 'Ethernet',
    } as const;
    if (p.kind === 'arp')
      return {
        link,
        internet: { protocol: 'ARP', src: p.senderIp, dst: p.targetIp },
        application: {
          protocol: 'ARP',
          summary:
            p.op === 'request'
              ? `Who has ${p.targetIp}? Tell ${p.senderIp}`
              : `${p.senderIp} is at ${p.senderMac}`,
        },
      };
    return {
      link,
      internet: {
        protocol: 'IP',
        src: p.src,
        dst: p.dst,
        ttl: p.ttl,
        icmp: p.icmp,
      },
      transport:
        p.proto === 'ICMP'
          ? undefined
          : {
              protocol: p.proto,
              srcPort: p.srcPort ?? 0,
              dstPort: p.dstPort ?? 0,
              flags: p.flags,
              seq: p.seq,
              ack: p.ack,
            },
      application:
        p.app?.protocol === 'HTTPS'
          ? { protocol: 'HTTPS', summary: 'Encrypted TLS data (simulated)' }
          : p.app,
    };
  }

  private protocolOf(frame: Frame) {
    const p = frame.packet;
    if (p.kind === 'arp') return 'ARP';
    return p.app?.protocol ?? (p.proto === 'ICMP' ? 'ICMP' : p.proto);
  }

  /**
   * Send a frame out of an interface and follow it through any switches and
   * access points. Returns every endpoint that accepted it.
   */
  private transmit(from: Device, out: Iface, frame: Frame): Endpoint[] {
    const accepted: Endpoint[] = [];
    const visited = new Set<string>(isL2(from) ? [from.id] : []);
    const queue: { device: Device; iface: Iface; via?: Peer }[] =
      out.id === 'mgmt'
        ? this.mgmtPorts(from, frame.dst).map((iface) => ({
            device: from,
            iface,
          }))
        : [{ device: from, iface: out }];
    const protocol = this.protocolOf(frame);
    while (queue.length) {
      const { device, iface, via } = queue.shift()!;
      if (!iface.enabled) {
        this.emit(
          'frame-dropped',
          device,
          `${iface.name} on ${device.name} is shut down, so nothing is sent.`,
          {
            protocol,
            status: 'fail',
            ports: [iface.name],
          },
        );
        continue;
      }
      let peer = via ?? null;
      if (!peer) {
        // A wireless radio can have several associated clients.
        const all = this.peersOf(device, iface);
        if (all.length > 1) {
          const addressed = all.filter(
            (p) => p.iface.mac === frame.dst || isL2(p.device),
          );
          const chosen =
            frame.dst === BROADCAST || !addressed.length ? all : addressed;
          queue.unshift(...chosen.map((p) => ({ device, iface, via: p })));
          continue;
        }
        peer = all[0] ?? null;
      }
      if (!peer) {
        if (device === from)
          this.emit(
            'frame-dropped',
            device,
            `${iface.name} on ${device.name} has no cable or wireless connection.`,
            {
              protocol,
              status: 'fail',
              ports: [iface.name],
            },
          );
        continue;
      }
      this.clock += peer.wireless ? 2 : 1;
      this.emit(
        'frame-sent',
        device,
        `${device.name} ${iface.name} → ${peer.device.name} ${peer.iface.name}`,
        {
          link: peer.link.id,
          from: device.id,
          to: peer.device.id,
          protocol,
          layers: this.layers(frame, peer.wireless),
          ports: [iface.name],
        },
      );
      const target = peer.device;
      if (!target.powered) {
        this.emit(
          'frame-dropped',
          target,
          `${target.name} is switched off. The frame is lost.`,
          {
            protocol,
            status: 'fail',
          },
        );
        continue;
      }
      if (!peer.iface.enabled) {
        this.emit(
          'frame-dropped',
          target,
          `${peer.iface.name} on ${target.name} is shut down. The frame is lost.`,
          {
            protocol,
            status: 'fail',
            ports: [peer.iface.name],
          },
        );
        continue;
      }
      if (!isL2(target)) {
        if (frame.dst === BROADCAST || frame.dst === peer.iface.mac)
          accepted.push({ device: target, iface: peer.iface });
        else
          this.emit(
            'frame-dropped',
            target,
            `${target.name} ignores a frame addressed to ${frame.dst}.`,
            {
              protocol,
              status: 'warn',
              ports: [peer.iface.name],
            },
          );
        continue;
      }
      if (visited.has(target.id)) continue;
      visited.add(target.id);
      if (target.kind === 'hub') {
        const out = target.ifaces.filter(
          (i) => i.id !== peer.iface.id && i.enabled && this.peer(target, i),
        );
        this.emit(
          'frame-flooded',
          target,
          `${target.name} is a hub: it repeats the frame out of every other port (${out.map((i) => i.name).join(', ') || 'none'}). Hubs never learn MAC addresses.`,
          { protocol, ports: [peer.iface.name, ...out.map((i) => i.name)] },
        );
        for (const port of out) queue.push({ device: target, iface: port });
        continue;
      }
      // Learning: remember which port the source MAC came from.
      const table = this.macTable(target.id);
      const known = table.get(frame.src);
      if (!known || known.port !== peer.iface.id) {
        table.set(frame.src, { port: peer.iface.id, t: this.clock });
        this.emit(
          'mac-learned',
          target,
          `${target.name} learns ${frame.src} is on ${peer.iface.name}.`,
          {
            protocol: 'Ethernet',
            ports: [peer.iface.name],
          },
        );
      } else known.t = this.clock;
      // Management address of the switch or access point itself.
      if (
        target.mgmt &&
        (frame.dst === BROADCAST || frame.dst === target.mgmt.mac)
      )
        accepted.push({ device: target, iface: this.mgmtIface(target) });
      if (target.mgmt && frame.dst === target.mgmt.mac) continue;
      const others = target.ifaces.filter(
        (i) => i.id !== peer.iface.id && i.enabled && this.peer(target, i),
      );
      // An access point relays between wireless clients on the same radio.
      const radioPeers = peer.iface.wireless
        ? this.peersOf(target, peer.iface).filter(
            (p) => p.device.id !== device.id,
          )
        : [];
      const entry = frame.dst === BROADCAST ? undefined : table.get(frame.dst);
      if (entry && entry.port === peer.iface.id && radioPeers.length) {
        const to = radioPeers.filter((p) => p.iface.mac === frame.dst);
        this.emit(
          'frame-forwarded',
          target,
          `${target.name} knows ${frame.dst} is another wireless client on ${peer.iface.name}, so it relays the frame over the air.`,
          { protocol, ports: [peer.iface.name] },
        );
        for (const p of to.length ? to : radioPeers)
          queue.push({ device: target, iface: peer.iface, via: p });
        continue;
      }
      if (entry) {
        const port = target.ifaces.find((i) => i.id === entry.port);
        if (!port || entry.port === peer.iface.id) continue;
        this.emit(
          'frame-forwarded',
          target,
          `${target.name} knows ${frame.dst} is on ${port.name}, so it forwards only there.`,
          {
            protocol,
            ports: [peer.iface.name, port.name],
          },
        );
        queue.push({ device: target, iface: port });
      } else {
        this.emit(
          'frame-flooded',
          target,
          frame.dst === BROADCAST
            ? `${target.name} sends the broadcast out of every other port (${others.map((i) => i.name).join(', ') || 'none'}).`
            : `${target.name} does not know where ${frame.dst} is yet, so it floods the frame out of every other port.`,
          { protocol, ports: [peer.iface.name, ...others.map((i) => i.name)] },
        );
        for (const port of others) queue.push({ device: target, iface: port });
        for (const p of radioPeers)
          queue.push({ device: target, iface: peer.iface, via: p });
      }
    }
    return accepted;
  }

  private macTable(id: string) {
    let table = this.macTables.get(id);
    if (!table) this.macTables.set(id, (table = new Map()));
    return table;
  }

  private mgmtIface(d: Device): Iface {
    return {
      id: 'mgmt',
      name: 'Management',
      mac: d.mgmt!.mac,
      ip: d.mgmt!.ip,
      mask: d.mgmt!.mask,
      enabled: true,
    };
  }

  // ------------------------------------------------------------------
  // Layer 3

  private ipIfaces(d: Device): Iface[] {
    if (isL2(d))
      return d.mgmt && addressed(this.mgmtIface(d)) ? [this.mgmtIface(d)] : [];
    return d.ifaces.filter((i) => i.enabled && addressed(i));
  }

  private owns(d: Device, ip: string) {
    if (isL2(d)) return d.mgmt?.ip === ip;
    return d.ifaces.some((i) => i.ip === ip && i.enabled);
  }

  /** Ports a switch/AP uses to send its own management traffic to a MAC. */
  private mgmtPorts(d: Device, mac: string): Iface[] {
    const known = mac !== BROADCAST && this.macTable(d.id).get(mac);
    const port = known && d.ifaces.find((i) => i.id === known.port);
    return port ? [port] : d.ifaces.filter((i) => i.enabled && this.peer(d, i));
  }

  private arpResolve(
    d: Device,
    out: Iface,
    ip: string,
    purpose: 'gateway' | 'host' | 'next-hop',
  ): string {
    const cache = this.arpCaches.get(d.id) ?? new Map<string, string>();
    this.arpCaches.set(d.id, cache);
    const hit = cache.get(ip);
    if (hit) return hit;
    const request: Frame = {
      src: out.mac,
      dst: BROADCAST,
      packet: {
        kind: 'arp',
        op: 'request',
        senderIp: out.ip!,
        senderMac: out.mac,
        targetIp: ip,
      },
    };
    this.emit(
      'arp-request',
      d,
      `${d.name} asks the local network: who has ${ip}?`,
      {
        protocol: 'ARP',
        layers: this.layers(request, !!out.wireless),
      },
    );
    const heard = this.transmit(d, out, request);
    const owners = heard.filter(
      (e) => e.iface.ip === ip && e.iface.mask && e.device.powered,
    );
    if (!owners.length) {
      const what =
        purpose === 'gateway'
          ? `default gateway ${ip}`
          : purpose === 'next-hop'
            ? `next hop ${ip}`
            : ip;
      throw new Abort(
        purpose === 'gateway' ? 'gateway-unreachable' : 'host-unreachable',
        `No device on ${d.name}'s local network answered the ARP request for the ${what}.`,
      );
    }
    if (owners.length > 1)
      this.emit(
        'info',
        d,
        `Warning: ${owners.length} devices answered for ${ip}. Duplicate IP address on the network.`,
        {
          protocol: 'ARP',
          status: 'warn',
        },
      );
    const owner = owners[0];
    const reply: Frame = {
      src: owner.iface.mac,
      dst: out.mac,
      packet: {
        kind: 'arp',
        op: 'reply',
        senderIp: ip,
        senderMac: owner.iface.mac,
        targetIp: out.ip!,
      },
    };
    this.emit(
      'arp-reply',
      owner.device,
      `${owner.device.name} replies: ${ip} is at ${owner.iface.mac}.`,
      {
        protocol: 'ARP',
        layers: this.layers(reply, !!owner.iface.wireless),
      },
    );
    const got = this.transmit(owner.device, owner.iface, reply);
    if (!got.some((e) => e.device.id === d.id))
      throw new Abort(
        'host-unreachable',
        `The ARP reply from ${ip} never reached ${d.name}.`,
      );
    cache.set(ip, owner.iface.mac);
    return owner.iface.mac;
  }

  /** Choose the outgoing interface and next hop for a packet leaving a device. */
  private nextHop(
    d: Device,
    dst: string,
    originating: boolean,
  ): { out: Iface; hop: string; via: 'direct' | 'gateway' | 'route' } {
    const ifaces = this.ipIfaces(d);
    if (d.kind !== 'router') {
      const out = ifaces.find((i) => this.peer(d, i)) ?? ifaces[0];
      if (!out) {
        const any = d.ifaces.find((i) => i.ip || i.mask);
        if (any && !addressed(any))
          throw new Abort(
            'invalid-config',
            `${d.name} has an invalid IP address or subnet mask.`,
          );
        throw new Abort('no-ip', `${d.name} has no IP address configured.`);
      }
      if (out.id !== 'mgmt' && !this.peer(d, out))
        throw new Abort(
          'interface-down',
          out.wireless
            ? `${d.name}'s Wi-Fi is not connected to a wireless network.`
            : `${d.name}'s ${out.name} port has no cable connected.`,
        );
      if (inSubnet(dst, out.ip!, out.mask!))
        return { out, hop: dst, via: 'direct' };
      const gateway = isL2(d) ? d.mgmt?.gateway : d.gateway;
      if (!gateway)
        throw new Abort(
          'no-gateway',
          `${dst} is on a different network and ${d.name} has no default gateway.`,
        );
      if (!isIp(gateway))
        throw new Abort(
          'invalid-config',
          `${d.name}'s default gateway "${gateway}" is not a valid IPv4 address.`,
        );
      if (!inSubnet(gateway, out.ip!, out.mask!))
        throw new Abort(
          'gateway-unreachable',
          `${d.name}'s default gateway ${gateway} is not on its own network, so ${d.name} cannot reach it.`,
        );
      if (originating)
        this.emit(
          'info',
          d,
          `${dst} is not on ${d.name}'s network, so the packet goes to the default gateway ${gateway}.`,
          {
            protocol: 'IP',
          },
        );
      return { out, hop: gateway, via: 'gateway' };
    }
    const connected = ifaces.find((i) => inSubnet(dst, i.ip!, i.mask!));
    if (connected) return { out: connected, hop: dst, via: 'direct' };
    const target = parseIp(dst);
    let best: { out: Iface; hop: string; bits: number } | null = null;
    for (const route of d.routes ?? []) {
      const bits = maskBits(route.mask);
      if (bits === null || target === null) continue;
      if (networkOf(dst, route.mask) !== networkOf(route.network, route.mask))
        continue;
      if (best && best.bits >= bits) continue;
      const out = ifaces.find(
        (i) => isIp(route.nextHop) && inSubnet(route.nextHop, i.ip!, i.mask!),
      );
      if (!out) continue;
      best = { out, hop: route.nextHop, bits };
    }
    if (!best)
      throw new Abort(
        'no-route',
        `${d.name} has no route to ${dst}, so the packet is dropped.`,
      );
    return { out: best.out, hop: best.hop, via: 'route' };
  }

  /**
   * Carry an IP packet from its source device until a device that owns the
   * destination address accepts it. Returns that device.
   */
  private deliver(
    source: Device,
    packet: Extract<Packet, { kind: 'ip' }>,
  ): Device {
    if (!source.powered)
      throw new Abort('powered-off', `${source.name} is switched off.`);
    let at = source;
    let hops = 0;
    if (this.owns(source, packet.dst)) return source;
    for (;;) {
      if (++hops > MAX_HOPS)
        throw new Abort(
          'ttl-expired',
          `The packet was passed around too many times (TTL expired). Check for a routing loop.`,
        );
      const { out, hop } = this.nextHop(at, packet.dst, at === source);
      const mac = this.arpResolve(
        at,
        out,
        hop,
        hop === packet.dst ? 'host' : at === source ? 'gateway' : 'next-hop',
      );
      const frame: Frame = { src: out.mac, dst: mac, packet };
      const heard = this.transmit(at, out, frame);
      const next = heard.find((e) => e.iface.mac === mac);
      if (!next)
        throw new Abort(
          'host-unreachable',
          `The frame for ${hop} did not arrive.`,
        );
      const d = next.device;
      if (this.owns(d, packet.dst)) {
        this.emit(
          'packet-delivered',
          d,
          `${d.name} receives the packet: the destination IP ${packet.dst} is its own address.`,
          {
            protocol: this.protocolOf(frame),
            layers: this.layers(frame, !!next.iface.wireless),
          },
        );
        return d;
      }
      if (d.kind !== 'router') {
        this.emit(
          'packet-dropped',
          d,
          `${d.name} is not ${packet.dst} and does not forward packets, so it drops it.`,
          {
            protocol: 'IP',
            status: 'fail',
          },
        );
        throw new Abort(
          'host-unreachable',
          `${packet.dst} could not be reached.`,
        );
      }
      if (
        packet.dstPort !== undefined &&
        d.blockedPorts?.includes(packet.dstPort)
      ) {
        const message =
          d.name +
          ' firewall blocked ' +
          packet.proto +
          ' destination port ' +
          packet.dstPort +
          '.';
        this.emit('packet-dropped', d, message, {
          protocol: 'Firewall',
          status: 'fail',
          layers: this.layers(frame, !!next.iface.wireless),
        });
        throw new Abort('access-denied', message);
      }
      packet.ttl -= 1;
      if (packet.ttl <= 0)
        throw new Abort(
          'ttl-expired',
          `${d.name} dropped the packet because its TTL reached zero.`,
        );
      let decision: ReturnType<Simulator['nextHop']>;
      try {
        decision = this.nextHop(d, packet.dst, false);
      } catch (error) {
        if (error instanceof Abort && error.failure === 'no-route')
          this.emit('route-unavailable', d, error.message, {
            protocol: 'IP',
            status: 'fail',
            ports: [next.iface.name],
          });
        throw error;
      }
      this.emit(
        'packet-routed',
        d,
        `${d.name} looks up ${packet.dst}: ${
          decision.via === 'direct'
            ? `directly connected on ${decision.out.name}`
            : `route via next hop ${decision.hop} on ${decision.out.name}`
        }. It builds a new frame with new MAC addresses; the source and destination IP addresses stay the same.`,
        { protocol: 'IP', ports: [next.iface.name, decision.out.name] },
      );
      at = d;
    }
  }

  private send(
    source: Device,
    dst: string,
    fields: Omit<
      Extract<Packet, { kind: 'ip' }>,
      'kind' | 'src' | 'dst' | 'ttl'
    >,
    src?: string,
  ) {
    const own = src ?? this.sourceIp(source, dst);
    const packet = { kind: 'ip' as const, src: own, dst, ttl: 64, ...fields };
    return this.deliver(source, packet);
  }

  private sourceIp(d: Device, dst: string) {
    try {
      return this.nextHop(d, dst, false).out.ip!;
    } catch {
      return this.ipIfaces(d)[0]?.ip ?? '0.0.0.0';
    }
  }

  private reply<T>(
    from: Device,
    to: string,
    own: string,
    fields: Parameters<Simulator['send']>[2],
    what: string,
    ok: () => T,
  ): T {
    try {
      this.send(from, to, fields, own);
    } catch (error) {
      if (error instanceof Abort)
        throw new Abort(
          'reply-lost',
          `The ${what} reached ${from.name}, but the reply could not get back: ${error.message}`,
        );
      throw error;
    }
    return ok();
  }

  // ------------------------------------------------------------------
  // Actions pupils perform from virtual devices

  private source(id: string) {
    const d = this.device(id);
    if (!d) throw new Abort('unknown-device', 'That device no longer exists.');
    if (!d.powered)
      throw new Abort('powered-off', `${d.name} is switched off.`);
    return d;
  }

  /** A short ASCII message with deterministic loss on the first attempt at
   * the second chunk. TCP uses byte offsets and a cumulative next-byte ACK.
   * Each delivered chunk and ACK travels through the normal forwarding path. */
  experiment(
    sourceId: string,
    target: string,
    protocol: 'TCP' | 'UDP',
    size: 4 | 8 | 16,
    loss: boolean,
  ) {
    return this.run(() => {
      const source = this.source(sourceId);
      const message = 'Meet at noon UTC';
      const pieces = message.match(new RegExp('.{1,' + size + '}', 'g'))!;
      const tcp = protocol === 'TCP';
      const received = new Map<number, string>();
      let next = 0;
      this.emit(
        'info',
        source,
        'Application passes "' +
          message +
          '" to ' +
          protocol +
          ' in ' +
          pieces.length +
          ' part(s).',
        { protocol },
      );
      const deliver = (index: number, retry = false) => {
        const data = pieces[index];
        const offset = index * size;
        const part = 'Part ' + (index + 1) + '/' + pieces.length + ' · ' + data;
        const fields = {
          proto: protocol,
          srcPort: 50123,
          dstPort: 9000,
          seq: tcp ? offset : undefined,
          app: { protocol: 'Message', summary: part, data },
        };
        this.emit(
          tcp ? 'tcp-segment' : 'info',
          source,
          (retry ? 'Retransmit' : 'Encapsulate') +
            ' ' +
            part +
            ' in ' +
            protocol +
            ', IP and a local frame.',
          { protocol },
        );
        if (loss && index === 1 && !retry) {
          this.emit(
            'packet-dropped',
            source,
            'Simulated loss of part 2 before delivery.',
            { protocol, status: 'fail' },
          );
          return;
        }
        const dest = this.send(source, target, fields);
        received.set(offset, data);
        this.emit(
          'info',
          dest,
          'Decapsulate ' +
            part +
            (tcp && offset > next ? ' · buffered out of order.' : '.'),
          { protocol },
        );
        if (tcp) {
          while (received.has(next)) next += received.get(next)!.length;
          this.send(dest, this.sourceIp(source, target), {
            proto: 'TCP',
            srcPort: 9000,
            dstPort: 50123,
            flags: 'ACK',
            ack: next,
          });
          this.emit(
            'tcp-segment',
            source,
            'ACK ' + next + ' · receiver needs byte ' + next + ' next.',
            { protocol },
          );
        }
      };
      pieces.forEach((_, index) => deliver(index));
      if (tcp && next < message.length) deliver(next / size, true);
      const result = pieces
        .map((_, i) => received.get(i * size) ?? '[…]')
        .join('');
      const complete = result === message;
      return {
        ok: complete,
        received: result,
        parts: pieces.length,
        message: complete
          ? 'Reassembled: ' + result
          : 'UDP left a gap: ' + result + ' (no automatic retry).',
      };
    });
  }

  ping(sourceId: string, target: string): PingOutcome {
    return this.run(() => {
      const src = this.source(sourceId);
      // A hostname on the same LAN is found by local name discovery;
      // anything else (such as www.school.example) needs DNS.
      if (!isIp(target)) target = this.resolveHost(src, target);
      this.emit(
        'info',
        src,
        `${src.name} sends an ICMP echo request to ${target}.`,
        { protocol: 'ICMP' },
      );
      const reached = this.send(src, target, {
        proto: 'ICMP',
        icmp: 'echo-request',
        app: { protocol: 'ICMP', summary: 'Echo request (ping)' },
      });
      const own = this.sourceIp(src, target);
      const hops = this.events
        .filter((e) => e.kind === 'packet-routed')
        .map((e) => this.named(e.at));
      return this.reply(
        reached,
        own,
        target,
        {
          proto: 'ICMP',
          icmp: 'echo-reply',
          app: { protocol: 'ICMP', summary: 'Echo reply' },
        },
        'ping',
        () => ({
          ok: true,
          target,
          hops,
          message: `Reply from ${target} (${reached.name}).`,
        }),
      );
    });
  }

  nslookup(sourceId: string, name: string): DnsOutcome {
    return this.run(() => {
      const src = this.source(sourceId);
      const address = this.lookup(src, name);
      return {
        ok: true,
        name,
        address,
        message: `${name} resolves to ${address}.`,
      };
    });
  }

  /** DNS resolution inside the simulation. Never touches real DNS. */
  private lookup(src: Device, name: string): string {
    const host = lower(name);
    const server = src.dns?.trim();
    if (!server)
      throw new Abort(
        'dns-not-configured',
        `${src.name} has no DNS server address, so it cannot look up ${host}.`,
      );
    if (!isIp(server))
      throw new Abort(
        'invalid-config',
        `${src.name}'s DNS server "${server}" is not a valid IPv4 address.`,
      );
    const port = 49152 + (this.nextId % 1000);
    const query = { protocol: 'DNS', summary: `Query: A record for ${host}?` };
    this.emit(
      'dns-request',
      src,
      `${src.name} asks DNS server ${server}: what is the IP address of ${host}?`,
      { protocol: 'DNS' },
    );
    let dnsServer: Device;
    try {
      dnsServer = this.send(src, server, {
        proto: 'UDP',
        srcPort: port,
        dstPort: 53,
        app: query,
      });
    } catch (error) {
      if (error instanceof Abort)
        throw new Abort(
          'dns-unreachable',
          `The DNS server ${server} could not be reached. ${error.message}`,
        );
      throw error;
    }
    const own = this.sourceIp(src, server);
    const dns = dnsServer.services?.dns;
    if (!dns?.enabled) {
      return this.reply(
        dnsServer,
        own,
        server,
        {
          proto: 'ICMP',
          icmp: 'port-unreachable',
          app: { protocol: 'ICMP', summary: 'Port 53 unreachable' },
        },
        'DNS query',
        () => {
          throw new Abort(
            'dns-disabled',
            `${dnsServer.name} (${server}) is reachable, but its DNS service is not running.`,
          );
        },
      );
    }
    const record = dns.records.find((r) => lower(r.name) === host);
    const answer = record
      ? { protocol: 'DNS', summary: `Answer: ${host} → ${record.ip}` }
      : { protocol: 'DNS', summary: `No such name: ${host}` };
    this.emit(
      'dns-response',
      dnsServer,
      record
        ? `${dnsServer.name} finds ${host} → ${record.ip} and replies.`
        : `${dnsServer.name} has no record for ${host}.`,
      {
        protocol: 'DNS',
        status: record ? 'ok' : 'warn',
      },
    );
    return this.reply(
      dnsServer,
      own,
      server,
      { proto: 'UDP', srcPort: 53, dstPort: port, app: answer },
      'DNS query',
      () => {
        this.exchanges.push({
          client: src.id,
          server: dnsServer.id,
          service: 'DNS',
        });
        if (!record)
          throw new Abort(
            'name-not-found',
            `DNS server ${server} has no record for ${host}.`,
          );
        if (!isIp(record.ip))
          throw new Abort(
            'invalid-config',
            `The DNS record for ${host} contains an invalid address (${record.ip}).`,
          );
        return record.ip;
      },
    );
  }

  browse(sourceId: string, url: string): BrowseOutcome {
    return this.run(() => {
      const src = this.source(sourceId);
      const parsed = /^(?:(https?):\/\/)?([^/:?#\s]+)(\/[^\s?#]*)?$/i.exec(
        url.trim(),
      );
      if (!parsed)
        throw new Abort(
          'bad-url',
          `"${url}" is not a web address the virtual browser understands.`,
        );
      const secure = (parsed[1] ?? 'http').toLowerCase() === 'https';
      const host = lower(parsed[2]);
      const path = parsed[3] || '/';
      const address = isIp(host) ? host : this.lookup(src, host);
      const dstPort = secure ? 443 : 80;
      const srcPort = 50000 + (this.nextId % 1000);
      const protocol = secure ? 'HTTPS' : 'HTTP';
      this.emit(
        'tcp-segment',
        src,
        `${src.name} opens a TCP connection to ${address} port ${dstPort} (SYN).`,
        { protocol: 'TCP' },
      );
      let server: Device;
      try {
        server = this.send(src, address, {
          proto: 'TCP',
          srcPort,
          dstPort,
          flags: 'SYN',
          seq: 0,
        });
      } catch (error) {
        if (error instanceof Abort)
          throw new Abort(
            error.failure,
            `Could not connect to ${host}. ${error.message}`,
          );
        throw error;
      }
      const own = this.sourceIp(src, address);
      const web = server.services?.http;
      const enabled = secure
        ? web?.enabled && server.services?.https?.enabled
        : web?.enabled;
      if (!enabled)
        return this.reply(
          server,
          own,
          address,
          { proto: 'TCP', srcPort: dstPort, dstPort: srcPort, flags: 'RST' },
          'connection request',
          () => {
            throw new Abort(
              'service-disabled',
              `${server.name} (${address}) is reachable, but it refused the connection: the ${protocol} service is not running.`,
            );
          },
        );
      this.emit(
        'tcp-segment',
        server,
        `${server.name} accepts the connection (SYN-ACK).`,
        { protocol: 'TCP' },
      );
      this.reply(
        server,
        own,
        address,
        {
          proto: 'TCP',
          srcPort: dstPort,
          dstPort: srcPort,
          flags: 'SYN-ACK',
          seq: 0,
          ack: 1,
        },
        'connection request',
        () => null,
      );
      this.emit(
        'tcp-segment',
        src,
        `${src.name} completes the three-way handshake (ACK) and sends the request.`,
        { protocol: 'TCP' },
      );
      const request = {
        protocol,
        summary: `GET ${path}`,
        data: `GET ${path} HTTP/1.1\nHost: ${host}`,
      };
      this.send(
        src,
        address,
        {
          proto: 'TCP',
          srcPort,
          dstPort,
          flags: 'ACK PSH',
          seq: 1,
          ack: 1,
          app: request,
        },
        own,
      );
      this.emit(
        'http-request',
        server,
        `${server.name} receives ${protocol} GET ${path}.`,
        { protocol },
      );
      const page = web!.pages.find(
        (p) => p.path === path || (path === '/' && p.path === '/index.html'),
      );
      const status = page ? 200 : 404;
      const response = {
        protocol,
        summary: page ? `200 OK (${page.title})` : '404 Not Found',
        data: page ? page.body : 'Not Found',
      };
      this.emit(
        'http-response',
        server,
        `${server.name} responds ${response.summary}.`,
        { protocol, status: page ? 'ok' : 'warn' },
      );
      return this.reply(
        server,
        own,
        address,
        {
          proto: 'TCP',
          srcPort: dstPort,
          dstPort: srcPort,
          flags: 'ACK PSH',
          seq: 1,
          ack: 1 + request.data.length,
          app: response,
        },
        'web request',
        () => {
          this.exchanges.push({
            client: src.id,
            server: server.id,
            service: protocol,
          });
          if (!page)
            return {
              ok: false,
              failure: 'not-found' as const,
              url,
              host,
              address,
              status: 404 as const,
              secure,
              message: `404 Not Found: ${host} has no page at ${path}.`,
            };
          return {
            ok: true,
            url,
            host,
            address,
            status: 200 as const,
            page,
            secure,
            message: `200 OK from ${server.name}.`,
          };
        },
      );
    });
  }

  // ------------------------------------------------------------------
  // File sharing (peer-to-peer or file server). Simplified SMB-style
  // service on TCP 445. Files are synthetic text and never executed.

  /** Find a device by IP, DNS name or (on the local network) hostname. */
  private resolveHost(src: Device, target: string): string {
    const t = target
      .trim()
      .replace(/^\\\\/, '')
      .replace(/[\\/].*$/, '');
    if (isIp(t)) return t;
    const local = this.topology.devices.find(
      (d) => d.name.toLowerCase() === t.toLowerCase(),
    );
    const mine = this.ipIfaces(src)[0];
    const theirs = local && this.ipIfaces(local)[0];
    if (local && mine && theirs && inSubnet(theirs.ip!, mine.ip!, mine.mask!)) {
      this.emit(
        'info',
        src,
        `${src.name} finds ${local.name} at ${theirs.ip} by asking the local network (local name discovery, simplified).`,
        { protocol: 'System' },
      );
      return theirs.ip!;
    }
    return this.lookup(src, t);
  }

  private fileSession<T>(
    sourceId: string,
    target: string,
    request: string,
    handle: (src: Device, server: Device, own: string, address: string) => T,
    data?: string,
  ): T {
    const src = this.source(sourceId);
    const address = this.resolveHost(src, target);
    const srcPort = 51000 + (this.nextId % 1000);
    this.emit(
      'tcp-segment',
      src,
      `${src.name} connects to ${address} for file sharing (TCP port 445, SYN).`,
      { protocol: 'TCP' },
    );
    let server: Device;
    try {
      server = this.send(src, address, {
        proto: 'TCP',
        srcPort,
        dstPort: 445,
        flags: 'SYN',
        seq: 0,
      });
    } catch (error) {
      if (error instanceof Abort)
        throw new Abort(
          error.failure,
          `Could not reach ${target}. ${error.message}`,
        );
      throw error;
    }
    const own = this.sourceIp(src, address);
    if (!server.sharing?.enabled)
      return this.reply(
        server,
        own,
        address,
        { proto: 'TCP', srcPort: 445, dstPort: srcPort, flags: 'RST' },
        'file request',
        () => {
          throw new Abort(
            'service-disabled',
            `${server.name} (${address}) is reachable, but file sharing is turned off on it.`,
          );
        },
      );
    this.reply(
      server,
      own,
      address,
      {
        proto: 'TCP',
        srcPort: 445,
        dstPort: srcPort,
        flags: 'SYN-ACK',
        seq: 0,
        ack: 1,
      },
      'file request',
      () => null,
    );
    this.send(
      src,
      address,
      {
        proto: 'TCP',
        srcPort,
        dstPort: 445,
        flags: 'ACK PSH',
        seq: 1,
        ack: 1,
        app: { protocol: 'File sharing', summary: request, data },
      },
      own,
    );
    this.emit(
      'file-request',
      server,
      `${server.name} receives a file-sharing request: ${request}.`,
      { protocol: 'File sharing' },
    );
    return handle(src, server, own, address);
  }

  listShares(
    sourceId: string,
    target: string,
  ): Outcome & {
    device?: string;
    folders?: {
      name: string;
      files: string[];
      access: 'read' | 'readwrite';
    }[];
  } {
    return this.run(() =>
      this.fileSession(
        sourceId,
        target,
        'LIST shared folders',
        (src, server, own, address) => {
          const folders = server.sharing!.folders.map((f) => ({
            name: f.name,
            files: f.files.map((x) => x.name),
            access: f.access ?? ('read' as const),
          }));
          this.emit(
            'file-response',
            server,
            `${server.name} replies with ${folders.length} shared folder(s).`,
            { protocol: 'File sharing' },
          );
          return this.reply(
            server,
            own,
            address,
            {
              proto: 'TCP',
              srcPort: 445,
              dstPort: 51000,
              flags: 'ACK PSH',
              app: {
                protocol: 'File sharing',
                summary: `${folders.length} shared folder(s)`,
              },
            },
            'file request',
            () => {
              this.exchanges.push({
                client: src.id,
                server: server.id,
                service: 'File sharing',
              });
              return {
                ok: true,
                device: server.id,
                folders,
                message: `${server.name} shares ${folders.length} folder(s).`,
              };
            },
          );
        },
      ),
    );
  }

  fetchFile(
    sourceId: string,
    target: string,
    folder: string,
    file: string,
  ): Outcome & { file?: { name: string; text: string }; from?: string } {
    return this.run(() =>
      this.fileSession(
        sourceId,
        target,
        `GET ${folder}/${file}`,
        (src, server, own, address) => {
          const found = server
            .sharing!.folders.find((f) => f.name === folder)
            ?.files.find((f) => f.name === file);
          this.emit(
            'file-response',
            server,
            found
              ? `${server.name} sends ${file}.`
              : `${server.name} cannot find ${folder}/${file}.`,
            {
              protocol: 'File sharing',
              status: found ? 'ok' : 'warn',
            },
          );
          return this.reply(
            server,
            own,
            address,
            {
              proto: 'TCP',
              srcPort: 445,
              dstPort: 51000,
              flags: 'ACK PSH',
              app: {
                protocol: 'File sharing',
                summary: found
                  ? `File ${file} (${found.text.length} bytes)`
                  : 'File not found',
                data: found?.text,
              },
            },
            'file request',
            () => {
              this.exchanges.push({
                client: src.id,
                server: server.id,
                service: 'File sharing',
              });
              if (!found)
                return {
                  ok: false,
                  failure: 'not-found' as const,
                  message: `${folder}/${file} is not shared by ${server.name}.`,
                };
              return {
                ok: true,
                file: { ...found },
                from: server.id,
                message: `Copied ${file} from ${server.name}.`,
              };
            },
          );
        },
      ),
    );
  }

  /**
   * Upload a file into another device's shared folder. Needs the folder to
   * allow changes (read & write). The simulator only reports the result;
   * the caller writes the file into the destination's state on success.
   */
  putFile(
    sourceId: string,
    target: string,
    folder: string,
    file: { name: string; text: string },
  ): Outcome & { device?: string } {
    return this.run(() =>
      this.fileSession(
        sourceId,
        target,
        `PUT ${folder}/${file.name}`,
        (src, server, own, address) => {
          const dest = server.sharing!.folders.find((f) => f.name === folder);
          const problem = !dest
            ? `${server.name} has no shared folder called ${folder}.`
            : dest.access !== 'readwrite'
              ? `${server.name}'s ${folder} folder is read-only, so files cannot be added to it.`
              : null;
          this.emit(
            'file-response',
            server,
            problem ?? `${server.name} stores ${file.name} in ${folder}.`,
            { protocol: 'File sharing', status: problem ? 'fail' : 'ok' },
          );
          return this.reply(
            server,
            own,
            address,
            {
              proto: 'TCP',
              srcPort: 445,
              dstPort: 51000,
              flags: 'ACK PSH',
              app: {
                protocol: 'File sharing',
                summary: problem ? 'Access denied' : `Stored ${file.name}`,
              },
            },
            'file request',
            () => {
              if (problem)
                return {
                  ok: false,
                  failure: (dest ? 'access-denied' : 'not-found') as Failure,
                  message: problem,
                };
              this.exchanges.push({
                client: src.id,
                server: server.id,
                service: 'File sharing',
              });
              return {
                ok: true,
                device: server.id,
                message: `Sent ${file.name} to ${server.name} (${folder}).`,
              };
            },
          );
        },
        file.text,
      ),
    );
  }

  // ------------------------------------------------------------------
  // Email (SMTP, IMAP, POP3) and FTP. Each is a simplified TCP service:
  // the client connects to the server's port, the server checks the
  // service and the account, then replies. The simulator only reports
  // results; callers write messages and files into device state.

  private tcpService<T>(
    src: Device,
    target: string,
    spec: {
      port: number;
      protocol: string;
      on: (server: Device) => boolean;
      off: string;
      request: string;
      data?: string;
    },
    handle: (
      server: Device,
      own: string,
      address: string,
      srcPort: number,
    ) => T,
  ): T {
    const address = this.resolveHost(src, target);
    const srcPort = 52000 + (this.nextId % 1000);
    this.emit(
      'tcp-segment',
      src,
      `${src.name} opens a TCP connection to ${address} port ${spec.port} for ${spec.protocol} (SYN).`,
      { protocol: 'TCP' },
    );
    let server: Device;
    try {
      server = this.send(src, address, {
        proto: 'TCP',
        srcPort,
        dstPort: spec.port,
        flags: 'SYN',
        seq: 0,
      });
    } catch (error) {
      if (error instanceof Abort)
        throw new Abort(
          error.failure,
          `Could not reach ${target}. ${error.message}`,
        );
      throw error;
    }
    const own = this.sourceIp(src, address);
    if (!spec.on(server))
      return this.reply(
        server,
        own,
        address,
        { proto: 'TCP', srcPort: spec.port, dstPort: srcPort, flags: 'RST' },
        `${spec.protocol} request`,
        () => {
          throw new Abort(
            'service-disabled',
            `${server.name} (${address}) is reachable, but ${spec.off}`,
          );
        },
      );
    this.reply(
      server,
      own,
      address,
      {
        proto: 'TCP',
        srcPort: spec.port,
        dstPort: srcPort,
        flags: 'SYN-ACK',
        seq: 0,
        ack: 1,
      },
      `${spec.protocol} request`,
      () => null,
    );
    this.send(
      src,
      address,
      {
        proto: 'TCP',
        srcPort,
        dstPort: spec.port,
        flags: 'ACK PSH',
        seq: 1,
        ack: 1,
        app: {
          protocol: spec.protocol,
          summary: spec.request,
          data: spec.data,
        },
      },
      own,
    );
    this.emit(
      'info',
      server,
      `${server.name} receives ${spec.protocol}: ${spec.request}.`,
      { protocol: spec.protocol },
    );
    return handle(server, own, address, srcPort);
  }

  /** Server's answer to a client, carried back over the network. */
  private answer<T>(
    server: Device,
    own: string,
    address: string,
    port: number,
    srcPort: number,
    protocol: string,
    summary: string,
    data: string | undefined,
    ok: () => T,
  ): T {
    this.emit('info', server, `${server.name} replies: ${summary}.`, {
      protocol,
    });
    return this.reply(
      server,
      own,
      address,
      {
        proto: 'TCP',
        srcPort: port,
        dstPort: srcPort,
        flags: 'ACK PSH',
        seq: 1,
        ack: 2,
        app: { protocol, summary, data },
      },
      `${protocol} request`,
      ok,
    );
  }

  private account(src: Device) {
    const a = src.email;
    if (!a || !a.address.includes('@') || !a.server.trim())
      throw new Abort(
        'invalid-config',
        `${src.name}'s email account is not set up: it needs an email address, password and mail server.`,
      );
    const [user, domain] = a.address.toLowerCase().split('@');
    return { a, user, domain };
  }

  private mailbox(server: Device, user: string, password: string) {
    const box = server.services!.mail!.mailboxes.find(
      (m) => m.user.toLowerCase() === user,
    );
    if (!box)
      throw new Abort(
        'not-found',
        `${server.name} has no mailbox called ${user}@${server.services!.mail!.domain}.`,
      );
    if (box.password !== password)
      throw new Abort(
        'access-denied',
        `${server.name} rejected the password for ${user}.`,
      );
    return box;
  }

  /**
   * Send an email with SMTP (port 25). The sender's own mail server accepts
   * it, then delivers it to a local mailbox or relays it to the mail server
   * for the recipient's domain (found with DNS).
   */
  sendMail(
    sourceId: string,
    msg: { to: string; subject: string; body: string },
  ): Outcome & {
    delivered?: { server: string; user: string; mail: Mail };
  } {
    return this.run(() => {
      const src = this.source(sourceId);
      const { a, user } = this.account(src);
      const to = msg.to.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to))
        throw new Abort('bad-url', `"${msg.to}" is not a valid email address.`);
      const mail: Mail = {
        id: `m${this.nextId}`,
        from: a.address.toLowerCase(),
        to,
        subject: msg.subject || '(no subject)',
        body: msg.body,
      };
      const isSmtp = (d: Device) =>
        !!d.services?.mail?.enabled && !!d.services.mail.smtp;
      return this.tcpService(
        src,
        a.server,
        {
          port: 25,
          protocol: 'SMTP',
          on: isSmtp,
          off: 'its SMTP service (sending email) is not running.',
          request: `MAIL FROM:<${mail.from}> RCPT TO:<${to}>`,
          data: `From: ${mail.from}\nTo: ${to}\nSubject: ${mail.subject}\n\n${mail.body}`,
        },
        (server, own, address, srcPort) => {
          const svc = server.services!.mail!;
          this.mailbox(server, user, a.password);
          const [rUser, rDomain] = to.split('@');
          let dest = server;
          if (rDomain !== svc.domain.toLowerCase()) {
            // Relay to the server responsible for the recipient's domain.
            this.emit(
              'info',
              server,
              `${to} is not a ${svc.domain} address, so ${server.name} relays it. It asks DNS for ${rDomain}.`,
              { protocol: 'SMTP' },
            );
            dest = this.tcpService(
              server,
              rDomain,
              {
                port: 25,
                protocol: 'SMTP',
                on: isSmtp,
                off: 'its SMTP service is not running, so it cannot accept the relayed email.',
                request: `MAIL FROM:<${mail.from}> RCPT TO:<${to}> (relay)`,
                data: `Subject: ${mail.subject}`,
              },
              (relay) => {
                if (relay.services!.mail!.domain.toLowerCase() !== rDomain)
                  throw new Abort(
                    'not-found',
                    `${relay.name} does not handle email for ${rDomain}.`,
                  );
                return relay;
              },
            );
          }
          const box = dest.services!.mail!.mailboxes.find(
            (m) => m.user.toLowerCase() === rUser,
          );
          if (!box)
            throw new Abort(
              'not-found',
              `${dest.name} has no mailbox for ${to}, so the email bounced.`,
            );
          return this.answer(
            server,
            own,
            address,
            25,
            srcPort,
            'SMTP',
            '250 OK: message accepted for delivery',
            undefined,
            () => {
              this.exchanges.push({
                client: src.id,
                server: server.id,
                service: 'SMTP',
              });
              this.emit(
                'info',
                dest,
                `${dest.name} stores the email in ${rUser}'s mailbox.`,
                { protocol: 'SMTP', status: 'ok' },
              );
              return {
                ok: true,
                delivered: { server: dest.id, user: box.user, mail },
                message: `Sent to ${to}. ${dest.name} stored it in the mailbox.`,
              };
            },
          );
        },
      );
    });
  }

  /**
   * Check the mailbox with IMAP (port 143, mail stays on the server) or
   * POP3 (port 110, mail is downloaded and removed from the server).
   */
  fetchMail(sourceId: string): Outcome & {
    protocol?: 'IMAP' | 'POP3';
    server?: string;
    user?: string;
    mail?: Mail[];
  } {
    return this.run(() => {
      const src = this.source(sourceId);
      const { a, user } = this.account(src);
      const protocol = a.incoming;
      const port = protocol === 'IMAP' ? 143 : 110;
      return this.tcpService(
        src,
        a.server,
        {
          port,
          protocol,
          on: (d) =>
            !!d.services?.mail?.enabled &&
            (protocol === 'IMAP'
              ? !!d.services.mail.imap
              : !!d.services.mail.pop3),
          off: `its ${protocol} service (reading email) is not running.`,
          request:
            protocol === 'IMAP'
              ? `LOGIN ${user} / SELECT INBOX`
              : `USER ${user} / RETR all`,
        },
        (server, own, address, srcPort) => {
          const box = this.mailbox(server, user, a.password);
          const mail = box.mail.map((m) => ({ ...m, via: protocol }));
          return this.answer(
            server,
            own,
            address,
            port,
            srcPort,
            protocol,
            `${mail.length} message(s)${protocol === 'POP3' ? ', deleted from the server after download' : ', kept on the server'}`,
            mail.map((m) => `${m.from}: ${m.subject}`).join('\n') || undefined,
            () => {
              this.exchanges.push({
                client: src.id,
                server: server.id,
                service: protocol,
              });
              return {
                ok: true,
                protocol,
                server: server.id,
                user: box.user,
                mail,
                message: `${mail.length} message(s) from ${server.name} using ${protocol}.`,
              };
            },
          );
        },
      );
    });
  }

  private ftpLogin(
    sourceId: string,
    target: string,
    user: string,
    password: string,
    request: string,
    data: string | undefined,
    handle: (
      server: Device,
      reply: <T>(summary: string, data: string | undefined, ok: () => T) => T,
      src: Device,
    ) => unknown,
  ) {
    const src = this.source(sourceId);
    return this.tcpService(
      src,
      target,
      {
        port: 21,
        protocol: 'FTP',
        on: (d) => !!d.services?.ftp?.enabled,
        off: 'its FTP service is not running.',
        // FTP sends the login in plain text: pupils can read it in the inspector.
        request: `USER ${user} PASS ${password} ${request}`,
        data,
      },
      (server, own, address, srcPort) => {
        const ftp = server.services!.ftp!;
        if (!ftp.users.some((u) => u.user === user && u.password === password))
          return this.answer(
            server,
            own,
            address,
            21,
            srcPort,
            'FTP',
            '530 Login incorrect',
            undefined,
            () => {
              throw new Abort(
                'access-denied',
                `${server.name} rejected the FTP user name or password.`,
              );
            },
          );
        return handle(
          server,
          (summary, d, ok) =>
            this.answer(
              server,
              own,
              address,
              21,
              srcPort,
              'FTP',
              summary,
              d,
              () => {
                this.exchanges.push({
                  client: src.id,
                  server: server.id,
                  service: 'FTP',
                });
                return ok();
              },
            ),
          src,
        );
      },
    );
  }

  ftpList(
    sourceId: string,
    target: string,
    user: string,
    password: string,
  ): Outcome & { device?: string; files?: string[]; allowUpload?: boolean } {
    return this.run(
      () =>
        this.ftpLogin(
          sourceId,
          target,
          user,
          password,
          'LIST',
          undefined,
          (server, reply) => {
            const ftp = server.services!.ftp!;
            const files = ftp.files.map((f) => f.name);
            return reply(
              `226 ${files.length} file(s)`,
              files.join('\n'),
              () => ({
                ok: true,
                device: server.id,
                files,
                allowUpload: ftp.allowUpload,
                message: `Logged in to ${server.name} by FTP. ${files.length} file(s).`,
              }),
            );
          },
        ) as Omit<Outcome, 'events' | 'exchanges'>,
    );
  }

  ftpGet(
    sourceId: string,
    target: string,
    user: string,
    password: string,
    file: string,
  ): Outcome & { device?: string; file?: VFile } {
    return this.run(
      () =>
        this.ftpLogin(
          sourceId,
          target,
          user,
          password,
          `RETR ${file}`,
          undefined,
          (server, reply) => {
            const found = server.services!.ftp!.files.find(
              (f) => f.name === file,
            );
            if (!found)
              return reply('550 File not found', undefined, () => {
                throw new Abort(
                  'not-found',
                  `${server.name} has no file called ${file}.`,
                );
              });
            return reply(
              `226 Transfer complete (${found.text.length} bytes)`,
              found.text,
              () => ({
                ok: true,
                device: server.id,
                file: { name: found.name, text: found.text },
                message: `Downloaded ${file} from ${server.name} by FTP.`,
              }),
            );
          },
        ) as Omit<Outcome, 'events' | 'exchanges'>,
    );
  }

  ftpPut(
    sourceId: string,
    target: string,
    user: string,
    password: string,
    file: { name: string; text: string },
  ): Outcome & { device?: string } {
    return this.run(
      () =>
        this.ftpLogin(
          sourceId,
          target,
          user,
          password,
          `STOR ${file.name}`,
          file.text,
          (server, reply) => {
            if (!server.services!.ftp!.allowUpload)
              return reply('550 Uploads are not allowed', undefined, () => {
                throw new Abort(
                  'access-denied',
                  `${server.name} does not allow FTP uploads.`,
                );
              });
            return reply(`226 Stored ${file.name}`, undefined, () => ({
              ok: true,
              device: server.id,
              message: `Uploaded ${file.name} to ${server.name} by FTP.`,
            }));
          },
        ) as Omit<Outcome, 'events' | 'exchanges'>,
    );
  }

  // ------------------------------------------------------------------
  // Tables shown in the inspector

  macRows(id: string): MacRow[] {
    const d = this.device(id);
    if (!d) return [];
    return [...this.macTable(id)].map(([mac, e]) => ({
      mac,
      port: d.ifaces.find((i) => i.id === e.port)?.name ?? e.port,
      learnedAt: e.t,
    }));
  }

  clearMacTable(id: string) {
    this.macTables.delete(id);
  }

  arpRows(id: string) {
    return [...(this.arpCaches.get(id) ?? [])].map(([ip, mac]) => ({
      ip,
      mac,
    }));
  }

  routeRows(id: string): RouteRow[] {
    const d = this.device(id);
    if (!d || d.kind !== 'router') return [];
    const ifaces = this.ipIfaces(d);
    const rows: RouteRow[] = ifaces.map((i) => ({
      type: 'C',
      network:
        networkOf(i.ip!, i.mask!) !== null ? cidrNet(i.ip!, i.mask!) : '?',
      prefix: maskBits(i.mask),
      nextHop: 'directly connected',
      iface: i.name,
      status: this.peer(d, i) ? 'usable' : 'unusable',
      note: this.peer(d, i) ? undefined : 'No cable connected',
    }));
    for (const r of d.routes ?? []) {
      const out = ifaces.find(
        (i) => isIp(r.nextHop) && inSubnet(r.nextHop, i.ip!, i.mask!),
      );
      const valid = isIp(r.network) && isMask(r.mask) && isIp(r.nextHop);
      rows.push({
        type: 'S',
        network: valid ? cidrNet(r.network, r.mask) : `${r.network}`,
        prefix: maskBits(r.mask),
        nextHop: r.nextHop,
        iface: out?.name ?? '—',
        status: valid && out ? 'usable' : 'unusable',
        note: !valid
          ? 'Invalid entry'
          : out
            ? undefined
            : 'Next hop is not on a connected network',
      });
    }
    return rows;
  }
}

function cidrNet(ip: string, mask: string) {
  const n = networkOf(ip, mask)!;
  return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}
