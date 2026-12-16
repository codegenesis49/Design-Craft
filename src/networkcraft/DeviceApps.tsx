// Apps inside a NetworkCraft virtual device. Every app talks to the shared
// Simulator; nothing here decides success on its own.

import { useRef, useState } from 'react';
import VirtualDevice, {
  type DeviceApp,
} from '../shared/virtual-device/VirtualDevice';
import type { Simulator, Outcome, BrowseOutcome } from './engine/sim';
import type { Device, Topology } from './engine/types';
import { HostSettings, ServiceSettings, Field } from './forms';
import { PacketInspector, ProtocolNote, type Trace } from './Console';
import type { SimEvent, VFile } from './engine/types';
import { cidr } from './engine/ip';
import { FileManager, FileTransfer } from './FileApps';
import EmailApp from './EmailApp';

type Props = {
  device: Device;
  topology: Topology;
  sim: Simulator;
  onChange: (d: Device) => void;
  /** Whole-network change, e.g. a file arriving on another device. */
  onTopology: (t: Topology) => void;
  onOutcome: (label: string, o: Outcome) => void;
  onClose: () => void;
  trace?: Trace | null;
};

export default function DeviceDesktop({
  device,
  topology,
  sim,
  onChange,
  onTopology,
  onOutcome,
  onClose,
  trace,
}: Props) {
  const assoc = sim.associations().find((a) => a.client === device.id);
  const wired = device.ifaces.some(
    (i) =>
      !i.wireless &&
      sim
        .activeLinks()
        .some((l) =>
          [l.a, l.b].some((e) => e.device === device.id && e.iface === i.id),
        ),
  );
  const tray = (
    <>
      <span
        title={
          assoc?.ok
            ? assoc.reason
            : wired
              ? 'Wired connection'
              : 'Not connected'
        }
      >
        {assoc?.ok ? '📶' : wired ? '🖧' : '⚠'}{' '}
        {assoc?.ok ? 'Wi-Fi' : wired ? 'Ethernet' : 'No network'}
      </span>
      <span>09:42</span>
    </>
  );
  const apps: DeviceApp[] = [
    {
      id: 'settings',
      label: 'Network Settings',
      icon: '⚙️',
      pinned: true,
      render: () => <HostSettings device={device} onChange={onChange} />,
    },
    ...(device.kind === 'laptop' || device.kind === 'phone'
      ? [
          {
            id: 'wifi',
            label: 'Wi-Fi',
            icon: '📶',
            pinned: true,
            render: () => (
              <WifiApp
                device={device}
                topology={topology}
                sim={sim}
                onChange={onChange}
              />
            ),
          },
        ]
      : []),
    {
      id: 'browser',
      label: 'Web Browser',
      icon: '🌐',
      pinned: true,
      render: () => <Browser device={device} sim={sim} onOutcome={onOutcome} />,
    },
    ...(device.kind !== 'server'
      ? [
          {
            id: 'email',
            label: 'Email Client',
            icon: '✉️',
            pinned: true,
            render: () => (
              <EmailApp
                device={device}
                topology={topology}
                sim={sim}
                onChange={onChange}
                onTopology={onTopology}
                onOutcome={onOutcome}
              />
            ),
          },
        ]
      : []),
    {
      id: 'cmd',
      label: 'Command Prompt',
      icon: '⌨️',
      pinned: true,
      render: () => (
        <Terminal device={device} sim={sim} onOutcome={onOutcome} />
      ),
    },
    ...(device.kind === 'server'
      ? [
          {
            id: 'services',
            label: 'Server Services',
            icon: '🗄️',
            pinned: true,
            render: () => (
              <ServiceSettings device={device} onChange={onChange} />
            ),
          },
        ]
      : []),
    {
      id: 'files',
      label: 'File Manager',
      icon: '📁',
      pinned: true,
      render: () => (
        <FileManager
          device={device}
          topology={topology}
          sim={sim}
          onChange={onChange}
          onTopology={onTopology}
          onOutcome={onOutcome}
        />
      ),
    },
    {
      id: 'transfer',
      label: 'File Transfer',
      icon: '⇅',
      pinned: true,
      render: () => (
        <FileTransfer
          device={device}
          topology={topology}
          sim={sim}
          onTopology={onTopology}
          onOutcome={onOutcome}
        />
      ),
    },
    {
      id: 'packets',
      label: 'Packet Inspector',
      icon: '🔬',
      render: () => <DevicePackets device={device} trace={trace ?? null} />,
    },
    {
      id: 'info',
      label: 'Device Info',
      icon: 'ℹ️',
      render: () => <DeviceInfo device={device} sim={sim} />,
    },
  ];
  return (
    <VirtualDevice
      title={device.name}
      subtitle={
        device.kind === 'laptop'
          ? 'Laptop'
          : device.kind === 'phone'
            ? 'Smartphone'
            : device.kind === 'server'
              ? 'Server'
              : 'Desktop PC'
      }
      status={device.powered ? 'Powered on' : 'Switched off'}
      form={
        device.kind === 'laptop'
          ? 'laptop'
          : device.kind === 'phone'
            ? 'phone'
            : 'desktop'
      }
      apps={apps}
      tray={tray}
      onClose={onClose}
    />
  );
}

