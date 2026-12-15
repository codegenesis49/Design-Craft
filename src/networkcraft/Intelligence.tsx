// Network Intelligence panel: explains what kind of network is on the
// canvas, using the analysis engine. Architecture (client-server / peer-to-
// peer) and topology (star / mesh) are shown separately, and anything the
// evidence does not support says so. In activities the pupil answers first.

import { useMemo, useState } from 'react';
import { analyse, type Finding } from './engine/analysis';
import type { Exchange } from './engine/sim';
import type { Topology } from './engine/types';

export type Observed = { exchanges: Exchange[]; protocols: string[] };

const mark: Record<Finding['status'], string> = {
  yes: '✔',
  no: '✖',
  unknown: '?',
  warn: '▲',
};

function Findings({ items }: { items: Finding[] }) {
  return (
    <ul className="nc-findings">
      {items.map((f) => (
        <li
          key={f.label + f.why}
          className={`nc-finding nc-finding-${f.status}`}
        >
          <strong>
            <span aria-hidden="true">{mark[f.status]}</span> {f.label}
          </strong>
          <small>{f.why}</small>
        </li>
      ))}
    </ul>
  );
}

const choices = {
  architecture: [
    'Client-server',
    'Peer-to-peer',
    'Hybrid',
    'Not enough information',
  ],
  topology: ['Star', 'Extended star', 'Full mesh', 'Partial mesh', 'Other'],
  scope: [
    'One LAN',
    'Several LANs joined by one router',
    'A WAN joining LANs',
    'Not connected yet',
  ],
};
type Guess = Record<keyof typeof choices, string>;

