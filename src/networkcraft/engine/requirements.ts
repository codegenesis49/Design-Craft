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

// ---------------------------------------------------------------------------
// Network Administrator requirements: sharing, servers and services.

const servers = (topo: Topology) => of(topo, ['server']);
const clients = (topo: Topology) =>
  of(topo, COMPUTERS).filter((d) => addressOf(d)?.ip);

/** Files a device holds that arrived from another device of the given kinds. */
function arrivals(topo: Topology, d: Device, fromKinds: DeviceKind[]) {
  return receivedFiles(topo, d.id).filter((f) => {
    const src = topo.devices.find((x) => x.id === f.from!.id);
    return src && fromKinds.includes(src.kind);
  });
}

/** Peer-to-peer: two computers share folders and each has received a file from another computer. */
export function peerToPeerSharing(): Check {
  return {
    id: 'p2p',
    label:
      'At least two computers share a folder and have each received a file from another computer (peer-to-peer)',
    investigate:
      'Turn on sharing on two computers (File Manager, Share in…), then download a file on each one from the other.',
    run: (_, topo) => {
      const sharing = of(topo, COMPUTERS).filter(
        (d) => d.sharing?.enabled && d.sharing.folders.length,
      );
      const both = sharing.filter((d) => arrivals(topo, d, COMPUTERS).length);
      return both.length >= 2
        ? {
            pass: true,
            evidence: `${both.map((d) => `${d.name} shares and received ${arrivals(topo, d, COMPUTERS)[0].name} from ${arrivals(topo, d, COMPUTERS)[0].from!.name}`).join('; ')}.`,
          }
        : {
            pass: false,
            evidence: `${sharing.length} computer(s) share folders; ${both.length} of them also received a file from another computer (need 2).`,
          };
    },
  };
}

/** Centralised storage: a server's writable shared folder holds files uploaded by several computers. */
export function centralStorage(n = 2): Check {
  return {
    id: 'central-storage',
    label: `A file server stores files uploaded by at least ${n} different computers`,
    investigate:
      'Add a File server, make its shared folder read & write, then use File Transfer (Upload) from different computers.',
    run: (_, topo) => {
      for (const s of servers(topo)) {
        if (!s.sharing?.enabled) continue;
        const uploaders = new Set(
          s.sharing.folders
            .flatMap((f) => f.files)
            .filter((f) => f.from && f.from.id !== s.id)
            .map((f) => f.from!.name),
        );
        if (uploaders.size >= n)
          return {
            pass: true,
            evidence: `${s.name} holds files from ${[...uploaders].join(', ')}.`,
          };
      }
      return {
        pass: false,
        evidence: `No file server holds uploads from ${n} different computers yet.`,
      };
    },
  };
}

/** Client-server: several computers downloaded a file from a server. */
export function clientsDownloaded(n = 3): Check {
  return {
    id: 'clients-downloaded',
    label: `At least ${n} computers have downloaded a file from a server`,
    investigate:
      'On each computer open File Transfer, connect to the server and download a file.',
    run: (_, topo) => {
      const got = of(topo, COMPUTERS).filter(
        (d) => arrivals(topo, d, ['server']).length,
      );
      return {
        pass: got.length >= n,
        evidence: got.length
          ? `${got.map((d) => d.name).join(', ')} downloaded from a server (need ${n}).`
          : 'No computer has downloaded a file from a server yet.',
      };
    },
  };
}

/** One device received files both from a peer and uploaded to a server (hybrid use). */
export function hybridUse(kinds: DeviceKind[] = COMPUTERS): Check {
  return {
    id: 'hybrid',
    label: `One ${kinds.map((k) => kindName[k]).join('/')} has used both models: it received a file from another computer and uploaded a file to a server`,
    investigate:
      'Pick one computer: download a file from another computer’s shared folder, then upload a file to the file server.',
    run: (_, topo) => {
      for (const d of of(topo, kinds)) {
        const peer = arrivals(topo, d, COMPUTERS);
        const uploaded = servers(topo).some((s) =>
          receivedFiles(topo, s.id).some((f) => f.from!.id === d.id),
        );
        if (peer.length && uploaded)
          return {
            pass: true,
            evidence: `${d.name} received ${peer[0].name} from ${peer[0].from!.name} (peer-to-peer) and uploaded to a server (client-server).`,
          };
      }
      return {
        pass: false,
        evidence: 'No single computer has done both yet.',
      };
    },
  };
}

