// Computer Builder: drag components into an illustrated case, inspect and
// configure them, then press the power button to watch the boot sequence.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Cable, Power, Search, Trash2 } from 'lucide-react';
import { usePrefs } from '../shell';
import {
  PARTS,
  SLOTS,
  boot,
  canPlace,
  defaults,
  part,
  remove,
  slot as slotDef,
  specOf,
  totals,
  type Build,
  type BootResult,
  type PartKind,
  type SlotId,
} from './builder';
import { PartArt } from './art';
import { Spec } from './common';

const W = 900;
const H = 520;
const RECTS: Record<SlotId, [number, number, number, number]> = {
  board: [50, 50, 330, 330],
  socket: [150, 78, 92, 92],
  cooler: [150, 78, 92, 92],
  ram1: [268, 66, 24, 136],
  ram2: [300, 66, 24, 136],
  rom: [70, 196, 64, 44],
  pcie16: [70, 258, 290, 42],
  pcie1: [70, 314, 180, 40],
  bay1: [410, 52, 130, 58],
  bay2: [410, 118, 130, 58],
  bay3: [410, 184, 130, 58],
  fan: [420, 268, 110, 110],
  psu: [50, 400, 262, 84],
  display: [598, 24, 284, 206],
  usb1: [598, 300, 88, 78],
  usb2: [696, 300, 88, 78],
  usb3: [794, 300, 88, 78],
  audio: [598, 404, 88, 78],
};
const pct = ([x, y, w, h]: [number, number, number, number]) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` });
const centre = (s: SlotId) => {
  const [x, y, w, h] = RECTS[s];
  return [x + w / 2, y + h / 2];
};

const ROLE_LABEL: Record<string, string> = {
  board: 'Board',
  process: 'Processing',
  memory: 'Memory',
  storage: 'Storage',
  power: 'Power',
  cooling: 'Cooling',
  communication: 'Communication',
  input: 'Input devices',
  output: 'Output devices',
};

type Carry = { kind: PartKind; from?: SlotId };

function RamStick() {
  return (
    <svg viewBox="0 0 20 120" preserveAspectRatio="none" aria-hidden="true">
      <rect x="1" y="1" width="18" height="118" rx="2" fill="#1f7a4d" stroke="#5fd39a" />
      {[10, 36, 62, 88].map((y) => (
        <rect key={y} x="4" y={y} width="10" height="20" rx="1" fill="#0b141c" />
      ))}
      <rect x="15" y="4" width="3" height="112" fill="#f2c14e" />
    </svg>
  );
}

function Desktop() {
  return (
    <div className="sx-desktop" aria-label="Operating system desktop">
      <div className="sx-desk-icons">
        {['📁 Files', '🌐 Browser', '📝 Docs', '⚙️ Settings'].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <div className="sx-desk-window">
        <b>Welcome to ITCraft OS</b>
        <span>Your computer is ready.</span>
      </div>
      <div className="sx-taskbar">
        <span className="sx-start" />
        <span>⌕ Search</span>
        <span className="sx-tray">12:00</span>
      </div>
    </div>
  );
}

export function BuilderWorkspace({ build, onChange, side, onBoot }: { build: Build; onChange: (b: Build) => void; side?: ReactNode; onBoot?: (r: BootResult) => void }) {
  const { reduced } = usePrefs();
  const [query, setQuery] = useState('');
  const [carry, setCarry] = useState<Carry | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number; moved: boolean } | null>(null);
  const [selected, setSelected] = useState<SlotId | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'fail' | 'info'; text: string } | null>(null);
  const [wires, setWires] = useState(false);
  const [power, setPower] = useState<{ result: BootResult; step: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const dropped = useRef(false);

  const t = totals(build);
  const parts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PARTS.filter((p) => !q || p.name.toLowerCase().includes(q) || p.keywords.includes(q));
  }, [query]);
  const groups = useMemo(() => {
    const g = new Map<string, typeof PARTS>();
    for (const p of parts) g.set(p.role, [...(g.get(p.role) ?? []), p]);
    return [...g.entries()];
  }, [parts]);

  // Boot animation.
  useEffect(() => {
    if (!power) return;
    if (power.step >= power.result.steps.length - 1) return;
    const cur = power.result.steps[power.step];
    const ms = reduced ? 250 : cur.stage === 'load-os' ? 1800 : 1100;
    const id = setTimeout(() => setPower((p) => p && { ...p, step: p.step + 1 }), ms);
    return () => clearTimeout(id);
  }, [power, reduced]);

  const update = (b: Build) => {
    setPower(null);
    onChange(b);
  };

  const place = (c: Carry, at: SlotId) => {
    const base = c.from ? remove(build, c.from) : build;
    const r = canPlace(base, c.kind, at);
    if (!r.ok) {
      setMessage({ tone: 'fail', text: r.reason });
      return false;
    }
    const item = c.from ? build[c.from]! : defaults(c.kind);
    update({ ...base, [at]: item });
    setSelected(at);
    setMessage({ tone: 'ok', text: `${part(c.kind).name} installed in the ${slotDef(at).label.toLowerCase()}.` });
    setCarry(null);
    return true;
  };

  const slotUnder = (x: number, y: number, kind: PartKind) => {
    const els = document.elementsFromPoint(x, y).filter((e) => (e as HTMLElement).dataset?.slot) as HTMLElement[];
    const ids = els.map((e) => e.dataset.slot as SlotId);
    return ids.find((id) => part(kind).fits.includes(id)) ?? ids[0];
  };
  const overLibrary = (x: number, y: number) => document.elementsFromPoint(x, y).some((e) => (e as HTMLElement).classList?.contains('sx-library'));

  const beginDrag = (e: React.PointerEvent, c: Carry) => {
    if (e.button !== 0) return;
    e.preventDefault();
    start.current = { x: e.clientX, y: e.clientY };
    setCarry(c);
    setDrag({ x: e.clientX, y: e.clientY, moved: false });
  };
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const s = start.current!;
      setDrag({ x: e.clientX, y: e.clientY, moved: Math.hypot(e.clientX - s.x, e.clientY - s.y) > 6 });
    };
    const up = (e: PointerEvent) => {
      const s = start.current!;
      const moved = Math.hypot(e.clientX - s.x, e.clientY - s.y) > 6;
      setDrag(null);
      if (!carry) return;
      if (moved || carry.from) {
        dropped.current = true;
        setTimeout(() => (dropped.current = false), 0);
      }
      if (!moved) {
        // A click: keep carrying so the pupil can click a slot instead.
        if (carry.from) {
          setSelected(carry.from);
          setCarry(null);
        } else setMessage({ tone: 'info', text: `Now click a highlighted slot to install the ${part(carry.kind).name.toLowerCase()}.` });
        return;
      }
      if (carry.from && overLibrary(e.clientX, e.clientY)) {
        update(remove(build, carry.from));
        setMessage({ tone: 'info', text: `${part(carry.kind).name} removed.` });
        setCarry(null);
        setSelected(null);
        return;
      }
      const at = slotUnder(e.clientX, e.clientY, carry.kind);
      if (at) place(carry, at);
      else {
        setMessage({ tone: 'info', text: 'Drop the part on one of the highlighted slots.' });
        setCarry(null);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  });

  const slotState = (id: SlotId) => {
    if (!carry) return '';
    const base = carry.from ? remove(build, carry.from) : build;
    if (!part(carry.kind).fits.includes(id)) return 'dim';
    return canPlace(base, carry.kind, id).ok ? 'ok' : 'blocked';
  };

  const result = power?.result;
  const step = power ? result!.steps[power.step] : null;
  const shownSteps = power ? result!.steps.slice(0, power.step + 1) : [];
  const running = !!power && result!.steps[0].ok;
  const failed = !!power && power.step === result!.steps.length - 1 && !result!.booted;
  const atDesktop = !!power && power.step === result!.steps.length - 1 && result!.booted;
  const sel = selected && build[selected] ? { at: selected, item: build[selected]!, def: part(build[selected]!.kind) } : null;

  const pressPower = () => {
    if (power) {
      setPower(null);
      setMessage({ tone: 'info', text: 'Switched off.' });
      return;
    }
    const r = boot(build);
    setPower({ result: r, step: 0 });
    onBoot?.(r);
    setMessage(null);
  };

  const wireLines = () => {
    const lines: { d: string; kind: 'power' | 'data' }[] = [];
    if (!build.psu) return lines;
    const [px, py] = [180, 400];
    const to = (s: SlotId, kind: 'power' | 'data', from: [number, number] = [px, py]) => {
      if (!build[s]) return;
      const [x, y] = s === 'board' ? [215, 380] : s.startsWith('bay') ? [410, RECTS[s][1] + 29] : centre(s);
      lines.push({ d: `M${from[0]} ${from[1]} C ${from[0]} ${(from[1] + y) / 2}, ${x - 40} ${y}, ${x} ${y}`, kind });
    };
    to('board', 'power');
    to('pcie16', 'power');
    to('bay1', 'power');
    to('bay2', 'power');
    to('bay3', 'power');
    if (build.board)
      for (const b of ['bay1', 'bay2', 'bay3'] as SlotId[])
        if (build[b]) lines.push({ d: `M380 ${RECTS[b][1] + 36} H395 V${RECTS[b][1] + 36} H410`, kind: 'data' });
    if (build.board && build.display) lines.push({ d: 'M380 120 C 480 20, 540 100, 598 120', kind: 'data' });
    return lines;
  };

  return (
    <div className="sx-builder">
      <aside className={`sx-library${carry?.from && drag?.moved ? ' bin' : ''}`} aria-label="Component library">
        <label className="sx-search">
          <Search size={14} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search components" aria-label="Search components" />
        </label>
        {carry?.from && drag?.moved && <p className="sx-bin-note"><Trash2 size={14} /> Drop here to remove</p>}
        {groups.map(([role, list]) => (
          <section key={role}>
            <h3>{ROLE_LABEL[role]}</h3>
            {list.map((p) => (
              <button
                key={p.kind}
                className={`sx-lib-item${carry?.kind === p.kind && !carry.from ? ' carrying' : ''}`}
                onPointerDown={(e) => beginDrag(e, { kind: p.kind })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setCarry({ kind: p.kind });
                    setMessage({ tone: 'info', text: `Now choose a highlighted slot for the ${p.name.toLowerCase()} (Tab to it and press Enter).` });
                  }
                }}
                aria-label={`${p.name}: drag to install`}
                title={p.fn}
              >
                <PartArt kind={p.kind} size={34} />
                <span>{p.name}</span>
              </button>
            ))}
          </section>
        ))}
        {!groups.length && <p className="lx-note">No components match “{query}”.</p>}
      </aside>

      <section className="sx-bench-wrap">
        <div className="sx-bench-tools">
          <button className={`sx-power${running ? ' on' : ''}`} onClick={pressPower} aria-label={power ? 'Switch off' : 'Power on'} title={power ? 'Switch off' : 'Power on'}>
            <Power size={18} /> {power ? 'Switch off' : 'Power on'}
          </button>
          <button className="lx-btn sm" aria-pressed={wires} onClick={() => setWires((w) => !w)}>
            <Cable size={15} /> {wires ? 'Hide' : 'Show'} power and data cables
          </button>
          <span className={`sx-budget${t.power > t.capacity ? ' over' : ''}`}>
            Power: {t.power} W needed / {t.capacity || 'no'} PSU{t.capacity ? ' W' : ''}
            <span className="sx-budget-bar" aria-hidden="true">
              <span style={{ width: `${Math.min(100, t.capacity ? (t.power / t.capacity) * 100 : 100)}%` }} />
            </span>
          </span>
          <span className="sx-ram">RAM: {t.ram} GB</span>
        </div>
        {message && (
          <p className={`sx-msg ${message.tone}`} role="status">
            {message.text}
          </p>
        )}
        <div className={`sx-bench${running ? ' running' : ''}${carry ? ' carrying' : ''}`}>
          <svg viewBox={`0 0 ${W} ${H}`} className="sx-bench-bg" aria-hidden="true">
            <rect x="20" y="20" width="540" height="480" rx="20" className="sx-case" />
            <rect x="34" y="34" width="512" height="452" rx="12" className="sx-case-inner" />
            <rect x="580" y="250" width="310" height="250" rx="14" className="sx-desk-area" />
            <text x="598" y="280" className="sx-area-label">
              Back panel ports
            </text>
            <text x="44" y="392" className="sx-area-label">
              Power supply bay
            </text>
            <text x="412" y="44" className="sx-area-label">
              Drive bays
            </text>
            <circle cx="530" cy="470" r="8" className={`sx-led${running ? ' on' : ''}`} />
            <circle cx="510" cy="470" r="5" className={`sx-led hdd${atDesktop || (running && step?.stage === 'load-os') ? ' on' : ''}`} />
            {wires &&
              wireLines().map((l, k) => (
                <path key={k} d={l.d} className={`sx-wire ${l.kind}${running ? ' live' : ''}`} />
              ))}
          </svg>
          {SLOTS.map((s) => {
            const item = build[s.id];
            const st = slotState(s.id);
            const isCooler = s.id === 'cooler';
            const hidden = isCooler && !item && carry?.kind !== 'cooler';
            if (s.needs && !build[s.needs] && !item && st !== 'blocked' && s.area === 'board') return null;
            return (
              <div
                key={s.id}
                data-slot={s.id}
                className={`sx-slot ${s.area} ${s.id}${item ? ' filled' : ''} ${st}${selected === s.id ? ' selected' : ''}${hidden ? ' ghost' : ''}`}
                style={pct(RECTS[s.id])}
                role="button"
                tabIndex={hidden ? -1 : 0}
                aria-label={item ? `${s.label}: ${part(item.kind).name}` : `${s.label}: empty, takes ${s.accepts}`}
                onClick={() => {
                  if (dropped.current) return;
                  if (carry && !drag) place(carry, s.id);
                  else if (item) setSelected(s.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (carry) place(carry, s.id);
                    else if (item) setSelected(s.id);
                  }
                  if ((e.key === 'Delete' || e.key === 'Backspace') && item) update(remove(build, s.id));
                }}
                onPointerDown={item && !carry ? (e) => beginDrag(e, { kind: item.kind, from: s.id }) : undefined}
              >
                {item ? (
                  s.id === 'display' ? (
                    <div className="sx-monitor">
                      <div className={`sx-screen${running && result!.steps.some((x) => x.stage === 'firmware' && x.ok) ? ' on' : ''}`}>
                        {atDesktop ? (
                          <Desktop />
                        ) : power ? (
                          <div className="sx-post">
                            {shownSteps
                              .filter((x) => x.screen)
                              .map((x, k) => (
                                <div key={k} className={x.ok ? '' : 'err'}>
                                  {x.screen}
                                </div>
                              ))}
                            {step?.stage === 'load-os' && <div className="sx-loadbar"><span /></div>}
                          </div>
                        ) : null}
                      </div>
                      <span className="sx-stand" />
                    </div>
                  ) : item.kind === 'ram' ? (
                    <RamStick />
                  ) : (
                    <PartArt kind={item.kind} size={64} spin={running && !reduced && ['cooler', 'fan', 'psu', 'gpu', 'hdd'].includes(item.kind) && (item.kind !== 'hdd' || atDesktop || step?.stage === 'load-os')} on={running} />
                  )
                ) : (
                  <span className="sx-slot-label">{s.label}</span>
                )}
              </div>
            );
          })}
        </div>
        {power && (
          <section className="sx-boot" aria-live="polite" aria-label="Boot sequence">
            <h3>Start-up sequence</h3>
            <ol>
              {shownSteps.map((x, k) => (
                <li key={k} className={x.ok ? (x.warning ? 'warn' : 'ok') : 'fail'}>
                  <strong>{x.title}</strong>
                  <span>{x.detail}</span>
                  {x.sound && <em>🔊 {x.sound}</em>}
                </li>
              ))}
            </ol>
            {failed && <p className="sx-diag">Diagnosis: {step!.title}. Fix it and press the power button again.</p>}
          </section>
        )}
      </section>

      <aside className="sx-inspector" aria-label="Inspector">
        {side}
        {sel ? (
          <section className="sx-card">
            <div className="sx-insp-head">
              <PartArt kind={sel.item.kind} size={52} />
              <div>
                <h3>{sel.def.name}</h3>
                <Spec>{specOf(sel.item.kind)}</Spec>
              </div>
            </div>
            <p>{sel.def.fn}</p>
            {sel.def.options.map((o) => (
              <label key={o.id} className="sx-prop">
                {o.label}
                <select
                  value={String(sel.item.props[o.id])}
                  onChange={(e) => {
                    const v = o.values.find((x) => String(x.value) === e.target.value)!.value;
                    update({ ...build, [sel.at]: { ...sel.item, props: { ...sel.item.props, [o.id]: v } } });
                  }}
                >
                  {o.values.map((v) => (
                    <option key={String(v.value)} value={String(v.value)}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <p className="sx-small">Installed in: {slotDef(sel.at).label}</p>
            <button
              className="lx-btn sm"
              onClick={() => {
                update(remove(build, sel.at));
                setSelected(null);
              }}
            >
              <Trash2 size={14} /> Remove
            </button>
          </section>
        ) : (
          <section className="sx-card">
            <h3>How to build</h3>
            <ol className="sx-steps">
              <li>Drag a component from the library. Slots it fits light up green.</li>
              <li>Start with the motherboard: the CPU, RAM and cards plug into it.</li>
              <li>Click an installed part to see what it does and change its specification.</li>
              <li>Press <b>Power on</b> to start the computer.</li>
            </ol>
          </section>
        )}
        <section className="sx-card">
          <h3>Installed ({Object.keys(build).length})</h3>
          <ul className="sx-installed">
            {(Object.entries(build) as [SlotId, NonNullable<Build[SlotId]>][]).map(([at, i]) => (
              <li key={at}>
                <button onClick={() => setSelected(at)} className={selected === at ? 'on' : ''}>
                  <PartArt kind={i.kind} size={22} /> {part(i.kind).name}
                  <small>{Object.values(i.props).length ? part(i.kind).options.map((o) => o.values.find((v) => v.value === i.props[o.id])?.label).join(', ') : ''}</small>
                </button>
              </li>
            ))}
            {!Object.keys(build).length && <li className="muted">Nothing yet.</li>}
          </ul>
        </section>
      </aside>
      {carry && drag?.moved && (
        <div className="sx-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <PartArt kind={carry.kind} size={56} />
        </div>
      )}
    </div>
  );
}