function WifiApp({
  device,
  topology,
  sim,
  onChange,
}: {
  device: Device;
  topology: Topology;
  sim: Simulator;
  onChange: (d: Device) => void;
}) {
  const [ssid, setSsid] = useState(device.wifi?.ssid ?? '');
  const [password, setPassword] = useState(device.wifi?.password ?? '');
  const visible = topology.devices.filter(
    (d) => d.kind === 'ap' && d.powered && d.ap?.enabled && d.ap.ssid,
  );
  const status = sim.associations().find((a) => a.client === device.id);
  const radio = device.ifaces.find((i) => i.wireless);
  return (
    <div className="nc-form">
      <p className="nc-hint">
        Available networks (all fictional, inside the simulation):
      </p>
      {visible.length ? (
        <ul
          className="nc-list"
          role="listbox"
          aria-label="Available wireless networks"
        >
          {visible.map((ap) => (
            <li key={ap.id}>
              <button
                className={`nc-choice ${ssid === ap.ap!.ssid ? 'nc-choice-on' : ''}`}
                onClick={() => setSsid(ap.ap!.ssid)}
                aria-pressed={ssid === ap.ap!.ssid}
              >
                📶 {ap.ap!.ssid}{' '}
                <small>
                  {ap.ap!.security === 'open'
                    ? 'Open'
                    : `${ap.ap!.security.toUpperCase()} secured`}
                </small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="nc-error">
          No wireless networks found. Is there an access point with an SSID
          switched on?
        </p>
      )}
      <Field
        label="Network name (SSID)"
        value={ssid}
        mono={false}
        onChange={setSsid}
      />
      <Field
        label="Password (fictional)"
        value={password}
        type="password"
        mono={false}
        onChange={setPassword}
      />
      <div className="nc-row">
        <button
          className="nc-btn nc-btn-primary"
          onClick={() => onChange({ ...device, wifi: { ssid, password } })}
        >
          Connect
        </button>
        <button
          className="nc-btn nc-btn-ghost"
          onClick={() =>
            onChange({ ...device, wifi: { ssid: '', password: '' } })
          }
        >
          Disconnect
        </button>
      </div>
      <p role="status" className={status?.ok ? 'nc-ok' : 'nc-error'}>
        {status ? (status.ok ? '✔ ' : '✖ ') + status.reason : 'Not connected.'}
      </p>
      {radio && !radio.enabled && (
        <p className="nc-error">
          The Wi-Fi adapter is disabled in Network Settings.
        </p>
      )}
    </div>
  );
}

function Browser({
  device,
  sim,
  onOutcome,
}: {
  device: Device;
  sim: Simulator;
  onOutcome: Props['onOutcome'];
}) {
  const [url, setUrl] = useState('http://');
  const [history, setHistory] = useState<string[]>([]);
  const [result, setResult] = useState<BrowseOutcome | null>(null);
  function go(target = url, push = true) {
    const r = sim.browse(device.id, target);
    setResult(r);
    setUrl(target);
    if (push) setHistory((h) => [...h, target]);
    onOutcome(`Browser on ${device.name}: ${target}`, r);
  }
  return (
    <div className="nc-browser">
      <form
        className="nc-urlbar"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <button
          type="button"
          className="nc-btn nc-btn-ghost"
          aria-label="Back"
          disabled={history.length < 2}
          onClick={() => {
            const h = history.slice(0, -1);
            setHistory(h);
            go(h[h.length - 1], false);
          }}
        >
          ←
        </button>
        <button
          type="button"
          className="nc-btn nc-btn-ghost"
          aria-label="Refresh"
          disabled={!history.length}
          onClick={() => go(url, false)}
        >
          ↻
        </button>
        <span
          className="nc-lock"
          title={
            result?.secure && result.ok
              ? 'Secure (simulated HTTPS)'
              : 'Not secure'
          }
        >
          {result?.secure && result.ok ? '🔒' : 'ⓘ'}
        </span>
        <input
          aria-label="Address"
          className="nc-mono"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          spellCheck={false}
        />
        <button className="nc-btn nc-btn-primary">Go</button>
      </form>
      <div className="nc-page-view" aria-live="polite">
        {!result && (
          <p className="nc-hint">
            Type a virtual address such as http://www.school.example or
            http://192.168.2.30. Only pages inside the simulation can load.
          </p>
        )}
        {result?.ok && result.page && (
          <article>
            <h2>{result.page.title}</h2>
            {result.page.body.split('\n').map((line, i) => (
              <p key={i}>{line}</p>
            ))}
            <footer className="nc-meta">
              Served by {result.address} · {result.status} OK
            </footer>
          </article>
        )}
        {result && !result.ok && (
          <div className="nc-browser-error">
            <h2>
              {result.status === 404
                ? '404 Not Found'
                : 'This page can’t be reached'}
            </h2>
            <p>{result.message}</p>
            <p className="nc-hint">
              Open the Simulation console to replay the packets and see where it
              failed.
            </p>
          </div>
        )}
      </div>
      <p className="nc-meta">
        {result
          ? `${result.events.length} simulated events · ${result.ok ? 'Connected' : 'Failed'}`
          : 'Idle'}
      </p>
    </div>
  );
}

const HELP = `Commands:
  ipconfig              show this device's IP settings
  ping <address|name>   test reachability with ICMP
  nslookup <name>       ask the DNS server for an address
  tracert <address>     list routers on the path
  arp -a                show the ARP cache
  cls                   clear the screen`;

function Terminal({
  device,
  sim,
  onOutcome,
}: {
  device: Device;
  sim: Simulator;
  onOutcome: Props['onOutcome'];
}) {
  const [lines, setLines] = useState<string[]>([
    `${device.name} command prompt (simulated). Type help.`,
  ]);
  const [input, setInput] = useState('');
  const [past, setPast] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const end = useRef<HTMLDivElement>(null);
  function run(cmd: string) {
    const [name, ...args] = cmd.trim().split(/\s+/);
    const out: string[] = [];
    const lower = name?.toLowerCase();
    if (!lower) return;
    if (lower === 'cls' || lower === 'clear') return setLines([]);
    if (lower === 'help') out.push(HELP);
    else if (lower === 'ipconfig') {
      for (const i of device.ifaces)
        out.push(
          `${i.name}: ${i.enabled ? '' : '(disabled) '}IPv4 ${i.ip || '—'}  Mask ${i.mask || '—'}${i.ip && i.mask ? `  (${cidr(i.ip, i.mask)})` : ''}  MAC ${i.mac}`,
        );
      out.push(
        `Default gateway: ${device.gateway || '—'}`,
        `DNS server: ${device.dns || '—'}`,
      );
    } else if (lower === 'ping' && args[0]) {
      const r = sim.ping(device.id, args[0]);
      onOutcome(`ping ${args[0]} from ${device.name}`, r);
      out.push(
        r.ok
          ? `Reply from ${r.target}: time=${r.events[r.events.length - 1]?.t ?? 0}ms TTL=${64 - (r.hops?.length ?? 0)}`
          : `Request failed: ${r.message}`,
      );
    } else if (lower === 'nslookup' && args[0]) {
      const r = sim.nslookup(device.id, args[0]);
      onOutcome(`nslookup ${args[0]} from ${device.name}`, r);
      out.push(
        `Server: ${device.dns || '—'}`,
        r.ok ? `Name: ${r.name}\nAddress: ${r.address}` : `*** ${r.message}`,
      );
    } else if ((lower === 'tracert' || lower === 'traceroute') && args[0]) {
      const r = sim.ping(device.id, args[0]);
      onOutcome(`tracert ${args[0]} from ${device.name}`, r);
      const seen = r.hops ?? [
        ...new Set(
          r.events
            .filter((e) => e.kind === 'packet-routed')
            .map((e) => sim.device(e.at)?.name ?? e.at),
        ),
      ];
      seen.forEach((h, i) => out.push(`  ${i + 1}  ${h}`));
      out.push(
        r.ok
          ? `  ${seen.length + 1}  ${r.target}  (destination)`
          : `  *  ${r.message}`,
      );
    } else if (lower === 'arp' && args[0] === '-a') {
      const rows = sim.arpRows(device.id);
      out.push(
        rows.length
          ? rows.map((r) => `  ${r.ip.padEnd(16)} ${r.mac}`).join('\n')
          : 'No ARP entries. (The cache clears when the network changes.)',
      );
    } else out.push(`'${cmd}' is not recognised. Type help.`);
    setLines((l) => [...l, `C:\\> ${cmd}`, ...out]);
    requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'end' }));
  }
  return (
    <div
      className="nc-terminal"
      onClick={() => document.getElementById(`${device.id}-cmd`)?.focus()}
    >
      <pre aria-live="polite">{lines.join('\n')}</pre>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(input);
          setPast((p) => [...p, input]);
          setCursor(-1);
          setInput('');
        }}
      >
        <label htmlFor={`${device.id}-cmd`}>C:\&gt;</label>
        <input
          id={`${device.id}-cmd`}
          value={input}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && past.length) {
              const next =
                cursor < 0 ? past.length - 1 : Math.max(0, cursor - 1);
              setCursor(next);
              setInput(past[next]);
            }
          }}
        />
      </form>
      <div ref={end} />
    </div>
  );
}

