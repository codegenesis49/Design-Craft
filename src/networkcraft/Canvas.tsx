// Network canvas renderer. It draws the topology and replays the current
// SimEvent; it never computes network behaviour itself.

import { useCallback, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  NodeResizer,
  Position,
  useInternalNode,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeChange,
  type EdgeChange,
  type Connection,
  type NodeProps,
  ConnectionMode,
} from '@xyflow/react';
import { DeviceIcon, StateBadge } from './icons';
import type { Device, SimEvent, Topology, Zone } from './engine/types';
import type { Simulator } from './engine/sim';
import { isIp, isMask } from './engine/ip';
import type { Preset } from './engine/devices';

export type DeviceState = 'ok' | 'warn' | 'fail' | 'off';

export function deviceState(d: Device, sim: Simulator): DeviceState {
  if (!d.powered) return 'off';
  if (d.kind === 'switch') return 'ok';
  if (d.kind === 'ap') return d.ap?.ssid && d.ap.enabled ? 'ok' : 'warn';
  const addressed = d.ifaces.some(
    (i) => i.enabled && isIp(i.ip) && isMask(i.mask),
  );
  if (!addressed) return 'warn';
  const radio = d.ifaces.find((i) => i.wireless);
  if (radio && radio.ip) {
    const a = sim.associations().find((x) => x.client === d.id);
    if (!a?.ok) return 'fail';
  }
  return 'ok';
}

function primaryIp(d: Device) {
  if (d.mgmt?.ip) return d.mgmt.ip;
  const ips = d.ifaces.filter((i) => i.ip).map((i) => i.ip);
  return ips.length > 1 ? `${ips[0]} +${ips.length - 1}` : (ips[0] ?? '');
}

type DeviceData = {
  device: Device;
  state: DeviceState;
  active?: SimEvent;
  ip: string;
};
type ZoneData = { zone: Zone; selected?: boolean };

function DeviceNode({ data, selected }: NodeProps<Node<DeviceData>>) {
  const { device, state, active, ip } = data;
  const kind =
    device.kind === 'server' && device.services?.dns?.enabled
      ? 'dns'
      : device.kind === 'server' && device.services?.http?.enabled
        ? 'web'
        : device.kind;
  return (
    <div
      className={`nc-node nc-node-${device.kind} nc-${state} ${selected ? 'nc-selected' : ''} ${active ? `nc-active nc-active-${active.status}` : ''}`}
    >
      <Handle
        type="source"
        position={Position.Bottom}
        className="nc-handle"
        aria-label={`Drag to cable ${device.name}`}
      />
      <div className="nc-node-icon">
        <DeviceIcon kind={kind} size={42} />
        <StateBadge state={state} />
      </div>
      <div className="nc-node-name">{device.name}</div>
      {ip && <div className="nc-node-ip">{ip}</div>}
      {active?.ports?.length ? (
        <div className="nc-node-ports">{active.ports.join(' → ')}</div>
      ) : null}
    </div>
  );
}

function ZoneNode({ data, selected }: NodeProps<Node<ZoneData>>) {
  return (
    <div className={`nc-zone nc-zone-${data.zone.kind}`}>
      <NodeResizer isVisible={selected} minWidth={160} minHeight={100} />
      <span className="nc-zone-label">{data.zone.label}</span>
    </div>
  );
}

type CableData = {
  wireless?: boolean;
  up: boolean;
  active?: SimEvent;
  label?: string;
};

function center(n: ReturnType<typeof useInternalNode>) {
  if (!n) return null;
  const w = n.measured.width ?? 100;
  const h = n.measured.height ?? 80;
  return {
    x: n.internals.positionAbsolute.x + w / 2,
    y: n.internals.positionAbsolute.y + 30 + Math.min(0, h - h),
  };
}

