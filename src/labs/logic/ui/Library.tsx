// Searchable asset library, organised by category. Items can be dragged onto
// the circuit view or clicked to add. Environmental objects run actions in
// the simulation view (release the cat, start the rain).
import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { COMPONENTS, ENRICHMENT } from '../model';
import { sensorByType } from '../../core/devices';
import { AssetTile } from './assets';
import type { LibraryItem } from './Canvas';
import type { WorldAction } from './worlds';

const SECTIONS = [
  ['gates', 'Logic gates'],
  ['inputs', 'Inputs'],
  ['sensors', 'Sensors'],
  ['outputs', 'Outputs'],
  ['objects', 'Environmental objects'],
  ['advanced', 'Advanced components'],
] as const;

const section = (item: LibraryItem) => {
  const t = COMPONENTS[item.type];
  if (!t) return 'inputs';
  if (t.kind === 'gate') return ENRICHMENT.has(item.type) ? 'advanced' : 'gates';
  if (t.kind === 'output') return 'outputs';
  if (['keypad', 'rfid', 'timer', 'beam'].includes(item.type) && !item.var) return 'advanced';
  return t.kind === 'input' ? 'inputs' : 'sensors';
};

export function Library({
  items,
  objects,
  onAdd,
  meanings = {},
}: {
  items: LibraryItem[];
  objects: WorldAction[];
  onAdd: (item: LibraryItem) => void;
  /** "1 when it is dark", per variable, for the environment. */
  meanings?: Record<string, string>;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({ advanced: false });
  const query = q.trim().toLowerCase();
  const grouped = useMemo(() => {
    const g: Record<string, LibraryItem[]> = {};
    for (const it of items) {
      const name = (it.label ?? COMPONENTS[it.type]?.label ?? it.type).toLowerCase();
      if (query && !name.includes(query) && !it.type.includes(query)) continue;
      (g[section(it)] ??= []).push(it);
    }
    return g;
  }, [items, query]);
  const objs = objects.filter((o) => !query || o.label.toLowerCase().includes(query));
  return (
    <aside className="lg-library" aria-label="Asset library">
      <label className="lg-search">
        <Search size={15} aria-hidden="true" />
        <input type="search" placeholder="Search components" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search components" />
      </label>
      <div className="lg-library-scroll">
        {SECTIONS.map(([id, title]) => {
          const list = id === 'objects' ? null : grouped[id];
          if (id === 'objects' ? !objs.length : !list?.length) return null;
          const collapsed = id === 'advanced' && !open.advanced && !query;
          return (
            <section key={id}>
              <h3>
                <button className="lg-sec" aria-expanded={!collapsed} onClick={() => setOpen((o) => ({ ...o, [id]: !collapsed ? false : true }))}>
                  {title}
                  {id === 'advanced' && <small> beyond GCSE</small>}
                </button>
              </h3>
              {!collapsed &&
                (id === 'objects'
                  ? objs.map((o) => (
                      <button key={o.id} className={`lg-object${o.pressed ? ' on' : ''}`} onClick={o.run} disabled={o.disabled} aria-pressed={o.pressed}>
                        {o.label}
                      </button>
                    ))
                  : list!.map((item) => {
                      const t = COMPONENTS[item.type];
                      const meaning = item.var ? meanings[item.var] : sensorByType.get(item.type)?.meaning;
                      return (
                        <button
                          key={item.type + (item.var ?? '')}
                          className="lg-item"
                          draggable
                          title={`${t.description}${meaning ? ` ${meaning}.` : ''}`}
                          onDragStart={(e) => e.dataTransfer.setData('text/x-logic', JSON.stringify(item))}
                          onClick={() => onAdd(item)}
                        >
                          <AssetTile type={item.type} size={30} />
                          <span>
                            <strong>{item.label ?? t.label}</strong>
                            {meaning && <small>{meaning}</small>}
                            {ENRICHMENT.has(item.type) && <small className="lg-enrich">Enrichment</small>}
                          </span>
                        </button>
                      );
                    }))}
            </section>
          );
        })}
      </div>
    </aside>
  );
}