function DeviceInfo({ device, sim }: { device: Device; sim: Simulator }) {
  const arp = sim.arpRows(device.id);
  return (
    <div className="nc-form">
      <p>
        <strong>{device.name}</strong> · {device.kind}
      </p>
      <table className="nc-table">
        <thead>
          <tr>
            <th>Interface</th>
            <th>MAC address</th>
            <th>IP address</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {device.ifaces.map((i) => (
            <tr key={i.id}>
              <td>{i.name}</td>
              <td className="nc-mono">{i.mac}</td>
              <td className="nc-mono">{i.ip ? `${i.ip} / ${i.mask}` : '—'}</td>
              <td>{i.enabled ? 'Enabled' : 'Disabled'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h4>ARP cache (IP address → MAC address)</h4>
      {arp.length ? (
        <table className="nc-table" aria-label="ARP cache">
          <thead>
            <tr>
              <th>IP address</th>
              <th>MAC address</th>
            </tr>
          </thead>
          <tbody>
            {arp.map((r) => (
              <tr key={r.ip}>
                <td className="nc-mono">{r.ip}</td>
                <td className="nc-mono">{r.mac}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="nc-hint">Empty. Ping another device to fill it.</p>
      )}
      <p className="nc-hint">
        This computer uses ARP to find the MAC address that belongs to an IP
        address on its own network. A switch keeps a different table (MAC
        address → port), and DNS turns names into IP addresses.
      </p>
    </div>
  );
}

/** Packet Inspector on the device: the events of the last test that touched it. */
function DevicePackets({
  device,
  trace,
}: {
  device: Device;
  trace: Trace | null;
}) {
  const mine = (trace?.outcome.events ?? []).filter(
    (e) => (e.at === device.id || e.to === device.id) && e.layers,
  );
  const [pick, setPick] = useState<SimEvent | undefined>(undefined);
  if (!trace)
    return (
      <p className="nc-hint">
        No traffic captured yet. Run ping, open a web page or copy a file, then
        come back.
      </p>
    );
  const shown = pick ?? mine[0];
  return (
    <div className="nc-device-packets">
      <p className="nc-meta">
        Capture of: <strong>{trace.label}</strong> · {mine.length} packet(s) at{' '}
        {device.name}
      </p>
      <ol className="nc-events">
        {mine.map((e) => (
          <li
            key={e.id}
            className={`nc-event nc-event-${e.status} ${e === shown ? 'nc-event-now' : ''}`}
          >
            <button onClick={() => setPick(e)}>
              <span className="nc-event-icon" aria-label={e.status}>
                {e.status === 'fail' ? '✖' : e.status === 'warn' ? '▲' : '⇢'}
              </span>
              <span className="nc-mono nc-event-t">{e.t}ms</span>
              <span className="nc-event-proto">{e.protocol}</span>
              <span>{e.message}</span>
            </button>
          </li>
        ))}
      </ol>
      <ProtocolNote event={shown} />
      <PacketInspector event={shown} />
    </div>
  );
}
