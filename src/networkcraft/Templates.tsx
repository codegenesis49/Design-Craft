// Template gallery and topology lessons. Every template is a real, working
// network from engine/templates.ts; pupils always get a fresh copy, so the
// original never changes.

import { useMemo, useState } from 'react';
import { Hardware } from '../shared/assets/hardware';
import { assetFor } from './icons';
import { plannedTemplates, templates, type Template } from './engine/templates';
import type { Topology } from './engine/types';

export type TemplateVariant = 'explore' | 'build' | 'troubleshoot';

/** Small read-only diagram of a template network. */
export function Preview({ topology }: { topology: Topology }) {
  const ds = topology.devices;
  if (!ds.length) return null;
  const xs = ds.map((d) => d.x);
  const ys = ds.map((d) => d.y);
  const minX = Math.min(...xs) - 40;
  const minY = Math.min(...ys) - 40;
  const w = Math.max(...xs) - minX + 120;
  const h = Math.max(...ys) - minY + 100;
  const at = (id: string) => ds.find((d) => d.id === id)!;
  return (
    <svg
      className="nc-preview"
      viewBox={`${minX} ${minY} ${w} ${h}`}
      role="img"
      aria-label={`Diagram with ${ds.length} devices and ${topology.links.length} cables`}
    >
      {topology.links.map((l) => {
        const a = at(l.a.device);
        const b = at(l.b.device);
        return (
          <line
            key={l.id}
            x1={a.x + 40}
            y1={a.y + 30}
            x2={b.x + 40}
            y2={b.y + 30}
          />
        );
      })}
      {ds.map((d) => (
        <g key={d.id} transform={`translate(${d.x + 10},${d.y})`}>
          <rect width="60" height="60" rx="10" />
          <g transform="translate(6,6)">
            <Hardware asset={assetFor(d)} size={48} />
          </g>
        </g>
      ))}
    </svg>
  );
}

