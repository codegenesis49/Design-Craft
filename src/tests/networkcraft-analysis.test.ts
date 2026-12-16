import { describe, expect, it } from 'vitest';
import { analyse } from '../networkcraft/engine/analysis';
import { templates } from '../networkcraft/engine/templates';
import { assess } from '../networkcraft/engine/scenarios';
import { Simulator } from '../networkcraft/engine/sim';
import {
  connect,
  createDevice,
  emptyTopology,
  updateDevice,
} from '../networkcraft/engine/devices';
import type { Topology } from '../networkcraft/engine/types';

const tpl = (id: string) => templates.find((t) => t.id === id)!;
const labels = (fs: { label: string; status: string }[]) =>
  fs.filter((f) => f.status === 'yes').map((f) => f.label);

describe('templates', () => {
  it('every template loads a working network that passes its own checks', () => {
    for (const t of templates) {
      const results = assess(t.build(), t.checks);
      for (const r of results)
        expect(r.pass, `${t.id}: ${r.label}: ${r.evidence}`).toBe(true);
    }
  });

  it('every fault breaks at least one check, and Build mode starts unsolved', () => {
    for (const t of templates) {
      for (const f of t.faults)
        expect(
          assess(f.apply(t.build()), t.checks).some((r) => !r.pass),
          `${t.id}/${f.id}`,
        ).toBe(true);
      expect(
        assess(t.scaffold(), t.checks).some((r) => !r.pass),
        `${t.id} scaffold`,
      ).toBe(true);
    }
  });

  it('builds a fresh copy each time so originals are never edited', () => {
    const a = tpl('basic-lan').build();
    a.devices[0].name = 'changed';
    expect(tpl('basic-lan').build().devices[0].name).not.toBe('changed');
  });
});

describe('network analysis', () => {
  it('classifies a star LAN but does not guess an architecture', () => {
    const a = analyse(tpl('basic-lan').build());
    expect(labels(a.topology)).toEqual(['Star (Office LAN)']);
    expect(labels(a.scope)).toEqual(['LAN']);
    expect(a.architecture[0]).toMatchObject({
      label: 'Not enough information',
      status: 'unknown',
    });
    expect(a.medium.label).toBe('Wired');
  });

  it('a server icon alone is not client-server; requests make it so', () => {
    let t = tpl('client-server').build();
    t = {
      ...t,
      devices: t.devices.map((d) => (d.kind === 'pc' ? { ...d, dns: '' } : d)),
    };
    expect(labels(analyse(t).architecture)).not.toContain(
      'Client-server (configuration)',
    );
    const sim = new Simulator(tpl('client-server').build());
    const ex = ['c1', 'c2'].flatMap(
      (c) => sim.browse(c, 'http://intranet.school.example').exchanges,
    );
    const found = analyse(tpl('client-server').build(), ex).architecture.find(
      (f) => f.label === 'Client-server (observed)',
    );
    expect(found?.why).toMatch(
      /Client-1 and Client-2 requested resources from the central School-Server/,
    );
  });

  it('recognises peer-to-peer from direct sharing, and hybrid', () => {
    const t = tpl('p2p').build();
    expect(labels(analyse(t).architecture)).toContain(
      'Peer-to-peer (configuration)',
    );
    const sim = new Simulator(t);
    const ex = [
      ...sim.fetchFile('p1', 'Peer-B', 'Music', 'playlist.txt').exchanges,
      ...sim.fetchFile('p2', '192.168.40.11', 'Photos', 'holiday.txt')
        .exchanges,
    ];
    const obs = analyse(t, ex).architecture.find(
      (f) => f.label === 'Peer-to-peer (observed)',
    );
    expect(obs?.why).toMatch(/both provided and requested/);
    expect(labels(analyse(tpl('hybrid').build()).architecture)[0]).toBe(
      'Hybrid',
    );
  });

  it('identifies WANs, mesh and mixed media', () => {
    const lm = analyse(tpl('two-lans').build());
    expect(lm.scope[0].label).toBe('WAN connecting LANs');
    expect(lm.medium.label).toBe('Mixed (wired and wireless)');
    expect(lm.routing.every((r) => r.status === 'yes')).toBe(true);
    expect(labels(analyse(tpl('mesh').build()).topology)).toContain(
      'Full mesh (between routers)',
    );
    expect(labels(analyse(tpl('three-site').build()).topology)).toContain(
      'Full mesh (between routers)',
    );
  });

  it('reports configuration problems from the real network', () => {
    const broken = updateDevice(tpl('basic-lan').build(), 'pc2', (d) => ({
      ...d,
      ifaces: d.ifaces.map((i) => ({ ...i, ip: '192.168.10.11' })),
    }));
    expect(analyse(broken).issues.map((i) => i.label)).toContain(
      'Duplicate IP address',
    );
    const lm = tpl('faulty-lab');
    const a = analyse(lm.faults[0].apply(lm.build()));
    expect(a.issues.some((i) => i.label === 'Gateway not found')).toBe(true);
    expect(a.issues.some((i) => i.label === 'Wireless not connected')).toBe(
      true,
    );
  });
});

describe('file sharing and hubs', () => {
  it('pings a hostname on the same LAN without DNS, but needs DNS beyond it', () => {
    const t = tpl('p2p').build();
    const sim = new Simulator(t);
    const a = t.devices.find((d) => d.name === 'Peer-A')!;
    expect(sim.ping(a.id, 'Peer-C').ok).toBe(true);
    const r = sim.ping(a.id, 'www.school.example');
    expect(r.ok).toBe(false);
    expect(r.failure).toBe('dns-not-configured');
  });

  it('distinguishes disabled sharing and missing files', () => {
    const t = tpl('p2p').build();
    const off = updateDevice(t, 'p2', (d) => ({
      ...d,
      sharing: { ...d.sharing!, enabled: false },
    }));
    expect(new Simulator(off).listShares('p1', 'Peer-B').failure).toBe(
      'service-disabled',
    );
    expect(
      new Simulator(t).fetchFile('p1', 'Peer-B', 'Music', 'nope.txt').failure,
    ).toBe('not-found');
    expect(new Simulator(t).listShares('p1', 'Peer-B').folders).toEqual([
      { name: 'Music', files: ['playlist.txt'], access: 'read' },
    ]);
  });

  it('a hub repeats frames to every port and learns nothing', () => {
    let t: Topology = emptyTopology();
    const ids = ['a', 'b', 'c'];
    t = {
      ...t,
      devices: [
        createDevice('hub', 'Hub', 0, 0, 'hub'),
        ...ids.map((id, i) => ({
          ...createDevice('pc', id, 0, 0, id),
          ifaces: createDevice('pc', id, 0, 0, id).ifaces.map((f) => ({
            ...f,
            ip: `10.0.0.${i + 1}`,
            mask: '255.255.255.0',
          })),
        })),
      ],
    };
    for (const id of ids) t = connect(t, id, 'hub') as Topology;
    const sim = new Simulator(t);
    const r = sim.ping('a', '10.0.0.2');
    expect(r.ok).toBe(true);
    expect(sim.macRows('hub')).toEqual([]);
    expect(r.events.filter((e) => e.kind === 'frame-forwarded')).toEqual([]);
    expect(r.events.some((e) => e.kind === 'frame-sent' && e.to === 'c')).toBe(
      true,
    );
  });
});
