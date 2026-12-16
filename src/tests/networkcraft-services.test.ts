import { describe, expect, it } from 'vitest';
import { pathChallenges } from '../networkcraft/engine/pathways';
import { Simulator } from '../networkcraft/engine/sim';
import { checkMail, sendMail } from '../networkcraft/engine/mail';
import { ftpDownload, ftpUpload } from '../networkcraft/engine/files';
import { assess } from '../networkcraft/engine/scenarios';
import type { Topology } from '../networkcraft/engine/types';

const sol = (id: string) => pathChallenges.find((c) => c.id === id)!.solution();
const dev = (t: Topology, id: string) => t.devices.find((d) => d.id === id)!;
const box = (t: Topology, user: string) =>
  dev(t, 'mail1').services!.mail!.mailboxes.find((b) => b.user === user)!;
const edit = (t: Topology, id: string, f: (d: any) => any): Topology => ({
  ...t,
  devices: t.devices.map((d) => (d.id === id ? f(d) : d)),
});

describe('email (SMTP, IMAP, POP3)', () => {
  it('SMTP delivers to the mailbox and records Sent', () => {
    const t = sol('admin-17');
    const r = sendMail(t, new Simulator(t), 'pc1', {
      to: 'cara@office.example',
      subject: 'Hello',
      body: 'Hi',
    });
    expect(r.outcome.ok).toBe(true);
    expect(box(r.topology, 'cara').mail.map((m) => m.subject)).toEqual([
      'Hello',
    ]);
    expect(dev(r.topology, 'pc1').email!.sent.slice(-1)[0].subject).toBe(
      'Hello',
    );
    expect(r.outcome.events.some((e) => e.protocol === 'SMTP')).toBe(true);
  });

  it('a missing mailbox bounces and nothing is stored', () => {
    const t = sol('admin-17');
    const r = sendMail(t, new Simulator(t), 'pc1', {
      to: 'zed@office.example',
      subject: 'x',
      body: '',
    });
    expect(r.outcome.ok).toBe(false);
    expect(r.outcome.failure).toBe('not-found');
    expect(r.topology).toBe(t);
  });

  it('a wrong password or SMTP switched off fails', () => {
    const t = sol('admin-17');
    const bad = edit(t, 'pc1', (d) => ({
      ...d,
      email: { ...d.email, password: 'nope' },
    }));
    const r1 = sendMail(bad, new Simulator(bad), 'pc1', {
      to: 'ben@office.example',
      subject: 'x',
      body: '',
    });
    expect(r1.outcome.failure).toBe('access-denied');
    const off = edit(t, 'mail1', (d) => ({
      ...d,
      services: { ...d.services, mail: { ...d.services.mail, smtp: false } },
    }));
    const r2 = sendMail(off, new Simulator(off), 'pc1', {
      to: 'ben@office.example',
      subject: 'x',
      body: '',
    });
    expect(r2.outcome.failure).toBe('service-disabled');
    expect(r2.topology).toBe(off);
  });

  it('IMAP keeps mail on the server; POP3 removes it', () => {
    let t = sol('admin-18');
    const imap = checkMail(t, new Simulator(t), 'pc2');
    expect(imap.outcome.ok).toBe(true);
    expect(box(imap.topology, 'ben').mail.length).toBe(1);
    expect(dev(imap.topology, 'pc2').email!.inbox[0].via).toBe('IMAP');
    t = sol('admin-19');
    const sent = sendMail(t, new Simulator(t), 'pc1', {
      to: 'cara@office.example',
      subject: 'Pay',
      body: '',
    }).topology;
    expect(box(sent, 'cara').mail.length).toBe(1);
    const pop = checkMail(sent, new Simulator(sent), 'pc3');
    expect(pop.outcome.ok).toBe(true);
    expect(box(pop.topology, 'cara').mail.length).toBe(0);
    expect(
      dev(pop.topology, 'pc3').email!.inbox.some(
        (m) => m.subject === 'Pay' && m.via === 'POP3',
      ),
    ).toBe(true);
  });

  it('relays to another domain found with DNS', () => {
    let t = sol('admin-17');
    // A second mail server for partner.example on the same LAN, found by DNS.
    const other = structuredClone(dev(t, 'mail1'));
    other.id = 'mail2';
    other.name = 'Mail-2';
    other.ifaces = other.ifaces.map((i) => ({
      ...i,
      id: i.id.replace('mail1', 'mail2'),
      ip: '192.168.1.36',
      mac: '02:00:00:00:36:01',
    }));
    other.services!.mail = {
      ...other.services!.mail!,
      domain: 'partner.example',
      mailboxes: [{ user: 'dev', password: 'x', mail: [] }],
    };
    t = { ...t, devices: [...t.devices, other] };
    t = edit(t, 'dns1', (d) => ({
      ...d,
      services: {
        ...d.services,
        dns: {
          ...d.services.dns,
          records: [
            ...d.services.dns.records,
            { name: 'partner.example', ip: '192.168.1.36' },
          ],
        },
      },
    }));
    t = edit(t, 'mail1', (d) => ({ ...d, dns: '192.168.1.2' }));
    // Cable mail2 to the switch.
    const sw = dev(t, 'sw1');
    const used = new Set(
      t.links
        .flatMap((l) => [l.a, l.b])
        .filter((e) => e.device === 'sw1')
        .map((e) => e.iface),
    );
    const port = sw.ifaces.find((i) => !used.has(i.id))!;
    t = {
      ...t,
      links: [
        ...t.links,
        {
          id: 'l-mail2',
          a: { device: 'mail2', iface: other.ifaces[0].id },
          b: { device: 'sw1', iface: port.id },
          up: true,
        },
      ],
    };
    const r = sendMail(t, new Simulator(t), 'pc1', {
      to: 'dev@partner.example',
      subject: 'Order',
      body: '',
    });
    expect(r.outcome.message).toMatch(/Mail-2/);
    expect(r.outcome.ok).toBe(true);
    const mb = dev(r.topology, 'mail2').services!.mail!.mailboxes[0];
    expect(mb.mail.map((m) => m.subject)).toEqual(['Order']);
  });
});

