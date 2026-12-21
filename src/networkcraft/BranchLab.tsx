import { useState } from 'react';
import type { Simulator, Outcome } from './engine/sim';
import type { Topology } from './engine/types';
import {
  gateways,
  routeVia,
  addReserve,
  trial,
  trials,
  block,
  ports,
  portal,
} from './engine/branch';

type Props = {
  n: number;
  t: Topology;
  sim: Simulator;
  change: (t: Topology) => void;
  record: (label: string, r: Outcome) => void;
};
export default function BranchLab({ n, t, sim, change, record }: Props) {
  const spec = trials[n];
  const [notice, setNotice] = useState('');
  const [report, setReport] = useState('');
  const west = sim.device('westR');
  const denied = west?.blockedPorts ?? [];
  const routing = n === 23 || n === 30;
  const study = t.study ?? { runs: [] };
  const probes = spec
    ? [
        ...new Set(
          spec.runs
            .filter((r) => r !== 'Inspect frame')
            .map((r) => r.replace(' blocked', '')),
        ),
      ]
    : [];
  const actions = ['Ping East', 'DNS', 'SMTP', 'IMAP', 'Mobile ping', 'HTTPS'];
  const probe = (kind: string) => {
    const result =
      kind === 'Ping East'
        ? sim.ping('desk', portal)
        : kind === 'Mobile ping'
          ? sim.ping('mobile', portal)
          : kind === 'DNS'
            ? sim.nslookup('desk', 'atlas.example')
            : kind === 'SMTP'
              ? sim.sendMail('desk', {
                  to: 'east@atlas.example',
                  subject: 'Test',
                  body: 'Test',
                })
              : kind === 'IMAP'
                ? sim.fetchMail('east')
                : null;
    if (result) {
      record(kind, result);
      setReport(result.message);
      return;
    }
    const { topology, outcome } = trial(t, sim, kind);
    change(topology);
    record(kind, outcome);
    setReport(kind + ' · ' + outcome.message);
  };
  return (
    <section className="nc-branch" aria-label="Practical controls">
      <strong>Atlas Studio · {n <= 30 ? 'Engineering' : 'Service desk'}</strong>
      {n === 21 && (
        <p>
          West PC and Atlas services need Ethernet cables. Use the dots under
          the devices.
        </p>
      )}
      {n === 22 &&
        (['West', 'East'] as const).map((name, i) => {
          const a = sim.device('desk')?.gateway ?? '',
            b = sim.device('east')?.gateway ?? '';
          return (
            <label key={name}>
              {name} gateway
              <input
                placeholder={'10.' + (i + 1) + '.0.…'}
                value={i ? b : a}
                onChange={(e) =>
                  change(
                    gateways(t, i ? a : e.target.value, i ? e.target.value : b),
                  )
                }
              />
            </label>
          );
        })}
      {n === 30 && !sim.device('relay') && (
        <button
          className="nc-btn"
          onClick={() => {
            try {
              change(addReserve(t));
              setNotice('');
            } catch {
              setNotice('Check the spare serial ports on both routers.');
            }
          }}
        >
          Install relay and two backup links
        </button>
      )}
      {notice && <p role="alert">{notice}</p>}
      {routing && (
        <>
          <p>
            {n === 23
              ? 'WAN · West .1 ↔ East .2 on 172.16.0.0/24'
              : 'Outage · Relay uses 172.17.0.2 facing West and 172.18.0.2 facing East.'}
          </p>
          {['westR', 'eastR'].map((id, i) => {
            const network = i ? '10.1.0.0' : '10.2.0.0';
            return (
              <label key={id}>
                {i ? 'East' : 'West'} to {network}/24
                <input
                  aria-label={(i ? 'East' : 'West') + ' next hop'}
                  placeholder="Next hop"
                  value={
                    sim.device(id)?.routes?.find((r) => r.network === network)
                      ?.nextHop ?? ''
                  }
                  onChange={(e) => change(routeVia(t, id, e.target.value))}
                />
              </label>
            );
          })}
        </>
      )}
      {n === 24 && <p>West PC → Email Client → east@atlas.example</p>}
      {n === 25 && (
        <p>
          West PC → File Transfer → FTP · 10.2.0.10 · staff / atlas · Plan.txt
        </p>
      )}
      {n >= 38 && (
        <>
          <strong>West router · deny destination ports</strong>
          <div className="nc-port-grid">
            {ports.map((port, i) => (
              <label key={port}>
                <input
                  type="checkbox"
                  checked={denied.includes(port)}
                  onChange={(e) =>
                    change(
                      block(
                        t,
                        e.target.checked
                          ? [...denied, port]
                          : denied.filter((p) => p !== port),
                      ),
                    )
                  }
                />
                {['HTTP', 'HTTPS', 'FTP', 'SMTP', 'IMAP', 'DNS'][i]} {port}
              </label>
            ))}
          </div>
        </>
      )}
      {n === 26 && (
        <small>
          Run TCP 16. Filter the console by Message, then select a ⇢ frame to
          inspect all four layers.
        </small>
      )}
      {spec && n < 30 && (
        <small>
          16-byte message · numbers are bytes per segment. Loss drops part 2 of
          4. TCP uses cumulative ACKs and one retry. No congestion control or
          real traffic.
        </small>
      )}
      {spec && n >= 36 && (
        <small>
          Replay fictional requests. TLS content is masked for teaching.
          Expected denials appear as failed requests.
        </small>
      )}
      <div className="nc-row">
        {(spec
          ? probes
          : n === 38
            ? ['HTTP', 'HTTPS', 'FTP']
            : n === 40
              ? actions
              : n === 31
                ? ['DNS', 'Ping East']
                : n === 32
                  ? ['SMTP']
                  : n === 33
                    ? ['IMAP']
                    : n === 35
                      ? ['Mobile ping']
                      : n === 21
                        ? []
                        : ['Ping East']
        ).map((kind) => (
          <button key={kind} className="nc-btn" onClick={() => probe(kind)}>
            Run {kind}
          </button>
        ))}
      </div>
      {report && <small role="status">{report}</small>}
      {spec && (
        <label>
          {spec.prompt}
          <select
            value={study.answer ?? ''}
            onChange={(e) =>
              change({ ...t, study: { ...study, answer: e.target.value } })
            }
          >
            <option value="">Select evidence…</option>
            {spec.choices.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
      {n >= 37 && (
        <a
          href={
            'cybercraft/firewall.html#atlas=' +
            ports.filter((p) => denied.includes(p)).join(',')
          }
          target="_blank"
          rel="noreferrer"
        >
          Test these rules in CyberCraft ↗
        </a>
      )}
    </section>
  );
}
