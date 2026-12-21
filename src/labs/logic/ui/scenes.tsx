// Animated real-world environments. A scene only draws what it is given:
// the world state (sensor readings, characters) and the displayed state of
// each output device, which comes from the pupil's circuit. Nothing here
// decides the logic.
import type { ReactNode } from 'react';
import { BEAM, DOORWAY, ENVIRONMENTS, type EnvId, type Walker } from '../environments';
import type { World } from './worlds';

export type SceneProps = {
  world: World;
  /** Displayed state of each environment output; undefined when not placed in the circuit. */
  outputs: Record<string, boolean | undefined>;
  hideOutputs?: boolean;
  reduced: boolean;
};

const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
};

function Tag({ x, y, on, children, anchor = 'start' }: { x: number; y: number; on: boolean; children: ReactNode; anchor?: 'start' | 'middle' | 'end' }) {
  return (
    <text x={x} y={y} textAnchor={anchor} className={`ls-tag${on ? ' on' : ''}`}>
      {children}
    </text>
  );
}

function OutputBadge({ label, state, words, x = 16, y = 24 }: { label: string; state: boolean | undefined; words: [string, string]; x?: number; y?: number }) {
  return (
    <g transform={`translate(${x},${y})`} className={`ls-out${state ? ' on' : ''}${state === undefined ? ' missing' : ''}`}>
      <rect x={-8} y={-19} width={Math.round(`${label}: ${state === undefined ? 'not connected' : state ? words[0] : words[1]}`.length * 10.4) + 40} height={30} rx={15} />
      <circle cx={7} cy={-4} r={7} />
      <text x={20} y={2}>
        {label}: {state === undefined ? 'not connected' : state ? words[0] : words[1]}
      </text>
    </g>
  );
}

const outWords = (env: EnvId, id: string): [string, string] => {
  const o = ENVIRONMENTS[env].outputs.find((x) => x.id === id)!;
  return [o.on.toUpperCase(), o.off.toUpperCase()];
};

// ---------------------------------------------------------------------------

function Cat({ x, walking }: { x: number; walking: boolean }) {
  return (
    <g transform={`translate(${x},262)`} className={`ls-cat${walking ? ' walking' : ''}`}>
      <path className="ls-cat-tail" d="M-26,-8 C-46,-18 -44,-40 -34,-46" />
      <ellipse cx="0" cy="-10" rx="26" ry="12" className="ls-cat-body" />
      <g className="ls-leg a"><rect x="-19" y="-2" width="6" height="14" rx="3" className="ls-cat-body" /></g>
      <g className="ls-leg b"><rect x="-7" y="-2" width="6" height="14" rx="3" className="ls-cat-body" /></g>
      <g className="ls-leg a"><rect x="7" y="-2" width="6" height="14" rx="3" className="ls-cat-body" /></g>
      <g className="ls-leg b"><rect x="15" y="-2" width="6" height="14" rx="3" className="ls-cat-body" /></g>
      <circle cx="26" cy="-21" r="11" className="ls-cat-body" />
      <path d="M18,-29 L21,-42 L28,-32 Z M29,-32 L35,-42 L36,-28 Z" className="ls-cat-body" />
      <circle cx="30" cy="-23" r="1.8" className="ls-cat-eye" />
    </g>
  );
}

function Person({ x, y = 272, walking, colour = '#2563eb', flip = false, scale = 1 }: { x: number; y?: number; walking: boolean; colour?: string; flip?: boolean; scale?: number }) {
  return (
    <g transform={`translate(${x},${y}) scale(${flip ? -scale : scale},${scale})`} className={`ls-person${walking ? ' walking' : ''}`}>
      <g className="ls-leg a"><rect x="-6" y="-30" width="7" height="30" rx="3" fill="#334155" /></g>
      <g className="ls-leg b"><rect x="1" y="-30" width="7" height="30" rx="3" fill="#475569" /></g>
      <rect x="-10" y="-66" width="20" height="38" rx="8" fill={colour} />
      <circle cx="0" cy="-76" r="10" fill="#f2c9a0" />
      <path d="M-10,-80 Q0,-92 10,-80 L10,-84 Q0,-94 -10,-84 Z" fill="#3b2a1e" />
    </g>
  );
}

