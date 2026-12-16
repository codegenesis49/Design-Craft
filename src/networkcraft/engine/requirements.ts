// Machine-readable challenge requirements. Each factory returns a Check that
// inspects the pupil's real network and runs real simulated tests on a copy
// of it, so any valid design passes (no fixed positions or exact names).

import { analyse } from './analysis';
import { receivedFiles } from './files';
import { cidr, hostAddressProblem, isIp, isMask } from './ip';
import type { Check } from './scenarios';
import type { Simulator } from './sim';
import type { Device, DeviceKind, Topology } from './types';

export const HOSTS: DeviceKind[] = [
  'pc',
  'laptop',
  'phone',
  'printer',
  'server',
];
export const COMPUTERS: DeviceKind[] = ['pc', 'laptop'];

const kindName: Record<DeviceKind, string> = {
  pc: 'desktop computer',
  laptop: 'laptop',
  phone: 'smartphone',
  printer: 'printer',
  server: 'server',
  switch: 'switch',
  hub: 'hub',
  router: 'router',
  ap: 'wireless access point (WAP)',
};
const plural = (n: number, k: DeviceKind) =>
  `${n} ${kindName[k]}${n === 1 ? '' : k === 'switch' ? 'es' : 's'}`;

/** Interface carrying the device's address (wireless first for laptops and phones). */
export function addressOf(d: Device) {
  return (
    d.ifaces.find((i) => i.wireless && i.ip) ??
    d.ifaces.find((i) => i.ip) ??
    null
  );
}

const of = (topo: Topology, kinds: DeviceKind[]) =>
  topo.devices.filter((d) => kinds.includes(d.kind));

/** Device exists / minimum device count / device type present. */
export function hasDevices(kind: DeviceKind, n: number, label?: string): Check {
  return {
    id: `has-${kind}-${n}`,
    label: label ?? `The network has at least ${plural(n, kind)}`,
    investigate: `Drag a ${kindName[kind]} from the device library.`,
    run: (_, topo) => {
      const found = of(topo, [kind]).length;
      return {
        pass: found >= n,
        evidence: `Found ${plural(found, kind)} (need ${n}).`,
      };
    },
  };
}

/** Ethernet connection exists between end devices and a switch or hub. */
export function cabledToSwitch(kinds: DeviceKind[], n: number): Check {
  return {
    id: `cabled-${kinds.join('-')}`,
    label: `At least ${n} ${kinds.map((k) => kindName[k]).join('/')}s have an Ethernet cable to a switch`,
    investigate:
      'Use the Ethernet cable tool (or drag from the dot under a device) to join each device to the switch, and check no cable is unplugged.',
    run: (sim, topo) => {
      const links = sim.activeLinks().filter((l) => !l.wireless);
      const l2 = new Set(
        topo.devices
          .filter((d) => d.kind === 'switch' || d.kind === 'hub')
          .map((d) => d.id),
      );
      const ok = of(topo, kinds).filter((d) =>
        links.some(
          (l) =>
            (l.a.device === d.id && l2.has(l.b.device)) ||
            (l.b.device === d.id && l2.has(l.a.device)),
        ),
      );
      const unplugged = topo.links.filter((l) => !l.up).length;
      return {
        pass: ok.length >= n,
        evidence: `${ok.length} cabled to a switch${ok.length ? ` (${ok.map((d) => d.name).join(', ')})` : ''}.${unplugged ? ` ${unplugged} cable(s) are unplugged.` : ''}`,
      };
    },
  };
}

