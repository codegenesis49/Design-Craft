import {
  site,
  portal,
  login,
  message,
  trials,
  prepare,
  starter,
  solution,
  direct,
} from './branch';
import type { PathChallenge } from './pathways';
import type { Check } from './scenarios';
import { Simulator, type Outcome } from './sim';
import { uniqueAddresses, wapSecured } from './requirements';
import { quiz } from './questions';

const task: Record<number, [string, string, string, string]> = {
  21: [
    'Ethernet IP',
    'Atlas has opened two offices. Finish the cabling and keep the LANs separate.',
    'Connect West PC to West switch and Atlas services to East switch.',
    'Ping each local neighbour. No router is needed yet.',
  ],
  22: [
    'IP ICMP',
    'Both teams now share a building. Route traffic between the two subnets.',
    'Enter the local router interface for each office in the gateway fields.',
    'West uses 10.1.0.1 and East uses 10.2.0.1. Test both directions.',
  ],
  23: [
    'WAN IP',
    'East has moved off site. Restore communication over the new serial link.',
    'Set a next hop on each router for the opposite office.',
    'West sends to 172.16.0.2 and East returns via 172.16.0.1. Advanced options exposes masks.',
  ],
  24: [
    'SMTP TCP',
    'Send an opening notice from West PC to the East mailbox.',
    'Double-click West PC and compose a message in Email Client to east@atlas.example.',
    'The configured mail server is 10.2.0.10. Check delivery in the East mailbox.',
  ],
  25: [
    'FTP TCP',
    'Bring the East office plan to West PC using FTP.',
    'In West PC File Transfer choose FTP and connect to 10.2.0.10 as staff with password atlas.',
    'Download Plan.txt. A successful login alone does not copy it.',
  ],
  26: [
    'TCP IP Ethernet',
    'Follow a single message through all four layers. Identify what changes at each router.',
    'Run TCP 16 and compare two frame events either side of a router.',
    'Expand the packet inspector. Compare the application, ports, IP addresses and link addresses.',
  ],
  27: [
    'TCP IP',
    'The same memo must travel in smaller frames. Compare two segment sizes.',
    'Run both byte sizes. Compare part counts in the event log.',
    'Each chunk gets a transport header, IP addresses and a local frame.',
  ],
  28: [
    'TCP',
    'Recover an out-of-order message after part two disappears.',
    'Run TCP loss. Step through the ACK events, retransmission and final message.',
    'The first four bytes start at zero. ACK identifies the first missing byte.',
  ],
  29: [
    'TCP UDP',
    'Compare reliable delivery and datagrams over the same unreliable path.',
    'Run both loss demonstrations. Compare the final text and the number of retries.',
    'Look for a gap in the received text. The UDP application has no recovery logic.',
  ],
  30: [
    'WAN IP',
    'The direct line has failed. Restore service via a third router while keeping the original cable.',
    'Install the relay. Leave the direct cable unplugged and set both next hops to relay interfaces.',
    'Relay addresses are 172.17.0.2 towards West and 172.18.0.2 towards East.',
  ],
  31: [
    'DNS UDP',
    'West can reach the server by IP but atlas.example fails. Repair name resolution.',
    'Compare ping and nslookup on West PC. Inspect its DNS setting.',
    'Atlas services at 10.2.0.10 hosts the DNS record.',
  ],
  32: [
    'SMTP TCP',
    'Outgoing mail has stopped. Restore delivery to East.',
    'Check the mail service on Atlas services. Send a test from West.',
    'SMTP accepts outgoing messages. The incoming service is separate.',
  ],
  33: [
    'IMAP TCP',
    'East cannot synchronise its inbox. Restore server-based reading.',
    'Inspect Atlas services mail settings and check the East PC inbox.',
    'IMAP should leave the original on the server.',
  ],
  34: [
    'IP ICMP',
    'West PC can reach its neighbour but no remote services. Repair its route.',
    'Compare its gateway with West studio. Inspect the local router interface.',
    'The West gateway must be on 10.1.0.0/24.',
  ],
  35: [
    'Wi-Fi WPA2',
    'Reconnect the Visitor phone to secured West Wi-Fi and verify remote access.',
    'Compare the phone profile and the radio settings. Keep encryption on.',
    'The supplied Atlas network uses the fictional passphrase atlas-lab.',
  ],
  36: [
    'HTTP HTTPS',
    'Inspect the public and protected versions of the Atlas page.',
    'Run HTTP and HTTPS. Select response frames to compare application data and ports.',
    'The simulation represents encrypted data with a label. IP addresses remain visible.',
  ],
  37: [
    'HTTPS FTP',
    'Audit the fictional Atlas network. Only secure web browsing should be allowed for this test.',
    'Replay the two requests. Identify the transfer that crosses the WAN against policy.',
    'Compare the file transfer with the permitted secure page.',
  ],
  38: [
    'FTP HTTP HTTPS',
    'Apply the Atlas policy at the West router. Keep the secure portal available.',
    'Block plain web and FTP. Keep DNS, email and secure web available.',
    'Check destination ports 80, 21 and 443. A stopped service is not a firewall block.',
  ],
  39: [
    'DNS HTTPS FTP',
    'The portal stopped after a policy edit. Capture the denial, repair the rules and retest.',
    'Run HTTPS before editing. Read the firewall event, repair the policy and run all three probes.',
    'If you missed the evidence, restart. Allow 443, block 80 and 21.',
  ],
  40: [
    'WAN DNS SMTP HTTPS',
    'Open a sales desk. Build its network connection, restore secure web service and enforce policy.',
    'Add another PC on the West switch. Give it a free West address, gateway and DNS. Restore HTTPS on Atlas services.',
    'Try 10.1.0.30/24, gateway 10.1.0.1 and DNS 10.2.0.10. Deny HTTP and FTP. Retest mail and mobile access.',
  ],
};
function check(id: string, label: string, run: Check['run']): Check {
  return {
    id,
    label,
    run,
    investigate: 'Use the guide and inspect the simulated traffic.',
  };
}
const verdict = (pass: boolean, evidence: string) => ({ pass, evidence });
const test = (
  id: string,
  label: string,
  fn: (s: Simulator) => Outcome,
  denied = false,
) =>
  check(id, label, (s) => {
    const o = fn(s);
    return verdict(
      denied
        ? o.events.some(
            (e) => e.kind === 'packet-dropped' && e.protocol === 'Firewall',
          )
        : o.ok,
      o.message,
    );
  });
