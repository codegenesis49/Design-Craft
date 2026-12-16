import { describe, expect, it } from 'vitest';
import {
  duplicateIp,
  pathChallenges,
  plannedChallenges,
  startingNetwork,
  unplugOne,
} from '../networkcraft/engine/pathways';
import { assess } from '../networkcraft/engine/scenarios';
import { Simulator } from '../networkcraft/engine/sim';
import { downloadFile, uploadFile } from '../networkcraft/engine/files';
import {
  connect,
  createDevice,
  emptyTopology,
  setIface,
  updateDevice,
} from '../networkcraft/engine/devices';
import type { Topology } from '../networkcraft/engine/types';

const ch = (id: string) => pathChallenges.find((c) => c.id === id)!;

/** A live lab where the pupil has pinged between every pair. */
function liveAfterPings(t: Topology) {
  const live = new Simulator(structuredClone(t));
  const hosts = t.devices.filter((d) => d.ifaces.some((i) => i.ip));
  for (const a of hosts)
    for (const b of hosts)
      if (a !== b) live.ping(a.id, b.ifaces.find((i) => i.ip)!.ip!);
  return live;
}

describe('pathways', () => {
  it('lists 40 challenges in four pathways, numbered 1 to 40', () => {
    const all = [
      ...pathChallenges.map((c) => c.number),
      ...plannedChallenges.map((c) => c.number),
    ].sort((a, b) => a - b);
    expect(all).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    expect(pathChallenges.find((c) => c.number === 11)!.pathway).toBe(
      'Network Administrator',
    );
    expect(plannedChallenges[0].pathway).toBe('Network Engineer');
    expect(plannedChallenges[19].pathway).toBe('Network Specialist');
  });

  it('every playable challenge has 3–5 quiz questions, hints and requirements', () => {
    for (const c of pathChallenges) {
      expect(c.quiz.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.quiz.length, c.id).toBeLessThanOrEqual(5);
      expect(c.hints.length, c.id).toBeGreaterThan(0);
      expect(c.requirements.length, c.id).toBeGreaterThan(1);
      expect(c.checks.length, c.id).toBeGreaterThan(1);
    }
  });

  it('every solution passes all of its checks', () => {
    for (const c of pathChallenges) {
      const t = c.solution();
      for (const r of assess(t, c.checks, { live: liveAfterPings(t) }))
        expect(r.pass, `${c.id}: ${r.label}: ${r.evidence}`).toBe(true);
    }
  });

  it('every starter needs work (fails at least one check)', () => {
    for (const c of pathChallenges) {
      const t = c.starter();
      const r = assess(t, c.checks, { live: new Simulator(t) });
      expect(
        r.some((x) => !x.pass),
        `${c.id} starter already passes`,
      ).toBe(true);
    }
  });

  it('a challenge extends a copy of the previous submission, and never changes it', () => {
    const mine = ch('tech-01').solution();
    mine.devices[1].name = 'My-Own-PC';
    const progress = {
      'tech-01': {
        attempts: [],
        hints: 0,
        submitted: { at: '', passed: 7, total: 7, topology: mine },
      },
    };
    const s = startingNetwork(ch('tech-02'), progress);
    expect(s.from).toBe('previous');
    expect(s.topology.devices.some((d) => d.name === 'My-Own-PC')).toBe(true);
    s.topology.devices[1].name = 'changed';
    expect(mine.devices[1].name).toBe('My-Own-PC');
    // Without a submission the pupil gets a working starter instead.
    const fresh = startingNetwork(ch('tech-02'), {});
    expect(fresh.from).toBe('starter');
    for (const r of assess(fresh.topology, ch('tech-01').checks))
      expect(r.pass, r.label).toBe(true);
  });

  it('troubleshooting challenges inject a real fault into the pupil network', () => {
    const t = ch('tech-08').solution();
    expect(
      assess(unplugOne(t), ch('tech-09').checks).some((r) => !r.pass),
    ).toBe(true);
    expect(
      assess(duplicateIp(t), ch('tech-10').checks).some((r) => !r.pass),
    ).toBe(true);
  });
});