/** Every computer gets a web page from a web server (by IP address, or by name). */
export function webReachable(byName: boolean): Check {
  return {
    id: byName ? 'web-name' : 'web-ip',
    label: byName
      ? 'Every computer opens the intranet by its domain name (DNS works)'
      : 'Every computer opens the web server’s home page by its IP address',
    investigate: byName
      ? 'Add a DNS server with a record (name → web server IP), turn DNS on, and set each computer’s DNS server address.'
      : 'Turn on HTTP on the server and check its address, then try http://<server IP> in the Web Browser.',
    run: (sim, topo) => {
      const web = servers(topo).find((s) => s.services?.http?.enabled);
      if (!web)
        return { pass: false, evidence: 'No server has HTTP switched on.' };
      const webIp = addressOf(web)?.ip;
      let host = webIp ?? '';
      if (byName) {
        const rec = servers(topo)
          .filter((s) => s.services?.dns?.enabled)
          .flatMap((s) => s.services!.dns!.records)
          .find((r) => r.ip === webIp && r.name);
        if (!rec)
          return {
            pass: false,
            evidence: `No DNS server has a record pointing at ${web.name} (${webIp ?? 'no IP'}).`,
          };
        host = rec.name;
      }
      const cs = clients(topo);
      if (!cs.length)
        return { pass: false, evidence: 'No computers have IP addresses.' };
      for (const c of cs) {
        const r = sim.browse(c.id, `http://${host}/`);
        if (!r.ok)
          return {
            pass: false,
            evidence: `${c.name} → http://${host}: ${r.message}`,
          };
      }
      return {
        pass: true,
        evidence: `${cs.length} computer(s) loaded http://${host} from ${web.name}.`,
      };
    },
  };
}

/** A mail server is set up with SMTP and mailboxes. */
export function mailServer(n = 2): Check {
  return {
    id: 'mail-server',
    label: `An email server runs SMTP for a domain and has at least ${n} mailboxes with passwords`,
    investigate:
      'Add an Email server, set its domain, keep SMTP on and add mailboxes (user name and password).',
    run: (_, topo) => {
      const m = servers(topo).find((s) => s.services?.mail?.enabled);
      const mail = m?.services?.mail;
      if (!m || !mail)
        return { pass: false, evidence: 'No server has the email service on.' };
      const boxes = mail.mailboxes.filter((b) => b.user && b.password);
      const ok = mail.smtp && !!mail.domain && boxes.length >= n;
      return {
        pass: ok,
        evidence: `${m.name}: domain ${mail.domain || 'not set'}, SMTP ${mail.smtp ? 'on' : 'off'}, ${boxes.length} mailbox(es).`,
      };
    },
  };
}

const sentMail = (topo: Topology) =>
  topo.devices.flatMap((d) => (d.email?.sent ?? []).map((m) => ({ d, m })));
const stored = (topo: Topology) =>
  servers(topo).flatMap((s) =>
    (s.services?.mail?.mailboxes ?? []).flatMap((b) =>
      b.mail.map((m) => ({ s, b, m })),
    ),
  );
const inboxes = (topo: Topology) =>
  topo.devices.flatMap((d) => (d.email?.inbox ?? []).map((m) => ({ d, m })));

/** An email sent with SMTP reached a mailbox. */
export function mailDelivered(): Check {
  return {
    id: 'mail-delivered',
    label:
      'An email sent from a computer was delivered to another person’s mailbox',
    investigate:
      'Set up the Email Client account (address, password, mail server), then send an email to another mailbox on the server.',
    run: (_, topo) => {
      const ids = new Set([
        ...stored(topo).map((x) => x.m.id),
        ...inboxes(topo).map((x) => x.m.id),
      ]);
      const hit = sentMail(topo).find(
        (x) => ids.has(x.m.id) && x.m.to !== x.m.from,
      );
      return hit
        ? {
            pass: true,
            evidence: `${hit.d.name} sent “${hit.m.subject}” to ${hit.m.to}, and it was delivered.`,
          }
        : {
            pass: false,
            evidence:
              'No delivered email found. Emails that failed to send are not stored.',
          };
    },
  };
}

