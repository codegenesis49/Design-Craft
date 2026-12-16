// Switch management window: what a switch knows and what it has done.
// Everything shown comes from the shared Simulator and the events it
// emitted; nothing here is scripted.

import VirtualDevice, {
  type DeviceApp,
} from '../shared/virtual-device/VirtualDevice';
import type { Simulator } from './engine/sim';
import type { Device, SimEvent, Topology } from './engine/types';

export type SwitchStats = {
  received: number;
  forwarded: number;
  flooded: number;
  learned: number;
  dropped: number;
};
export const emptyStats = (): SwitchStats => ({
  received: 0,
  forwarded: 0,
  flooded: 0,
  learned: 0,
  dropped: 0,
});

/** Add one test's events to the per-switch activity log and counters. */
export function recordSwitchEvents(
  topo: Topology,
  events: SimEvent[],
  label: string,
  log: Record<string, LogEntry[]>,
  stats: Record<string, SwitchStats>,
) {
  const kinds = new Set(['switch', 'hub', 'ap']);
  const nextLog = { ...log };
  const nextStats = { ...stats };
  for (const e of events) {
    const d = topo.devices.find((x) => x.id === e.at);
    if (!d || !kinds.has(d.kind)) continue;
    const s = { ...(nextStats[d.id] ?? emptyStats()) };
    if (e.kind === 'mac-learned') s.learned++;
    else if (e.kind === 'frame-forwarded') (s.received++, s.forwarded++);
    else if (e.kind === 'frame-flooded') (s.received++, s.flooded++);
    else if (e.kind === 'frame-dropped') (s.received++, s.dropped++);
    else continue;
    nextStats[d.id] = s;
    nextLog[d.id] = [
      ...(nextLog[d.id] ?? []),
      { test: label, kind: e.kind, message: e.message, ports: e.ports },
    ].slice(-200);
  }
  return { log: nextLog, stats: nextStats };
}
export type LogEntry = {
  test: string;
  kind: SimEvent['kind'];
  message: string;
  ports?: string[];
};

const KIND: Partial<Record<SimEvent['kind'], string>> = {
  'mac-learned': 'Learned',
  'frame-forwarded': 'Forwarded',
  'frame-flooded': 'Flooded',
  'frame-dropped': 'Dropped',
};