function TemplateCard({
  t,
  onStart,
  done,
}: {
  t: Template;
  onStart: (t: Template, v: TemplateVariant, fault?: number) => void;
  done: Partial<Record<TemplateVariant, boolean>>;
}) {
  const preview = useMemo(() => t.build(), [t]);
  const [fault, setFault] = useState(0);
  return (
    <article className="nc-card nc-template">
      <Preview topology={preview} />
      <div className="nc-row">
        <span className={`nc-chip nc-chip-${t.difficulty.toLowerCase()}`}>
          {t.difficulty}
        </span>
        <span className="nc-chip">⏱ {t.minutes} min</span>
        {Object.values(done).some(Boolean) && (
          <span className="nc-chip nc-chip-done">
            🏆{' '}
            {(Object.keys(done) as TemplateVariant[])
              .filter((k) => done[k])
              .join(', ')}
          </span>
        )}
      </div>
      <h2>{t.title}</h2>
      <p>{t.description}</p>
      <details>
        <summary>Objectives and protocols</summary>
        <ul className="nc-list">
          {t.objectives.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
        <p className="nc-meta">Protocols: {t.protocols.join(', ')}</p>
      </details>
      <div className="nc-row nc-template-actions">
        <button
          className="nc-btn nc-btn-primary"
          onClick={() => onStart(t, 'explore')}
          title="Open the finished network, test it and see how it works"
        >
          Explore
        </button>
        <button
          className="nc-btn"
          onClick={() => onStart(t, 'build')}
          title="Start with the devices only and build the network yourself"
        >
          Build
        </button>
        <button
          className="nc-btn"
          onClick={() => onStart(t, 'troubleshoot', fault)}
          title="The network has a fault: find and fix it"
        >
          Troubleshoot
        </button>
        {t.faults.length > 1 && (
          <select
            aria-label={`Fault to troubleshoot in ${t.title}`}
            value={fault}
            onChange={(e) => setFault(Number(e.target.value))}
          >
            {t.faults.map((f, i) => (
              <option key={f.id} value={i}>
                Fault {i + 1}: {f.title}
              </option>
            ))}
          </select>
        )}
      </div>
    </article>
  );
}

export function TemplateGallery({
  onStart,
  progress,
}: {
  onStart: (t: Template, v: TemplateVariant, fault?: number) => void;
  progress: Record<string, { complete: boolean } | undefined>;
}) {
  const [level, setLevel] = useState<'all' | Template['difficulty']>('all');
  return (
    <div className="nc-page">
      <h1>Network templates</h1>
      <p className="nc-lead">
        Every template is a working network. <strong>Explore</strong> it,{' '}
        <strong>Build</strong> it yourself from the devices, or{' '}
        <strong>Troubleshoot</strong> a broken copy. You always get your own
        copy; save it from Saved Projects.
      </p>
      <div className="nc-seg" role="radiogroup" aria-label="Difficulty">
        {(['all', 'Foundation', 'Core', 'Advanced'] as const).map((l) => (
          <button
            key={l}
            role="radio"
            aria-checked={level === l}
            className={level === l ? 'nc-seg-on' : ''}
            onClick={() => setLevel(l)}
          >
            {l === 'all' ? 'All' : l}
          </button>
        ))}
      </div>
      <div className="nc-cards nc-template-grid">
        {templates
          .filter((t) => level === 'all' || t.difficulty === level)
          .map((t) => (
            <TemplateCard
              key={t.id}
              t={t}
              onStart={onStart}
              done={{
                explore: progress[`template:${t.id}:explore`]?.complete,
                build: progress[`template:${t.id}:build`]?.complete,
                troubleshoot: t.faults.some(
                  (_, i) =>
                    progress[`template:${t.id}:troubleshoot:${i}`]?.complete,
                ),
              }}
            />
          ))}
      </div>
      <h2>Coming in later phases</h2>
      <p className="nc-hint">
        These templates need services that the simulator does not run yet, so
        they cannot be opened.
      </p>
      <ul className="nc-planned">
        {plannedTemplates.map((p) => (
          <li key={p.title}>
            <strong>{p.title}</strong> <span className="nc-meta">{p.note}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Lesson = {
  id: string;
  title: string;
  definition: string;
  advantages: string[];
  disadvantages: string[];
  question: { q: string; options: string[]; answer: number; why: string };
  templates: string[];
};

const lessons: Lesson[] = [
  {
    id: 'star',
    title: 'Star topology',
    definition:
      'Every device has its own cable to a central switch. Data between two devices passes through the switch.',
    advantages: [
      'A broken cable only affects one device.',
      'Easy to add devices: plug another cable into the switch.',
      'A switch sends frames only to the right port, so there are few collisions.',
    ],
    disadvantages: [
      'If the central switch fails, every device loses the network.',
      'Needs more cable than a bus.',
    ],
    question: {
      q: 'In a star network, the cable to one PC is cut. What happens?',
      options: [
        'The whole network stops',
        'Only that PC loses its connection',
        'The switch restarts',
        'Nothing at all',
      ],
      answer: 1,
      why: 'Each device has its own cable, so the fault is isolated to that device.',
    },
    templates: ['star', 'basic-lan'],
  },
  {
    id: 'mesh',
    title: 'Mesh topology',
    definition:
      'Devices (usually routers) are linked to several others. In a full mesh every device links to every other one; in a partial mesh only some do.',
    advantages: [
      'If one link fails, data can take another route.',
      'Lots of paths, so traffic can be spread out.',
    ],
    disadvantages: [
      'Needs many cables and ports: expensive.',
      'More complicated to set up and manage.',
    ],
    question: {
      q: 'Why do internet service providers connect their routers in a mesh?',
      options: [
        'It uses the least cable',
        'So data can be rerouted if a link fails',
        'Because routers cannot use switches',
        'It makes every device a server',
      ],
      answer: 1,
      why: 'Redundant paths mean one broken link does not cut off a site.',
    },
    templates: ['mesh', 'three-site'],
  },
  {
    id: 'lan-wan',
    title: 'LAN and WAN',
    definition:
      'A LAN (local area network) covers a small area such as one school building. A WAN (wide area network) connects LANs that are far apart, often using links rented from a telecoms company.',
    advantages: [
      'A LAN is fast and owned by the organisation.',
      'A WAN lets distant sites share resources and services.',
    ],
    disadvantages: [
      'WAN links cost money to rent and are usually slower than a LAN.',
      'More equipment (routers) is needed to join networks together.',
    ],
    question: {
      q: 'Which device joins a LAN to a WAN?',
      options: ['Switch', 'Router', 'Hub', 'Printer'],
      answer: 1,
      why: 'Routers forward packets between different networks.',
    },
    templates: ['two-lans', 'three-site'],
  },
  {
    id: 'wired-wireless',
    title: 'Wired and wireless',
    definition:
      'Wired devices use Ethernet cables to a switch. Wireless devices use radio (Wi-Fi) to an access point, which is itself cabled to the network.',
    advantages: [
      'Wired: fast, reliable and harder to intercept.',
      'Wireless: no cables, so devices can move around.',
    ],
    disadvantages: [
      'Wired: cables cost money to install and devices cannot move freely.',
      'Wireless: slower, affected by walls and interference, and needs encryption (WPA2/WPA3).',
    ],
    question: {
      q: 'A laptop cannot join the Wi-Fi but cabled PCs work. What should you check first?',
      options: [
        'The DNS server',
        'The SSID and wireless password',
        'The router’s static routes',
        'The web server',
      ],
      answer: 1,
      why: 'A device must use the correct network name and password to associate with the access point.',
    },
    templates: ['wireless-lan', 'hybrid'],
  },
  {
    id: 'cs-p2p',
    title: 'Client-server vs peer-to-peer',
    definition:
      'In a client-server network, clients request services from central servers. In a peer-to-peer network, computers share resources directly with each other and are equal. This is about how devices share resources, not how they are cabled.',
    advantages: [
      'Client-server: central backups, security and management.',
      'Peer-to-peer: cheap and simple, no server needed.',
    ],
    disadvantages: [
      'Client-server: if the server fails, clients lose its services; servers cost money.',
      'Peer-to-peer: files are spread out, backups and security are harder.',
    ],
    question: {
      q: 'A network has a star topology and a central file server that every PC uses. What is its architecture?',
      options: ['Star', 'Client-server', 'Peer-to-peer', 'Mesh'],
      answer: 1,
      why: 'Star is the topology (cabling). Client-server is the architecture (who provides the resources).',
    },
    templates: ['client-server', 'p2p', 'hybrid'],
  },
];

export function Learn({
  onOpen,
}: {
  onOpen: (t: Template, v: TemplateVariant) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  return (
    <div className="nc-page">
      <h1>Learn: topologies and network types</h1>
      <p className="nc-lead">
        Read the idea, answer the check question, then open a working example to
        test it for yourself.
      </p>
      <div className="nc-cards nc-lessons">
        {lessons.map((l) => {
          const picked = answers[l.id];
          return (
            <article className="nc-card" key={l.id}>
              <h2>{l.title}</h2>
              <p>{l.definition}</p>
              <div className="nc-proscons">
                <div>
                  <h3>Advantages</h3>
                  <ul className="nc-list">
                    {l.advantages.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>Disadvantages</h3>
                  <ul className="nc-list">
                    {l.disadvantages.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <fieldset className="nc-fieldset">
                <legend>Check: {l.question.q}</legend>
                {l.question.options.map((o, j) => (
                  <label
                    key={o}
                    className={`nc-option ${picked !== undefined ? (j === l.question.answer ? 'nc-ok' : picked === j ? 'nc-error' : '') : ''}`}
                  >
                    <input
                      type="radio"
                      name={`lesson-${l.id}`}
                      checked={picked === j}
                      disabled={picked !== undefined}
                      onChange={() => setAnswers({ ...answers, [l.id]: j })}
                    />
                    {o}
                  </label>
                ))}
                {picked !== undefined && <small>{l.question.why}</small>}
              </fieldset>
              <div className="nc-row">
                {l.templates.map((id) => {
                  const t = templates.find((x) => x.id === id)!;
                  return (
                    <button
                      key={id}
                      className="nc-btn"
                      onClick={() => onOpen(t, 'explore')}
                    >
                      Explore: {t.title}
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