/** Valid IP configuration on every device of these kinds. */
export function validAddresses(kinds: DeviceKind[] = HOSTS): Check {
  return {
    id: 'valid-ip',
    label: 'Every device has a valid IP address and subnet mask',
    investigate:
      'Select each device and check its IP address: four numbers from 0 to 255, not ending in .0 or .255 on a /24 network.',
    run: (_, topo) => {
      const ds = of(topo, kinds);
      if (!ds.length) return { pass: false, evidence: 'No devices yet.' };
      for (const d of ds) {
        const i = addressOf(d);
        if (!i?.ip)
          return { pass: false, evidence: `${d.name} has no IP address.` };
        if (!isIp(i.ip) || !isMask(i.mask))
          return {
            pass: false,
            evidence: `${d.name}: "${i.ip}" / "${i.mask}" is not a valid address and mask.`,
          };
        const p = hostAddressProblem(i.ip, i.mask!);
        if (p) return { pass: false, evidence: `${d.name}: ${p}` };
      }
      return {
        pass: true,
        evidence: ds.map((d) => `${d.name} ${addressOf(d)!.ip}`).join(', '),
      };
    },
  };
}

/** Unique IP addresses. */
export function uniqueAddresses(): Check {
  return {
    id: 'unique-ip',
    label: 'No two devices share an IP address',
    investigate:
      'Compare the IP address of every device. Two devices with the same address confuse ARP, so replies go to the wrong device.',
    run: (_, topo) => {
      const seen = new Map<string, string>();
      for (const d of topo.devices)
        for (const i of d.ifaces) {
          if (!i.ip) continue;
          const other = seen.get(i.ip);
          if (other && other !== d.name)
            return {
              pass: false,
              evidence: `${other} and ${d.name} both use ${i.ip}.`,
            };
          seen.set(i.ip, d.name);
        }
      return { pass: true, evidence: `${seen.size} addresses, all different.` };
    },
  };
}

/** All devices of these kinds are on the same subnet. */
export function sameSubnet(kinds: DeviceKind[] = HOSTS): Check {
  return {
    id: 'same-subnet',
    label: 'All devices are in the same subnet (same network address)',
    investigate:
      'On a /24 network (mask 255.255.255.0) the first three numbers of every IP address must match, e.g. 192.168.1.x.',
    run: (_, topo) => {
      const nets = new Map<string, string[]>();
      for (const d of of(topo, kinds)) {
        const i = addressOf(d);
        if (!i?.ip || !isIp(i.ip) || !isMask(i.mask)) continue;
        const n = cidr(i.ip, i.mask!);
        nets.set(n, [...(nets.get(n) ?? []), d.name]);
      }
      if (!nets.size)
        return { pass: false, evidence: 'No valid addresses yet.' };
      return {
        pass: nets.size === 1,
        evidence: [...nets]
          .map(([n, names]) => `${n}: ${names.join(', ')}`)
          .join(' · '),
      };
    },
  };
}

/** Reachable destination: every pair of these devices can ping each other. */
export function everyPairReaches(
  kinds: DeviceKind[] = HOSTS,
  label = 'Every device can communicate with every other device (ping test)',
): Check {
  return {
    id: `reach-${kinds.join('-')}`,
    label,
    investigate:
      'Open a device, run ping to another device and read the Simulation console: it shows exactly where the packet stopped.',
    run: (sim, topo) => {
      const ds = of(topo, kinds).filter((d) => addressOf(d)?.ip);
      if (ds.length < 2)
        return {
          pass: false,
          evidence: 'Fewer than two devices have IP addresses.',
        };
      let tests = 0;
      for (const a of ds)
        for (const b of ds) {
          if (a === b) continue;
          const r = sim.ping(a.id, addressOf(b)!.ip!);
          tests++;
          if (!r.ok)
            return {
              pass: false,
              evidence: `${a.name} → ${b.name}: ${r.message}`,
            };
        }
      return {
        pass: true,
        evidence: `${tests} ping tests between ${ds.length} devices all got replies.`,
      };
    },
  };
}

function lanOf(sim: Simulator, start: string) {
  const seen = new Set([start]);
  const queue = [start];
  const links = sim.activeLinks().filter((l) => !l.wireless);
  while (queue.length) {
    const id = queue.shift()!;
    for (const l of links) {
      const next =
        l.a.device === id ? l.b.device : l.b.device === id ? l.a.device : null;
      if (next && !seen.has(next)) {
        seen.add(next);
        if (sim.device(next)?.kind !== 'router') queue.push(next);
      }
    }
  }
  return seen;
}

