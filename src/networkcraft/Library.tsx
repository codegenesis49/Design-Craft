// Compact asset library: small hardware tiles with names underneath,
// search, tooltips and drag-to-canvas. Only devices and connections that the
// simulator really supports are listed (no placeholder items).

import { useState } from 'react';
import { Hardware } from '../shared/assets/hardware';
import { cableTools, presets, type Group, type Preset } from './engine/devices';

export type CableTool = (typeof cableTools)[number]['id'];

const order: Group[] = [
  'End Devices',
  'Network Devices',
  'Servers',
  'Connections',
  'Wireless',
  'Security',
  'WAN Infrastructure',
];

type Item =
  | { type: 'device'; id: Preset; label: string; group: Group; tip: string }
  | { type: 'cable'; id: CableTool; label: string; group: Group; tip: string };

const items: Item[] = [
  ...(Object.entries(presets) as [Preset, (typeof presets)[Preset]][]).map(
    ([id, p]): Item => ({
      type: 'device',
      id,
      label: p.label,
      group: p.group,
      tip: `${p.fullName}. ${p.purpose}`,
    }),
  ),
  ...cableTools.map(
    (c): Item => ({
      type: 'cable',
      id: c.id,
      label: c.label,
      group: c.group,
      tip: c.help,
    }),
  ),
];

const assetOf = (i: Item) =>
  i.type === 'device'
    ? presets[i.id].asset
    : cableTools.find((c) => c.id === i.id)!.asset;

export default function Library({
  onAdd,
  tool,
  onTool,
}: {
  onAdd: (p: Preset) => void;
  tool: CableTool | null;
  onTool: (t: CableTool | null) => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = items.filter(
    (i) =>
      !q ||
      i.label.toLowerCase().includes(q) ||
      i.tip.toLowerCase().includes(q) ||
      i.group.toLowerCase().includes(q),
  );
  return (
    <div className="nc-lib">
      <input
        className="nc-lib-search"
        type="search"
        placeholder="Search devices…"
        aria-label="Search the device library"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {order.map((g) => {
        const group = shown.filter((i) => i.group === g);
        if (!group.length) return null;
        return (
          <section key={g}>
            <h3>{g}</h3>
            <div className="nc-lib-grid">
              {group.map((i) => (
                <button
                  key={i.id}
                  className={`nc-lib-tile ${tool === i.id ? 'nc-lib-tile-on' : ''}`}
                  title={i.tip}
                  aria-pressed={i.type === 'cable' ? tool === i.id : undefined}
                  draggable={i.type === 'device'}
                  onDragStart={(e) => {
                    if (i.type !== 'device') return;
                    e.dataTransfer.setData('application/x-networkcraft', i.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() =>
                    i.type === 'device'
                      ? onAdd(i.id)
                      : onTool(tool === i.id ? null : i.id)
                  }
                >
                  <Hardware asset={assetOf(i)} size={30} />
                  <span>{i.label}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {!shown.length && <p className="nc-hint">Nothing matches “{query}”.</p>}
      <p className="nc-hint nc-lib-help">
        Drag a device onto the canvas or click it. For cables, pick Ethernet
        cable or WAN link and click two devices, or drag from the dot under a
        device. Wireless devices join an access point from their Wi-Fi app.
      </p>
    </div>
  );
}