function Bicycle({ x, walking }: { x: number; walking: boolean }) {
  return (
    <g transform={`translate(${x},272)`} className={`ls-bike${walking ? ' walking' : ''}`}>
      <g className="ls-wheel"><circle cx="-22" cy="-14" r="14" /><line x1="-22" y1="-28" x2="-22" y2="0" /></g>
      <g className="ls-wheel"><circle cx="24" cy="-14" r="14" /><line x1="24" y1="-28" x2="24" y2="0" /></g>
      <path d="M-22,-14 L-4,-36 L18,-36 L24,-14 M-4,-36 L4,-14 L-22,-14 M18,-36 L20,-44" className="ls-frame" />
      <rect x="-12" y="-74" width="16" height="32" rx="7" fill="#16a34a" transform="rotate(14 -4 -58)" />
      <circle cx="2" cy="-82" r="9" fill="#f2c9a0" />
      <path d="M-6,-86 Q2,-98 12,-86 Z" fill="#e11d48" />
    </g>
  );
}

function Streetlight({ world, outputs, hideOutputs, reduced }: SceneProps) {
  const s = world.street!;
  const on = outputs.streetlight;
  const t = 1 - s.light / 100;
  const sky = mix('#8ecdf7', '#0f1a33', t);
  const lit = !!on && !hideOutputs;
  const motion = !!world.conditions.motion;
  const dark = !!world.conditions.dark;
  const sound = !!world.conditions.sound;
  const walker = (w: Walker) =>
    w.kind === 'cat' ? <Cat key={w.id} x={w.x} walking={!reduced} /> : w.kind === 'pedestrian' ? <Person key={w.id} x={w.x} walking={!reduced} /> : <Bicycle key={w.id} x={w.x} walking={!reduced} />;
  return (
    <svg viewBox="0 0 800 330" className="ls-svg" role="img" aria-label={`Street at ${dark ? 'night' : 'day'}. Light level ${Math.round(s.light)} percent. ${motion ? 'Movement detected.' : 'No movement.'} Streetlight ${hideOutputs ? 'hidden' : on ? 'on' : 'off'}.`}>
      <defs>
        <linearGradient id="ls-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3b0" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff3b0" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      <rect width="800" height="330" fill={sky} />
      <g opacity={t}>
        {[[60, 30], [210, 60], [330, 22], [470, 40], [610, 70], [720, 28], [150, 95], [540, 110]].map(([a, c]) => (
          <circle key={a} cx={a} cy={c} r="1.8" fill="#fff" />
        ))}
        <path d="M690,40 a30,30 0 1 0 36,44 a24,24 0 1 1 -36,-44 Z" fill="#fbe7a6" />
      </g>
      <circle cx="700" cy={60 + t * 120} r="26" fill="#ffd34d" opacity={1 - t} />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${((s.clouds + i * 300) % 900) - 100},${36 + i * 22})`} opacity={0.85 - t * 0.5} className="ls-cloud">
          <ellipse cx="0" cy="0" rx="40" ry="14" />
          <ellipse cx="26" cy="-8" rx="26" ry="14" />
          <ellipse cx="-22" cy="-4" rx="20" ry="11" />
        </g>
      ))}
      {[[10, 140, 130, 140], [150, 165, 110, 115], [520, 150, 120, 130], [660, 135, 140, 145]].map(([bx, by, bw, bh], i) => (
        <g key={i}>
          <polygon points={`${bx - 8},${by} ${bx + bw / 2},${by - 40} ${bx + bw + 8},${by}`} className="ls-roof" />
          <rect x={bx} y={by} width={bw} height={bh} className="ls-house" style={{ filter: `brightness(${1 - t * 0.45})` }} />
          {[0, 1].map((r) =>
            [0, 1, 2].map((c) => (
              <rect key={`${r}${c}`} x={bx + 14 + c * ((bw - 28) / 3)} y={by + 18 + r * 42} width={(bw - 28) / 3 - 10} height="24" className={`ls-win${dark && (i + r + c) % 3 ? ' lit' : ''}`} />
            )),
          )}
          <rect x={bx + bw / 2 - 12} y={by + bh - 40} width="24" height="40" className="ls-door" />
        </g>
      ))}
      <rect y="272" width="800" height="16" className="ls-pavement" />
      <rect y="288" width="800" height="42" className="ls-road" />
      {[40, 180, 320, 460, 600, 740].map((d) => (
        <rect key={d} x={d} y="307" width="60" height="4" className="ls-lane" />
      ))}
      <g opacity={lit ? 1 : 0} className="ls-fade">
        <polygon points="345,96 395,96 480,276 250,276" fill="url(#ls-cone)" />
        <ellipse cx="365" cy="276" rx="130" ry="10" fill="#fff3b0" opacity="0.5" />
      </g>
      <g className={`ls-beam${motion ? ' hit' : ''}`}>
        <path d={`M402,134 L${BEAM.from},272 L${BEAM.to},272 Z`} />
      </g>
      <path d="M400,272 V100 Q400,80 380,80 H350" className="ls-post" />
      <rect x="328" y="76" width="54" height="24" rx="11" className={`ls-lamp${lit ? ' on' : ''}`} />
      {hideOutputs && <text x="355" y="70" textAnchor="middle" className="ls-hidden">?</text>}
      <rect x="393" y="124" width="18" height="14" rx="4" className={`ls-sensor${motion ? ' hit' : ''}`} />
      <circle cx="356" cy="70" r="5" className={`ls-ldr${dark ? ' hit' : ''}`} />
      {sound && (
        <g className="ls-sound" transform="translate(420,170)">
          <path d="M0,0 q8,8 0,16 M8,-6 q14,14 0,28 M16,-12 q20,20 0,40" />
        </g>
      )}
      {s.walkers.map(walker)}
      {s.forced && !s.walkers.length && <Cat x={520} walking={false} />}
      {s.override && (
        <g transform="translate(408,214)" className="ls-override">
          <rect width="64" height="24" rx="6" />
          <text x="32" y="16" textAnchor="middle">OVERRIDE</text>
        </g>
      )}
      {!hideOutputs && <OutputBadge label="Streetlight" state={on} words={['ON', 'OFF']} />}
    </svg>
  );
}

function Alarm({ world, outputs, hideOutputs }: SceneProps) {
  const c = world.conditions;
  const siren = outputs.siren;
  const chime = outputs.chime;
  return (
    <svg viewBox="0 0 800 330" className="ls-svg" role="img" aria-label={`House. Alarm ${c.armed ? 'set' : 'not set'}. ${c.door ? 'Door open.' : ''} ${c.window ? 'Window open.' : ''} Siren ${hideOutputs ? 'hidden' : siren ? 'sounding' : 'silent'}.`}>
      <rect width="800" height="330" fill="#cfe8fb" />
      <rect y="290" width="800" height="40" fill="#7bbf6a" />
      <polygon points="190,120 400,30 610,120" className="ls-roof" />
      <rect x="210" y="120" width="380" height="170" className="ls-house" />
      <rect x="236" y="150" width="90" height="70" className="ls-room" />
      <rect x="236" y="150" width="90" height="70" className={`ls-window${c.window ? ' open' : ''}`} />
      <rect x="470" y="150" width="90" height="70" className="ls-room" />
      {c.motion && <Person x={515} y={218} walking={false} colour="#7c3aed" scale={0.75} />}
      {c.smoke && (
        <g className="ls-smoke">
          <circle cx="500" cy="168" r="14" /><circle cx="520" cy="158" r="18" /><circle cx="542" cy="170" r="12" />
        </g>
      )}
      <rect x="360" y="190" width="70" height="100" className="ls-room" />
      <rect x="360" y="190" width="70" height="100" className={`ls-frontdoor${c.door ? ' open' : ''}`} />
      {(c.door || c.button) && <Person x={c.door ? 395 : 455} y={292} walking={false} colour="#0f766e" />}
      <g transform="translate(445,215)">
        <rect width="26" height="34" rx="4" className={`ls-keypad${c.armed ? ' on' : ''}`} />
        <text x="13" y="46" textAnchor="middle" className="ls-small">{c.armed ? 'SET' : 'UNSET'}</text>
      </g>
      <circle cx="350" cy="240" r="6" className={`ls-led${c.button ? ' on' : ''}`} />
      <g transform="translate(540,128)" className={`ls-siren${siren && !hideOutputs ? ' on' : ''}`}>
        <rect width="42" height="28" rx="7" />
        <path d="M50,0 l26,-12 M50,14 h30 M50,28 l26,12" />
      </g>
      {chime && !hideOutputs && (
        <g className="ls-sound" transform="translate(330,226)">
          <path d="M0,0 q-8,8 0,16 M-8,-6 q-14,14 0,28" />
        </g>
      )}
      {!hideOutputs && <OutputBadge label="Siren" state={siren} words={outWords('alarm', 'siren')} />}
      {!hideOutputs && chime !== undefined && <OutputBadge label="Chime" state={chime} words={outWords('alarm', 'chime')} x={600} />}
    </svg>
  );
}

function Supermarket({ world, outputs, hideOutputs, reduced }: SceneProps) {
  const s = world.shop!;
  const c = world.conditions;
  const gap = s.door * 78;
  return (
    <svg viewBox="0 0 800 330" className="ls-svg" role="img" aria-label={`Supermarket entrance. Shop ${c.shop ? 'open' : 'closed'}. Doors ${Math.round(s.door * 100)} percent open. ${s.customers.length} customers.`}>
      <rect width="800" height="330" fill="#e7eef6" />
      <rect y="292" width="800" height="38" className="ls-pavement" />
      <rect x="200" y="40" width="400" height="252" className="ls-shopfront" />
      <rect x="230" y="56" width="340" height="40" rx="6" className="ls-sign" />
      <text x="400" y="84" textAnchor="middle" className="ls-signtext">FRESH MART</text>
      <text x="400" y="118" textAnchor="middle" className={`ls-open${c.shop ? ' on' : ''}`}>{c.shop ? 'OPEN' : 'CLOSED'}</text>
      <rect x={DOORWAY.from - 40} y="130" width={DOORWAY.to - DOORWAY.from + 80} height="162" className="ls-doorframe" />
      <rect x={DOORWAY.from - 38 - gap} y="132" width="80" height="160" className="ls-glass" />
      <rect x={DOORWAY.to - 42 + gap} y="132" width="80" height="160" className="ls-glass" />
      <g className={`ls-beam small${c.outside ? ' hit' : ''}`}><path d={`M${DOORWAY.from - 44},126 L190,292 L${DOORWAY.from - 20},292 Z`} /></g>
      <g className={`ls-beam small${c.inside ? ' hit' : ''}`}><path d={`M${DOORWAY.to + 44},126 L610,292 L${DOORWAY.to + 20},292 Z`} /></g>
      <rect x={DOORWAY.from - 52} y="120" width="16" height="10" rx="3" className={`ls-sensor${c.outside ? ' hit' : ''}`} />
      <rect x={DOORWAY.to + 36} y="120" width="16" height="10" rx="3" className={`ls-sensor${c.inside ? ' hit' : ''}`} />
      {c.lock && (
        <g transform="translate(340,200)" className="ls-lockbadge">
          <rect width="120" height="26" rx="6" />
          <text x="60" y="18" textAnchor="middle">MAINTENANCE</text>
        </g>
      )}
      {s.customers.map((p) => (
        <Person key={p.id} x={p.x} y={294} walking={!reduced && p.waiting === 0} colour={p.from === 'outside' ? '#db2777' : '#0891b2'} flip={p.from === 'inside'} />
      ))}
      {s.held && <Tag x={400} y={150} on anchor="middle">Safety edge: holding the doors for a customer</Tag>}
      {!hideOutputs && <OutputBadge label="Doors" state={outputs.doors} words={['OPEN', 'CLOSED']} />}
    </svg>
  );
}

function Greenhouse({ world, outputs, hideOutputs }: SceneProps) {
  const g = world.green!;
  const c = world.conditions;
  const spray = !!outputs.sprinkler && !hideOutputs && g.tank > 0;
  const soil = mix('#c8a37a', '#4a2f1b', Math.min(1, g.moisture / 80));
  const grow = 0.55 + g.health / 220;
  const droop = g.moisture < 30 ? 18 : 0;
  return (
    <svg viewBox="0 0 800 330" className="ls-svg" role="img" aria-label={`Greenhouse at ${Math.floor(g.hour)}:00. Soil moisture ${Math.round(g.moisture)} percent, tank ${Math.round(g.tank)} percent, ${Math.round(g.temp)} degrees. ${g.raining ? 'Raining.' : 'Dry.'}`}>
      <rect width="800" height="330" fill={g.raining ? '#93a4b8' : '#bfe3fb'} />
      {!g.raining && <circle cx="690" cy="56" r="26" fill="#ffd34d" />}
      {g.raining && [80, 160, 240, 330, 420, 510, 600, 690, 760].map((d, i) => <line key={d} x1={d} y1={20 + (i % 3) * 14} x2={d - 10} y2={60 + (i % 3) * 14} className="ls-rain" />)}
      <rect y="288" width="800" height="42" fill="#7bbf6a" />
      <polygon points="140,120 360,50 580,120" className="ls-glassroof" />
      <rect x="140" y="120" width="440" height="168" className="ls-glasshouse" />
      <rect x="360" y="54" width="120" height="10" transform={`rotate(${outputs.vent && !hideOutputs ? -26 : 18} 360 58)`} className="ls-vent" />
      <rect x="160" y="250" width="400" height="38" fill={soil} className="ls-soil" />
      {[200, 270, 340, 410, 480].map((p) => (
        <g key={p} transform={`translate(${p},252) scale(${grow})`}>
          <path d={`M0,0 v-46 m0,12 q-20,${-6 + droop} -26,${-22 + droop} m26,30 q20,${-6 + droop} 26,${-24 + droop}`} className="ls-plant" />
          <circle cx="0" cy="-50" r="6" fill={g.health > 60 ? '#f472b6' : '#a8a29e'} />
        </g>
      ))}
      <g transform="translate(620,150)">
        <rect width="60" height="120" rx="8" className="ls-tank" />
        <rect x="4" y={4 + 112 * (1 - g.tank / 100)} width="52" height={112 * (g.tank / 100)} rx="6" className="ls-water" />
        <text x="30" y="-8" textAnchor="middle" className="ls-small">Tank {Math.round(g.tank)}%</text>
      </g>
      <path d="M620,250 H560 V110 H360" className="ls-pipe" />
      <g transform="translate(360,110)" className={`ls-sprinkler${spray ? ' on' : ''}`}>
        <rect x="-8" y="-4" width="16" height="10" rx="3" />
        {spray && [-50, -25, 0, 25, 50].map((d) => <line key={d} x1="0" y1="8" x2={d * 2.4} y2="130" className="ls-spray" />)}
      </g>
      <g transform="translate(100,140)">
        <rect width="14" height="90" rx="7" className="ls-thermo" />
        <rect x="3" y={90 - Math.max(6, (g.temp + 10) * 1.6)} width="8" height={Math.max(6, (g.temp + 10) * 1.6)} rx="4" fill={c.hot ? '#ef4444' : '#3b82f6'} />
        <text x="7" y="-8" textAnchor="middle" className="ls-small">{Math.round(g.temp)}°C</text>
      </g>
      {!hideOutputs && <OutputBadge label="Sprinkler" state={outputs.sprinkler} words={['SPRAYING', 'OFF']} />}
      {!hideOutputs && outputs.vent !== undefined && <OutputBadge label="Vent" state={outputs.vent} words={['OPEN', 'CLOSED']} x={600} />}
    </svg>
  );
}

function Classroom({ world, outputs, hideOutputs, reduced }: SceneProps) {
  const c = world.conditions;
  const show = (k: string) => !hideOutputs && !!outputs[k];
  return (
    <svg viewBox="0 0 800 330" className="ls-svg" role="img" aria-label={`Classroom. ${c.occupied ? 'Occupied.' : 'Empty.'} ${c.dark ? 'Dark.' : 'Daylight.'} Lights ${outputs.lights ? 'on' : 'off'}.`}>
      <rect width="800" height="330" fill={show('lights') ? '#fff7dc' : c.dark ? '#3a4256' : '#eef2f7'} className="ls-fade" />
      <rect x="40" y="40" width="200" height="130" fill={c.dark ? '#14203a' : c.rain ? '#8e9cb0' : '#9fd6fb'} />
      {c.rain && [70, 110, 150, 190, 220].map((d) => <line key={d} x1={d} y1="50" x2={d - 8} y2="80" className="ls-rain" />)}
      <rect x="40" y="40" width="200" height="130" className={`ls-classwindow${show('window') ? ' open' : ''}`} />
      <rect x="300" y="40" width="240" height="140" className="ls-screen" />
      {show('projector') && <polygon points="420,10 300,40 540,40" className="ls-projbeam" />}
      {show('projector') && <text x="420" y="116" textAnchor="middle" className="ls-slide">2.4 Boolean logic</text>}
      <rect x="400" y="4" width="40" height="14" rx="4" fill="#334155" />
      {[180, 420, 660].map((x) => (
        <g key={x}>
          <line x1={x} y1="0" x2={x} y2="22" stroke="#64748b" strokeWidth="3" />
          <ellipse cx={x} cy="28" rx="34" ry="8" className={`ls-ceiling${show('lights') ? ' on' : ''}`} />
        </g>
      ))}
      <g transform="translate(660,110)" className={`ls-fan${show('fan') && !reduced ? ' spin' : ''}`}>
        <circle r="8" fill="#475569" />
        {[0, 120, 240].map((a) => <ellipse key={a} cx="0" cy="-26" rx="8" ry="24" fill="#94a3b8" transform={`rotate(${a})`} />)}
      </g>
      {[120, 240, 360, 480, 600].map((x) => (
        <g key={x}>
          <rect x={x - 40} y="250" width="80" height="12" rx="3" fill="#a16207" />
          <rect x={x - 34} y="262" width="6" height="30" fill="#78350f" />
          <rect x={x + 28} y="262" width="6" height="30" fill="#78350f" />
          {c.occupied && <Person x={x} y={262} walking={false} colour={['#2563eb', '#db2777', '#16a34a', '#ea580c', '#7c3aed'][x % 5]} scale={0.7} />}
        </g>
      ))}
      <g transform="translate(560,190)">
        <rect width="12" height="50" rx="6" className="ls-thermo" />
        <rect x="2" y={c.hot ? 6 : 30} width="8" height={c.hot ? 42 : 18} rx="4" fill={c.hot ? '#ef4444' : '#3b82f6'} />
      </g>
      {!hideOutputs &&
        ENVIRONMENTS.classroom.outputs
          .filter((o) => outputs[o.id] !== undefined)
          .map((o, i) => <OutputBadge key={o.id} label={o.label} state={outputs[o.id]} words={[o.on.toUpperCase(), o.off.toUpperCase()]} x={16 + i * 190} y={210} />)}
    </svg>
  );
}

function ThemePark({ world, outputs, hideOutputs, reduced }: SceneProps) {
  const c = world.conditions;
  const run = !!outputs.ride && !hideOutputs;
  return (
    <svg viewBox="0 0 800 330" className="ls-svg" role="img" aria-label={`Rollercoaster. Ride ${hideOutputs ? 'hidden' : run ? 'running' : 'stopped'}. ${c.estop ? 'Emergency stop pressed.' : ''}`}>
      <rect width="800" height="330" fill="#fde7c7" />
      <path d="M0,250 C120,250 160,90 260,90 C360,90 380,220 480,220 C580,220 600,60 700,60 C760,60 780,250 800,250" className="ls-track" />
      {[60, 160, 260, 360, 460, 560, 660, 760].map((x) => <line key={x} x1={x} y1="330" x2={x} y2="180" className="ls-strut" />)}
      <g className={`ls-coaster${run && !reduced ? ' run' : ''}`}>
        <g transform="translate(70,226)">
          <rect width="96" height="30" rx="10" fill="#e11d48" />
          {[16, 48, 80].map((x) => (
            <g key={x}>
              <circle cx={x} cy="-6" r="8" fill="#f2c9a0" />
              <path d={`M${x - 10},${c.restraint ? 4 : -14} h20`} stroke="#0f172a" strokeWidth="4" strokeLinecap="round" />
            </g>
          ))}
          <circle cx="18" cy="32" r="7" fill="#334155" />
          <circle cx="78" cy="32" r="7" fill="#334155" />
        </g>
      </g>
      <g transform="translate(220,232)">
        <rect x="0" y={c.barrier ? 0 : -40} width="10" height="58" fill="#facc15" stroke="#854d0e" />
        <text x="5" y="76" textAnchor="middle" className="ls-small">Barrier</text>
      </g>
      <g transform="translate(560,250)">
        <rect width="100" height="60" rx="8" fill="#334155" />
        <circle cx="30" cy="30" r="14" className={`ls-start${c.operator ? ' on' : ''}`} />
        <circle cx="72" cy="30" r="16" className={`ls-estop${c.estop ? ' on' : ''}`} />
        <text x="30" y="76" textAnchor="middle" className="ls-small">Start</text>
        <text x="72" y="76" textAnchor="middle" className="ls-small">E-stop</text>
      </g>
      {!hideOutputs && <OutputBadge label="Ride" state={outputs.ride} words={['RUNNING', 'STOPPED']} />}
    </svg>
  );
}

function Car({ world, outputs, hideOutputs }: SceneProps) {
  const c = world.conditions;
  const show = (k: string) => !hideOutputs && !!outputs[k];
  return (
    <svg viewBox="0 0 800 330" className="ls-svg" role="img" aria-label={`Car. Engine ${c.engine ? 'running' : 'off'}. Seat belt ${c.belt ? 'fastened' : 'not fastened'}. Warning light ${outputs.warning ? 'on' : 'off'}.`}>
      <rect width="800" height="330" fill={c.dark ? '#1e293b' : c.rain ? '#94a3b8' : '#cfe8fb'} />
      {c.rain && [60, 140, 220, 300, 520, 600, 680].map((d) => <line key={d} x1={d} y1="20" x2={d - 10} y2="60" className="ls-rain" />)}
      <rect y="250" width="800" height="80" className="ls-road" />
      {show('headlights') && <polygon points="560,190 800,150 800,250 560,215" className="ls-headbeam" />}
      <g transform="translate(150,110)">
        <path d="M20,140 V90 Q30,60 90,50 L160,10 Q190,0 260,0 L330,10 Q380,30 420,80 V140 Z" className="ls-carbody" />
        <path d="M170,20 L245,14 V70 H120 Z" className="ls-carwin" />
        <path d="M255,14 L320,18 Q350,36 380,72 H255 Z" className="ls-carwin" />
        <rect x={c.door ? 120 : 120} y="20" width="130" height="118" className={`ls-cardoor${c.door ? ' open' : ''}`} />
        <circle cx="300" cy="44" r="16" fill="#f2c9a0" />
        <rect x="285" y="58" width="30" height="40" rx="8" fill="#1d4ed8" />
        {c.belt && <line x1="288" y1="58" x2="314" y2="96" stroke="#111827" strokeWidth="5" />}
        <circle cx="90" cy="140" r="28" className="ls-tyre" />
        <circle cx="340" cy="140" r="28" className="ls-tyre" />
        <rect x="408" y="84" width="16" height="14" rx="3" className={`ls-headlamp${show('headlights') ? ' on' : ''}`} />
        {c.engine && <g className="ls-exhaust"><circle cx="0" cy="128" r="8" /><circle cx="-18" cy="120" r="10" /></g>}
      </g>
      <g transform="translate(560,24)" className="ls-dash">
        <rect width="220" height="70" rx="14" />
        <g transform="translate(40,36)" className={`ls-warnlight${show('warning') ? ' on' : ''}`}>
          <circle r="18" />
          <text y="6" textAnchor="middle">!</text>
        </g>
        <text x="132" y="30" textAnchor="middle" className="ls-dashtext">{c.engine ? 'ENGINE ON' : 'ENGINE OFF'}</text>
        <text x="132" y="52" textAnchor="middle" className="ls-dashtext">{show('chime') ? 'DOOR OPEN' : ''}</text>
      </g>
      {!hideOutputs &&
        ENVIRONMENTS.car.outputs
          .filter((o) => outputs[o.id] !== undefined)
          .map((o, i) => <OutputBadge key={o.id} label={o.label} state={outputs[o.id]} words={[o.on.toUpperCase(), o.off.toUpperCase()]} y={24 + i * 30} />)}
    </svg>
  );
}

function Vending({ world, outputs, hideOutputs, reduced }: SceneProps) {
  const c = world.conditions;
  const drop = !hideOutputs && !!outputs.dispenser;
  return (
    <svg viewBox="0 0 800 330" className="ls-svg" role="img" aria-label={`Vending machine. ${c.selected ? 'Product selected.' : ''} ${c.paid ? 'Paid.' : ''} ${c.stock ? 'In stock.' : 'Sold out.'} Dispenser ${drop ? 'dispensing' : 'idle'}.`}>
      <rect width="800" height="330" fill="#ede9fe" />
      <rect x="250" y="20" width="300" height="290" rx="16" className="ls-machine" />
      <rect x="270" y="40" width="180" height="200" rx="8" className="ls-machineglass" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((k) => {
          const target = r === 1 && k === 1;
          const present = !target || c.stock;
          return present ? (
            <rect key={`${r}${k}`} x={284 + k * 56} y={56 + r * 62} width="40" height="44" rx="6" className={`ls-snack s${(r + k) % 3}${target && c.selected ? ' selected' : ''}${target && drop && !reduced ? ' falling' : ''}`} />
          ) : null;
        }),
      )}
      <rect x="470" y="50" width="64" height="40" rx="6" className={`ls-lcd${!hideOutputs && outputs.error ? ' error' : ''}`} />
      <text x="502" y="75" textAnchor="middle" className="ls-lcdtext">{!hideOutputs && outputs.error ? 'ERROR' : c.paid ? 'PAID' : '£1.20'}</text>
      <rect x="478" y="104" width="48" height="30" rx="6" className={`ls-reader${c.paid ? ' on' : ''}`} />
      <circle cx="502" cy="160" r="14" className={`ls-start${c.selected ? ' on' : ''}`} />
      <rect x="290" y="256" width="160" height="34" rx="6" className="ls-tray" />
      {drop && <rect x="350" y="258" width="40" height="28" rx="6" className="ls-snack s1 dropped" />}
      {!hideOutputs && <OutputBadge label="Dispenser" state={outputs.dispenser} words={['DISPENSING', 'IDLE']} />}
      {!hideOutputs && outputs.error !== undefined && <OutputBadge label="Error" state={outputs.error} words={['SHOWING', 'BLANK']} x={600} />}
    </svg>
  );
}

function Bench({ world, outputs, hideOutputs }: SceneProps) {
  const c = world.conditions;
  const lamp = !hideOutputs && !!outputs.lamp;
  const led = !hideOutputs && !!outputs.led;
  return (
    <svg viewBox="0 0 800 330" className="ls-svg" role="img" aria-label={`Electronics bench. Bulb ${lamp ? 'on' : 'off'}. LED ${led ? 'on' : 'off'}.`}>
      <rect width="800" height="330" fill={c.bright ? '#fef9e7' : '#cbd5e1'} />
      <rect x="40" y="200" width="720" height="90" rx="10" className="ls-board" />
      {['A', 'B', 'C'].map((k, i) => (
        <g key={k} transform={`translate(${90 + i * 110},230)`} className={`ls-toggle${c[k] ? ' on' : ''}`}>
          <rect width="60" height="30" rx="15" />
          <circle cx={c[k] ? 45 : 15} cy="15" r="11" />
          <text x="30" y="52" textAnchor="middle" className="ls-small">Switch {k}</text>
        </g>
      ))}
      <g transform="translate(450,232)">
        <rect width="80" height="26" rx="6" className={`ls-pad${c.weight ? ' on' : ''}`} />
        <text x="40" y="50" textAnchor="middle" className="ls-small">Pressure pad</text>
      </g>
      <g transform="translate(600,60)">
        <circle cx="40" cy="60" r={lamp ? 70 : 0} className="ls-bulbglow" />
        <path d="M20,90 Q-6,60 12,30 Q40,-6 68,30 Q86,60 60,90 Z" className={`ls-bulb${lamp ? ' on' : ''}`} />
        <rect x="24" y="92" width="32" height="22" rx="4" fill="#94a3b8" />
        <text x="40" y="132" textAnchor="middle" className="ls-small">Bulb</text>
      </g>
      <g transform="translate(470,90)">
        <circle cx="20" cy="20" r="14" className={`ls-led${led ? ' on' : ''}`} />
        <text x="20" y="54" textAnchor="middle" className="ls-small">LED</text>
      </g>
      <g transform="translate(120,70)">
        <circle cx="20" cy="20" r="10" className={`ls-ldr${c.bright ? '' : ' hit'}`} />
        <text x="20" y="50" textAnchor="middle" className="ls-small">Light sensor</text>
      </g>
      {!hideOutputs && <OutputBadge label="Bulb" state={outputs.lamp} words={['ON', 'OFF']} />}
      {!hideOutputs && outputs.led !== undefined && <OutputBadge label="LED" state={outputs.led} words={['LIT', 'UNLIT']} x={240} />}
    </svg>
  );
}

const SCENES: Record<EnvId, (p: SceneProps) => JSX.Element> = {
  bench: Bench,
  streetlight: Streetlight,
  alarm: Alarm,
  supermarket: Supermarket,
  greenhouse: Greenhouse,
  classroom: Classroom,
  themepark: ThemePark,
  car: Car,
  vending: Vending,
};

export function Scene(p: SceneProps) {
  const S = SCENES[p.world.env];
  return <S {...p} />;
}
