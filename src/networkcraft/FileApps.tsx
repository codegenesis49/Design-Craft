// File Manager and File Transfer apps inside a NetworkCraft virtual device.
// Files are synthetic text held in the device's state; nothing touches the
// pupil's real computer and nothing is ever executed. Transfers go through
// the Simulator, and a file is only written when the transfer succeeds.

import { useEffect, useRef, useState } from 'react';
import type { Simulator, Outcome } from './engine/sim';
import {
  LOCAL_FOLDERS,
  type Device,
  type LocalFolder,
  type Topology,
  type VFile,
} from './engine/types';
import {
  downloadFile,
  ftpDownload,
  ftpUpload,
  uploadFile,
  type Transfer,
} from './engine/files';
import { Field } from './forms';

const folderOf = (f: VFile): LocalFolder => f.folder ?? 'Documents';
const ICONS: Record<LocalFolder, string> = {
  Desktop: '🖥️',
  Documents: '📄',
  Downloads: '⬇️',
  'Received Files': '📥',
};

/** A name that is not used yet in the folder: Report.txt → Report (2).txt */
function freeName(files: VFile[], folder: LocalFolder, name: string) {
  const used = new Set(
    files.filter((f) => folderOf(f) === folder).map((f) => f.name),
  );
  if (!used.has(name)) return name;
  const dot = name.lastIndexOf('.');
  const [base, ext] =
    dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  for (let n = 2; ; n++) {
    const next = `${base} (${n})${ext}`;
    if (!used.has(next)) return next;
  }
}

type FileProps = {
  device: Device;
  topology: Topology;
  sim: Simulator;
  onChange: (d: Device) => void;
  onTopology: (t: Topology) => void;
  onOutcome: (label: string, o: Outcome) => void;
};

/**
 * File Manager: local folders, the folders this device shares, and other
 * computers' shared folders reached over the simulated network.
 */
