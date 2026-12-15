// Simulation console: event log, playback controls and the four-layer
// packet inspector. It only reads recorded SimEvents.

import { useState } from 'react';
import type { SimEvent } from './engine/types';
import type { Outcome, Simulator } from './engine/sim';
import { layerInfo, protocols } from './protocols';
import { useAdvanced } from './forms';

export type SimMode = 'realtime' | 'step';

export type Trace = { label: string; outcome: Outcome };

const fullName = (acronym: string) =>
  protocols.find((p) => p.acronym === acronym)?.name;

function Named({ p }: { p: string }) {
  const n = fullName(p);
  return n && n !== p ? (
    <abbr title={n}>
      {p} <small>({n})</small>
    </abbr>
  ) : (
    <>{p}</>
  );
}

/** Plain-English note on the protocol an event used. */
export function ProtocolNote({ event }: { event?: SimEvent }) {
  if (!event) return null;
  const name = event.layers?.internet?.icmp ? 'ICMP' : event.protocol;
  const p = protocols.find((x) => x.acronym === name);
  if (!p) return null;
  return (
    <p className="nc-protocol-note">
      <strong>
        {p.acronym}
        {p.name !== p.acronym ? ` (${p.name})` : ''}:
      </strong>{' '}
      {p.purpose}
    </p>
  );
}

export function PacketInspector({ event }: { event?: SimEvent }) {
  const advanced = useAdvanced();
  const l = event?.layers;
  if (!l)
    return (
      <p className="nc-hint">
        Select a frame event (⇢) in the log to open its layers. Events without a
        packet, such as a MAC table update, have no layers.
      </p>
    );
  return (
    <div className="nc-layers" aria-label="Packet layers">
      {l.application && (
        <section className="nc-layer nc-layer-app">
          <h5>4 · Application layer</h5>
          <p className="nc-layer-what">{layerInfo.Application}</p>
          <dl>
            <dt>Protocol</dt>
            <dd>
              <Named p={l.application.protocol} />
            </dd>
            <dt>Data</dt>
            <dd className="nc-mono">{l.application.summary}</dd>
          </dl>
        </section>
      )}
      {l.transport && (
        <section className="nc-layer nc-layer-transport">
          <h5>3 · Transport layer</h5>
          <p className="nc-layer-what">{layerInfo.Transport}</p>
          <dl>
            <dt>Protocol</dt>
            <dd>
              <Named p={l.transport.protocol} />
            </dd>
            {advanced && (
              <>
                <dt>Source port</dt>
                <dd className="nc-mono">{l.transport.srcPort}</dd>
                <dt>Destination port</dt>
                <dd className="nc-mono">{l.transport.dstPort}</dd>
              </>
            )}
            {l.transport.flags && (
              <>
                <dt>Flags</dt>
                <dd className="nc-mono">{l.transport.flags}</dd>
              </>
            )}
            {advanced && l.transport.seq !== undefined && (
              <>
                <dt>Sequence / ack</dt>
                <dd className="nc-mono">
                  {l.transport.seq} / {l.transport.ack ?? '—'}
                </dd>
              </>
            )}
          </dl>
        </section>
      )}
      {l.internet && (
        <section className="nc-layer nc-layer-internet">
          <h5>2 · Internet layer</h5>
          <p className="nc-layer-what">
            {l.internet.protocol === 'ARP'
              ? 'ARP works on the local network to find a MAC address for an IP address.'
              : layerInfo.Internet}
          </p>
          <dl>
            <dt>Protocol</dt>
            <dd>
              <Named p={l.internet.icmp ? 'ICMP' : l.internet.protocol} />
            </dd>
            <dt>{l.internet.protocol === 'ARP' ? 'Sender IP' : 'Source IP'}</dt>
            <dd className="nc-mono">{l.internet.src}</dd>
            <dt>
              {l.internet.protocol === 'ARP' ? 'Target IP' : 'Destination IP'}
            </dt>
            <dd className="nc-mono">{l.internet.dst}</dd>
            {advanced && l.internet.ttl !== undefined && (
              <>
                <dt>TTL</dt>
                <dd className="nc-mono">{l.internet.ttl}</dd>
              </>
            )}
          </dl>
        </section>
      )}
      {!advanced && (l.transport || l.internet?.ttl !== undefined) && (
        <p className="nc-meta">
          Port numbers, sequence numbers and TTL are shown in Advanced options.
        </p>
      )}
      {l.link && (
        <section className="nc-layer nc-layer-link">
          <h5>1 · Link layer</h5>
          <p className="nc-layer-what">{layerInfo.Link}</p>
          <dl>
            <dt>Medium</dt>
            <dd>{l.link.medium}</dd>
            <dt>Source MAC</dt>
            <dd className="nc-mono">{l.link.src}</dd>
            <dt>Destination MAC</dt>
            <dd className="nc-mono">
              {l.link.dst === 'ff:ff:ff:ff:ff:ff'
                ? 'ff:ff:ff:ff:ff:ff (broadcast)'
                : l.link.dst}
            </dd>
          </dl>
        </section>
      )}
    </div>
  );
}

const icon: Record<SimEvent['status'], string> = {
  ok: '✔',
  warn: '▲',
  fail: '✖',
};

type Props = {
  trace: Trace | null;
  step: number;
  setStep: (n: number) => void;
  playing: boolean;
  setPlaying: (p: boolean) => void;
  speed: number;
  setSpeed: (s: number) => void;
  sim: Simulator;
  onClear: () => void;
  simMode: SimMode;
  setSimMode: (m: SimMode) => void;
  reduced: boolean;
  setReduced: (r: boolean) => void;
};