/** The WAP is cabled (Ethernet) into the existing wired LAN. */
export function wapOnWiredLan(): Check {
  return {
    id: 'wap-wired',
    label: 'A wireless access point (WAP) is cabled to the wired LAN',
    investigate:
      'Add a Wireless access point and join it to the switch with an Ethernet cable. A WAP bridges wireless devices into the wired LAN.',
    run: (sim, topo) => {
      const aps = of(topo, ['ap']);
      if (!aps.length) return { pass: false, evidence: 'No WAP yet.' };
      for (const ap of aps) {
        const lan = lanOf(sim, ap.id);
        const wired = topo.devices.filter(
          (d) =>
            lan.has(d.id) &&
            HOSTS.includes(d.kind) &&
            d.ifaces.some((i) => !i.wireless && i.ip),
        );
        if (wired.length)
          return {
            pass: true,
            evidence: `${ap.name} is on the same wired LAN as ${wired.map((d) => d.name).join(', ')}.`,
          };
      }
      return {
        pass: false,
        evidence: `${aps.map((a) => a.name).join(', ')} has no Ethernet path to the wired computers.`,
      };
    },
  };
}

/** Wireless settings are valid (SSID, security, password strength). */
export function wapSecured(level: 'basic' | 'strong' = 'basic'): Check {
  return {
    id: `wap-secure-${level}`,
    label:
      level === 'basic'
        ? 'The WAP has a network name (SSID), WPA2 or WPA3 security and a password of at least 8 characters'
        : 'The WAP uses WPA3 with a strong password (12+ characters, letters and numbers)',
    investigate:
      'Select the WAP and look at Network name (SSID), Wireless security and Wireless password.',
    run: (_, topo) => {
      const aps = of(topo, ['ap']);
      if (!aps.length) return { pass: false, evidence: 'No WAP yet.' };
      const problems = aps.map((ap) => {
        const a = ap.ap!;
        if (!a.ssid.trim()) return `${ap.name} has no SSID.`;
        if (!a.enabled) return `${ap.name}'s radio is off.`;
        if (a.security === 'open')
          return `${ap.name} is open: anyone nearby can join.`;
        if (level === 'strong' && a.security !== 'wpa3')
          return `${ap.name} uses ${a.security.toUpperCase()}, not WPA3.`;
        const min = level === 'strong' ? 12 : 8;
        if (a.password.length < min)
          return `${ap.name}'s password is ${a.password.length} characters (need ${min}+).`;
        if (
          level === 'strong' &&
          !(/[a-z]/i.test(a.password) && /\d/.test(a.password))
        )
          return `${ap.name}'s password needs letters and numbers.`;
        return null;
      });
      const bad = problems.filter(Boolean);
      return {
        pass: !bad.length,
        evidence: bad.length
          ? bad.join(' ')
          : aps
              .map(
                (ap) =>
                  `${ap.name}: "${ap.ap!.ssid}", ${ap.ap!.security.toUpperCase()}`,
              )
              .join(' · '),
      };
    },
  };
}

/** Wireless association exists (n devices of these kinds have joined a WAP). */
export function joinedWifi(kinds: DeviceKind[], n = 1): Check {
  return {
    id: `wifi-${kinds.join('-')}`,
    label: `${n === 1 ? 'A' : n} ${kinds.map((k) => kindName[k]).join('/')}${n === 1 ? ' is' : 's are'} connected to the WAP wirelessly`,
    investigate:
      'Open the device (double-click), use its Wi-Fi app, choose the network name and type the password exactly as set on the WAP.',
    run: (sim, topo) => {
      const ds = of(topo, kinds).filter((d) =>
        d.ifaces.some((i) => i.wireless),
      );
      const assoc = sim.associations();
      const ok = ds.filter((d) => assoc.find((a) => a.client === d.id)?.ok);
      const why = ds
        .filter((d) => !ok.includes(d))
        .map(
          (d) =>
            `${d.name}: ${assoc.find((a) => a.client === d.id)?.reason ?? 'not connected to any network.'}`,
        );
      return {
        pass: ok.length >= n,
        evidence: [
          ok.length
            ? `Connected: ${ok.map((d) => `${d.name} → ${sim.device(assoc.find((a) => a.client === d.id)!.ap!)?.name}`).join(', ')}.`
            : `No ${kinds.map((k) => kindName[k]).join('/')} connected.`,
          ...why,
        ].join(' '),
      };
    },
  };
}

