// Operating Systems and Utility Software labs (J277 1.5).
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer, RotateCcw, Usb, Wand2 } from 'lucide-react';
import { usePrefs } from '../shell';
import { OS_EVENTS, OS_FUNCTIONS, osFunction, schedule, type OsFunction } from './os';
import { FILES, UTILITIES, caesar, defragSteps, fragmentedDisk, fragments, rle, seekDistance, unrle, type Disk } from './utility';
import { Intro, SysShell, useRecordVisit } from './common';

// ------------------------------------------------------------ Operating systems
const PROGRAMS = [
  { id: 'docs', name: 'Docs', icon: '📝', mb: 300 },
  { id: 'browser', name: 'Browser', icon: '🌐', mb: 900 },
  { id: 'music', name: 'Music', icon: '🎵', mb: 150 },
  { id: 'game', name: 'Game', icon: '🎮', mb: 1600 },
];
const RAM_MB = 4096;
const OS_MB = 1200;

type Log = { id: number; fn: OsFunction; action: string; what: string };

export function OsLab() {
  useRecordVisit('/systemscraft/os', 'Operating Systems');
  const { reduced } = usePrefs();
  const [user, setUser] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [open, setOpen] = useState<string[]>([]);
  const [front, setFront] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [printer, setPrinter] = useState(false);
  const [usb, setUsb] = useState(false);
  const [files, setFiles] = useState<{ name: string; folder: string }[]>([{ name: 'homework.docx', folder: 'Documents' }]);
  const [log, setLog] = useState<Log[]>([]);
  const [tick, setTick] = useState(0);
  const [explorer, setExplorer] = useState(false);
  const [notice, setNotice] = useState('');

  const event = (key: keyof typeof OS_EVENTS, extra = '') => {
    const e = OS_EVENTS[key];
    setLog((l) => [{ id: Date.now() + Math.random(), fn: e.handledBy, action: e.action + extra, what: e.what }, ...l].slice(0, 12));
  };
  useEffect(() => {
    if (reduced || open.length < 2) return;
    const id = setInterval(() => setTick((t) => t + 1), 500);
    return () => clearInterval(id);
  }, [open.length, reduced]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const l of log) c[l.fn] = (c[l.fn] ?? 0) + 1;
    return c;
  }, [log]);

  const used = OS_MB + open.reduce((s, id) => s + PROGRAMS.find((p) => p.id === id)!.mb, 0);
  const slices = schedule(open, 12);

  const login = () => {
    if (password.trim().toLowerCase() === 'pupil') {
      setUser('Pupil');
      event('login');
      setNotice('');
    } else {
      event('loginFail');
      setNotice('Incorrect password. Hint: the password is "pupil".');
    }
  };

  return (
    <SysShell title="Operating Systems">
      <Intro title="Operating Systems Lab" spec="J277 1.5.1">
        Use the computer below. Every time you do something, the activity monitor shows which job of the operating system handled it.
      </Intro>
      <div className="sx-os">
        <div className="sx-os-screen">
          <div className={`sx-osdesk${dark ? ' dark' : ''}`}>
            {!user ? (
              <form
                className="sx-login"
                onSubmit={(e) => {
                  e.preventDefault();
                  login();
                }}
              >
                <div className="sx-avatar">👤</div>
                <strong>Pupil</strong>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" aria-label="Password" />
                <button className="lx-btn primary sm">Sign in</button>
                {notice && <p role="alert">{notice}</p>}
              </form>
            ) : (
              <>
                <div className="sx-osicons">
                  {PROGRAMS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        event('click');
                        if (open.includes(p.id)) {
                          setFront(p.id);
                          event('switchApp', ` (${p.name})`);
                        } else if (used + p.mb > RAM_MB) {
                          event('open', ` (${p.name}: RAM full, some data moved to virtual memory)`);
                          setOpen((o) => [...o, p.id]);
                          setFront(p.id);
                        } else {
                          setOpen((o) => [...o, p.id]);
                          setFront(p.id);
                          event('open', ` (${p.name})`);
                        }
                      }}
                    >
                      <span aria-hidden="true">{p.icon}</span>
                      {p.name}
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      setExplorer(true);
                      event('click');
                    }}
                  >
                    <span aria-hidden="true">📁</span>Files
                  </button>
                </div>
                {explorer && (
                  <section className="sx-oswin" aria-label="File explorer">
                    <header>
                      📁 File explorer <button onClick={() => setExplorer(false)} aria-label="Close file explorer">✕</button>
                    </header>
                    <div className="sx-folders">
                      {['Documents', 'Coursework', "Teacher's folder"].map((f) => (
                        <div key={f} className="sx-folder">
                          <button
                            onClick={() => {
                              if (f === "Teacher's folder") event('denied');
                              else event('click');
                            }}
                          >
                            {f === "Teacher's folder" ? '🔒' : '📂'} {f}
                          </button>
                          <ul>
                            {files
                              .filter((x) => x.folder === f)
                              .map((x) => (
                                <li key={x.name}>
                                  {x.name}{' '}
                                  {f === 'Documents' && (
                                    <button
                                      className="lx-btn xs"
                                      onClick={() => {
                                        setFiles((fs) => fs.map((y) => (y.name === x.name ? { ...y, folder: 'Coursework' } : y)));
                                        event('move');
                                      }}
                                    >
                                      Move to Coursework
                                    </button>
                                  )}
                                  <button
                                    className="lx-btn xs"
                                    onClick={() => {
                                      setFiles((fs) => fs.filter((y) => y.name !== x.name));
                                      event('delete');
                                    }}
                                  >
                                    Delete
                                  </button>
                                </li>
                              ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
                {front && !explorer && (
                  <section className="sx-oswin" aria-label={PROGRAMS.find((p) => p.id === front)!.name}>
                    <header>
                      {PROGRAMS.find((p) => p.id === front)!.icon} {PROGRAMS.find((p) => p.id === front)!.name}
                      <button
                        onClick={() => {
                          setOpen((o) => o.filter((x) => x !== front));
                          event('close', ` (${PROGRAMS.find((p) => p.id === front)!.name})`);
                          setFront(null);
                        }}
                        aria-label="Close program"
                      >
                        ✕
                      </button>
                    </header>
                    <div className="sx-oswin-body">
                      {front === 'docs' ? (
                        <>
                          <p>Essay draft…</p>
                          <button
                            className="lx-btn xs"
                            onClick={() => {
                              const name = `essay-${files.length + 1}.docx`;
                              setFiles((fs) => [...fs, { name, folder: 'Documents' }]);
                              event('save', ` (${name} in Documents)`);
                            }}
                          >
                            Save
                          </button>{' '}
                          <button
                            className="lx-btn xs"
                            onClick={() => {
                              if (!printer) {
                                setNotice('No printer connected.');
                                return;
                              }
                              event('print');
                            }}
                          >
                            Print
                          </button>
                        </>
                      ) : (
                        <p>{front === 'game' ? 'Level 1 loading…' : front === 'music' ? '♪ Now playing' : 'Search the web'}</p>
                      )}
                    </div>
                  </section>
                )}
                {notice && <div className="sx-ostoast">{notice}</div>}
                <div className="sx-ostaskbar">
                  <span className="sx-start" />
                  {open.map((id) => {
                    const p = PROGRAMS.find((x) => x.id === id)!;
                    return (
                      <button
                        key={id}
                        className={front === id ? 'on' : ''}
                        onClick={() => {
                          setFront(id);
                          setExplorer(false);
                          event('switchApp', ` (${p.name})`);
                        }}
                        aria-label={`Switch to ${p.name}`}
                      >
                        {p.icon}
                      </button>
                    );
                  })}
                  <span className="sx-tray">
                    {printer && '🖨️'} {usb && '💾'} {user}
                  </span>
                </div>
              </>
            )}
          </div>
          <div className="sx-hw" aria-label="Hardware">
            <button className="lx-btn sm" disabled={!user || printer} onClick={() => (setPrinter(true), setNotice(''), event('printer'))}>
              <Printer size={14} /> Plug in printer
            </button>
            <button className="lx-btn sm" disabled={!user || usb} onClick={() => (setUsb(true), event('usb'))}>
              <Usb size={14} /> Plug in USB drive
            </button>
            <button className="lx-btn sm" disabled={!user} onClick={() => (setDark((d) => !d), event('theme'))}>
              <Wand2 size={14} /> Dark mode
            </button>
          </div>
        </div>
        <aside className="sx-card sx-monitor-panel">
          <h3>OS activity monitor</h3>
          <div className="sx-ram-used" aria-label="RAM in use">
            <span>RAM</span>
            <div className="sx-bar">
              <span style={{ width: `${Math.min(100, ((user ? used : OS_MB) / RAM_MB) * 100)}%` }} className={used > RAM_MB ? 'over' : ''} />
            </div>
            <small>
              {((user ? used : OS_MB) / 1024).toFixed(1)} / {RAM_MB / 1024} GB
            </small>
          </div>
          {open.length > 1 && (
            <div className="sx-sched" aria-label="CPU time slices">
              <span>CPU time</span>
              <div>
                {slices.map((id, k) => (
                  <i key={k} className={k === tick % slices.length ? 'on' : ''} title={id}>
                    {PROGRAMS.find((p) => p.id === id)!.icon}
                  </i>
                ))}
              </div>
            </div>
          )}
          <ol className="sx-oslog" aria-live="polite">
            {log.length === 0 && <li className="muted">Sign in to start. (Password: pupil)</li>}
            {log.map((l) => (
              <li key={l.id}>
                <span className={`sx-fn ${l.fn}`}>{osFunction(l.fn).name}</span>
                <strong>{l.action}</strong>
                <span>{l.what}</span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
      <div className="sx-fncards">
        {OS_FUNCTIONS.map((f) => (
          <div key={f.id} className={`sx-fncard ${f.id}${counts[f.id] ? ' used' : ''}`}>
            <h3>
              {f.name} {counts[f.id] ? <span className="lx-pill ok">{counts[f.id]}</span> : null}
            </h3>
            <p>{f.detail}</p>
          </div>
        ))}
      </div>
      <p>
        <Link className="lx-btn sm" to="/systemscraft/challenges/os-functions">
          Which OS function? (challenge)
        </Link>
      </p>
    </SysShell>
  );
}

// ------------------------------------------------------------ Utility software
function Defrag() {
  const { reduced } = usePrefs();
  const [disk, setDisk] = useState<Disk>(fragmentedDisk);
  const [file, setFile] = useState('E');
  const [steps, setSteps] = useState<Disk[] | null>(null);
  const [k, setK] = useState(0);
  const [ssd, setSsd] = useState(false);
  useEffect(() => {
    if (!steps) return;
    if (k >= steps.length) {
      setSteps(null);
      return;
    }
    const id = setTimeout(() => {
      setDisk(steps[k]);
      setK(k + 1);
    }, reduced ? 10 : 160);
    return () => clearTimeout(id);
  }, [steps, k, reduced]);
  const before = useMemo(() => fragmentedDisk(), []);
  const seek = seekDistance(disk, file);
  return (
    <div className="sx-defrag">
      <div className="sx-row">
        <label className="sx-prop inline">
          Drive type
          <select value={ssd ? 'ssd' : 'hdd'} onChange={(e) => setSsd(e.target.value === 'ssd')} aria-label="Drive type">
            <option value="hdd">Hard disk drive (magnetic)</option>
            <option value="ssd">Solid state drive</option>
          </select>
        </label>
        <button className="lx-btn primary sm" disabled={!!steps || ssd} onClick={() => (setK(0), setSteps(defragSteps(disk)))}>
          Defragment
        </button>
        <button className="lx-btn sm" onClick={() => (setDisk(fragmentedDisk()), setSteps(null))}>
          <RotateCcw size={14} /> Reset
        </button>
      </div>
      {ssd && <p className="sx-warn">Defragmenting an SSD gives no speed-up: it has no moving head, and every block is equally fast to reach. The extra writes would wear it out.</p>}
      <div className="sx-disk" aria-label="Disk blocks">
        {disk.map((b, i) => (
          <span key={i} style={{ background: b ? FILES[b].colour : undefined }} className={b === file ? 'pick' : ''} title={b ? FILES[b].name : 'Free space'}>
            {b ?? ''}
          </span>
        ))}
      </div>
      <div className="sx-files">
        {Object.entries(FILES).map(([id, f]) => (
          <button key={id} className={`sx-file${file === id ? ' on' : ''}`} onClick={() => setFile(id)} style={{ ['--c' as string]: f.colour }}>
            {f.name} <small>{fragments(disk, id)} piece{fragments(disk, id) === 1 ? '' : 's'}</small>
          </button>
        ))}
      </div>
      <p role="status">
        Reading <b>{FILES[file].name}</b>: the read/write head moves {seek} blocks{seekDistance(before, file) !== seek ? ` (it was ${seekDistance(before, file)} before defragmenting)` : ''}.
      </p>
    </div>
  );
}

function Compression() {
  const [row, setRow] = useState('WWWWWWBBBBWWWWRRRRRRWW');
  const runs = rle(row);
  const colours: Record<string, string> = { W: '#f8fafc', B: '#1e293b', R: '#ef4444', G: '#22c55e', Y: '#facc15' };
  const cycle = 'WBRGY';
  const encoded = runs.map((r) => `${r.n}${r.ch}`).join(' ');
  const before = row.length;
  const after = runs.length * 2;
  return (
    <div className="sx-rle">
      <p className="sx-small">Click pixels to change their colour. Run length encoding stores each run of the same colour as a count and a colour.</p>
      <div className="sx-pixels">
        {row.split('').map((c, i) => (
          <button
            key={i}
            style={{ background: colours[c] }}
            aria-label={`Pixel ${i + 1}: ${c}`}
            onClick={() => setRow(row.slice(0, i) + cycle[(cycle.indexOf(c) + 1) % cycle.length] + row.slice(i + 1))}
          />
        ))}
      </div>
      <p>
        Original: <code>{row}</code> ({before} values)
      </p>
      <p>
        Compressed: <code>{encoded}</code> ({after} values)
      </p>
      <p className={after < before ? 'ok' : 'fail'} role="status">
        {after < before ? `Saved ${Math.round((1 - after / before) * 100)}% of the space.` : 'No saving: there are too few repeated runs.'} Decompressing gives back <code>{unrle(runs) === row ? 'exactly the original' : 'something else'}</code>: this is lossless compression.
      </p>
    </div>
  );
}

function Encryption() {
  const [text, setText] = useState('Meet at the library at four');
  const [key, setKey] = useState(3);
  const [guess, setGuess] = useState(1);
  const cipher = caesar(text, key);
  return (
    <div className="sx-enc">
      <label className="sx-prop">
        Message
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" />
      </label>
      <label className="sx-prop">
        Secret key: {key}
        <input type="range" min={1} max={25} value={key} onChange={(e) => setKey(+e.target.value)} aria-label="Secret key" />
      </label>
      <p>
        Encrypted (what a thief sees): <code className="sx-cipher">{cipher}</code>
      </p>
      <label className="sx-prop">
        Try to decrypt with key {guess}
        <input type="range" min={1} max={25} value={guess} onChange={(e) => setGuess(+e.target.value)} aria-label="Decryption key" />
      </label>
      <p role="status">
        Result: <code>{caesar(cipher, -guess)}</code> {guess === key ? '✓ the right key makes it readable' : ''}
      </p>
      <p className="sx-small">A simple shift cipher stands in for real encryption, which uses mathematical keys far too long to guess.</p>
    </div>
  );
}

export function UtilityLab() {
  useRecordVisit('/systemscraft/utility', 'Utility Software');
  const [tab, setTab] = useState<'defrag' | 'compress' | 'encrypt'>('defrag');
  const u = UTILITIES.find((x) => x.id === tab)!;
  return (
    <SysShell title="Utility Software">
      <Intro title="Utility Software Lab" spec="J277 1.5.2">
        Utility software does housekeeping jobs that keep a computer running well and data safe. Try the three utilities on the specification.
      </Intro>
      <div className="sx-tabs" role="tablist">
        {UTILITIES.map((x) => (
          <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => setTab(x.id)}>
            {x.name}
          </button>
        ))}
      </div>
      <div className="sx-card">
        <p>{u.why}</p>
        {u.note && <p className="sx-small">{u.note}</p>}
        {tab === 'defrag' ? <Defrag /> : tab === 'compress' ? <Compression /> : <Encryption />}
      </div>
      <p>
        <Link className="lx-btn sm" to="/systemscraft/challenges/utility">
          Pick the utility (challenge)
        </Link>
      </p>
    </SysShell>
  );
}