export default function SwitchWindow({
  device,
  topology,
  sim,
  log,
  stats,
  stepMode,
  onStepMode,
  onClearTable,
  onClearLog,
  onClose,
}: {
  device: Device;
  topology: Topology;
  sim: Simulator;
  log: LogEntry[];
  stats: SwitchStats;
  stepMode: boolean;
  onStepMode: (on: boolean) => void;
  onClearTable: () => void;
  onClearLog: () => void;
  onClose: () => void;
}) {
  const rows = sim.macRows(device.id);
  const peerOf = (ifaceId: string) => {
    const l = topology.links.find((x) =>
      [x.a, x.b].some((e) => e.device === device.id && e.iface === ifaceId),
    );
    if (!l) return null;
    const far = l.a.device === device.id && l.a.iface === ifaceId ? l.b : l.a;
    const d = topology.devices.find((x) => x.id === far.device);
    const port = d?.ifaces.find((i) => i.id === far.iface);
    return { link: l, name: `${d?.name ?? '?'} ${port?.name ?? ''}`, d };
  };
  const ports = device.ifaces.map((i) => {
    const p = peerOf(i.id);
    return {
      i,
      peer: p,
      up: !!p && p.link.up && i.enabled && device.powered && !!p.d?.powered,
      macs: rows.filter((r) => r.port === i.name).length,
    };
  });
  const what =
    device.kind === 'ap'
      ? 'access point'
      : device.kind === 'hub'
        ? 'hub'
        : 'switch';

  const apps: DeviceApp[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: '📋',
      pinned: true,
      render: () => (
        <div className="nc-form">
          <p>
            <strong>{device.name}</strong> · {what} ·{' '}
            {device.powered ? 'Powered on' : 'Switched off'}
          </p>
          <p>
            {ports.filter((p) => p.up).length} of {ports.length} ports in use ·{' '}
            {rows.length} MAC address{rows.length === 1 ? '' : 'es'} learned
          </p>
          {device.kind === 'hub' ? (
            <p className="nc-hint">
              A hub does not learn addresses. It repeats every frame out of
              every other port, so all devices see all traffic.
            </p>
          ) : (
            <p className="nc-hint">
              A switch reads the <strong>source</strong> MAC address of each
              frame and remembers which port it came in on. It then sends frames
              for a known <strong>destination</strong> MAC address out of one
              port only. Unknown or broadcast destinations are flooded out of
              every other port.
            </p>
          )}
          <label className="nc-toggle">
            <input
              type="checkbox"
              checked={stepMode}
              onChange={(e) => onStepMode(e.target.checked)}
            />
            Step teaching mode: pause each test at the first event, then use
            Next in the simulation console to watch the switch decide.
          </label>
        </div>
      ),
    },
    {
      id: 'ports',
      label: 'Ports',
      icon: '🔌',
      pinned: true,
      render: () => (
        <table className="nc-table">
          <thead>
            <tr>
              <th>Port</th>
              <th>Connected to</th>
              <th>Status</th>
              <th>MACs learned</th>
            </tr>
          </thead>
          <tbody>
            {ports.map(({ i, peer, up, macs }) => (
              <tr key={i.id}>
                <td>
                  {i.name}
                  {i.wireless ? ' (radio)' : ''}
                </td>
                <td>{peer?.name ?? (i.wireless ? 'Wi-Fi clients' : '—')}</td>
                <td className={up ? 'nc-ok' : ''}>
                  {i.wireless
                    ? 'Radio'
                    : !peer
                      ? 'Not connected'
                      : !peer.link.up
                        ? 'Cable unplugged'
                        : up
                          ? 'Up'
                          : 'Down'}
                </td>
                <td>{macs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ),
    },
    ...(device.kind === 'hub'
      ? []
      : [
          {
            id: 'mac',
            label: 'MAC Address Table',
            icon: '🗂️',
            pinned: true,
            render: () => (
              <div className="nc-form">
                {rows.length ? (
                  <table className="nc-table" aria-label="MAC address table">
                    <thead>
                      <tr>
                        <th>MAC address</th>
                        <th>Port</th>
                        <th>Device</th>
                        <th>Type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.mac}>
                          <td className="nc-mono">{r.mac}</td>
                          <td>{r.port}</td>
                          <td>
                            {topology.devices.find((d) =>
                              d.ifaces.some((i) => i.mac === r.mac),
                            )?.name ?? '?'}
                          </td>
                          <td>Dynamic</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="nc-hint">
                    The table is empty. Send a ping between two computers and
                    the switch learns their MAC addresses.
                  </p>
                )}
                <button className="nc-btn" onClick={onClearTable}>
                  Clear MAC address table
                </button>
                <p className="nc-hint">
                  This is the switch&apos;s table (MAC address → port). It is
                  not the same as a computer&apos;s ARP cache (IP address → MAC
                  address) or DNS (name → IP address).
                </p>
              </div>
            ),
          },
        ]),
    {
      id: 'log',
      label: 'Activity Log',
      icon: '📜',
      pinned: true,
      render: () => (
        <div className="nc-form">
          {log.length ? (
            <ol className="nc-ft-log nc-sw-log" aria-label="Switch activity">
              {log
                .slice()
                .reverse()
                .map((e, n) => (
                  <li
                    key={n}
                    className={
                      e.kind === 'frame-dropped'
                        ? 'nc-ft-fail'
                        : e.kind === 'mac-learned'
                          ? 'nc-ft-ok'
                          : ''
                    }
                  >
                    <strong>{KIND[e.kind]}</strong> {e.message}{' '}
                    <span className="nc-mono">({e.test})</span>
                  </li>
                ))}
            </ol>
          ) : (
            <p className="nc-hint">No activity yet. Run a test.</p>
          )}
          <button className="nc-btn nc-btn-ghost" onClick={onClearLog}>
            Clear log and statistics
          </button>
        </div>
      ),
    },
    {
      id: 'stats',
      label: 'Statistics',
      icon: '📊',
      pinned: true,
      render: () => (
        <table className="nc-table" aria-label="Statistics">
          <tbody>
            {(
              [
                ['Frames received', stats.received],
                ['Forwarded to one port', stats.forwarded],
                ['Flooded to all other ports', stats.flooded],
                ['MAC addresses learned', stats.learned],
                ['Frames dropped', stats.dropped],
              ] as const
            ).map(([k, v]) => (
              <tr key={k}>
                <th>{k}</th>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ),
    },
  ];
  return (
    <VirtualDevice
      title={device.name}
      subtitle={`${what[0].toUpperCase()}${what.slice(1)} management console`}
      status={device.powered ? 'Powered on' : 'Switched off'}
      apps={apps}
      initialApp="overview"
      onClose={onClose}
    />
  );
}