function CableEdge({
  id,
  source,
  target,
  data,
  selected,
}: EdgeProps<Edge<CableData>>) {
  const a = center(useInternalNode(source));
  const b = center(useInternalNode(target));
  if (!a || !b) return null;
  const active = data?.active;
  const forward = active?.from === source;
  const [p, q] = forward || !active ? [a, b] : [b, a];
  const path = `M${p.x},${p.y} L${q.x},${q.y}`;
  const midX = (a.x + b.x) / 2;
  const midY = (a.y + b.y) / 2;
  return (
    <g
      className={`nc-cable ${data?.wireless ? 'nc-wireless' : ''} ${data?.up ? '' : 'nc-down'} ${selected ? 'nc-cable-selected' : ''} ${active ? 'nc-cable-active' : ''}`}
    >
      <path d={`M${a.x},${a.y} L${b.x},${b.y}`} className="nc-cable-hit" />
      <path
        d={`M${a.x},${a.y} L${b.x},${b.y}`}
        className="nc-cable-line"
        id={`path-${id}`}
      />
      {!data?.up && (
        <text x={midX} y={midY - 6} className="nc-cable-x" textAnchor="middle">
          ✖ cable unplugged
        </text>
      )}
      {active && (
        <g
          className={`nc-packet nc-packet-${active.protocol.toLowerCase()}`}
          key={active.id}
        >
          <circle r="9">
            <animateMotion dur="0.7s" fill="freeze" path={path} />
          </circle>
          <text dy="3.5" textAnchor="middle">
            <animateMotion dur="0.7s" fill="freeze" path={path} />
            {active.protocol.slice(0, 4)}
          </text>
        </g>
      )}
    </g>
  );
}

const nodeTypes = { device: DeviceNode, zone: ZoneNode };
const edgeTypes = { cable: CableEdge };

type Props = {
  topology: Topology;
  sim: Simulator;
  active?: SimEvent;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  onChange: (t: Topology, record?: boolean) => void;
  /** Layout-only change (dragging): no undo entry, results stay valid. */
  onMove: (t: Topology) => void;
  onDragDone: (before: Topology) => void;
  onConnect: (a: string, b: string) => void;
  onDrop: (preset: Preset, x: number, y: number) => void;
  onError: (message: string) => void;
};