const web = test('secure', 'Secure portal by name', (s) =>
  s.browse('desk', 'https://' + site),
);
const smtp = test('smtp', 'SMTP delivery', (s) => s.sendMail('desk', message));
const ftp = (deny = false) =>
  test(
    'ftp',
    deny ? 'Firewall denies FTP' : 'FTP download works',
    (s) => s.ftpGet('desk', portal, login.user, login.password, 'Plan.txt'),
    deny,
  );
const http = (deny = false) =>
  test(
    'web',
    deny ? 'Firewall denies HTTP' : 'Plain page loads',
    (s) => s.browse('desk', 'http://' + site),
    deny,
  );
const policy = [
  web,
  http(true),
  ftp(true),
  smtp,
  test('sync', 'IMAP accessible from West', (s) => s.fetchMail('desk')),
];
const phone = test('phone', 'Phone reaches East', (s) =>
  s.ping('mobile', portal),
);
const dns = check('dns', 'Resolve atlas.example', (s) => {
  const r = s.nslookup('desk', site);
  return verdict(r.ok && r.address === portal, r.message);
});
const wan = check('wan', 'Two routers carry traffic', (s) => {
  const r = s.ping('desk', portal);
  const hops = new Set(
    r.events.filter((e) => e.kind === 'packet-routed').map((e) => e.at),
  );
  return verdict(
    r.ok && hops.size >= 2,
    hops.size + ' router(s). ' + r.message,
  );
});
function criteria(n: number): Check[] {
  const spec = trials[n];
  const study = spec
    ? [
        ...spec.runs.map((run) =>
          check(run, run, (_, t) => {
            const ok = !!t.study?.runs.includes(run);
            return verdict(
              ok,
              ok ? 'Recorded in the simulation.' : 'Collect this trace.',
            );
          }),
        ),
        check('interpret', 'Interpret evidence', (_, t) => {
          const a = t.study?.answer;
          return verdict(
            a === spec.correct,
            a === spec.correct
              ? 'Evidence matches.'
              : 'Review the trace and select an answer.',
          );
        }),
      ]
    : [];
  switch (n) {
    case 21:
      return [
        test('west', 'West LAN', (s) => s.ping('desk', '10.1.0.11')),
        test('east', 'East LAN', (s) => s.ping('east', portal)),
        check('separate', 'Separate LANs', (s, t) => {
          const seen = new Set(['desk']);
          const links = s.activeLinks();
          for (let i = 0; i < t.devices.length; i++)
            for (const { a, b } of links)
              if (seen.has(a.device) || seen.has(b.device)) {
                seen.add(a.device);
                seen.add(b.device);
              }
          return verdict(
            !seen.has('east') &&
              seen.has('ws') &&
              t.devices.some((d) => d.id === 'es' && !seen.has(d.id)),
            'West reaches ' + seen.size + ' devices by cable or radio.',
          );
        }),
        uniqueAddresses(),
      ];
    case 22:
      return [
        test('east', 'West to East', (s) => s.ping('desk', portal)),
        test('west', 'East to West', (s) => s.ping('east', '10.1.0.11')),
        uniqueAddresses(),
      ];
    case 23:
      return [
        wan,
        test('return', 'East to West', (s) => s.ping('east', '10.1.0.11')),
      ];
    case 24:
      return [
        wan,
        smtp,
        check('sent', 'Notice delivered', (s) => {
          const sent = s.device('desk')?.email?.sent ?? [];
          const mail =
            s
              .device('hub')
              ?.services?.mail?.mailboxes.find((b) => b.user === 'east')
              ?.mail ?? [];
          const ok = sent.some(
            (m) =>
              m.to === message.to &&
              mail.some((x) => x.id === m.id && x.from === m.from),
          );
          return verdict(
            ok,
            ok
              ? 'Matching sent and delivered copies.'
              : 'Send from West PC to ' + message.to,
          );
        }),
      ];
    case 25:
      return [
        wan,
        ftp(),
        check('copy', 'Plan on West PC', (s) =>
          verdict(
            !!s
              .device('desk')
              ?.files?.some(
                (f) =>
                  f.name === 'Plan.txt' &&
                  f.from?.id === 'hub' &&
                  f.from.via === 'FTP' &&
                  f.text === 'Open at noon',
              ),
            'Look in the receiving folder on West PC.',
          ),
        ),
      ];
    case 30:
      return [
        wan,
        check('mesh', 'Alternate path under failure', (_, t) => {
          const down = direct(t, false);
          const r = new Simulator(down).ping('desk', portal);
          const realLink = down.links.some(
            (l) => [l.a.device, l.b.device].sort().join('/') === 'eastR/westR',
          );
          const routers = new Set(
            r.events.filter((e) => e.kind === 'packet-routed').map((e) => e.at),
          );
          return verdict(
            realLink && r.ok && routers.size >= 3,
            routers.size + ' routers with direct link down. ' + r.message,
          );
        }),
      ];
    case 31:
      return [dns, web];
    case 32:
      return [wan, smtp];
    case 33:
      return [
        smtp,
        check('read', 'Read East inbox with IMAP', (s) => {
          const r = s.fetchMail('east');
          return verdict(
            r.ok && r.protocol === 'IMAP' && !!r.mail?.length,
            r.message,
          );
        }),
      ];
    case 34:
      return [wan, dns, web];
    case 35:
      return [wapSecured(), phone];
    case 36:
      return [http(), web, ...study];
    case 37:
      return [web, ftp(), ...study];
    case 38:
      return policy;
    case 39:
      return [...study, ...policy];
    case 40:
      return [
        uniqueAddresses(),
        wan,
        phone,
        ...policy,
        check('sales', 'New West PC loads portal', (s, t) => {
          const ok = t.devices.find(
            (d) =>
              d.kind === 'pc' &&
              !['desk', 'print', 'east'].includes(d.id) &&
              d.ifaces.some((i) => i.ip?.startsWith('10.1.0.')) &&
              s.browse(d.id, 'https://' + site).ok,
          );
          return verdict(
            !!ok,
            ok
              ? ok.name + ' reached the secure portal.'
              : 'Check the new PC cable, gateway and DNS.',
          );
        }),
      ];
    default:
      return [wan, ...study];
  }
}

export function commission(n: number, title: string): PathChallenge {
  const [tags, question, step, hint] = task[n];
  const id = (i: number) => (i <= 30 ? 'engineer-' : 'specialist-') + i;
  const checks = criteria(n);
  return {
    number: n,
    title,
    id: id(n),
    pathway: n <= 30 ? 'Network Engineer' : 'Network Specialist',
    summary: question,
    question,
    difficulty: 'Advanced',
    xp: n === 40 ? 400 : 220,
    protocols: tags.split(' '),
    scenario: 'Atlas Studio · ' + question,
    objectives: quiz(n).map((q) => q.q),
    requirements: [step, ...checks.map((c) => c.label)],
    guide: [step, hint, 'Use Test Network to see diagnostic evidence.'],
    checks,
    hints: [step, hint],
    quiz: quiz(n),
    extends: n === 21 ? undefined : id(n - 1),
    prepare: (t) => prepare(n, t),
    starter: () => starter(n),
    solution: () => solution(n),
  };
}
