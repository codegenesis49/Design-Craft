// Performance, Memory and Storage labs: free exploration pages.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Play, Power, RotateCcw, StepForward } from 'lucide-react';
import { usePrefs } from '../shell';
import { BASE_CPU, CPU_RANGE, WORKLOADS, seconds, type CpuSpec } from './performance';
import { APPS, BLOCK, CACHE_PROGRAM, RAM_ROM, RAM_TIME, CACHE_TIME, simulateCache, vmClose, vmOpen, vmSpeed, vmStart, vmUsed, vmSwitch, type VmState } from './memory';
import { CHARACTERISTICS, DEVICES, copySeconds, type Characteristic } from './storage';
import { PartArt } from './art';
import { ChallengeLink, Enrich, Intro, SysShell, useLevel, useRecordVisit } from './common';

// ------------------------------------------------------------ Performance
function CpuPicker({ label, cpu, onChange }: { label: string; cpu: CpuSpec; onChange: (c: CpuSpec) => void }) {
  const row = (k: keyof CpuSpec, unit: string, name: string) => (
    <label className="sx-prop">
      {name}
      <select value={cpu[k]} onChange={(e) => onChange({ ...cpu, [k]: Number(e.target.value) })} aria-label={`${label} ${name}`}>
        {CPU_RANGE[k].map((v) => (
          <option key={v} value={v}>
            {v} {unit}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="sx-cpu-pick">
      <h3>{label}</h3>
      <div className="sx-chip-mini" aria-hidden="true">
        <PartArt kind="cpu" size={56} />
      </div>
      {row('clock', 'GHz', 'Clock speed')}
      {row('cores', 'cores', 'Cores')}
      {row('cache', 'MB', 'Cache')}
    </div>
  );
}

function Race({ cpu, w, progress, label }: { cpu: CpuSpec; w: (typeof WORKLOADS)[number]; progress: number; label: string }) {
  const s = seconds(cpu, w);
  const serialShare = (w.work * (1 - w.parallel)) / cpu.clock / ((w.work * (1 - w.parallel) + (w.work * w.parallel) / cpu.cores) / cpu.clock);
  const p = Math.min(1, progress / s.total);
  const coreDone = (k: number) => {
    if (p <= serialShare) return k === 0 ? p / serialShare : 0;
    const par = (p - serialShare) / (1 - serialShare);
    return k === 0 ? 1 : par;
  };
  return (
    <div className="sx-race">
      <div className="sx-race-head">
        <strong>{label}</strong>
        <span>
          {p >= 1 ? `${s.total.toFixed(1)} s` : progress > 0 ? 'working…' : `${cpu.clock} GHz · ${cpu.cores} cores · ${cpu.cache} MB`}
        </span>
      </div>
      <div className="sx-cores" style={{ gridTemplateColumns: `repeat(${Math.min(cpu.cores, 16)}, 1fr)` }}>
        {Array.from({ length: cpu.cores }, (_, k) => (
          <div key={k} className="sx-core" title={`Core ${k + 1}`}>
            <span style={{ height: `${coreDone(k) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="sx-bar">
        <span style={{ width: `${p * 100}%` }} />
      </div>
      {p >= 1 && (
        <p className="sx-small">
          Calculating {s.compute.toFixed(1)} s{s.waiting > 0.05 ? `, waiting for RAM ${s.waiting.toFixed(1)} s (data did not fit in cache)` : ', almost no waiting: the data fits in cache'}.
        </p>
      )}
    </div>
  );
}

export function PerformanceLab() {
  useRecordVisit('/systemscraft/performance', 'Performance Lab');
  const { level } = useLevel();
  const [a, setA] = useState<CpuSpec>(BASE_CPU);
  const [b, setB] = useState<CpuSpec>({ clock: 3, cores: 8, cache: 4 });
  const [wid, setWid] = useState(WORKLOADS[0].id);
  const [t, setT] = useState(0);
  const [running, setRunning] = useState(false);
  const { reduced } = usePrefs();
  const w = WORKLOADS.find((x) => x.id === wid)!;
  const longest = Math.max(seconds(a, w).total, seconds(b, w).total);
  useEffect(() => {
    if (!running) return;
    const scale = longest / 4; // whole race lasts about 4 seconds
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const v = ((now - start) / 1000) * scale;
      setT(v);
      if (v < longest) raf = requestAnimationFrame(tick);
      else setRunning(false);
    };
    if (reduced) {
      setT(longest);
      setRunning(false);
    } else raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, longest, reduced]);
  const reset = () => {
    setT(0);
    setRunning(false);
  };
  const sa = seconds(a, w).total;
  const sb = seconds(b, w).total;
  return (
    <SysShell title="Performance Lab">
      <Intro title="Performance Lab" spec="J277 1.1.2" actions={<ChallengeLink to="/systemscraft/challenges/performance" />}>
        Set up two processors, choose a task and press Race. Which one wins depends on the task.
      </Intro>
      <div className="sx-perf">
        <div className="sx-card">
          <div className="sx-perf-pickers">
            <CpuPicker label="Processor A" cpu={a} onChange={(c) => (setA(c), reset())} />
            <CpuPicker label="Processor B" cpu={b} onChange={(c) => (setB(c), reset())} />
          </div>
          <label className="sx-prop">
            Task
            <select value={wid} onChange={(e) => (setWid(e.target.value), reset())} aria-label="Task">
              {WORKLOADS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <div className="sx-row">
            <button className="lx-btn primary" onClick={() => (setT(0), setRunning(true))} disabled={running}>
              <Play size={15} /> Race
            </button>
            <button className="lx-btn" onClick={reset}>
              <RotateCcw size={15} /> Reset
            </button>
          </div>
        </div>
        <div className="sx-card">
          <Race cpu={a} w={w} progress={t} label="Processor A" />
          <Race cpu={b} w={w} progress={t} label="Processor B" />
          {t >= longest && (
            <p className="sx-verdict" role="status">
              {Math.abs(sa - sb) < 0.05 ? 'A tie.' : `Processor ${sa < sb ? 'A' : 'B'} wins by ${Math.abs(sa - sb).toFixed(1)} s.`} {w.explain}
            </p>
          )}
        </div>
        <details className="sx-card sx-fold sx-facts">
          <summary>What do clock speed, cores and cache do?</summary>
          <dl>
            <dt>Clock speed</dt>
            <dd>The number of fetch-decode-execute cycles per second. 3.5 GHz is 3.5 billion cycles a second. Higher means more instructions each second.</dd>
            <dt>Number of cores</dt>
            <dd>Each core can process instructions independently. More cores only help if the task can be split up; some tasks must be done one step after another.</dd>
            <dt>Cache size</dt>
            <dd>More cache means more frequently used data is kept close to the CPU, so it waits less for slower RAM.</dd>
          </dl>
          {level === 'challenge' && (
            <p className="sx-small">
              <Enrich /> Real performance also depends on heat (a hot CPU slows itself down), how many instructions are done per cycle, and the software. Doubling cores never quite doubles speed, because some work cannot be shared.
            </p>
          )}
        </details>
      </div>
    </SysShell>
  );
}

// ------------------------------------------------------------ Memory
const APP_COLOURS: Record<string, string> = { os: '#64748b', browser: '#0ea5e9', game: '#ef4444', video: '#a855f7', music: '#10b981', docs: '#6366f1', paint: '#f59e0b' };

function RamRom() {
  const [on, setOn] = useState(true);
  const [typed, setTyped] = useState('My history essay, paragraph one…');
  return (
    <div className="sx-ramrom">
      <div className={`sx-chipbox ram${on ? '' : ' off'}`}>
        <PartArt kind="ram" size={70} />
        <h3>RAM</h3>
        <ul>
          {on ? (
            <>
              <li>Operating system</li>
              <li>Word processor</li>
              <li>
                Document: <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Unsaved document" />
              </li>
            </>
          ) : (
            <li className="lost">Empty: contents lost when the power went off (volatile).</li>
          )}
        </ul>
      </div>
      <div className="sx-chipbox rom">
        <PartArt kind="rom" size={70} />
        <h3>ROM</h3>
        <ul>
          <li>Firmware (BIOS/UEFI) start-up instructions</li>
          <li className="kept">{on ? 'Read only during normal use.' : 'Still here: ROM is non-volatile.'}</li>
        </ul>
      </div>
      <div className="sx-ramrom-ctl">
        <button className={`sx-power${on ? ' on' : ''}`} onClick={() => setOn((v) => !v)}>
          <Power size={16} /> {on ? 'Cut the power' : 'Switch back on'}
        </button>
        {!on && <p>When you switch on again, the CPU runs the start-up instructions from ROM and loads the OS back into RAM, but the unsaved document is gone.</p>}
      </div>
      <table className="lx-table sx-compare">
        <thead>
          <tr>
            <th />
            <th>RAM</th>
            <th>ROM</th>
          </tr>
        </thead>
        <tbody>
          {RAM_ROM.map((r) => (
            <tr key={r.label}>
              <th>{r.label}</th>
              <td>{r.ram}</td>
              <td>{r.rom}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function VirtualMemory() {
  const [ram, setRam] = useState(8);
  const [s, setS] = useState<VmState>(() => vmStart(8));
  const used = vmUsed(s);
  const speed = vmSpeed(s);
  const cap = Math.round(ram / BLOCK);
  const apps = APPS.filter((x) => x.id !== 'os');
  return (
    <div className="sx-vm">
      <div className="sx-row">
        <label className="sx-prop inline">
          RAM installed
          <select
            value={ram}
            onChange={(e) => {
              const v = Number(e.target.value);
              setRam(v);
              setS(vmStart(v));
            }}
            aria-label="RAM installed"
          >
            {[4, 8, 16].map((v) => (
              <option key={v} value={v}>
                {v} GB
              </option>
            ))}
          </select>
        </label>
        <span className={`sx-speed-pill ${speed}`} role="status">
          {speed === 'fast' ? 'Running smoothly' : speed === 'slowing' ? 'Slowing down: using virtual memory' : 'Very slow: constant swapping (disk thrashing)'}
        </span>
      </div>
      <div className="sx-apps">
        {apps.map((a) => {
          const open = s.open.includes(a.id);
          return (
            <div key={a.id} className={`sx-app${open ? ' open' : ''}`} style={{ ['--c' as string]: APP_COLOURS[a.id] }}>
              <button onClick={() => setS(vmOpen(s, a.id))} aria-label={`${open ? 'Switch to' : 'Open'} ${a.name}`}>
                <span aria-hidden="true">{a.icon}</span> {a.name} <small>{a.gb} GB</small>
              </button>
              {open && (
                <button className="sx-x" onClick={() => setS(vmClose(s, a.id))} aria-label={`Close ${a.name}`}>
                  ✕
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="sx-memgrid-wrap">
        <div>
          <h3>
            RAM <small>{used.ram} of {ram} GB</small>
          </h3>
          <div className="sx-memgrid" style={{ gridTemplateColumns: `repeat(${Math.min(16, cap)}, 1fr)` }}>
            {Array.from({ length: cap }, (_, k) => (
              <span key={k} style={{ background: s.ram[k] ? APP_COLOURS[s.ram[k]] : undefined }} title={s.ram[k] ? APPS.find((x) => x.id === s.ram[k])!.name : 'Free'} />
            ))}
          </div>
        </div>
        <div className="sx-arrows" aria-hidden="true">⇄</div>
        <div>
          <h3>
            Virtual memory on the SSD <small>{used.disk} GB</small>
          </h3>
          <div className="sx-memgrid disk" style={{ gridTemplateColumns: 'repeat(8, 1fr)' }}>
            {s.disk.map((b, k) => (
              <span key={k} style={{ background: APP_COLOURS[b] }} title={APPS.find((x) => x.id === b)!.name} />
            ))}
            {!s.disk.length && <em>Not in use</em>}
          </div>
        </div>
      </div>
      <p className="sx-now" aria-live="polite">
        {s.log[s.log.length - 1]}
      </p>
      <details className="sx-fold">
        <summary>
          Everything so far ({s.swaps} {s.swaps === 1 ? 'swap' : 'swaps'})
        </summary>
        <ol className="sx-log">
          {s.log.map((l, k) => (
            <li key={k}>{l}</li>
          ))}
        </ol>
      </details>
      <p className="sx-small">Virtual memory lets more programs stay open than RAM can hold. It is far slower than RAM, so adding RAM is the best fix.</p>
    </div>
  );
}

function CacheDemo() {
  const [size, setSize] = useState(4);
  const [n, setN] = useState(0);
  const sim = useMemo(() => simulateCache(CACHE_PROGRAM, size), [size]);
  const none = CACHE_PROGRAM.length * (RAM_TIME + CACHE_TIME);
  const cur = sim.steps[n - 1];
  const done = n >= CACHE_PROGRAM.length;
  return (
    <div className="sx-cache">
      <div className="sx-row">
        <label className="sx-prop inline">
          Cache size
          <select value={size} onChange={(e) => (setSize(Number(e.target.value)), setN(0))} aria-label="Cache size">
            {[1, 2, 3, 4, 5].map((v) => (
              <option key={v} value={v}>
                {v} {v === 1 ? 'slot' : 'slots'}
              </option>
            ))}
          </select>
        </label>
        <button className="lx-btn sm" onClick={() => setN((v) => Math.min(CACHE_PROGRAM.length, v + 1))} disabled={done}>
          <StepForward size={14} /> Next read
        </button>
        <button className="lx-btn sm" onClick={() => setN(CACHE_PROGRAM.length)} disabled={done}>
          Run all
        </button>
        <button className="lx-btn sm" onClick={() => setN(0)}>
          <RotateCcw size={14} /> Reset
        </button>
      </div>
      <p className="sx-small">A loop reads addresses 10, 11, 12 and 13 again and again. Reading from cache takes 1 unit of time; going to RAM takes 10 more.</p>
      <div className="sx-seq">
        {CACHE_PROGRAM.map((a, k) => (
          <span key={k} className={k < n ? (sim.steps[k].hit ? 'hit' : 'miss') : k === n ? 'next' : ''}>
            {a}
          </span>
        ))}
      </div>
      <div className="sx-cache-row">
        <div className="sx-cache-box">
          <h3>CPU cache</h3>
          <div className="sx-cache-slots">
            {Array.from({ length: size }, (_, k) => (
              <span key={k} className={cur && cur.cache[k] === cur.address ? (cur.hit ? 'hit' : 'miss') : ''}>
                {cur?.cache[k] ?? '—'}
              </span>
            ))}
          </div>
        </div>
        <div className="sx-cache-result" role="status">
          {cur ? (cur.hit ? `Address ${cur.address}: cache hit, fast.` : `Address ${cur.address}: cache miss, fetched from RAM and kept in cache.`) : 'Press Next read.'}
          <br />
          Hits {sim.steps.slice(0, n).filter((x) => x.hit).length} of {n} · time {cur?.time ?? 0} units
          {done && (
            <>
              <br />
              <strong>
                With this cache: {sim.time} units. With no cache: {none} units.
              </strong>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function MemoryLab() {
  useRecordVisit('/systemscraft/memory', 'Memory Lab');
  const [tab, setTab] = useState<'ramrom' | 'vm' | 'cache'>('ramrom');
  return (
    <SysShell title="Memory Lab">
      <Intro title="Memory Lab" spec="J277 1.2.1" actions={<ChallengeLink to="/systemscraft/challenges/memory" />}>
        {tab === 'ramrom' ? 'Cut the power and see what RAM and ROM still hold.' : tab === 'vm' ? 'Open programs until the RAM is full and watch what happens.' : 'See why keeping data close to the CPU saves time.'}
      </Intro>
      <div className="sx-tabs" role="tablist">
        {(
          [
            ['ramrom', 'RAM and ROM'],
            ['vm', 'Virtual memory'],
            ['cache', 'Cache'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="sx-card">{tab === 'ramrom' ? <RamRom /> : tab === 'vm' ? <VirtualMemory /> : <CacheDemo />}</div>
    </SysShell>
  );
}

// ------------------------------------------------------------ Storage
const ICON: Record<string, ReactNode> = {
  hdd: <PartArt kind="hdd" size={48} />,
  ssd: <PartArt kind="ssd" size={48} />,
  usb: <PartArt kind="usb" size={48} />,
  dvd: <PartArt kind="optical" size={48} />,
  bluray: <PartArt kind="optical" size={48} />,
  sd: <span className="sx-emoji">💾</span>,
  tape: <span className="sx-emoji">📼</span>,
};

export function StorageLab() {
  useRecordVisit('/systemscraft/storage', 'Storage Lab');
  const [sel, setSel] = useState<string[]>(['hdd', 'ssd']);
  const [sort, setSort] = useState<Characteristic>('speed');
  const [copy, setCopy] = useState(0);
  const [dropped, setDropped] = useState(false);
  const raf = useRef(0);
  const { reduced } = usePrefs();
  const gb = 4;
  const chosen = DEVICES.filter((d) => sel.includes(d.id));
  const slowest = Math.max(...chosen.map((d) => copySeconds(d, gb)), 1);
  const startCopy = () => {
    cancelAnimationFrame(raf.current);
    setDropped(false);
    const t0 = performance.now();
    const scale = slowest / 5;
    const tick = (now: number) => {
      const v = ((now - t0) / 1000) * scale;
      setCopy(v);
      if (v < slowest) raf.current = requestAnimationFrame(tick);
    };
    if (reduced) setCopy(slowest);
    else raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(-3)));
  return (
    <SysShell title="Storage Lab">
      <Intro title="Storage Lab" spec="J277 1.2.2" actions={<ChallengeLink to="/systemscraft/challenges/storage" />}>
        Choose up to three devices, then copy a film to compare them.
      </Intro>
      <div className="sx-devices" role="list">
        {DEVICES.map((d) => (
          <button key={d.id} role="listitem" className={`sx-device${sel.includes(d.id) ? ' on' : ''}`} onClick={() => toggle(d.id)} aria-pressed={sel.includes(d.id)}>
            {ICON[d.id]}
            <strong>{d.name}</strong>
            <small>{d.tech}</small>
          </button>
        ))}
      </div>
      <div className="sx-storage-grid">
        <section className="sx-card">
          <h3>Test bench: copy a {gb} GB film</h3>
          <div className="sx-row">
            <button className="lx-btn primary sm" onClick={startCopy} disabled={!chosen.length}>
              <Play size={14} /> Start copying
            </button>
            <button className="lx-btn sm" onClick={() => setDropped(true)} disabled={!copy || copy >= slowest}>
              Knock the desk while copying
            </button>
          </div>
          {chosen.map((d) => {
            const total = copySeconds(d, gb);
            const p = Math.min(1, copy / total);
            const broken = dropped && d.moving && d.tech === 'magnetic' && p < 1;
            return (
              <div key={d.id} className={`sx-copy${broken ? ' broken' : ''}`}>
                <span>
                  {d.name} <small>({d.readMBs} MB/s)</small>
                </span>
                <div className="sx-bar">
                  <span style={{ width: `${(broken ? Math.min(p, 0.6) : p) * 100}%` }} />
                </div>
                <small>{broken ? 'Read error: the moving head was knocked!' : p >= 1 ? `${total < 60 ? total.toFixed(1) + ' s' : (total / 60).toFixed(1) + ' min'}` : ''}</small>
              </div>
            );
          })}
          {dropped && <p className="sx-small">Devices with moving parts (hard disks, optical drives) can be damaged by knocks while working. Solid state storage has no moving parts, so it is more durable.</p>}
        </section>
        <section className="sx-card">
          <h3>Characteristics</h3>
          <table className="sx-rate">
            <thead>
              <tr>
                <td />
                {chosen.map((d) => (
                  <th key={d.id} scope="col">
                    {d.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CHARACTERISTICS.map((c) => (
                <tr key={c.id}>
                  <th scope="row" title={c.question}>
                    {c.label}
                  </th>
                  {chosen.map((d) => (
                    <td key={d.id}>
                      <span className="sx-dots" role="img" aria-label={`${c.label} ${d.rating[c.id]} out of 5`}>
                        {Array.from({ length: 5 }, (_, k) => (
                          <i key={k} className={k < d.rating[c.id] ? 'on' : ''} />
                        ))}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {chosen.map((d) => (
            <p key={d.id} className="sx-small">
              <b>{d.name}:</b> {d.notes}
            </p>
          ))}
        </section>
      </div>
      <details className="sx-card sx-fold">
        <summary>Compare all {DEVICES.length} devices</summary>
        <div className="sx-row">
          <label className="sx-prop inline">
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value as Characteristic)} aria-label="Sort by">
              {CHARACTERISTICS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <table className="lx-table sx-compare">
          <thead>
            <tr>
              <th>Device</th>
              <th>Type</th>
              <th>Typical capacity</th>
              <th>Read speed</th>
              <th>Cost per GB</th>
              <th>Moving parts</th>
            </tr>
          </thead>
          <tbody>
            {[...DEVICES]
              .sort((x, y) => y.rating[sort] - x.rating[sort])
              .map((d) => (
                <tr key={d.id}>
                  <td>{d.name}</td>
                  <td>{d.tech}</td>
                  <td>{d.capacity}</td>
                  <td>{d.readMBs} MB/s</td>
                  <td>{d.costPerGB}</td>
                  <td>{d.moving ? 'Yes' : 'No'}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <p className="sx-small">Typical consumer figures, rounded. How each device works inside is not needed for J277.</p>
      </details>
    </SysShell>
  );
}
