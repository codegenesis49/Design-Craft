import { useState } from 'react';
import type { Device, Topology } from './engine/types';
import type { Simulator } from './engine/sim';
import {
  ApSettings,
  Field,
  HostSettings,
  L2Management,
  RouterSettings,
  ServiceSettings,
  useAdvanced,
} from './forms';
import { DeviceArt, presetFor } from './icons';
import { presets } from './engine/devices';

type Props = {
  topology: Topology;
  sim: Simulator;
  selected: string | null;
  tick: number;
  onChange: (t: Topology) => void;
  onDevice: (d: Device) => void;
  onOpen: (id: string) => void;
  onConnect: (a: string, b: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onClearMac: (id: string) => void;
};

const kindLabel: Record<Device['kind'], string> = {
  pc: 'Desktop PC',
  laptop: 'Laptop',
  phone: 'Smartphone',
  printer: 'Network printer',
  hub: 'Hub (Layer 1)',
  server: 'Server',
  switch: 'Switch (Layer 2)',
  router: 'Router (Layer 3)',
  ap: 'Wireless access point',
};

export default function Inspector(props: Props) {
  const { topology, sim, selected, onChange } = props;
  const device = topology.devices.find((d) => d.id === selected);
  const link = topology.links.find((l) => l.id === selected);
  const zone = topology.zones.find((z) => z.id === selected);
  if (device) return <DeviceInspector {...props} device={device} />;
  if (link) {
    const wanLink = [link.a, link.b].every(
      (e) =>
        topology.devices
          .find((d) => d.id === e.device)
          ?.ifaces.find((i) => i.id === e.iface)?.wan,
    );
    const end = (e: typeof link.a) => {
      const d = topology.devices.find((x) => x.id === e.device);
      return `${d?.name} ${d?.ifaces.find((i) => i.id === e.iface)?.name}`;
    };
    return (
      <div className="nc-form">
        <h3>{wanLink ? 'WAN link' : 'Ethernet cable'}</h3>
        <p>
          {end(link.a)} ↔ {end(link.b)}
        </p>
        <p className="nc-hint">
          {wanLink
            ? 'A wide area network link joins routers in different places. Each end is a router WAN port, and the link is its own small network.'
            : 'A copper Ethernet cable carries frames between two ports. Unplug it to see what stops working.'}
        </p>
        <label className="nc-toggle">
          <input
            type="checkbox"
            checked={link.up}
            onChange={(e) =>
              onChange({
                ...topology,
                links: topology.links.map((l) =>
                  l.id === link.id ? { ...l, up: e.target.checked } : l,
                ),
              })
            }
          />
          Cable plugged in
        </label>
        <button
          className="nc-btn nc-btn-danger"
          onClick={() => props.onDelete(link.id)}
        >
          Remove cable
        </button>
      </div>
    );
  }
  if (zone)
    return (
      <div className="nc-form">
        <h3>Network label</h3>
        <Field
          label="Label"
          value={zone.label}
          mono={false}
          onChange={(label) =>
            onChange({
              ...topology,
              zones: topology.zones.map((z) =>
                z.id === zone.id ? { ...z, label } : z,
              ),
            })
          }
        />
        <div className="nc-field">
          <label htmlFor="zone-kind">Type</label>
          <select
            id="zone-kind"
            value={zone.kind}
            onChange={(e) =>
              onChange({
                ...topology,
                zones: topology.zones.map((z) =>
                  z.id === zone.id
                    ? { ...z, kind: e.target.value as 'lan' | 'wan' }
                    : z,
                ),
              })
            }
          >
            <option value="lan">LAN</option>
            <option value="wan">WAN</option>
          </select>
        </div>
        <p className="nc-hint">
          Drag the corners to resize. Labels are for your diagram; they do not
          change how the network works.
        </p>
        <button
          className="nc-btn nc-btn-danger"
          onClick={() => props.onDelete(zone.id)}
        >
          Delete label
        </button>
      </div>
    );
  return (
    <div className="nc-form">
      <h3>Device inspector</h3>
      <p className="nc-hint">
        Select a device, cable or network label to see its settings.
      </p>
      <ul className="nc-tips">
        <li>Drag devices from the library onto the canvas.</li>
        <li>
          Drag from the small dot under a device to another device to add a
          cable.
        </li>
        <li>
          Double-click a computer, laptop, phone or server to open its desktop.
        </li>
        <li>
          For a cable, you can also click Ethernet cable or WAN link in the
          library and then the two devices.
        </li>
        <li>
          Open View in the top bar to change the device size or show advanced
          options.
        </li>
        <li>Press Delete to remove the selected item.</li>
      </ul>
    </div>
  );
}

function DeviceInspector({
  topology,
  sim,
  device,
  onDevice,
  onOpen,
  onConnect,
  onDelete,
  onDuplicate,
  onClearMac,
}: Props & { device: Device }) {
  const [target, setTarget] = useState('');
  const advanced = useAdvanced();
  const info = presets[presetFor(device)];
  const links = topology.links.filter(
    (l) => l.a.device === device.id || l.b.device === device.id,
  );
  const desktop =
    device.kind === 'pc' ||
    device.kind === 'laptop' ||
    device.kind === 'phone' ||
    device.kind === 'server';
  const host = desktop || device.kind === 'printer';
  return (
    <div className="nc-form">
      <div className="nc-inspector-head">
        <span className="nc-inspector-art">
          <DeviceArt device={device} size={34} />
        </span>
        <div>
          <h3>{device.name}</h3>
          <p className="nc-meta">{kindLabel[device.kind]}</p>
        </div>
      </div>
      <details className="nc-about">
        <summary>About this device: {info.fullName}</summary>
        <dl>
          <dt>What it does</dt>
          <dd>{info.purpose}</dd>
          <dt>Where it is used</dt>
          <dd>{info.use}</dd>
          <dt>What to configure</dt>
          <dd>{info.configure}</dd>
          <dt>Key ideas</dt>
          <dd>{info.concepts}</dd>
        </dl>
      </details>
      <div className="nc-row">
        <label className="nc-toggle">
          <input
            type="checkbox"
            checked={device.powered}
            onChange={(e) => onDevice({ ...device, powered: e.target.checked })}
          />
          Powered on
        </label>
        {desktop && (
          <button
            className="nc-btn nc-btn-primary"
            onClick={() => onOpen(device.id)}
          >
            Open desktop
          </button>
        )}
      </div>
      {host && <HostSettings device={device} onChange={onDevice} />}
      {device.kind === 'server' && (
        <ServiceSettings device={device} onChange={onDevice} />
      )}
      {device.kind === 'router' && (
        <RouterSettings device={device} onChange={onDevice} />
      )}
      {device.kind === 'ap' && (
        <ApSettings device={device} onChange={onDevice} />
      )}
      {(device.kind === 'switch' || device.kind === 'hub') && (
        <>
          <Field
            label={device.kind === 'hub' ? 'Hub name' : 'Switch name'}
            value={device.name}
            mono={false}
            onChange={(name) => onDevice({ ...device, name })}
          />
          <fieldset className="nc-fieldset">
            <legend>Ports</legend>
            {device.ifaces.map((i) => (
              <label key={i.id} className="nc-toggle">
                <input
                  type="checkbox"
                  checked={i.enabled}
                  onChange={(e) =>
                    onDevice({
                      ...device,
                      ifaces: device.ifaces.map((x) =>
                        x.id === i.id ? { ...x, enabled: e.target.checked } : x,
                      ),
                    })
                  }
                />
                {i.name}{' '}
                {links.some((l) =>
                  [l.a, l.b].some(
                    (e) => e.device === device.id && e.iface === i.id,
                  ),
                )
                  ? '· connected'
                  : '· free'}
              </label>
            ))}
          </fieldset>
          {device.kind === 'switch' && (
            <L2Management device={device} onChange={onDevice} />
          )}
          {device.kind === 'hub' && (
            <p className="nc-hint">
              A hub has no MAC address table: it repeats every frame out of
              every other port. Watch a ping to see the difference from a
              switch.
            </p>
          )}
        </>
      )}
      {(device.kind === 'switch' || device.kind === 'ap') && (
        <section>
          <h4>MAC address table</h4>
          <MacTable sim={sim} id={device.id} />
          <button className="nc-btn" onClick={() => onClearMac(device.id)}>
            Clear learned addresses
          </button>
        </section>
      )}
      {device.kind === 'router' && (
        <section>
          <h4>Routing table</h4>
          <table className="nc-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Destination</th>
                <th>Next hop</th>
                <th>Interface</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {sim.routeRows(device.id).map((r, i) => (
                <tr key={i}>
                  <td title={r.type === 'C' ? 'Connected' : 'Static'}>
                    {r.type === 'C' ? 'Connected' : 'Static'}
                  </td>
                  <td className="nc-mono">
                    {r.network}
                    {advanced ? `/${r.prefix ?? '?'}` : ''}
                  </td>
                  <td className="nc-mono">{r.nextHop}</td>
                  <td>{r.iface}</td>
                  <td>{r.status === 'usable' ? '✔ usable' : `✖ ${r.note}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section>
        <h4>Connections</h4>
        {links.length ? (
          <ul className="nc-list">
            {links.map((l) => {
              const [mine, other] =
                l.a.device === device.id ? [l.a, l.b] : [l.b, l.a];
              const d = topology.devices.find((x) => x.id === other.device);
              return (
                <li key={l.id}>
                  {device.ifaces.find((i) => i.id === mine.iface)?.name} →{' '}
                  {d?.name} {d?.ifaces.find((i) => i.id === other.iface)?.name}{' '}
                  {l.up ? '' : '(unplugged)'}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="nc-hint">No cables yet.</p>
        )}
        <div className="nc-row">
          <label className="nc-inline">
            Cable to
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Choose a device…</option>
              {topology.devices
                .filter((d) => d.id !== device.id)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </label>
          <button
            className="nc-btn"
            disabled={!target}
            onClick={() => onConnect(device.id, target)}
          >
            Connect
          </button>
        </div>
      </section>
      <div className="nc-row">
        <button className="nc-btn" onClick={() => onDuplicate(device.id)}>
          Duplicate
        </button>
        <button
          className="nc-btn nc-btn-danger"
          onClick={() => onDelete(device.id)}
        >
          Delete device
        </button>
      </div>
    </div>
  );
}

function MacTable({ sim, id }: { sim: Simulator; id: string }) {
  const rows = sim.macRows(id);
  if (!rows.length)
    return (
      <p className="nc-hint">
        Empty. The switch learns addresses as frames arrive, so send some
        traffic.
      </p>
    );
  return (
    <table className="nc-table">
      <thead>
        <tr>
          <th>Port</th>
          <th>Learned MAC address</th>
          <th>Status</th>
          <th>Last seen</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.mac}>
            <td>{r.port}</td>
            <td className="nc-mono">{r.mac}</td>
            <td>Learned (dynamic)</td>
            <td className="nc-mono">{r.learnedAt}ms</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