describe('challenge 1 accepts any valid design and rejects broken ones', () => {
  function lan(a: string, b: string, cableBoth = true) {
    let t = emptyTopology();
    const p1 = setIface(createDevice('pc', 'Alpha', 0, 0, 'x1'), 'x1-0', {});
    void p1;
    const d1 = createDevice('pc', 'Alpha', 0, 0, 'x1');
    const d2 = createDevice('pc', 'Beta', 0, 0, 'x2');
    const sw = createDevice('switch', 'Core', 0, 0, 'xs');
    t = { ...t, devices: [d1, d2, sw] };
    t = updateDevice(t, 'x1', (d) =>
      setIface(d, d.ifaces[0].id, { ip: a, mask: '255.255.255.0' }),
    );
    t = updateDevice(t, 'x2', (d) =>
      setIface(d, d.ifaces[0].id, { ip: b, mask: '255.255.255.0' }),
    );
    t = connect(t, 'x1', 'xs') as Topology;
    if (cableBoth) t = connect(t, 'x2', 'xs') as Topology;
    return t;
  }
  const fails = (t: Topology) =>
    assess(t, ch('tech-01').checks)
      .filter((r) => !r.pass)
      .map((r) => r.id);

  it('passes with other names and another subnet', () => {
    expect(fails(lan('10.0.0.5', '10.0.0.6'))).toEqual([]);
  });
  it('fails on different subnets, duplicates and a missing cable', () => {
    expect(fails(lan('192.168.1.10', '192.168.2.10'))).toContain('same-subnet');
    expect(fails(lan('192.168.1.10', '192.168.1.10'))).toContain('unique-ip');
    expect(fails(lan('192.168.1.10', '192.168.1.11', false))).toContain(
      'cabled-pc',
    );
  });
});

describe('challenge 2 wireless', () => {
  it('wrong wireless password prevents association and fails the challenge', () => {
    const t = ch('tech-02').solution();
    const bad = updateDevice(t, 'lap1', (d) => ({
      ...d,
      wifi: { ssid: 'OfficeWiFi', password: 'wrong' },
    }));
    const r = assess(bad, ch('tech-02').checks);
    expect(r.find((x) => x.id === 'wifi-laptop')!.pass).toBe(false);
    expect(r.find((x) => x.id === 'wifi-laptop')!.evidence).toMatch(
      /password/i,
    );
  });
  it('a WAP that is not cabled to the switch fails', () => {
    const t = ch('tech-02').solution();
    const cut = {
      ...t,
      links: t.links.filter(
        (l) => l.a.device !== 'wap1' && l.b.device !== 'wap1',
      ),
    };
    expect(
      assess(cut, ch('tech-02').checks).find((x) => x.id === 'wap-wired')!.pass,
    ).toBe(false);
  });
});