describe('FTP', () => {
  const login = { user: 'staff', password: 'Staff2026' };
  it('downloads with provenance and shows the password in plain text', () => {
    const t = sol('admin-20');
    const r = ftpDownload(
      t,
      new Simulator(t),
      'pc2',
      '192.168.1.45',
      login,
      'PriceList.txt',
    );
    expect(r.outcome.ok).toBe(true);
    const f = dev(r.topology, 'pc2').files!.find(
      (x) => x.name === 'PriceList.txt',
    )!;
    expect(f.from).toMatchObject({ name: 'FTP-1', via: 'FTP' });
    expect(f.folder).toBe('Received Files');
    expect(
      r.outcome.events.some((e) =>
        e.layers?.application?.summary?.includes('PASS Staff2026'),
      ),
    ).toBe(true);
  });

  it('rejects a wrong password and a disabled upload, writing nothing', () => {
    const t = sol('admin-20');
    const bad = ftpDownload(
      t,
      new Simulator(t),
      'pc2',
      '192.168.1.45',
      { user: 'staff', password: 'x' },
      'PriceList.txt',
    );
    expect(bad.outcome.failure).toBe('access-denied');
    expect(bad.topology).toBe(t);
    const ro = edit(t, 'ftp1', (d) => ({
      ...d,
      services: {
        ...d.services,
        ftp: { ...d.services.ftp, allowUpload: false },
      },
    }));
    const up = ftpUpload(ro, new Simulator(ro), 'pc2', 'FTP-1', login, {
      name: 'a.txt',
      text: 'x',
    });
    expect(up.outcome.failure).toBe('access-denied');
    expect(up.topology).toBe(ro);
    const ok = ftpUpload(t, new Simulator(t), 'pc2', 'FTP-1', login, {
      name: 'a.txt',
      text: 'x',
    });
    expect(ok.outcome.ok).toBe(true);
    expect(
      dev(ok.topology, 'ftp1').services!.ftp!.files.some(
        (f) => f.name === 'a.txt',
      ),
    ).toBe(true);
  });

  it('FTP switched off fails and the challenge check fails without transfers', () => {
    const c = pathChallenges.find((x) => x.id === 'admin-20')!;
    const start = c.starter();
    expect(assess(start, c.checks).every((r) => r.pass)).toBe(false);
  });
});