/** Mail read with IMAP on at least n devices while it stays on the server. */
export function imapRead(n = 2): Check {
  return {
    id: 'imap-read',
    label: `The same email was read with IMAP on ${n} devices and is still on the server`,
    investigate:
      'Set the same account on two devices with Incoming mail = IMAP, then press Check mail on both.',
    run: (_, topo) => {
      for (const { s, m } of stored(topo)) {
        const readers = inboxes(topo).filter(
          (x) => x.m.id === m.id && x.m.via === 'IMAP',
        );
        if (readers.length >= n)
          return {
            pass: true,
            evidence: `“${m.subject}” is still on ${s.name} and was read on ${readers.map((x) => x.d.name).join(' and ')}.`,
          };
      }
      return {
        pass: false,
        evidence: `No email has been read with IMAP on ${n} devices yet.`,
      };
    },
  };
}

/** Mail downloaded with POP3 and removed from the server. */
export function pop3Read(): Check {
  return {
    id: 'pop3-read',
    label: 'An email was downloaded with POP3 and is no longer on the server',
    investigate:
      'Set an account to Incoming mail = POP3, send it an email, then press Check mail.',
    run: (_, topo) => {
      const onServer = new Set(stored(topo).map((x) => x.m.id));
      const hit = inboxes(topo).find(
        (x) => x.m.via === 'POP3' && !onServer.has(x.m.id),
      );
      return hit
        ? {
            pass: true,
            evidence: `${hit.d.name} downloaded “${hit.m.subject}” with POP3; the server no longer has it.`,
          }
        : {
            pass: false,
            evidence: 'No email has been downloaded with POP3 yet.',
          };
    },
  };
}

/** Every device with an email account can log in and read its mailbox now. */
export function mailboxesWork(): Check {
  return {
    id: 'mail-login',
    label:
      'Every device with an email account can connect and read its mailbox',
    investigate:
      'Check the address, password and mail server in Account settings, and that IMAP/POP3 is on at the server.',
    run: (sim, topo) => {
      const users = topo.devices.filter((d) => d.email?.address);
      if (!users.length)
        return {
          pass: false,
          evidence: 'No device has an email account set up.',
        };
      for (const d of users) {
        const r = sim.fetchMail(d.id);
        if (!r.ok) return { pass: false, evidence: `${d.name}: ${r.message}` };
      }
      return {
        pass: true,
        evidence: `${users.map((d) => `${d.name} (${d.email!.incoming})`).join(', ')} can read mail.`,
      };
    },
  };
}

/** An FTP server is running with an account. */
export function ftpServer(): Check {
  return {
    id: 'ftp-server',
    label:
      'An FTP server is running with at least one user account and allows uploads',
    investigate:
      'Add an FTP server (or turn on FTP on a server), add a user name and password and tick Allow uploads.',
    run: (_, topo) => {
      const s = servers(topo).find((x) => x.services?.ftp?.enabled);
      const ftp = s?.services?.ftp;
      if (!s || !ftp) return { pass: false, evidence: 'No server has FTP on.' };
      const users = ftp.users.filter((u) => u.user && u.password);
      return {
        pass: users.length > 0 && ftp.allowUpload,
        evidence: `${s.name}: ${users.length} FTP user(s), uploads ${ftp.allowUpload ? 'allowed' : 'not allowed'}.`,
      };
    },
  };
}

/** Files moved by FTP in both directions. */
export function ftpTransfers(): Check {
  return {
    id: 'ftp-transfers',
    label: 'A computer downloaded a file by FTP and uploaded a file by FTP',
    investigate:
      'In File Transfer choose FTP, log in with the FTP user, then Download one file and Upload another.',
    run: (_, topo) => {
      const down = of(topo, COMPUTERS).flatMap((d) =>
        receivedFiles(topo, d.id)
          .filter((f) => f.from?.via === 'FTP')
          .map((f) => `${d.name} downloaded ${f.name}`),
      );
      const up = servers(topo).flatMap((s) =>
        (s.services?.ftp?.files ?? [])
          .filter((f) => f.from?.via === 'FTP' && f.from.id !== s.id)
          .map((f) => `${f.from!.name} uploaded ${f.name} to ${s.name}`),
      );
      return {
        pass: down.length > 0 && up.length > 0,
        evidence:
          [...down, ...up].join('; ') || 'No files have moved by FTP yet.',
      };
    },
  };
}