/** Successful file transfer: a file really arrived from another device. */
export function fileTransferred(
  to: DeviceKind[] = COMPUTERS,
  from: DeviceKind[] = COMPUTERS,
): Check {
  return {
    id: 'file-transferred',
    label:
      'A file was transferred over the network from one computer to another',
    investigate:
      'On the sending computer use File Manager to share a folder (or File Transfer to upload), then on the other computer download or check Received Files.',
    run: (_, topo) => {
      for (const d of of(topo, to)) {
        const got = receivedFiles(topo, d.id).filter((f) => {
          const src = topo.devices.find((x) => x.id === f.from!.id);
          return src && from.includes(src.kind);
        });
        if (got.length)
          return {
            pass: true,
            evidence: `${d.name} has ${got.map((f) => `${f.name} (from ${f.from!.name})`).join(', ')}.`,
          };
      }
      return {
        pass: false,
        evidence:
          'No computer has a file that arrived over the network yet. Files you create yourself do not count.',
      };
    },
  };
}

/** Star topology: end devices each connect to one central switch. */
export function starTopology(): Check {
  return {
    id: 'star',
    label:
      'The network is a star: every wired device has its own cable to one central switch',
    investigate:
      'Remove any cable that joins two computers directly, and cable each device to the central switch.',
    run: (_, topo) => {
      const a = analyse(topo);
      const star = a.topology.find(
        (f) => f.status === 'yes' && /^Star/.test(f.label),
      );
      return star
        ? { pass: true, evidence: star.why }
        : {
            pass: false,
            evidence:
              a.topology.map((f) => `${f.label}: ${f.why}`).join(' ') ||
              'No topology yet.',
          };
    },
  };
}

/** Every cable is plugged in. */
export function allCablesPlugged(): Check {
  return {
    id: 'cables-up',
    label: 'Every Ethernet cable is plugged in',
    investigate:
      'A dashed red line is an unplugged cable. Select it and tick “Cable plugged in”, or replace it.',
    run: (_, topo) => {
      const down = topo.links.filter((l) => !l.up);
      const name = (id: string) =>
        topo.devices.find((d) => d.id === id)?.name ?? id;
      return {
        pass: !down.length,
        evidence: down.length
          ? `Unplugged: ${down.map((l) => `${name(l.a.device)} ↔ ${name(l.b.device)}`).join(', ')}.`
          : `${topo.links.length} cables, all plugged in.`,
      };
    },
  };
}

/** The pupil's own traffic taught a switch at least n MAC addresses (live lab). */
export function switchLearned(n: number): Check {
  return {
    id: 'mac-learned',
    label: `Your own tests taught a switch at least ${n} MAC addresses (see its MAC Address Table)`,
    investigate:
      'Double-click the switch and open MAC Address Table. Clear it, then ping between devices and watch it fill.',
    run: (_, topo, ctx) => {
      const live = ctx.live;
      if (!live)
        return { pass: false, evidence: 'Run some tests in the lab first.' };
      const best = of(topo, ['switch'])
        .map((s) => ({ s, rows: live.macRows(s.id) }))
        .sort((a, b) => b.rows.length - a.rows.length)[0];
      if (!best) return { pass: false, evidence: 'No switch yet.' };
      return {
        pass: best.rows.length >= n,
        evidence: `${best.s.name} has learned ${best.rows.length} MAC address(es)${best.rows.length ? `: ${best.rows.map((r) => `${r.mac} on ${r.port}`).join(', ')}` : ''}.`,
      };
    },
  };
}