describe('file transfer', () => {
  const base = () => {
    const t = ch('tech-02').solution();
    return updateDevice(t, 'pc1', (d) => ({
      ...d,
      sharing: {
        enabled: true,
        folders: [
          { name: 'Shared', files: [{ name: 'Report.txt', text: 'hello' }] },
        ],
      },
    }));
  };

  it('a download really creates the file on the receiving device, with its origin', () => {
    const t = base();
    const sim = new Simulator(t);
    const r = downloadFile(t, sim, 'pc2', 'Desktop-1', 'Shared', 'Report.txt');
    expect(r.outcome.ok).toBe(true);
    const got = r.topology.devices
      .find((d) => d.id === 'pc2')!
      .files!.find(
        (f) => f.name === 'Report.txt' && f.folder === 'Received Files',
      );
    expect(got?.text).toBe('hello');
    expect(got?.from?.id).toBe('pc1');
    expect(
      r.outcome.events.some(
        (e) => e.kind === 'frame-forwarded' || e.kind === 'frame-flooded',
      ),
    ).toBe(true);
    expect(assess(r.topology, ch('tech-03').checks).every((x) => x.pass)).toBe(
      true,
    );
  });

  it('a failed transfer creates no destination file', () => {
    const t = unplugOne(base());
    const sim = new Simulator(t);
    const r = downloadFile(
      t,
      sim,
      'pc2',
      '192.168.1.10',
      'Shared',
      'Report.txt',
    );
    expect(r.outcome.ok).toBe(false);
    expect(r.topology).toBe(t);
    expect(
      assess(t, ch('tech-03').checks).find((x) => x.id === 'file-transferred')!
        .pass,
    ).toBe(false);
  });

  it('upload needs a read & write folder and then writes into the destination', () => {
    const t = base();
    const file = { name: 'Notes.txt', text: 'from desktop 2' };
    const denied = uploadFile(
      t,
      new Simulator(t),
      'pc2',
      'Desktop-1',
      'Shared',
      file,
    );
    expect(denied.outcome.ok).toBe(false);
    expect(denied.outcome.failure).toBe('access-denied');
    expect(denied.topology).toBe(t);
    const rw = updateDevice(t, 'pc1', (d) => ({
      ...d,
      sharing: {
        ...d.sharing!,
        folders: d.sharing!.folders.map((f) => ({
          ...f,
          access: 'readwrite' as const,
        })),
      },
    }));
    const ok = uploadFile(
      rw,
      new Simulator(rw),
      'pc2',
      'Desktop-1',
      'Shared',
      file,
    );
    expect(ok.outcome.ok).toBe(true);
    const stored = ok.topology.devices
      .find((d) => d.id === 'pc1')!
      .sharing!.folders[0].files.find((f) => f.name === 'Notes.txt');
    expect(stored?.from?.id).toBe('pc2');
  });

  it('a file the pupil typed themselves does not count as transferred', () => {
    const t = updateDevice(base(), 'pc2', (d) => ({
      ...d,
      files: [
        ...(d.files ?? []),
        {
          name: 'Report.txt',
          text: 'hello',
          folder: 'Received Files' as const,
        },
      ],
    }));
    expect(
      assess(t, ch('tech-03').checks).find((x) => x.id === 'file-transferred')!
        .pass,
    ).toBe(false);
  });
});

describe('switch learning and ARP', () => {
  it('learns source MACs, floods unknown destinations, forwards known ones, and keeps ARP separate', () => {
    const t = ch('tech-01').solution();
    const sim = new Simulator(t);
    const r = sim.ping('pc1', '192.168.1.11');
    expect(r.ok).toBe(true);
    const kinds = r.events.map((e) => e.kind);
    expect(kinds).toContain('arp-request');
    expect(kinds).toContain('arp-reply');
    expect(kinds).toContain('frame-flooded');
    expect(kinds).toContain('frame-forwarded');
    expect(kinds.indexOf('frame-flooded')).toBeLessThan(
      kinds.lastIndexOf('frame-forwarded'),
    );
    const table = sim.macRows('sw1');
    const macs = t.devices
      .filter((d) => d.kind === 'pc')
      .map((d) => d.ifaces[0].mac);
    expect(table.map((x) => x.mac).sort()).toEqual([...macs].sort());
    // ARP cache maps IP to MAC on the host; the switch maps MAC to port.
    expect(sim.arpRows('pc1').some((x) => x.ip === '192.168.1.11')).toBe(true);
    sim.clearMacTable('sw1');
    expect(sim.macRows('sw1')).toEqual([]);
  });
});

describe('switch activity log', () => {
  it('counts learning, flooding and forwarding at the switch only', async () => {
    const { recordSwitchEvents } = await import('../networkcraft/SwitchWindow');
    const c = pathChallenges.find((x) => x.id === 'tech-01')!;
    const topo = c.solution();
    const sim = new Simulator(topo);
    const pcs = topo.devices.filter((d) => d.kind === 'pc');
    const o = sim.ping(pcs[0].id, pcs[1].ifaces[0].ip!);
    const r = recordSwitchEvents(topo, o.events, 'ping', {}, {});
    const sw = topo.devices.find((d) => d.kind === 'switch')!;
    expect(Object.keys(r.stats)).toEqual([sw.id]);
    expect(r.stats[sw.id].learned).toBe(2);
    expect(r.stats[sw.id].flooded).toBeGreaterThan(0);
    expect(r.stats[sw.id].forwarded).toBeGreaterThan(0);
    expect(r.log[sw.id].every((e) => e.test === 'ping')).toBe(true);
  });
});
