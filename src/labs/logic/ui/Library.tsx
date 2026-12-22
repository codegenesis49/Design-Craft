// Compact component library with collapsible categories. Items can be dragged
// onto the circuit or clicked to add. Descriptions appear as a tooltip and
// behind the small info button, so the list stays short.
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Info, Search } from 'lucide-react';
import { COMPONENTS, ENRICHMENT } from '../model';
import { sensorByType } from '../../core/devices';
import { AssetTile } from './assets';
import type { LibraryItem } from './Canvas';

const SECTIONS = [
  ['gates', 'Logic gates'],
  ['inputs', 'Inputs'],
  ['sensors', 'Sensors'],
  ['outputs', 'Outputs'],
  ['advanced', 'More gates'],
] as const;

const section = (item: LibraryItem) => {
  const t = COMPONENTS[item.type];
  if (!t) return 'inputs';
  if (t.kind === 'gate') return ENRICHMENT.has(item.type) ? 'advanced' : 'gates';
  if (t.kind === 'output') return 'outputs';
  if (['switch', 'button', 'armed', 'keypad', 'rfid', 'timer'].includes(item.type)) return 'inputs';
  return t.kind === 'input' ? 'inputs' : 'sensors';
};

export function Library({
  items,
  onAdd,
  meanings = {},
  collapsed = false,
  onCollapse,
}: {
  items: LibraryItem[];
  onAdd: (item: LibraryItem) => void;
  /** "1 when it is dark", per variable, for the environment. */
  meanings?: Record<string, string>;
  collapsed?: boolean;
  onCollapse?: () => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({ advanced: false });
  const [info, setInfo] = useState<string | null>(null);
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
  const many = items.length > 10;
  return (
    <aside className={`lg-library${collapsed ? ' collapsed' : ''}`} aria-label="Components">
      <div className="lg-lib-head">
        {!collapsed && <strong>Components</strong>}
        {onCollapse && (
          <button className="lg-icon-btn" onClick={onCollapse} aria-label={collapsed ? 'Show components' : 'Hide components'} title={collapsed ? 'Show components' : 'Hide components'}>
            {collapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} style={{ transform: 'rotate(90deg)' }} />}
          </button>
        )}
      </div>
      {!collapsed && many && (
        <label className="lg-search">
          <Search size={14} aria-hidden="true" />
          <input type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search components" />
        </label>
      )}
      <div className="lg-library-scroll">
        {SECTIONS.map(([id, title]) => {
          const list = grouped[id];
          if (!list?.length) return null;
          const shut = !query && (open[id] === undefined ? false : !open[id]);
          return (
            <section key={id} className="lg-lib-sec">
              {!collapsed && (
                <button className="lg-sec" aria-expanded={!shut} onClick={() => setOpen((o) => ({ ...o, [id]: shut }))}>
                  {shut ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                  {title}
                </button>
              )}
              {!shut &&
                list.map((item) => {
                  const t = COMPONENTS[item.type];
                  const meaning = item.var ? meanings[item.var] : sensorByType.get(item.type)?.meaning;
                  const key = item.type + (item.var ?? '');
                  const name = item.label ?? t.label;
                  const tip = `${t.description}${meaning ? ` Gives ${meaning}.` : ''}`;
                  return (
                    <div key={key} className="lg-item-row">
                      <button
                        className="lg-item"
                        draggable
                        title={`${name}: ${tip}`}
                        aria-label={`Add ${name}`}
                        onDragStart={(e) => e.dataTransfer.setData('text/x-logic', JSON.stringify(item))}
                        onClick={() => onAdd(item)}
                      >
                        <AssetTile type={item.type} size={26} />
                        {!collapsed && <span>{name}</span>}
                      </button>
                      {!collapsed && (
                        <button className="lg-info" aria-label={`About ${name}`} aria-expanded={info === key} onClick={() => setInfo(info === key ? null : key)}>
                          <Info size={13} />
                        </button>
                      )}
                      {!collapsed && info === key && <p className="lg-item-info">{tip}</p>}
                    </div>
                  );
                })}
            </section>
          );
        })}
      </div>
    </aside>
  );
}