export function FileManager({
  device,
  topology,
  sim,
  onChange,
  onTopology,
  onOutcome,
}: FileProps) {
  const [place, setPlace] = useState<LocalFolder | 'shared' | 'network'>(
    'Documents',
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [viewing, setViewing] = useState<VFile | null>(null);
  const [renaming, setRenaming] = useState('');
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const files = device.files ?? [];
  const sharing = device.sharing ?? { enabled: false, folders: [] };
  const setSharing = (next: typeof sharing) =>
    onChange({ ...device, sharing: next });
  const setFiles = (next: VFile[]) => onChange({ ...device, files: next });
  const here = place !== 'shared' && place !== 'network' ? place : null;
  const inFolder = here ? files.filter((f) => folderOf(f) === here) : [];
  const sel = inFolder.find((f) => f.name === selected) ?? null;

  function go(p: typeof place) {
    setPlace(p);
    setSelected(null);
    setViewing(null);
    setRenaming('');
  }

  function replace(old: VFile, next: VFile) {
    setFiles(files.map((f) => (f === old ? next : f)));
  }

  return (
    <div className="nc-fm">
      <nav className="nc-fm-side" aria-label="Folders">
        <span className="nc-fm-head">This device</span>
        {LOCAL_FOLDERS.map((f) => (
          <button
            key={f}
            className={place === f ? 'nc-fm-on' : ''}
            aria-current={place === f ? 'true' : undefined}
            onClick={() => go(f)}
          >
            {ICONS[f]} {f}{' '}
            <small>{files.filter((x) => folderOf(x) === f).length}</small>
          </button>
        ))}
        <span className="nc-fm-head">Sharing</span>
        <button
          className={place === 'shared' ? 'nc-fm-on' : ''}
          onClick={() => go('shared')}
        >
          🤝 Shared
        </button>
        <button
          className={place === 'network' ? 'nc-fm-on' : ''}
          onClick={() => go('network')}
        >
          🖧 Network
        </button>
      </nav>

      <div className="nc-fm-main">
        {here && (
          <>
            <div className="nc-row nc-fm-bar">
              <strong>
                {ICONS[here]} {here}
              </strong>
              <span className="nc-spacer" />
              <button
                className="nc-btn"
                disabled={!sel}
                onClick={() => sel && setViewing(sel)}
              >
                Open
              </button>
              <button
                className="nc-btn"
                disabled={!sel}
                onClick={() => sel && setRenaming(sel.name)}
              >
                Rename
              </button>
              <label className="nc-inline">
                <select
                  aria-label="Copy the selected file to"
                  disabled={!sel}
                  value=""
                  onChange={(e) => {
                    if (!sel) return;
                    const to = e.target.value as LocalFolder;
                    setFiles([
                      ...files,
                      {
                        ...sel,
                        folder: to,
                        name: freeName(files, to, sel.name),
                      },
                    ]);
                    e.target.blur();
                  }}
                >
                  <option value="">Copy to…</option>
                  {LOCAL_FOLDERS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <label className="nc-inline">
                <select
                  aria-label="Share the selected file in"
                  disabled={!sel}
                  value=""
                  onChange={(e) => {
                    if (!sel) return;
                    const name = e.target.value;
                    const exists = sharing.folders.some((x) => x.name === name);
                    const copy: VFile = { name: sel.name, text: sel.text };
                    setSharing({
                      enabled: true,
                      folders: exists
                        ? sharing.folders.map((x) =>
                            x.name === name
                              ? {
                                  ...x,
                                  files: [
                                    ...x.files.filter(
                                      (y) => y.name !== sel.name,
                                    ),
                                    copy,
                                  ],
                                }
                              : x,
                          )
                        : [...sharing.folders, { name, files: [copy] }],
                    });
                  }}
                >
                  <option value="">Share in…</option>
                  {[
                    ...new Set([
                      'Shared',
                      ...sharing.folders.map((f) => f.name),
                    ]),
                  ].map((f) => (
                    <option key={f} value={f}>
                      Shared folder “{f}”
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="nc-btn nc-btn-ghost"
                disabled={!sel}
                onClick={() => {
                  if (!sel) return;
                  setFiles(files.filter((f) => f !== sel));
                  setSelected(null);
                  setViewing(null);
                }}
              >
                Delete
              </button>
            </div>
            {renaming && sel && (
              <form
                className="nc-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = renaming.trim();
                  if (!n) return;
                  if (n !== sel.name && inFolder.some((f) => f.name === n))
                    return;
                  replace(sel, { ...sel, name: n });
                  setSelected(n);
                  setRenaming('');
                }}
              >
                <input
                  aria-label="New file name"
                  value={renaming}
                  autoFocus
                  onChange={(e) => setRenaming(e.target.value)}
                />
                <button className="nc-btn nc-btn-primary" type="submit">
                  Rename
                </button>
                <button
                  className="nc-btn nc-btn-ghost"
                  type="button"
                  onClick={() => setRenaming('')}
                >
                  Cancel
                </button>
              </form>
            )}
            {inFolder.length ? (
              <ul className="nc-fm-list" role="listbox" aria-label={here}>
                {inFolder.map((f) => (
                  <li key={f.name}>
                    <button
                      role="option"
                      aria-selected={selected === f.name}
                      className={selected === f.name ? 'nc-fm-sel' : ''}
                      onClick={() => setSelected(f.name)}
                      onDoubleClick={() => setViewing(f)}
                    >
                      📄 {f.name}
                      {f.from && <small> · received from {f.from.name}</small>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="nc-hint">This folder is empty.</p>
            )}
            {viewing && (
              <div className="nc-file-view">
                <strong>{viewing.name}</strong>
                <pre>{viewing.text}</pre>
              </div>
            )}
            <fieldset className="nc-fieldset">
              <legend>New text file in {here} (fictional content)</legend>
              <Field
                label="File name"
                value={name}
                placeholder="e.g. Minutes.txt"
                onChange={setName}
              />
              <label className="nc-field">
                <span>Contents</span>
                <textarea
                  rows={2}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <button
                className="nc-btn"
                disabled={!name.trim()}
                onClick={() => {
                  setFiles([
                    ...files,
                    {
                      name: freeName(files, here, name.trim()),
                      text,
                      folder: here,
                    },
                  ]);
                  setName('');
                  setText('');
                }}
              >
                Create file
              </button>
            </fieldset>
          </>
        )}
        {place === 'shared' && (
          <SharedFolders
            sharing={sharing}
            device={device}
            onSharing={setSharing}
          />
        )}
        {place === 'network' && (
          <NetworkBrowser
            device={device}
            topology={topology}
            sim={sim}
            onTopology={onTopology}
            onOutcome={onOutcome}
          />
        )}
      </div>
    </div>
  );
}

function SharedFolders({
  device,
  sharing,
  onSharing,
}: {
  device: Device;
  sharing: NonNullable<Device['sharing']>;
  onSharing: (s: NonNullable<Device['sharing']>) => void;
}) {
  const [folderName, setFolderName] = useState('');
  const edit = (
    name: string,
    f: (x: (typeof sharing.folders)[number]) => typeof x,
  ) =>
    onSharing({
      ...sharing,
      folders: sharing.folders.map((x) => (x.name === name ? f(x) : x)),
    });
  return (
    <section>
      <label className="nc-toggle">
        <input
          type="checkbox"
          checked={sharing.enabled}
          onChange={(e) => onSharing({ ...sharing, enabled: e.target.checked })}
        />
        Share folders with other computers on the network
      </label>
      <p className="nc-hint">
        Other devices open <code>\\{device.name}</code> (or its IP address) to
        see these folders. <strong>Read only</strong> lets them copy files;{' '}
        <strong>read &amp; write</strong> also lets them upload files.
      </p>
      {sharing.folders.map((folder) => (
        <fieldset className="nc-fieldset" key={folder.name}>
          <legend>📁 {folder.name}</legend>
          <div className="nc-row">
            <label className="nc-inline">
              Permission
              <select
                value={folder.access ?? 'read'}
                onChange={(e) =>
                  edit(folder.name, (x) => ({
                    ...x,
                    access: e.target.value as 'read' | 'readwrite',
                  }))
                }
              >
                <option value="read">Read only</option>
                <option value="readwrite">Read &amp; write</option>
              </select>
            </label>
            <button
              className="nc-btn nc-btn-ghost"
              onClick={() =>
                onSharing({
                  ...sharing,
                  folders: sharing.folders.filter((x) => x !== folder),
                })
              }
            >
              Stop sharing this folder
            </button>
          </div>
          {folder.files.length ? (
            <ul className="nc-file-list">
              {folder.files.map((f) => (
                <li key={f.name}>
                  <span>
                    📄 {f.name}
                    {f.from && <small> · uploaded by {f.from.name}</small>}
                  </span>
                  <button
                    className="nc-btn nc-btn-ghost"
                    onClick={() =>
                      edit(folder.name, (x) => ({
                        ...x,
                        files: x.files.filter((y) => y !== f),
                      }))
                    }
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="nc-hint">
              Empty folder. Select a file in a local folder and use “Share in…”.
            </p>
          )}
        </fieldset>
      ))}
      <div className="nc-row">
        <input
          aria-label="New shared folder name"
          placeholder="Folder name, e.g. Shared"
          value={folderName}
          onChange={(e) => setFolderName(e.target.value)}
        />
        <button
          className="nc-btn"
          disabled={
            !folderName.trim() ||
            sharing.folders.some((f) => f.name === folderName.trim())
          }
          onClick={() => {
            onSharing({
              ...sharing,
              folders: [
                ...sharing.folders,
                { name: folderName.trim(), files: [] },
              ],
            });
            setFolderName('');
          }}
        >
          + Share a new folder
        </button>
      </div>
    </section>
  );
}

type Remote = {
  target: string;
  device: string;
  folders: { name: string; files: string[]; access: 'read' | 'readwrite' }[];
};

function NetworkBrowser({
  device,
  topology,
  sim,
  onTopology,
  onOutcome,
}: Omit<FileProps, 'onChange'>) {
  const [address, setAddress] = useState('');
  const [remote, setRemote] = useState<Remote | null>(null);
  const [message, setMessage] = useState('');
  const [ok, setOk] = useState(false);

  function browse() {
    const target = address.trim().replace(/^\\\\/, '').replace(/\\.*$/, '');
    if (!target) return;
    const r = sim.listShares(device.id, target);
    onOutcome(`File sharing: ${device.name} opens \\\\${target}`, r);
    setRemote(
      r.ok && r.folders && r.device
        ? { target, device: r.device, folders: r.folders }
        : null,
    );
    setMessage(r.message);
    setOk(r.ok);
  }

  function copy(folder: string, file: string) {
    if (!remote) return;
    const t = downloadFile(
      topology,
      sim,
      device.id,
      remote.target,
      folder,
      file,
    );
    onOutcome(`File sharing: copy ${folder}\\${file}`, t.outcome);
    setMessage(
      t.outcome.ok
        ? `${t.outcome.message} Saved in Received Files.`
        : t.outcome.message,
    );
    setOk(t.outcome.ok);
    if (t.outcome.ok) onTopology(t.topology);
  }

  return (
    <section>
      <form
        className="nc-row"
        onSubmit={(e) => {
          e.preventDefault();
          browse();
        }}
      >
        <label className="nc-inline">
          Open
          <input
            className="nc-mono"
            value={address}
            placeholder="\\Desktop-1 or 192.168.1.10"
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <button className="nc-btn nc-btn-primary" type="submit">
          Connect
        </button>
      </form>
      <p className="nc-hint">
        Type another computer&apos;s name or IP address. The request travels
        over the network, so cables, addresses and sharing settings all matter.
      </p>
      {message && (
        <p className={ok ? 'nc-ok' : 'nc-error'} role="status">
          {message}
        </p>
      )}
      {remote?.folders.map((f) => (
        <fieldset className="nc-fieldset" key={f.name}>
          <legend>
            📁 \\{remote.target}\{f.name}{' '}
            <small>
              ({f.access === 'readwrite' ? 'read & write' : 'read only'})
            </small>
          </legend>
          {f.files.length ? (
            <ul className="nc-file-list">
              {f.files.map((file) => (
                <li key={file}>
                  📄 {file}
                  <button className="nc-btn" onClick={() => copy(f.name, file)}>
                    Copy to Received Files
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="nc-hint">Empty folder.</p>
          )}
        </fieldset>
      ))}
    </section>
  );
}

type LogLine = { at: string; text: string; status: 'ok' | 'fail' | 'info' };

/**
 * File Transfer: an FTP-style client with a local and a remote pane. In this
 * phase it uses Windows-style file sharing (simplified SMB) underneath; FTP
 * itself arrives in the Network Administrator pathway.
 */
export function FileTransfer({
  device,
  topology,
  sim,
  onTopology,
  onOutcome,
}: Omit<FileProps, 'onChange'>) {
  const [folder, setFolder] = useState<LocalFolder>('Documents');
  const [local, setLocal] = useState<string | null>(null);
  const [address, setAddress] = useState('');
  const [mode, setMode] = useState<'smb' | 'ftp'>('smb');
  const [login, setLogin] = useState({ user: '', password: '' });
  const [remote, setRemote] = useState<
    (Remote & { mode: 'smb' | 'ftp' }) | null
  >(null);
  const [rFolder, setRFolder] = useState<string | null>(null);
  const [rFile, setRFile] = useState<string | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [busy, setBusy] = useState<{ label: string; pct: number } | null>(null);
  // Read the newest topology when a transfer finishes, not the one from
  // when it started.
  const latest = useRef({ topology, sim });
  latest.current = { topology, sim };
  const timer = useRef<number>();
  useEffect(() => () => window.clearInterval(timer.current), []);

  const files = (device.files ?? []).filter((f) => folderOf(f) === folder);
  const own = device.ifaces.find((i) => i.ip)?.ip ?? 'no IP address';
  const note = (text: string, status: LogLine['status'] = 'info') =>
    setLog((l) => [
      ...l.slice(-30),
      { at: new Date().toLocaleTimeString(), text, status },
    ]);

  function connect() {
    const target = address.trim().replace(/^\\\\/, '');
    if (!target) return;
    note(
      mode === 'ftp'
        ? `Connecting to ${target} by FTP as ${login.user || '(no user)'}…`
        : `Connecting to ${target}…`,
    );
    const r = list(sim, target);
    onOutcome(
      `${mode === 'ftp' ? 'FTP' : 'File transfer'}: ${device.name} connects to ${target}`,
      r,
    );
    if (r.ok && r.folders && r.device) {
      setRemote({ target, device: r.device, folders: r.folders, mode });
      setRFolder(r.folders[0]?.name ?? null);
      setRFile(null);
      note(r.message, 'ok');
    } else {
      setRemote(null);
      note(`Connection failed: ${r.message}`, 'fail');
    }
  }

  /** List the remote side: shared folders, or the FTP server's one folder. */
  function list(s: Simulator, target: string) {
    if (mode === 'smb') return s.listShares(device.id, target);
    const r = s.ftpList(device.id, target, login.user, login.password);
    return {
      ...r,
      folders:
        r.ok && r.files
          ? [
              {
                name: '/',
                files: r.files,
                access: r.allowUpload
                  ? ('readwrite' as const)
                  : ('read' as const),
              },
            ]
          : undefined,
    };
  }

  function refresh(target: string) {
    const r = list(latest.current.sim, target);
    if (r.ok && r.folders && r.device)
      setRemote({ target, device: r.device, folders: r.folders, mode });
  }

  /**
   * The simulator decides first. A failed transfer stops the bar at once and
   * writes nothing; a successful one fills the bar, then runs again on the
   * newest network and only then writes the file.
   */
  function run(
    label: string,
    size: number,
    attempt: (t: Topology, s: Simulator) => Transfer,
    done: (r: Transfer) => void,
  ) {
    window.clearInterval(timer.current);
    const first = attempt(latest.current.topology, latest.current.sim);
    if (!first.outcome.ok) return done(first);
    setBusy({ label, pct: 0 });
    const steps = Math.min(12, 4 + Math.ceil(size / 60));
    let n = 0;
    timer.current = window.setInterval(() => {
      n++;
      setBusy({ label, pct: Math.round((n / steps) * 100) });
      if (n >= steps) {
        window.clearInterval(timer.current);
        setBusy(null);
        done(attempt(latest.current.topology, latest.current.sim));
      }
    }, 120);
  }

  function upload() {
    const f = files.find((x) => x.name === local);
    if (!remote || !rFolder || !f) return;
    note(`Uploading ${f.name} to ${rFolder}…`);
    run(
      `Uploading ${f.name}`,
      f.text.length,
      (t, s) =>
        remote.mode === 'ftp'
          ? ftpUpload(t, s, device.id, remote.target, login, f)
          : uploadFile(t, s, device.id, remote.target, rFolder, f),
      (r) => {
        onOutcome(`File transfer: upload ${f.name}`, r.outcome);
        if (r.outcome.ok) {
          onTopology(r.topology);
          note(
            `226 Transfer complete: ${f.name} (${f.text.length} bytes)`,
            'ok',
          );
          window.setTimeout(() => refresh(remote.target), 0);
        } else note(`Transfer failed: ${r.outcome.message}`, 'fail');
      },
    );
  }

  function download() {
    if (!remote || !rFolder || !rFile) return;
    note(`Downloading ${rFile} from ${rFolder}…`);
    run(
      `Downloading ${rFile}`,
      120,
      (t, s) =>
        remote.mode === 'ftp'
          ? ftpDownload(t, s, device.id, remote.target, login, rFile)
          : downloadFile(t, s, device.id, remote.target, rFolder, rFile),
      (r) => {
        onOutcome(`File transfer: download ${rFile}`, r.outcome);
        if (r.outcome.ok) {
          onTopology(r.topology);
          note(`226 Transfer complete: ${rFile} saved in Received Files`, 'ok');
        } else note(`Transfer failed: ${r.outcome.message}`, 'fail');
      },
    );
  }

  const rf = remote?.folders.find((f) => f.name === rFolder);
  return (
    <div className="nc-ft">
      <form
        className="nc-row nc-ft-connect"
        onSubmit={(e) => {
          e.preventDefault();
          connect();
        }}
      >
        <label className="nc-inline">
          Protocol
          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as 'smb' | 'ftp');
              setRemote(null);
            }}
          >
            <option value="smb">File sharing (SMB, simplified)</option>
            <option value="ftp">FTP – File Transfer Protocol</option>
          </select>
        </label>
        {mode === 'ftp' && (
          <>
            <label className="nc-inline">
              User
              <input
                className="nc-mono nc-ft-user"
                value={login.user}
                onChange={(e) => setLogin({ ...login, user: e.target.value })}
              />
            </label>
            <label className="nc-inline">
              Password
              <input
                type="password"
                className="nc-mono nc-ft-user"
                value={login.password}
                onChange={(e) =>
                  setLogin({ ...login, password: e.target.value })
                }
              />
            </label>
          </>
        )}
        <label className="nc-inline">
          Remote computer
          <input
            className="nc-mono"
            value={address}
            placeholder="Desktop-1 or 192.168.1.10"
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <button className="nc-btn nc-btn-primary" type="submit">
          Connect
        </button>
        {remote && (
          <button
            className="nc-btn nc-btn-ghost"
            type="button"
            onClick={() => {
              setRemote(null);
              note(`Disconnected from ${remote.target}.`);
            }}
          >
            Disconnect
          </button>
        )}
      </form>
      <div className="nc-ft-panes">
        <section aria-label="Local files">
          <h4>
            Local: {device.name} <span className="nc-mono">({own})</span>
          </h4>
          <select
            aria-label="Local folder"
            value={folder}
            onChange={(e) => {
              setFolder(e.target.value as LocalFolder);
              setLocal(null);
            }}
          >
            {LOCAL_FOLDERS.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <ul className="nc-fm-list" role="listbox" aria-label="Local files">
            {files.map((f) => (
              <li key={f.name}>
                <button
                  role="option"
                  aria-selected={local === f.name}
                  className={local === f.name ? 'nc-fm-sel' : ''}
                  onClick={() => setLocal(f.name)}
                >
                  📄 {f.name} <small>{f.text.length} B</small>
                </button>
              </li>
            ))}
            {!files.length && <li className="nc-hint">Empty folder.</li>}
          </ul>
        </section>
        <div className="nc-ft-arrows">
          <button
            className="nc-btn nc-btn-primary"
            disabled={!remote || !local || !!busy}
            onClick={upload}
            title="Send the selected local file to the selected remote folder"
          >
            Upload →
          </button>
          <button
            className="nc-btn nc-btn-primary"
            disabled={!remote || !rFile || !!busy}
            onClick={download}
            title="Copy the selected remote file into Received Files"
          >
            ← Download
          </button>
        </div>
        <section aria-label="Remote files">
          <h4>
            Remote:{' '}
            {remote ? (
              <span className="nc-mono">\\{remote.target}</span>
            ) : (
              'not connected'
            )}
          </h4>
          {remote && (
            <>
              <select
                aria-label="Remote folder"
                value={rFolder ?? ''}
                onChange={(e) => {
                  setRFolder(e.target.value);
                  setRFile(null);
                }}
              >
                {remote.folders.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name} (
                    {f.access === 'readwrite' ? 'read & write' : 'read only'})
                  </option>
                ))}
              </select>
              <ul
                className="nc-fm-list"
                role="listbox"
                aria-label="Remote files"
              >
                {rf?.files.map((f) => (
                  <li key={f}>
                    <button
                      role="option"
                      aria-selected={rFile === f}
                      className={rFile === f ? 'nc-fm-sel' : ''}
                      onClick={() => setRFile(f)}
                    >
                      📄 {f}
                    </button>
                  </li>
                ))}
                {!rf?.files.length && (
                  <li className="nc-hint">Empty folder.</li>
                )}
              </ul>
            </>
          )}
        </section>
      </div>
      {busy && (
        <div
          className="nc-ft-progress"
          role="progressbar"
          aria-label={busy.label}
          aria-valuenow={busy.pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${busy.pct}%` }} />
          <small>
            {busy.label} {busy.pct}%
          </small>
        </div>
      )}
      <ol className="nc-ft-log" aria-label="Transfer log" aria-live="polite">
        {log.map((l, i) => (
          <li key={i} className={`nc-ft-${l.status}`}>
            <span className="nc-mono">{l.at}</span> {l.text}
          </li>
        ))}
        {!log.length && (
          <li className="nc-hint">
            Connect to another computer to see its shared folders.
          </li>
        )}
      </ol>
      <p className="nc-hint">
        {mode === 'ftp'
          ? 'FTP – File Transfer Protocol moves files between a client and an FTP server after a login. Conventional FTP does not encrypt: the password and files can be read in the Packet Inspector.'
          : 'File sharing (simplified SMB) opens folders that another computer has chosen to share. Choose FTP above to use an FTP server.'}
      </p>
    </div>
  );
}
