import { describe, expect, it } from 'vitest';
import { Simulator } from '../networkcraft/engine/sim';
import {
  assess,
  faultTasks,
  londonManchester,
} from '../networkcraft/engine/scenarios';
import {
  connect,
  createDevice,
  emptyTopology,
  setIface,
  updateDevice,
} from '../networkcraft/engine/devices';
import { hostAddressProblem, isIp, maskBits } from '../networkcraft/engine/ip';
import type { Topology } from '../networkcraft/engine/types';

const solved = () => londonManchester.solution();

function lan(): Topology {
  let t = emptyTopology();
  const a = createDevice('pc', 'A', 0, 0, 'a');
  const b = createDevice('pc', 'B', 0, 0, 'b');
  const c = createDevice('pc', 'C', 0, 0, 'c');
  const sw = createDevice('switch', 'SW', 0, 0, 'sw');
  t = { ...t, devices: [a, b, c, sw] };
  for (const id of ['a', 'b', 'c']) t = connect(t, id, 'sw') as Topology;
  const ip = (id: string, addr: string) =>
    (t = updateDevice(t, id, (d) =>
      setIface(d, d.ifaces[0].id, { ip: addr, mask: '255.255.255.0' }),
    ));
  ip('a', '10.1.1.1');
  ip('b', '10.1.1.2');
  ip('c', '10.1.1.3');
  return t;
}

describe('IPv4 helpers', () => {
  it('validates addresses and masks', () => {
    expect(isIp('192.168.1.10')).toBe(true);
    expect(isIp('192.168.1.256')).toBe(false);
    expect(isIp('192.168.1')).toBe(false);
    expect(maskBits('255.255.255.252')).toBe(30);
    expect(maskBits('255.0.255.0')).toBeNull();
    expect(hostAddressProblem('192.168.1.0', '255.255.255.0')).toMatch(
      /network address/,
    );
  });
});

describe('switch', () => {
  it('learns MAC addresses from traffic instead of starting full', () => {
    const sim = new Simulator(lan());
    expect(sim.macRows('sw')).toEqual([]);
    const r = sim.ping('a', '10.1.1.2');
    expect(r.ok).toBe(true);
    const macs = sim
      .macRows('sw')
      .map((row) => row.mac)
      .sort();
    const topo = sim.topology;
    const mac = (id: string) =>
      topo.devices.find((d) => d.id === id)!.ifaces[0].mac;
    expect(macs).toEqual([mac('a'), mac('b')].sort());
    // The ARP broadcast was flooded, later unicast frames were forwarded.
    expect(r.events.some((e) => e.kind === 'frame-flooded')).toBe(true);
    expect(r.events.some((e) => e.kind === 'frame-forwarded')).toBe(true);
    sim.clearMacTable('sw');
    expect(sim.macRows('sw')).toEqual([]);
  });

  it('drops traffic when a cable is removed or a port is shut down', () => {
    let t = lan();
    t = {
      ...t,
      links: t.links.map((l) => (l.a.device === 'b' ? { ...l, up: false } : l)),
    };
    expect(new Simulator(t).ping('a', '10.1.1.2').failure).toBe(
      'host-unreachable',
    );
    const shut = updateDevice(lan(), 'sw', (d) =>
      setIface(d, 'fa02', { enabled: false }),
    );
    expect(new Simulator(shut).ping('a', '10.1.1.2').ok).toBe(false);
  });

  it('warns about duplicate IP addresses', () => {
    const t = updateDevice(lan(), 'c', (d) =>
      setIface(d, d.ifaces[0].id, { ip: '10.1.1.2' }),
    );
    const r = new Simulator(t).ping('a', '10.1.1.2');
    expect(r.events.some((e) => /Duplicate IP/.test(e.message))).toBe(true);
  });
});

