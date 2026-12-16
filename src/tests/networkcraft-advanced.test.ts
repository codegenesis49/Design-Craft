import { describe, expect, it } from 'vitest';
import {
  pathChallenges,
  startingNetwork,
} from '../networkcraft/engine/pathways';
import { assess } from '../networkcraft/engine/scenarios';
import { Simulator } from '../networkcraft/engine/sim';
import {
  block,
  portal,
  site,
  solution,
  starter,
  trial,
  routeVia,
  login,
} from '../networkcraft/engine/branch';
import { ftpDownload } from '../networkcraft/engine/files';
import { removeDevice, updateDevice } from '../networkcraft/engine/devices';

describe('Atlas Studio', () => {
  it('continues from each previous submission without pre-awarding marks or overwriting files', () => {
    for (const c of pathChallenges.slice(21)) {
      const t = solution(c.number - 1);
      t.devices[0].name = 'My studio';
      const before = structuredClone(t);
      const next = startingNetwork(c, {
        [c.extends!]: {
          attempts: [],
          hints: 0,
          submitted: { at: '', passed: 1, total: 1, topology: t },
        },
      });
      expect(next.from).toBe('previous');
      expect(next.topology.devices[0].name).toBe('My studio');
      expect(next.topology.study?.runs).toEqual([]);
      expect(
        assess(next.topology, c.checks).some((x) => !x.pass),
        c.title,
      ).toBe(true);
      expect(t).toEqual(before);
    }
  });
  it('requires both WAN routes and records three forwarding routers during an outage', () => {
    const one = routeVia(starter(23), 'westR', '172.16.0.2');
    expect(new Simulator(one).ping('desk', portal).ok).toBe(false);
    const backup = solution(30);
    const r = new Simulator(backup).ping('desk', portal);
    expect(r.ok).toBe(true);
    expect(
      r.events.filter((e) => e.kind === 'packet-routed').map((e) => e.at),
    ).toEqual(['westR', 'relay', 'eastR', 'eastR', 'relay', 'westR']);
    expect(
      new Simulator(removeDevice(backup, 'relay')).ping('desk', portal).ok,
    ).toBe(false);
  });
  it('changes the frame at each router but preserves the original IP pair and message', () => {
    const r = new Simulator(solution(23)).experiment(
      'desk',
      portal,
      'TCP',
      16,
      false,
    );
    const frames = r.events.filter(
      (e) =>
        e.kind === 'frame-sent' &&
        e.layers?.application?.protocol === 'Message',
    );
    expect(new Set(frames.map((e) => e.layers?.link?.src)).size).toBe(3);
    expect(
      frames.every(
        (e) =>
          e.layers?.application?.data === 'Meet at noon UTC' &&
          e.layers.transport?.protocol === 'TCP' &&
          e.layers.internet?.dst === portal &&
          e.layers.internet.src === '10.1.0.10',
      ),
    ).toBe(true);
  });
  it('buffers out-of-order TCP bytes, retries only the gap and advances ACK', () => {
    const r = new Simulator(solution(23)).experiment(
      'desk',
      portal,
      'TCP',
      4,
      true,
    );
    expect(r.received).toBe('Meet at noon UTC');
    expect(
      r.events.filter((e) => e.message.startsWith('Retransmit')),
    ).toHaveLength(1);
    expect(
      r.events
        .filter(
          (e) =>
            e.kind === 'packet-delivered' &&
            e.layers?.transport?.ack !== undefined,
        )
        .map((e) => e.layers?.transport?.ack),
    ).toEqual([4, 4, 4, 16]);
  });
  it('does not grant UDP evidence for a failed route', () => {
    const t = starter(23);
    expect(trial(t, new Simulator(t), 'UDP loss').topology.study.runs).toEqual(
      [],
    );
    const r = new Simulator(solution(23)).experiment(
      'desk',
      portal,
      'UDP',
      4,
      true,
    );
    expect(r.ok).toBe(false);
    expect(r.received).toBe('Meet[…]noon UTC');
    expect(r.events.some((e) => e.layers?.transport?.ack !== undefined)).toBe(
      false,
    );
  });
  it('masks TLS data on the link while delivering the page to the browser', () => {
    const sim = new Simulator(solution(23));
    for (const scheme of ['http', 'https']) {
      const r = sim.browse('desk', scheme + '://' + site);
      expect(r.page?.body).toBe('Atlas opening day');
      expect(
        r.events.some((e) => e.layers?.application?.data === r.page?.body),
      ).toBe(scheme === 'http');
    }
  });
  it('requires a policy drop, not a service outage, and prevents denied file writes', () => {
    const t = starter(38);
    const off = updateDevice(t, 'hub', (d) => ({
      ...d,
      services: { ...d.services, ftp: { ...d.services!.ftp!, enabled: false } },
    }));
    const checks = pathChallenges[37].checks;
    expect(assess(off, checks).find((c) => c.id === 'ftp')?.pass).toBe(false);
    const secured = block(t, [80, 21]);
    const copy = ftpDownload(
      secured,
      new Simulator(secured),
      'desk',
      portal,
      login,
      'Plan.txt',
    );
    expect(copy.outcome.failure).toBe('access-denied');
    expect(copy.topology).toBe(secured);
    expect(assess(block(t, [21, 80, 443]), checks).every((c) => c.pass)).toBe(
      false,
    );
  });
  it('requires recording the outage before claiming the incident is resolved', () => {
    const t = solution(39);
    t.study!.runs = t.study!.runs.filter((x) => x !== 'HTTPS blocked');
    expect(assess(t, pathChallenges[38].checks).some((c) => !c.pass)).toBe(
      true,
    );
  });
});