export default function Console({
  trace,
  step,
  setStep,
  playing,
  setPlaying,
  speed,
  setSpeed,
  sim,
  onClear,
  simMode,
  setSimMode,
  reduced,
  setReduced,
}: Props) {
  const [protocol, setProtocol] = useState('all');
  const [device, setDevice] = useState('all');
  const [inspect, setInspect] = useState<number | null>(null);
  const events = trace?.outcome.events ?? [];
  const shown = events
    .map((e, i) => ({ e, i }))
    .filter(
      ({ e }) =>
        (protocol === 'all' || e.protocol === protocol) &&
        (device === 'all' || e.at === device || e.to === device),
    );
  const current = events[step];
  const inspected =
    inspect !== null ? events[inspect] : current?.layers ? current : undefined;
  const protocolsSeen = [...new Set(events.map((e) => e.protocol))];
  const devicesSeen = [
    ...new Set(events.flatMap((e) => [e.at, e.to].filter(Boolean) as string[])),
  ];
  const last = events.length - 1;
  return (
    <div className="nc-console-body">
      <div
        className="nc-console-controls"
        role="toolbar"
        aria-label="Simulation playback"
      >
        <strong className="nc-trace-label">
          {trace ? trace.label : 'No simulation yet'}
        </strong>
        {trace && (
          <span
            className={`nc-result ${trace.outcome.ok ? 'nc-ok' : 'nc-error'}`}
          >
            {trace.outcome.ok ? '✔ Success' : '✖ Failed'}:{' '}
            {trace.outcome.message}
          </span>
        )}
        <span className="nc-spacer" />
        <button
          className="nc-btn nc-btn-ghost"
          onClick={() => {
            setPlaying(false);
            setStep(0);
          }}
          disabled={!trace}
          aria-label="Restart"
        >
          ⏮
        </button>
        <button
          className="nc-btn nc-btn-ghost"
          onClick={() => setStep(Math.max(0, step - 1))}
          disabled={!trace || step === 0}
          aria-label="Previous event"
        >
          ◀
        </button>
        <button
          className="nc-btn nc-btn-primary"
          onClick={() => {
            if (step >= last) setStep(0);
            setPlaying(!playing);
          }}
          disabled={!trace}
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? '❚❚ Pause' : '▶ Play'}
        </button>
        <button
          className="nc-btn nc-btn-ghost"
          onClick={() => setStep(Math.min(last, step + 1))}
          disabled={!trace || step >= last}
          aria-label="Next event"
        >
          ▶
        </button>
        <label className="nc-inline">
          Mode
          <select
            value={simMode}
            onChange={(e) => setSimMode(e.target.value as SimMode)}
            title="Real time plays each test straight away. Simulation mode stops at the first event so you can step through it."
          >
            <option value="realtime">Real time</option>
            <option value="step">Simulation (step by step)</option>
          </select>
        </label>
        <label className="nc-toggle">
          <input
            type="checkbox"
            checked={reduced}
            onChange={(e) => setReduced(e.target.checked)}
          />
          Reduce motion
        </label>
        <label className="nc-inline">
          Speed
          <select
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            <option value={1500}>Slow</option>
            <option value={800}>Normal</option>
            <option value={300}>Fast</option>
          </select>
        </label>
        <span className="nc-meta">
          {trace ? `Event ${step + 1} of ${events.length}` : ''}
        </span>
        <button
          className="nc-btn nc-btn-ghost"
          onClick={onClear}
          disabled={!trace}
        >
          Clear log
        </button>
      </div>
      <div className="nc-console-grid">
        <div className="nc-log">
          <div className="nc-row nc-filters">
            <label className="nc-inline">
              Protocol
              <select
                value={protocol}
                onChange={(e) => setProtocol(e.target.value)}
              >
                <option value="all">All</option>
                {protocolsSeen.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="nc-inline">
              Device
              <select
                value={device}
                onChange={(e) => setDevice(e.target.value)}
              >
                <option value="all">All</option>
                {devicesSeen.map((d) => (
                  <option key={d} value={d}>
                    {sim.device(d)?.name ?? d}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!trace && (
            <p className="nc-hint">
              Open a device (double-click it) and use its Command Prompt or Web
              Browser. Every frame, ARP request, routing decision and reply is
              recorded here so you can replay it.
            </p>
          )}
          <ol className="nc-events">
            {shown.map(({ e, i }) => (
              <li
                key={e.id}
                className={`nc-event nc-event-${e.status} ${i === step ? 'nc-event-now' : ''}`}
              >
                <button
                  onClick={() => {
                    setStep(i);
                    setInspect(e.layers ? i : null);
                    setPlaying(false);
                  }}
                  aria-current={i === step ? 'step' : undefined}
                >
                  <span className="nc-event-icon" aria-label={e.status}>
                    {e.kind === 'frame-sent' ? '⇢' : icon[e.status]}
                  </span>
                  <span className="nc-mono nc-event-t">{e.t}ms</span>
                  <span className="nc-event-proto">{e.protocol}</span>
                  <span>{e.message}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="nc-inspector-pane">
          <h4>Packet inspector · TCP/IP layers</h4>
          <ProtocolNote event={inspected ?? current} />
          <PacketInspector event={inspected} />
        </div>
      </div>
    </div>
  );
}