export default function Intelligence({
  topology,
  observed,
  locked,
  onClearObserved,
}: {
  topology: Topology;
  observed: Observed;
  /** In an activity: pupils classify the network before seeing the answer. */
  locked: boolean;
  onClearObserved: () => void;
}) {
  const [source, setSource] = useState<'config' | 'observed'>('config');
  const [guess, setGuess] = useState<Guess>({
    architecture: '',
    topology: '',
    scope: '',
  });
  const [revealed, setRevealed] = useState(false);
  const config = useMemo(() => analyse(topology), [topology]);
  const live = useMemo(
    () => analyse(topology, observed.exchanges, observed.protocols),
    [topology, observed],
  );

  if (locked && !revealed)
    return (
      <div className="nc-intel">
        <h3>Your turn first</h3>
        <p className="nc-hint">
          Decide what kind of network this is. Then reveal the analysis and
          compare it with your answer.
        </p>
        {(Object.keys(choices) as (keyof Guess)[]).map((k) => (
          <div className="nc-field" key={k}>
            <label htmlFor={`guess-${k}`}>
              {k === 'architecture'
                ? 'Architecture (how devices share resources)'
                : k === 'topology'
                  ? 'Topology (how devices are physically connected)'
                  : 'Scope'}
            </label>
            <select
              id={`guess-${k}`}
              value={guess[k]}
              onChange={(e) => setGuess({ ...guess, [k]: e.target.value })}
            >
              <option value="">Choose…</option>
              {choices[k].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        ))}
        <button
          className="nc-btn nc-btn-primary"
          disabled={Object.values(guess).some((g) => !g)}
          onClick={() => setRevealed(true)}
        >
          Lock in my answer and reveal
        </button>
      </div>
    );

  const a = source === 'config' ? config : live;
  const architecture =
    source === 'config'
      ? a.architecture.filter((f) => !f.label.includes('(observed)'))
      : a.architecture.filter(
          (f) => f.label.includes('(observed)') || f.label === 'Hybrid',
        );
  return (
    <div className="nc-intel">
      <div className="nc-row">
        <h3>Network Intelligence</h3>
        <span className="nc-spacer" />
      </div>
      <div className="nc-seg" role="radiogroup" aria-label="Analyse from">
        <button
          role="radio"
          aria-checked={source === 'config'}
          className={source === 'config' ? 'nc-seg-on' : ''}
          onClick={() => setSource('config')}
        >
          Configuration
        </button>
        <button
          role="radio"
          aria-checked={source === 'observed'}
          className={source === 'observed' ? 'nc-seg-on' : ''}
          onClick={() => setSource('observed')}
        >
          Observed traffic ({observed.exchanges.length})
        </button>
      </div>
      <p className="nc-meta">
        {source === 'config'
          ? 'Based on how devices are connected and set up.'
          : 'Based only on requests that really succeeded in your tests.'}
      </p>
      {locked && revealed && <Compare guess={guess} a={config} />}

      <h4>Architecture</h4>
      {architecture.length ? (
        <Findings items={architecture} />
      ) : (
        <p className="nc-hint">
          No requests observed yet. Open a web page, run nslookup or copy a
          shared file, then look again.
        </p>
      )}
      {source === 'observed' && observed.exchanges.length > 0 && (
        <button className="nc-btn nc-btn-ghost" onClick={onClearObserved}>
          Clear observed traffic
        </button>
      )}
      <h4>Topology</h4>
      <Findings items={a.topology} />
      <h4>LAN or WAN</h4>
      <Findings items={a.scope} />
      <h4>Connections</h4>
      <Findings items={[a.medium]} />
      <p className="nc-meta">
        {a.counts.devices} devices · {a.counts.wired} wired and{' '}
        {a.counts.wireless} wireless connections
      </p>
      <h4>Services and protocols</h4>
      {a.services.length ? (
        <ul className="nc-list">
          {a.services.map((s) => (
            <li key={s.device}>
              <strong>{s.device}</strong>: {s.services.join(', ')}
            </li>
          ))}
        </ul>
      ) : (
        <p className="nc-hint">No device offers a service yet.</p>
      )}
      <p className="nc-meta">Protocols: {a.protocols.join(' · ')}</p>
      {a.routing.length > 0 && (
        <>
          <h4>Between networks</h4>
          <Findings items={a.routing} />
        </>
      )}
      <h4>Problems found</h4>
      {a.issues.length ? (
        <Findings items={a.issues} />
      ) : (
        <p className="nc-ok">No configuration problems found.</p>
      )}
    </div>
  );
}

function Compare({
  guess,
  a,
}: {
  guess: Guess;
  a: ReturnType<typeof analyse>;
}) {
  const has = (items: Finding[], word: string) =>
    items.some(
      (f) =>
        f.status === 'yes' &&
        f.label.toLowerCase().includes(word.toLowerCase()),
    );
  const arch =
    guess.architecture === 'Not enough information'
      ? a.architecture.every((f) => f.status !== 'yes')
      : guess.architecture === 'Hybrid'
        ? has(a.architecture, 'Hybrid')
        : has(a.architecture, guess.architecture);
  const topo =
    guess.topology === 'Other'
      ? !a.topology.some(
          (f) => f.status === 'yes' && /star|mesh/i.test(f.label),
        )
      : guess.topology === 'Star'
        ? a.topology.some(
            (f) => f.status === 'yes' && /^star/i.test(f.label.trim()),
          )
        : has(a.topology, guess.topology);
  const scope =
    guess.scope === 'One LAN'
      ? a.scope.some((f) => f.status === 'yes' && f.label === 'LAN')
      : guess.scope === 'A WAN joining LANs'
        ? has(a.scope, 'WAN connecting')
        : guess.scope === 'Several LANs joined by one router'
          ? has(a.scope, 'Several LANs')
          : a.scope.some((f) => /Not a network|Separate/.test(f.label));
  const rows: [string, string, boolean][] = [
    ['Architecture', guess.architecture, arch],
    ['Topology', guess.topology, topo],
    ['Scope', guess.scope, scope],
  ];
  return (
    <div className="nc-compare" role="status">
      <strong>Your answer</strong>
      <ul>
        {rows.map(([k, v, ok]) => (
          <li key={k} className={ok ? 'nc-ok' : 'nc-error'}>
            {ok ? '✔' : '✖'} {k}: {v}
          </li>
        ))}
      </ul>
      <small>Read the reasons below to see why.</small>
    </div>
  );
}