describe('London and Manchester challenge', () => {
  it('passes every check with the reference solution', () => {
    const results = assess(solved(), londonManchester.checks);
    for (const r of results)
      expect(r, r.evidence).toMatchObject({ pass: true });
  });

  it('fails every functional check on the unconfigured starter networks', () => {
    for (const t of [londonManchester.start(), londonManchester.support!()])
      expect(assess(t, londonManchester.checks).every((r) => !r.pass)).toBe(
        true,
      );
  });

  it('routes across the WAN, rewriting MACs but not IPs', () => {
    const sim = new Simulator(solved());
    const r = sim.ping('lon-pc1', '192.168.2.10');
    expect(r.ok).toBe(true);
    expect(r.hops).toEqual(['London-Router', 'Manchester-Router']);
    const sent = r.events.filter(
      (e) =>
        e.kind === 'frame-sent' &&
        e.layers?.internet?.protocol === 'IP' &&
        e.layers.internet.dst === '192.168.2.10',
    );
    const macs = new Set(sent.map((e) => e.layers!.link!.src));
    expect(macs.size).toBeGreaterThan(1);
    expect(new Set(sent.map((e) => e.layers!.internet!.src))).toEqual(
      new Set(['192.168.1.10']),
    );
  });

  it('accepts a different valid design (default routes)', () => {
    let t = solved();
    t = updateDevice(t, 'lon-r', (d) => ({
      ...d,
      routes: [{ network: '0.0.0.0', mask: '0.0.0.0', nextHop: '10.0.0.2' }],
    }));
    t = updateDevice(t, 'man-r', (d) => ({
      ...d,
      routes: [{ network: '0.0.0.0', mask: '0.0.0.0', nextHop: '10.0.0.1' }],
    }));
    expect(assess(t, londonManchester.checks).every((r) => r.pass)).toBe(true);
  });

  it('a wrong but valid gateway is allowed and fails visibly', () => {
    const t = updateDevice(solved(), 'lon-pc1', (d) => ({
      ...d,
      gateway: '192.168.1.254',
    }));
    const r = new Simulator(t).ping('lon-pc1', '192.168.2.10');
    expect(r.ok).toBe(false);
    expect(r.failure).toBe('gateway-unreachable');
    // Local traffic still works.
    expect(new Simulator(t).ping('lon-pc1', '192.168.1.11').ok).toBe(true);
  });

  it('distinguishes missing return route from missing forward route', () => {
    const noBack = updateDevice(solved(), 'man-r', (d) => ({
      ...d,
      routes: [],
    }));
    expect(new Simulator(noBack).ping('lon-pc1', '192.168.2.10').failure).toBe(
      'reply-lost',
    );
    const noForward = updateDevice(solved(), 'lon-r', (d) => ({
      ...d,
      routes: [],
    }));
    const r = new Simulator(noForward).ping('lon-pc1', '192.168.2.10');
    expect(r.failure).toBe('no-route');
    expect(r.events.some((e) => e.kind === 'route-unavailable')).toBe(true);
  });

  it('detects routing loops through TTL', () => {
    let t = solved();
    t = updateDevice(t, 'lon-r', (d) => ({
      ...d,
      routes: [
        { network: '172.16.0.0', mask: '255.255.0.0', nextHop: '10.0.0.2' },
      ],
    }));
    t = updateDevice(t, 'man-r', (d) => ({
      ...d,
      routes: [
        ...d.routes!,
        { network: '172.16.0.0', mask: '255.255.0.0', nextHop: '10.0.0.1' },
      ],
    }));
    const r = new Simulator(t).ping('lon-pc1', '172.16.0.5');
    expect(r.ok).toBe(false);
    expect(r.failure).toBe('ttl-expired');
  });

  it('separates DNS failures', () => {
    const noDns = updateDevice(solved(), 'lon-pc1', (d) => ({ ...d, dns: '' }));
    expect(
      new Simulator(noDns).browse('lon-pc1', 'www.school.example').failure,
    ).toBe('dns-not-configured');
    const off = updateDevice(solved(), 'man-dns', (d) => ({
      ...d,
      services: { ...d.services, dns: { ...d.services!.dns!, enabled: false } },
    }));
    expect(
      new Simulator(off).nslookup('lon-pc1', 'www.school.example').failure,
    ).toBe('dns-disabled');
    expect(
      new Simulator(solved()).nslookup('lon-pc1', 'nope.school.example')
        .failure,
    ).toBe('name-not-found');
    const wrong = updateDevice(solved(), 'lon-pc1', (d) => ({
      ...d,
      dns: '192.168.2.99',
    }));
    expect(
      new Simulator(wrong).nslookup('lon-pc1', 'www.school.example').failure,
    ).toBe('dns-unreachable');
  });

  it('separates web outcomes', () => {
    const sim = new Simulator(solved());
    expect(
      sim.browse('lon-pc1', 'http://192.168.2.30/index.html'),
    ).toMatchObject({ ok: true, status: 200 });
    expect(
      sim.browse('lon-pc1', 'http://www.school.example/missing.html'),
    ).toMatchObject({ status: 404, failure: 'not-found' });
    expect(sim.browse('lon-pc1', 'https://www.school.example').failure).toBe(
      'service-disabled',
    );
    const off = updateDevice(solved(), 'man-web', (d) => ({
      ...d,
      services: {
        ...d.services,
        http: { ...d.services!.http!, enabled: false },
      },
    }));
    expect(
      new Simulator(off).browse('lon-pc1', 'http://www.school.example').failure,
    ).toBe('service-disabled');
    const down = updateDevice(solved(), 'man-web', (d) => ({
      ...d,
      powered: false,
    }));
    expect(
      new Simulator(down).browse('lon-pc1', 'http://192.168.2.30').failure,
    ).toBe('host-unreachable');
  });

  it('rejects the wrong wireless password', () => {
    const t = updateDevice(solved(), 'lon-lap', (d) => ({
      ...d,
      wifi: { ssid: 'LondonOffice', password: 'guess' },
    }));
    const sim = new Simulator(t);
    expect(sim.associations()[0]).toMatchObject({ ok: false });
    expect(sim.ping('lon-lap', '192.168.1.1').ok).toBe(false);
    const off = updateDevice(solved(), 'lon-ap', (d) => ({
      ...d,
      powered: false,
    }));
    expect(new Simulator(off).associations()[0].reason).toMatch(/switched off/);
  });

  it('access point answers on its management address', () => {
    expect(new Simulator(solved()).ping('lon-pc1', '192.168.1.20').ok).toBe(
      true,
    );
    expect(new Simulator(solved()).ping('lon-lap', '192.168.1.20').ok).toBe(
      true,
    );
  });
});

describe('Fix the Network', () => {
  it('each fault breaks its checks and the repaired network passes', () => {
    for (const task of faultTasks) {
      expect(
        assess(task.start(), task.checks).some((r) => !r.pass),
        task.id,
      ).toBe(true);
      expect(
        assess(solved(), task.checks).every((r) => r.pass),
        task.id,
      ).toBe(true);
    }
  });
});