export default function Canvas({
  topology,
  sim,
  active,
  selected,
  onSelect,
  onOpen,
  onChange,
  onMove,
  onDragDone,
  onConnect,
  onDrop,
  onError,
}: Props) {
  const flow = useReactFlow();
  const [tick, setTick] = useState(0);
  const beforeDrag = useRef<Topology | null>(null);
  // Keep measured sizes across re-renders; without them React Flow hides
  // nodes until it measures again, which swallows clicks.
  const measured = useRef(new Map<string, { width: number; height: number }>());
  const nodes = useMemo<Node[]>(
    () => [
      ...topology.zones.map<Node<ZoneData>>((zone) => ({
        id: zone.id,
        type: 'zone',
        position: { x: zone.x, y: zone.y },
        style: { width: zone.w, height: zone.h },
        width: zone.w,
        height: zone.h,
        zIndex: -1,
        selected: selected === zone.id,
        data: { zone },
      })),
      ...topology.devices.map<Node<DeviceData>>((device) => ({
        id: device.id,
        type: 'device',
        position: { x: device.x, y: device.y },
        measured: measured.current.get(device.id),
        selected: selected === device.id,
        ariaLabel: `${device.name}, ${device.kind}`,
        data: {
          device,
          state: deviceState(device, sim),
          ip: primaryIp(device),
          active:
            active && active.at === device.id && active.kind !== 'frame-sent'
              ? active
              : undefined,
        },
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [topology, sim, active, selected, tick],
  );
  const edges = useMemo<Edge<CableData>[]>(() => {
    const out: Edge<CableData>[] = topology.links.map((l) => {
      const a = topology.devices.find((d) => d.id === l.a.device);
      const b = topology.devices.find((d) => d.id === l.b.device);
      const pa = a?.ifaces.find((i) => i.id === l.a.iface)?.name;
      const pb = b?.ifaces.find((i) => i.id === l.b.iface)?.name;
      return {
        id: l.id,
        source: l.a.device,
        target: l.b.device,
        type: 'cable',
        selected: selected === l.id,
        ariaLabel: `Cable ${a?.name} ${pa} to ${b?.name} ${pb}`,
        data: {
          up: l.up,
          active: active?.link === l.id ? active : undefined,
          label: `${pa} – ${pb}`,
        },
      };
    });
    for (const l of sim.activeLinks().filter((x) => x.wireless))
      out.push({
        id: l.id,
        source: l.a.device,
        target: l.b.device,
        type: 'cable',
        selectable: false,
        deletable: false,
        data: {
          wireless: true,
          up: true,
          active: active?.link === l.id ? active : undefined,
        },
      });
    return out;
  }, [topology, sim, active, selected]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      let next = topology;
      let changed = false;
      let layoutOnly = true;
      for (const c of changes) {
        if (c.type === 'position' && c.position) {
          const x = Math.round(c.position.x);
          const y = Math.round(c.position.y);
          next = {
            ...next,
            devices: next.devices.map((d) =>
              d.id === c.id ? { ...d, x, y } : d,
            ),
            zones: next.zones.map((z) => (z.id === c.id ? { ...z, x, y } : z)),
          };
          changed = true;
        } else if (c.type === 'dimensions' && c.dimensions && !c.resizing) {
          measured.current.set(c.id, c.dimensions);
        } else if (c.type === 'dimensions' && c.dimensions && c.resizing) {
          next = {
            ...next,
            zones: next.zones.map((z) =>
              z.id === c.id
                ? {
                    ...z,
                    w: Math.round(c.dimensions!.width),
                    h: Math.round(c.dimensions!.height),
                  }
                : z,
            ),
          };
          changed = true;
        } else if (c.type === 'select' && c.selected) onSelect(c.id);
        else if (c.type === 'remove') {
          next = {
            ...next,
            devices: next.devices.filter((d) => d.id !== c.id),
            zones: next.zones.filter((z) => z.id !== c.id),
            links: next.links.filter(
              (l) => l.a.device !== c.id && l.b.device !== c.id,
            ),
          };
          changed = true;
          layoutOnly = false;
        }
      }
      if (changed) layoutOnly ? onMove(next) : onChange(next, true);
      else if (changes.some((c) => c.type === 'dimensions'))
        setTick((n) => n + 1);
    },
    [topology, onChange, onMove, onSelect],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      const removed = changes
        .filter((c) => c.type === 'remove')
        .map((c) => c.id);
      for (const c of changes)
        if (c.type === 'select' && c.selected) onSelect(c.id);
      if (removed.length)
        onChange(
          {
            ...topology,
            links: topology.links.filter((l) => !removed.includes(l.id)),
          },
          true,
        );
    },
    [topology, onChange, onSelect],
  );

  return (
    <div
      className="nc-canvas"
      onDragOver={(e: DragEvent) => {
        if (e.dataTransfer.types.includes('application/x-networkcraft')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e: DragEvent) => {
        const preset = e.dataTransfer.getData(
          'application/x-networkcraft',
        ) as Preset;
        if (!preset) return;
        e.preventDefault();
        const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        onDrop(preset, Math.round(p.x - 50), Math.round(p.y - 30));
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStart={() => (beforeDrag.current = topology)}
        onNodeDragStop={() => {
          if (beforeDrag.current && beforeDrag.current !== topology)
            onDragDone(beforeDrag.current);
          beforeDrag.current = null;
        }}
        onConnect={(c: Connection) => {
          if (c.source && c.target) onConnect(c.source, c.target);
        }}
        isValidConnection={(c) => {
          if (c.source === c.target) return false;
          const isZone = (id: string) =>
            topology.zones.some((z) => z.id === id);
          if (isZone(c.source) || isZone(c.target)) {
            onError('Cables connect devices, not network labels.');
            return false;
          }
          return true;
        }}
        onNodeDoubleClick={(_, n) => onOpen(n.id)}
        onPaneClick={() => onSelect(null)}
        connectionMode={ConnectionMode.Loose}
        elevateNodesOnSelect={false}
        zoomOnDoubleClick={false}
        snapToGrid
        snapGrid={[20, 20]}
        deleteKeyCode={['Delete', 'Backspace']}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        minZoom={0.2}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
