// Animated LogicCraft environments. A scene only draws what it is given: the
// world state and the state of each output, which comes from the pupil's
// circuit. Nothing here decides the logic or knows the correct answer.
import type { JSX } from 'react';
import { DOORWAY, POLE, ZONE, type EnvId, type ShopState, type StreetState, type Walker, type GreenState } from '../environments';
import {
  ALARM, CROSS, FEEDER, FIRE, HOME, RAIL, type DinerState, type FireState, BED, type BedState,
  type AlarmState, type CabinState, type CoasterState, type CrossState, type FlagState, type GardenState, type HomeState, type Outputs, type PetState,
  type RailState, type RoomState, type StadiumState,
} from './models';
import { Car, CarTop, Cat, Cloud, Cyclist, Dog, Person, Rain, Sensor, WallSwitch, mix } from './sprites';

export type SceneProps<S = unknown> = {
  state: S;
  outputs: Outputs;
  /** Boolean meaning of each sensor reading. */
  cond: Record<string, boolean>;
  /** Sensors and outputs the current challenge uses (everything when free building). */
  uses: (id: string) => boolean;
  hideOutputs?: boolean;
  reduced: boolean;
};

const W = 800;
const H = 480;

function Svg({ label, children, bg }: { label: string; children: React.ReactNode; bg: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ws-svg" role="img" aria-label={label} preserveAspectRatio="xMidYMax meet" style={{ background: bg }}>
      {children}
    </svg>
  );
}

const Hidden = ({ x, y }: { x: number; y: number }) => (
  <text x={x} y={y} textAnchor="middle" className="ws-hidden">
    ?
  </text>
);

/** Sky with sun, moon, stars and drifting clouds; `night` from 0 (day) to 1. */
function Sky({ night, t, rain = false, ground = 400 }: { night: number; t: number; rain?: boolean; ground?: number }) {
  const sky = rain ? mix('#9aa9bb', '#1b2233', night) : mix('#8ecdf7', '#0f1a33', night);
  return (
    <g>
      <rect x="-400" y="-400" width={W + 800} height={ground + 400} fill={sky} />
      <g opacity={night}>
        {[[60, 30], [210, 60], [330, 22], [470, 40], [610, 90], [740, 28], [150, 105], [400, 80], [560, 18]].map(([a, c]) => (
          <circle key={a} cx={a} cy={c} r="1.8" fill="#fff" className="ws-star" />
        ))}
      </g>
      {/* The sun sets and the moon rises with the light level. */}
      <circle cx="690" cy={70 + night * 260} r="28" fill="#ffd34d" opacity={rain ? 0.3 : 1 - night * 0.6} />
      <g transform={`translate(120,${300 - night * 230})`} opacity={night}>
        <circle r="24" fill="#f8f1d4" />
        <circle cx="11" cy="-7" r="21" fill={sky} />
      </g>
      {[0, 1, 2, 3].map((i) => (
        <Cloud key={i} x={((t * (10 + i * 3) + i * 260) % 1000) - 100} y={44 + (i % 3) * 30} s={0.8 + (i % 2) * 0.4} opacity={rain ? 0.95 : 0.9 - night * 0.55} />
      ))}
      {rain && <Rain t={t} y1={ground} />}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Home: wall switches, a ceiling light, a night-light, a doormat and a window.

function Home({ state: s, outputs, cond, uses, hideOutputs }: SceneProps<HomeState>) {
  const lamp = !hideOutputs && !!outputs.lamp;
  const led = !hideOutputs && !!outputs.led;
  // Without a light sensor in the challenge it is evening, so the ceiling light matters.
  const outside = uses('bright') ? 1 - s.light / 100 : 0.75;
  const room = lamp ? 0 : 0.2 + outside * 0.5;
  const keys = ['A', 'B', 'C'].filter(uses);
  const p = s.person;
  const reaching = p.pressT > 0 || (p.then?.startsWith('switch:') && Math.abs(p.x - p.goal) < 4);
  return (
    <Svg label={`Living room. Ceiling light ${hideOutputs ? 'hidden' : lamp ? 'on' : 'off'}. ${keys.map((k) => `Switch ${k} ${s.sw[k] ? 'on' : 'off'}.`).join(' ')}`} bg="#e9dfd3">
      <rect x="-400" y="-400" width={W + 800} height={H + 400} fill="#efe4d6" />
      <rect x="-400" y="-400" width={W + 800} height="440" fill="#f6efe6" />
      {/* wallpaper stripes */}
      {Array.from({ length: 20 }, (_, i) => <rect key={i} x={i * 40 + 10} y="40" width="12" height="350" fill="#e6d8c6" />)}
      {/* window with the light sensor */}
      <g transform="translate(470,90)">
        <rect width="170" height="150" rx="6" fill={mix('#9fd6fb', '#14203a', outside)} />
        {outside > 0.5 && <circle cx="130" cy="38" r="14" fill="#f8f1d4" />}
        {outside <= 0.5 && <circle cx="130" cy="38" r="16" fill="#ffd34d" />}
        <path d="M85,0 V150 M0,75 H170" stroke="#fff" strokeWidth="8" />
        <rect width="170" height="150" rx="6" fill="none" stroke="#fff" strokeWidth="10" />
        <path d="M-14,-12 H184" stroke="#7c2d12" strokeWidth="6" strokeLinecap="round" />
        <path d="M-10,-10 q10,80 -2,170 h26 q-8,-90 0,-170 Z M180,-10 q-10,80 2,170 h-26 q8,-90 0,-170 Z" fill="#7c3aed" opacity="0.85" />
        {uses('bright') && <Sensor x={85} y={-26} hit={!cond.bright} kind="ldr" label="Light sensor" />}
      </g>
      {/* ceiling light */}
      <defs>
        <radialGradient id="ws-roomglow" gradientUnits="userSpaceOnUse" cx="330" cy="150" r="520">
          <stop offset="0" stopColor="#fff7c2" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#fde68a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g transform="translate(330,40)">
        <line x1="0" y1="0" x2="0" y2="60" stroke="#57534e" strokeWidth="3" />
        <path d="M-44,96 L-18,58 H18 L44,96 Z" fill="#f5f5f4" stroke="#a8a29e" strokeWidth="2" />
        <ellipse cx="0" cy="100" rx="18" ry="13" className={`ws-bulb${lamp ? ' on' : ''}`} />
        {hideOutputs && <Hidden x={0} y={150} />}
      </g>
      {/* sofa with a sleepy cat who wakes when the light comes on */}
      <g transform="translate(250,390)">
        <rect x="-110" y="-80" width="220" height="60" rx="18" fill="#0f766e" />
        <rect x="-126" y="-50" width="252" height="40" rx="14" fill="#115e59" />
        <rect x="-110" y="-12" width="12" height="12" fill="#3f3f46" />
        <rect x="98" y="-12" width="12" height="12" fill="#3f3f46" />
        <g transform="translate(40,-50) scale(0.8)">
          <ellipse cx="0" cy="-10" rx="30" ry="13" fill="#f97316" />
          <circle cx="24" cy="-18" r="11" fill="#f97316" />
          <path d="M17,-26 L20,-38 L26,-28 Z M27,-28 L33,-38 L34,-24 Z" fill="#f97316" />
          {lamp ? <circle cx="28" cy="-20" r="2" fill="#1e293b" /> : <path d="M24,-20 h7" stroke="#1e293b" strokeWidth="2" />}
          {!lamp && <text x="40" y="-40" className="ws-zzz">z z</text>}
        </g>
      </g>
      {/* night-light LED near the floor */}
      {uses('led') && (
        <g transform="translate(410,330)">
          <rect x="-14" y="-14" width="28" height="28" rx="6" fill="#f5f5f4" stroke="#a8a29e" />
          <circle r="7" className={`ws-led${led ? ' on' : ''}`} />
          <text y="34" textAnchor="middle" className="sp-label">Night-light</text>
        </g>
      )}
      {/* front door and doormat */}
      <rect x="690" y="150" width="96" height="240" rx="4" fill="#92400e" />
      <circle cx="704" cy="275" r="5" fill="#fbbf24" />
      {uses('weight') && (
        <g>
          <rect x={HOME.mat.from} y="388" width={HOME.mat.to - HOME.mat.from} height="10" rx="4" className={`ws-mat${cond.weight ? ' on' : ''}`} />
          <text x={(HOME.mat.from + HOME.mat.to) / 2} y="420" textAnchor="middle" className="sp-label">Doormat pad</text>
        </g>
      )}
      {/* floor */}
      <rect x="-400" y="390" width={W + 800} height={H - 390 + 400} fill="#b45309" />
      {Array.from({ length: 10 }, (_, i) => <line key={i} x1={i * 90} y1="390" x2={i * 90 - 40} y2={H} stroke="#92400e" strokeWidth="2" />)}
      {/* wall switches */}
      {keys.map((k) => (
        <WallSwitch key={k} x={HOME.switches[k]} y={236} scale={1.4} on={!!s.sw[k]} label={keys.length > 1 || k !== 'A' ? `Switch ${k}` : 'Wall switch'} pressed={p.pressT > 0 && Math.abs(p.x - HOME.reach - HOME.switches[k]) < 6} />
      ))}
      <Person x={p.x} y={392} scale={1.45} walking={p.x !== p.goal} flip={p.goal < p.x || (p.x === p.goal && reaching)} colour="#db2777" arm={reaching ? 1 : 0} />
      {/* darkness overlay: the room gets dark when the light is off at night */}
      <rect x="-400" y="-400" width={W + 800} height={H + 400} fill="#0b1020" opacity={room} className="ws-fade" pointerEvents="none" />
      <rect x="-400" y="-400" width={W + 800} height={H + 400} fill="url(#ws-roomglow)" opacity={lamp ? 1 : 0} className="ws-fade" pointerEvents="none" />
      {led && <circle cx="410" cy="330" r="40" className="ws-ledglow" />}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Street: houses, a streetlight with a motion sensor and a darkness sensor.

const GROUND = POLE.ground;

function Street({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<StreetState>) {
  const night = 1 - s.light / 100;
  const lit = !!outputs.streetlight && !hideOutputs;
  const motion = !!cond.motion;
  const lampX = POLE.x - 62;
  const walker = (w: Walker) =>
    w.kind === 'cat' ? (
      <Cat key={w.id} x={w.x} y={GROUND} walking={!reduced} />
    ) : w.kind === 'pedestrian' ? (
      <Person key={w.id} x={w.x} y={GROUND} walking={!reduced} colour="#2563eb" />
    ) : w.kind === 'bicycle' ? (
      <Cyclist key={w.id} x={w.x} y={GROUND} travelled={w.x} />
    ) : null;
  return (
    <Svg
      label={`Street at ${night > 0.5 ? 'night' : 'day'}. ${motion ? 'Movement detected.' : 'No movement detected.'} Streetlight ${hideOutputs ? 'hidden' : lit ? 'on' : 'off'}.`}
      bg={mix('#8ecdf7', '#0f1a33', night)}
    >
      <Sky night={night} t={s.t} />
      {/* houses */}
      {[[20, 210, 150, 182], [190, 236, 120, 156], [640, 220, 150, 172]].map(([bx, by, bw, bh], i) => (
        <g key={i}>
          <polygon points={`${bx - 10},${by} ${bx + bw / 2},${by - 50} ${bx + bw + 10},${by}`} className="ws-roof" />
          <rect x={bx + bw * 0.7} y={by - 40} width="16" height="30" className="ws-chimney" />
          <rect x={bx} y={by} width={bw} height={bh} className="ws-house" style={{ filter: `brightness(${1 - night * 0.5})` }} />
          {[0, 1].map((r) =>
            [0, 1, 2].map((c) => (
              <rect
                key={`${r}${c}`}
                x={bx + 14 + c * ((bw - 28) / 3)}
                y={by + 20 + r * 52}
                width={(bw - 28) / 3 - 10}
                height="30"
                rx="2"
                className={`ws-win${night > 0.55 && (i + r * 2 + c) % 3 !== 0 ? ' lit' : ''}`}
              />
            )),
          )}
          <rect x={bx + bw / 2 - 14} y={by + bh - 48} width="28" height="48" className="ws-door" />
        </g>
      ))}
      {/* a tree */}
      <rect x="352" y="300" width="12" height="92" fill="#7c2d12" />
      <circle cx="358" cy="286" r="40" fill={mix('#16a34a', '#14532d', night)} />
      {/* pavement and road */}
      <rect x="-400" y={GROUND} width={W + 800} height="22" className="ws-pavement" />
      <rect x="-400" y={GROUND + 22} width={W + 800} height={H - GROUND - 22 + 400} className="ws-road" />
      {[30, 190, 350, 510, 670].map((d) => <rect key={d} x={d} y={GROUND + 52} width="70" height="5" className="ws-lane" />)}
      {/* pool of light and glow (the circuit's output) */}
      <g opacity={lit ? 1 : 0} className="ws-fade">
        <polygon points={`${lampX - 22},${POLE.top + 30} ${lampX + 22},${POLE.top + 30} ${lampX + 170},${GROUND + 6} ${lampX - 170},${GROUND + 6}`} className="ws-streetcone" />
        <ellipse cx={lampX} cy={GROUND + 8} rx="170" ry="14" className="ws-pool" />
      </g>
      {/* motion sensor's field of view: on the pole, looking down and LEFT at approaching walkers */}
      {uses('motion') && (
        <path d={`M${POLE.x - 8},${POLE.sensorY + 4} L${ZONE.from},${GROUND} L${ZONE.to},${GROUND} Z`} className={`ws-zone${motion ? ' hit' : ''}`} />
      )}
      {/* the streetlight */}
      <path d={`M${POLE.x},${GROUND} V${POLE.top + 20} Q${POLE.x},${POLE.top} ${POLE.x - 20},${POLE.top} H${lampX + 20}`} className="ws-post" />
      <path d={`M${lampX - 28},${POLE.top + 6} Q${lampX},${POLE.top - 14} ${lampX + 28},${POLE.top + 6} Z`} fill="#475569" />
      <rect x={lampX - 24} y={POLE.top + 6} width="48" height="20" rx="9" className={`ws-lamp${lit ? ' on' : ''}`} />
      {hideOutputs && <Hidden x={lampX} y={POLE.top - 14} />}
      {uses('motion') && <Sensor x={POLE.x - 12} y={POLE.sensorY} hit={motion} kind="pir" label="Motion" />}
      {(uses('dark') || uses('bright')) && <Sensor x={POLE.x + 2} y={POLE.top - 10} hit={!!cond.dark || (!cond.bright && uses('bright'))} kind="ldr" />}
      {s.walkers.filter((w) => w.kind !== 'car').map(walker)}
      {s.forced && !s.walkers.some((w) => w.kind !== 'car') && <Cat x={(ZONE.from + ZONE.to) / 2} y={GROUND} walking={false} />}
      {/* cars use the road, outside the sensor's view */}
      {s.walkers.filter((w) => w.kind === 'car').map((w) => <Car key={w.id} x={w.x} y={GROUND + 44} colour="#dc2626" lights={night > 0.5} />)}
      {uses('sound') && s.noise > 0 && (
        <g className="ws-sound" transform={`translate(${POLE.x + 20},${POLE.sensorY + 40})`}>
          <path d="M0,0 q8,8 0,16 M8,-6 q14,14 0,28 M16,-12 q20,20 0,40" />
        </g>
      )}
      {uses('override') && s.override && (
        <g transform={`translate(${POLE.x + 14},${GROUND - 70})`} className="ws-chip">
          <rect width="84" height="24" rx="6" />
          <text x="42" y="16" textAnchor="middle">OVERRIDE</text>
        </g>
      )}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Supermarket doors.

function Supermarket({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<ShopState & { flags: Record<string, boolean> }>) {
  const gap = s.door * 78;
  const mid = (DOORWAY.from + DOORWAY.to) / 2;
  const y = 400;
  return (
    <Svg label={`Supermarket entrance. Doors ${Math.round(s.door * 100)} percent open. ${s.customers.length} shoppers.`} bg="#cfe8fb">
      <Sky night={0} t={s.t} ground={y} />
      <rect y={y} width={W} height={H - y} className="ws-pavement" />
      <rect x="150" y="110" width="500" height={y - 110} className="ws-shopfront" />
      <rect x="180" y="128" width="440" height="46" rx="8" className="ws-sign" />
      <text x="400" y="160" textAnchor="middle" className="ws-signtext">FRESH MART</text>
      {uses('shop') && <text x="400" y="200" textAnchor="middle" className={`ws-open${cond.shop ? ' on' : ''}`}>{cond.shop ? 'OPEN' : 'CLOSED'}</text>}
      {/* shelves inside */}
      {[190, 560].map((x) => (
        <g key={x}>
          <rect x={x} y="230" width="70" height="160" fill="#e2e8f0" />
          {[0, 1, 2, 3].map((r) => <rect key={r} x={x + 6} y={242 + r * 38} width="58" height="22" fill={['#f87171', '#fbbf24', '#34d399', '#60a5fa'][r]} rx="3" />)}
        </g>
      ))}
      <rect x={DOORWAY.from - 44} y="212" width={DOORWAY.to - DOORWAY.from + 88} height={y - 212} className="ws-doorframe" />
      <rect x={DOORWAY.from - 40} y="216" width={DOORWAY.to - DOORWAY.from + 80} height={y - 216} fill="#334155" opacity="0.25" />
      <rect x={DOORWAY.from - 40 - gap} y="216" width="80" height={y - 216} className="ws-glass" />
      <rect x={DOORWAY.to - 40 + gap} y="216" width="80" height={y - 216} className="ws-glass" />
      {hideOutputs && <Hidden x={mid} y={300} />}
      {uses('motion') && (
        <>
          <path d={`M${mid},208 L${mid - 170},${y} L${mid + 170},${y} Z`} className={`ws-zone${cond.motion ? ' hit' : ''}`} />
          <Sensor x={mid} y={202} hit={!!cond.motion} kind="pir" />
        </>
      )}
      {uses('outside') && (
        <>
          <path d={`M${DOORWAY.from - 52},206 L150,${y} L${DOORWAY.from - 24},${y} Z`} className={`ws-zone${cond.outside ? ' hit' : ''}`} />
          <Sensor x={DOORWAY.from - 52} y={202} hit={!!cond.outside} kind="pir" />
        </>
      )}
      {uses('inside') && (
        <>
          <path d={`M${DOORWAY.to + 52},206 L650,${y} L${DOORWAY.to + 24},${y} Z`} className={`ws-zone${cond.inside ? ' hit' : ''}`} />
          <Sensor x={DOORWAY.to + 52} y={202} hit={!!cond.inside} kind="pir" />
        </>
      )}
      {uses('lock') && cond.lock && (
        <g transform={`translate(${mid - 56},268)`} className="ws-chip warn">
          <rect width="112" height="26" rx="6" />
          <text x="56" y="18" textAnchor="middle">LOCKED</text>
        </g>
      )}
      {s.customers.map((c) => (
        <Person key={c.id} x={c.x} y={y} walking={!reduced && c.waiting === 0} colour={c.from === 'outside' ? '#db2777' : '#0891b2'} flip={c.from === 'inside'} bags />
      ))}
      {s.held && (
        <text x={mid} y="236" textAnchor="middle" className="ws-tag">
          Safety edge holding the doors
        </text>
      )}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Burglar alarm.

function Alarm({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<AlarmState>) {
  const siren = !!outputs.siren && !hideOutputs;
  const chime = !!outputs.chime && !hideOutputs;
  const y = 400;
  return (
    <Svg label={`House. Alarm ${s.armed ? 'armed' : 'disarmed'}. ${s.door ? 'Door open.' : ''} ${s.window ? 'Window open.' : ''} Siren ${hideOutputs ? 'hidden' : siren ? 'sounding' : 'silent'}.`} bg="#1e293b">
      <Sky night={0.75} t={s.t} ground={y} />
      <rect y={y} width={W} height={H - y} fill="#3f6212" />
      <rect y={y} width={W} height="16" fill="#a8a29e" />
      <polygon points="220,170 430,70 640,170" className="ws-roof" />
      <rect x="240" y="170" width="380" height={y - 170} className="ws-house" style={{ filter: 'brightness(0.75)' }} />
      {/* window */}
      <g transform={`translate(${ALARM.window - 50},210)`}>
        <rect width="100" height="80" className="ws-room" />
        <rect width="100" height="80" className={`ws-window${s.window ? ' open' : ''}`} />
        {uses('window') && <Sensor x={50} y={-12} hit={!!cond.window} kind="beam" label="Window sensor" />}
      </g>
      {/* front door */}
      <g transform={`translate(${ALARM.door - 36},${y - 130})`}>
        <rect width="72" height="130" className="ws-room" />
        <rect width="72" height="130" className={`ws-frontdoor${s.door ? ' open' : ''}`} />
        {uses('door') && <Sensor x={36} y={-12} hit={!!cond.door} kind="beam" label="Door sensor" />}
      </g>
      {/* hallway: motion and smoke */}
      {(uses('motion') || uses('smoke')) && (
        <g transform="translate(270,210)">
          <rect width="80" height="80" className="ws-room" />
          {uses('motion') && <Sensor x={64} y={12} hit={!!cond.motion} kind="pir" />}
          {cond.motion && <Person x={36} y={80} walking={false} scale={0.6} colour="#7c3aed" />}
          {cond.smoke && <g className="ws-smoke"><circle cx="30" cy="30" r="12" /><circle cx="48" cy="22" r="15" /></g>}
        </g>
      )}
      {/* control panel and doorbell */}
      {uses('armed') && (
        <g transform={`translate(${ALARM.door + 52},${y - 90})`}>
          <rect width="26" height="34" rx="4" className={`ws-keypad${s.armed ? ' on' : ''}`} />
          <text x="13" y="48" textAnchor="middle" className="sp-label light">{s.armed ? 'ARMED' : 'OFF'}</text>
        </g>
      )}
      {uses('button') && <circle cx={ALARM.door - 52} cy={y - 70} r="6" className={`ws-led${cond.button ? ' on' : ''}`} />}
      {/* siren box with flashing lights */}
      <g transform="translate(560,188)" className={`ws-siren${siren && !reduced ? ' on' : siren ? ' steady' : ''}`}>
        <rect width="46" height="34" rx="7" />
        <text x="23" y="22" textAnchor="middle">ALARM</text>
      </g>
      {siren && (
        <g className={reduced ? '' : 'ws-sirenwaves'}>
          <path d="M616,190 l30,-14 M616,204 h34 M616,218 l30,14" />
        </g>
      )}
      {hideOutputs && <Hidden x={583} y={180} />}
      {chime && <text x={ALARM.door - 60} y={y - 96} className="ws-tag">ding dong</text>}
      {/* characters */}
      {s.owner && <Person x={s.owner.x} y={y} walking={s.owner.phase === 'walking' && !reduced} colour="#0f766e" />}
      {s.burglar && (
        <Person x={s.burglar.x} y={y} walking={!reduced && (s.burglar.phase === 'walking' || s.burglar.phase === 'fleeing')} flip={s.burglar.phase === 'fleeing'} colour="#1f2937" hair="#111827" legs="#111827" arm={s.burglar.phase === 'at' ? 1 : 0}>
          <rect x="-8" y="-82" width="16" height="4" fill="#111827" />
          <path d="M-11,-64 h22 M-11,-54 h22 M-11,-44 h22" stroke="#f8fafc" strokeWidth="3" />
          {s.burglar.phase === 'fleeing' && <text x="10" y="-110" className="ws-tag" transform="scale(-1,1)">Eek!</text>}
        </Person>
      )}
      {siren && <rect width={W} height={H} className="ws-flash" pointerEvents="none" />}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Smart garden.

function Plant({ x, health, droop }: { x: number; health: number; droop: number }) {
  const leaf = mix('#a16207', '#16a34a', health / 100);
  return (
    <g transform={`translate(${x},372) scale(1.45)`}>
      <path d={`M0,0 Q${droop * 0.4},-40 ${droop},-80`} stroke={leaf} strokeWidth="5" fill="none" />
      <path d={`M0,-30 q-28,${-8 + droop * 0.6} -36,${-28 + droop}`} stroke={leaf} strokeWidth="5" fill="none" />
      <path d={`M0,-46 q28,${-8 + droop * 0.6} 34,${-30 + droop}`} stroke={leaf} strokeWidth="5" fill="none" />
      <circle cx={droop} cy={-86 + Math.abs(droop) * 0.3} r={6 + health / 25} fill={health > 55 ? '#f472b6' : '#a8a29e'} />
    </g>
  );
}

function Garden({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<GardenState>) {
  const spray = !!outputs.sprinkler && !hideOutputs;
  const droop = s.health < 50 ? (50 - s.health) * 0.7 : 0;
  const soil = mix('#d6b48a', '#4a2f1b', s.moisture / 90);
  return (
    <Svg label={`Garden. Soil moisture ${Math.round(s.moisture)} percent. ${s.raining ? 'Raining.' : 'Dry weather.'} Sprinkler ${hideOutputs ? 'hidden' : spray ? 'spraying' : 'off'}. Plants ${s.health < 45 ? 'wilting' : 'healthy'}.`} bg="#bfe3fb">
      <Sky night={s.sun || s.raining ? 0 : 0.15} t={s.t} rain={s.raining} ground={372} />
      {/* fence */}
      {Array.from({ length: 22 }, (_, i) => <rect key={i} x={i * 38} y="270" width="28" height="104" rx="4" fill="#d6a46b" />)}
      <rect y="300" width={W} height="10" fill="#b7814a" />
      <rect y="340" width={W} height="10" fill="#b7814a" />
      <rect y="372" width={W} height={H - 372} fill={soil} className="ws-fade" />
      {[120, 210, 300, 390, 480, 570].map((x) => <Plant key={x} x={x} health={s.health} droop={droop} />)}
      {/* sprinkler */}
      <g transform="translate(680,372)">
        <rect x="-5" y="-40" width="10" height="40" fill="#475569" />
        <rect x="-14" y="-48" width="28" height="12" rx="5" className={`ws-sprinklerhead${spray ? ' on' : ''}`} />
        {spray && (
          <g className={reduced ? '' : 'ws-spray'}>
            {[-80, -60, -40, -20].map((a, i) => (
              <path key={a} d={`M0,-46 Q${a * 3},${-140 - i * 10} ${a * 6.5},0`} />
            ))}
          </g>
        )}
        {hideOutputs && <Hidden x={0} y={-60} />}
      </g>
      {uses('dry') && (
        <g transform="translate(40,372)">
          <rect x="-3" y="-30" width="6" height="56" fill="#64748b" />
          <Sensor x={0} y={-36} hit={!!cond.dry} kind="soil" label="Soil" />
          <text x="0" y="48" textAnchor="middle" className="sp-label light">{Math.round(s.moisture)}%</text>
        </g>
      )}
      {uses('rain') && <Sensor x={760} y={262} hit={!!cond.rain} kind="rain" label="Rain" />}
      {s.wasted > 0.2 && spray && (s.raining || s.moisture > 70) && <ellipse cx="560" cy="392" rx="120" ry="10" fill="#38bdf8" opacity="0.5" />}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Pet feeder.

function PetFeeder({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<PetState>) {
  const on = !!outputs.feeder && !hideOutputs;
  const atBowl = Math.abs(s.dog.x - FEEDER.bowl) < 40;
  const y = 400;
  return (
    <Svg label={`Kitchen. Dog ${atBowl ? 'at the bowl' : 'away from the bowl'}. Bowl ${s.food < 0.04 ? 'empty' : 'has food'}. Feeder ${hideOutputs ? 'hidden' : on ? 'dispensing' : 'closed'}.`} bg="#fef3c7">
      <rect width={W} height={y} fill="#fef3c7" />
      {Array.from({ length: 9 }, (_, i) => <rect key={i} x={i * 90} y="250" width="86" height="40" fill="#fde68a" />)}
      <rect x="40" y="150" width="200" height="140" fill="#e2e8f0" />
      <rect x="60" y="170" width="160" height="100" fill="#bae6fd" />
      <rect y={y} width={W} height={H - y} fill="#d6d3d1" />
      {Array.from({ length: 10 }, (_, i) => <rect key={i} x={i * 80} y={y} width="78" height={H - y} fill={i % 2 ? '#e7e5e4' : '#d6d3d1'} />)}
      {/* dog bed */}
      <ellipse cx={FEEDER.bed} cy={y + 2} rx="70" ry="16" fill="#7c3aed" />
      {/* feeder on the wall above the bowl */}
      <g transform={`translate(${FEEDER.bowl + 8},170)`}>
        <rect x="-36" y="0" width="72" height="110" rx="12" className="ws-feeder" />
        <rect x="-26" y="12" width="52" height="56" rx="6" fill="#fde68a" />
        {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={-18 + (i % 6) * 7} cy={30 + Math.floor(i / 6) * 10} r="3" fill="#92400e" />)}
        <rect x="-10" y="110" width="20" height="40" fill="#475569" />
        <rect x="-16" y="146" width="32" height="10" rx="4" className={`ws-flap${on ? ' on' : ''}`} />
        {on && (
          <g className={reduced ? '' : 'ws-kibble'}>
            {[0, 1, 2, 3].map((i) => <circle key={i} cx={-6 + i * 4} cy={170 + ((s.t * 160 + i * 18) % 60)} r="3" fill="#92400e" />)}
          </g>
        )}
        {hideOutputs && <Hidden x={0} y={-10} />}
      </g>
      {/* bowl with food */}
      <g transform={`translate(${FEEDER.bowl + 8},${y})`}>
        {s.food > 0.02 && <ellipse cx="0" cy="-16" rx={28 * Math.min(1, 0.4 + s.food)} ry={8 * Math.min(1, 0.3 + s.food)} fill="#92400e" />}
        <path d="M-40,-18 H40 L32,0 H-32 Z" className="ws-bowl" />
        {uses('empty') && <Sensor x={52} y={-12} hit={!!cond.empty} kind="beam" label="Bowl" />}
      </g>
      {s.spilled > 0.05 && Array.from({ length: Math.min(12, Math.round(s.spilled * 20)) }, (_, i) => <circle key={i} cx={FEEDER.bowl - 60 + i * 13} cy={y + 6 + (i % 3) * 3} r="3" fill="#92400e" />)}
      {uses('pet') && (
        <>
          <path d={`M${FEEDER.bowl - 60},${y - 140} L${FEEDER.bowl - 120},${y} L${FEEDER.bowl - 10},${y} Z`} className={`ws-zone${cond.pet ? ' hit' : ''}`} />
          <Sensor x={FEEDER.bowl - 60} y={y - 146} hit={!!cond.pet} kind="pir" label="Pet sensor" />
        </>
      )}
      <Dog x={s.dog.x - (atBowl ? 50 : 0)} y={y} walking={!reduced && s.dog.x !== s.dog.goal} flip={s.dog.goal < s.dog.x} eating={atBowl && s.food > 0.02 && !reduced} wag={!reduced} />
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Railway level crossing (seen from above).

function Railway({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<RailState>) {
  const on = !!outputs.crossing && !hideOutputs;
  const track = RAIL.track;
  const road = RAIL.road;
  const arm = (side: -1 | 1) => (
    <g transform={`translate(${road + side * 56},${track + side * 52}) rotate(${side < 0 ? 0 : 180})`}>
      <circle r="8" fill="#334155" />
      <g transform={`rotate(${-(1 - s.barrier) * 80})`}>
        <rect x="0" y="-5" width="104" height="10" rx="4" className="ws-barrier" />
      </g>
    </g>
  );
  const light = (x: number, y: number) => (
    <g transform={`translate(${x},${y})`} className={`ws-xlights${on ? (reduced ? ' steady' : ' on') : ''}`}>
      <rect x="-22" y="-10" width="44" height="20" rx="10" fill="#111827" />
      <circle cx="-11" cy="0" r="7" className="a" />
      <circle cx="11" cy="0" r="7" className="b" />
    </g>
  );
  return (
    <Svg label={`Level crossing. ${cond.left ? 'Train approaching from the left.' : ''} ${cond.right ? 'Train approaching from the right.' : ''} Lights and barriers ${hideOutputs ? 'hidden' : on ? 'on' : 'off'}.`} bg="#86c26a">
      <rect width={W} height={H} fill="#86c26a" />
      {[[60, 60], [700, 80], [120, 420], [690, 420], [230, 120]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="26" fill="#4d7c0f" />)}
      {/* road (vertical) */}
      <rect x={road - 50} y="0" width="100" height={H} className="ws-road" />
      <line x1={road} y1="0" x2={road} y2={H} stroke="#f8fafc" strokeWidth="3" strokeDasharray="18 16" />
      <rect x={road - 50} y={RAIL.stopLine + 22} width="100" height="5" fill="#f8fafc" />
      <rect x={road - 50} y={track - 70} width="100" height="5" fill="#f8fafc" />
      {/* tracks (horizontal) */}
      <rect y={track - 26} width={W} height="52" fill="#a8a29e" />
      {Array.from({ length: 34 }, (_, i) => <rect key={i} x={i * 24} y={track - 24} width="10" height="48" fill="#78350f" />)}
      <line x1="0" y1={track - 12} x2={W} y2={track - 12} className="ws-rail" />
      <line x1="0" y1={track + 12} x2={W} y2={track + 12} className="ws-rail" />
      {/* track sensors */}
      {uses('left') && <Sensor x={road - RAIL.zone} y={track - 38} hit={!!cond.left} kind="beam" label="Left sensor" />}
      {uses('right') && <Sensor x={road + RAIL.zone} y={track - 38} hit={!!cond.right} kind="beam" label="Right sensor" />}
      {arm(-1)}
      {arm(1)}
      {light(road - 80, track - 60)}
      {light(road + 80, track + 60)}
      {hideOutputs && <Hidden x={road + 80} y={track + 100} />}
      {s.cars.map((c, i) => <CarTop key={c.id} x={road + 24} y={c.y} rot={-90} colour={['#2563eb', '#db2777', '#f59e0b', '#16a34a'][i % 4]} />)}
      {s.trains.map((tr) => {
        const head = tr.x;
        const tail = tr.x - tr.dir * RAIL.length;
        const x = Math.min(head, tail);
        return (
          <g key={tr.id}>
            {[0, 1, 2].map((k) => (
              <rect key={k} x={x + k * 100 + 3} y={track - 20} width="94" height="40" rx="8" className={k === (tr.dir > 0 ? 2 : 0) ? 'ws-engine' : 'ws-carriage'} />
            ))}
          </g>
        );
      })}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Football stadium.

function Stadium({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<StadiumState>) {
  const night = 1 - s.light / 100;
  const flood = !!outputs.floodlights && !hideOutputs;
  const pitchLight = flood ? 0 : night * 0.75;
  const players = Array.from({ length: 8 }, (_, i) => {
    const team = i % 2;
    const base = 160 + (i >> 1) * 130;
    const x = s.match ? base + Math.sin(s.phase * (0.7 + i * 0.13) + i) * 40 + (s.ball.x - 400) * 0.25 : base;
    const y = 330 + (i % 3) * 22 + (s.match ? Math.cos(s.phase * 0.9 + i) * 8 : 0);
    return <Person key={i} x={x} y={y} scale={0.55} walking={s.match && !reduced} colour={team ? '#dc2626' : '#2563eb'} legs="#f8fafc" flip={x > s.ball.x} />;
  });
  return (
    <Svg label={`Football stadium. ${night > 0.5 ? 'Evening.' : 'Afternoon.'} ${s.match ? 'Match in progress.' : 'No match.'} Floodlights ${hideOutputs ? 'hidden' : flood ? 'on' : 'off'}.`} bg={mix('#8ecdf7', '#0f1a33', night)}>
      <Sky night={night} t={s.t} ground={200} />
      {/* stands with spectators */}
      <rect y="150" width={W} height="120" fill="#475569" />
      {Array.from({ length: 4 }, (_, r) =>
        Array.from({ length: 34 }, (_, i) => (
          <circle key={`${r}-${i}`} cx={14 + i * 23 + (r % 2) * 10} cy={170 + r * 24 - (s.match && !reduced ? Math.abs(Math.sin(s.t * 6 + i)) * 3 : 0)} r="7" fill={['#f87171', '#60a5fa', '#fbbf24', '#f8fafc', '#a78bfa'][(i + r) % 5]} />
        )),
      )}
      {/* pitch */}
      <rect y="270" width={W} height={H - 270} fill="#22a04b" />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 100} y="270" width="50" height={H - 270} fill="#1f9445" />)}
      <rect x="40" y="290" width="720" height="170" fill="none" stroke="#f0fdf4" strokeWidth="3" />
      <line x1="400" y1="290" x2="400" y2="460" stroke="#f0fdf4" strokeWidth="3" />
      <circle cx="400" cy="375" r="40" fill="none" stroke="#f0fdf4" strokeWidth="3" />
      <rect x="20" y="340" width="20" height="70" fill="none" stroke="#f8fafc" strokeWidth="4" />
      <rect x="760" y="340" width="20" height="70" fill="none" stroke="#f8fafc" strokeWidth="4" />
      {/* floodlight towers */}
      {[60, 740].map((x) => (
        <g key={x}>
          <rect x={x - 4} y="60" width="8" height="210" fill="#334155" />
          <rect x={x - 34} y="40" width="68" height="30" rx="4" className={`ws-flood${flood ? ' on' : ''}`} />
          {flood && <polygon points={`${x - 30},70 ${x + 30},70 ${x < 400 ? 640 : 760},${H} ${x < 400 ? 40 : 160},${H}`} className="ws-floodbeam" />}
        </g>
      ))}
      {hideOutputs && <Hidden x={60} y={34} />}
      {players}
      {s.match && <circle cx={s.ball.x} cy={s.ball.y + 170} r="7" fill="#fff" stroke="#111827" strokeWidth="2" />}
      <g transform="translate(330,206)">
        <rect width="140" height="36" rx="6" fill="#0f172a" />
        <text x="70" y="24" textAnchor="middle" className="ws-score">{s.match ? `LIVE  ${Math.floor(s.phase / 20)} - ${Math.floor(s.phase / 27)}` : 'NO MATCH'}</text>
      </g>
      {uses('dark') && <Sensor x={740} y={22} hit={!!cond.dark} kind="ldr" label="" />}
      <rect width={W} height={H} fill="#020617" opacity={pitchLight} className="ws-fade" pointerEvents="none" />
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Smart window.

function SmartRoom({ state: s, outputs, cond, uses, hideOutputs }: SceneProps<RoomState>) {
  const open = hideOutputs ? 0 : s.open;
  const warm = Math.max(0, Math.min(1, (s.temp - 18) / 14));
  return (
    <Svg label={`Room at ${Math.round(s.temp)} degrees. ${s.raining ? 'Raining outside.' : s.sun ? 'Sunny.' : 'Cloudy.'} Window ${hideOutputs ? 'hidden' : s.open > 0.5 ? 'open' : 'closed'}.`} bg={mix('#e0f2fe', '#fee2e2', warm)}>
      <rect width={W} height={H} fill={mix('#e0f2fe', '#ffe4e6', warm)} className="ws-fade" />
      {/* window to the outside */}
      <g transform="translate(90,70)">
        <clipPath id="ws-win">
          <rect width="300" height="220" />
        </clipPath>
        <g clipPath="url(#ws-win)">
          <g transform="translate(-200,-20)">
            <Sky night={s.sun ? 0 : 0.2} t={s.t} rain={s.raining} ground={280} />
          </g>
        </g>
        {/* the window pane swings open (drawn as it slides up) */}
        <rect y={-open * 150} width="300" height="220" className="ws-pane" />
        <rect width="300" height="220" fill="none" stroke="#f8fafc" strokeWidth="12" />
        <line x1="0" y1="110" x2="300" y2="110" stroke="#f8fafc" strokeWidth="8" />
        <g transform="translate(150,-14)">
          <rect x="-30" y="-10" width="60" height="18" rx="5" className={`ws-motor${outputs.window && !hideOutputs ? ' on' : ''}`} />
        </g>
        {hideOutputs && <Hidden x={150} y={110} />}
        {uses('rain') && <Sensor x={330} y={10} hit={!!cond.rain} kind="rain" label="Rain" />}
      </g>
      {/* thermometer */}
      {uses('hot') && (
        <g transform="translate(520,90)">
          <rect x="-10" y="0" width="20" height="160" rx="10" fill="#f8fafc" stroke="#94a3b8" strokeWidth="2" />
          <circle cx="0" cy="168" r="16" fill={cond.hot ? '#ef4444' : '#3b82f6'} />
          <rect x="-5" y={160 - Math.max(8, (s.temp - 10) * 5.5)} width="10" height={Math.max(8, (s.temp - 10) * 5.5)} rx="5" fill={cond.hot ? '#ef4444' : '#3b82f6'} />
          <text x="26" y="80" className="ws-temp">{Math.round(s.temp)}°C</text>
          <text x="26" y="104" className="sp-label">set at 25°C</text>
        </g>
      )}
      {/* desk and pupil */}
      <rect y="390" width={W} height={H - 390} fill="#a16207" />
      <rect x="560" y="320" width="200" height="14" rx="4" fill="#78350f" />
      <rect x="575" y="334" width="10" height="56" fill="#78350f" />
      <rect x="735" y="334" width="10" height="56" fill="#78350f" />
      <Person x={640} y={390} walking={false} colour="#0ea5e9" arm={s.temp > 27 ? 1 : 0} />
      {s.temp > 27 && <text x="660" y="270" className="ws-tag">Phew, it's hot!</text>}
      {s.temp < 18.5 && <text x="660" y="270" className="ws-tag">Brrr!</text>}
      {s.wet > 0.05 && <ellipse cx="240" cy="410" rx={60 + s.wet * 120} ry="12" fill="#38bdf8" opacity="0.55" />}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// School crossing (seen from above).

function Crossing({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<CrossState>) {
  const walk = !!outputs.walk && !hideOutputs;
  const { top, bottom } = CROSS.road;
  const lane = (top + bottom) / 2;
  return (
    <Svg label={`School crossing. Traffic lights ${s.light}. ${cond.button ? 'Button pressed.' : ''} Signal ${hideOutputs ? 'hidden' : walk ? 'green figure' : 'red figure'}.`} bg="#86c26a">
      <rect width={W} height={H} fill="#86c26a" />
      {/* school */}
      <rect x="470" y="20" width="300" height="110" fill="#fca5a5" />
      <polygon points="460,20 620,-30 780,20" fill="#b91c1c" />
      <text x="620" y="70" textAnchor="middle" className="ws-signtext dark">GREENFIELD SCHOOL</text>
      <rect y={top - 30} width={W} height="30" className="ws-pavement" />
      <rect y={bottom} width={W} height="30" className="ws-pavement" />
      <rect y={top} width={W} height={bottom - top} className="ws-road" />
      <line x1="0" y1={lane} x2={W} y2={lane} stroke="#f8fafc" strokeWidth="3" strokeDasharray="20 16" />
      {/* zebra-style crossing */}
      {Array.from({ length: 7 }, (_, i) => <rect key={i} x={CROSS.crossX - 40} y={top + 6 + i * 19} width="80" height="11" fill="#f8fafc" />)}
      <rect x={CROSS.line + 30} y={top} width="5" height={bottom - top} fill="#f8fafc" />
      {/* traffic lights for cars (the controller, not the pupil's circuit) */}
      <g transform={`translate(${CROSS.line + 20},${top - 90})`}>
        <rect x="-14" y="0" width="28" height="70" rx="8" fill="#111827" />
        {(['red', 'amber', 'green'] as const).map((c, i) => <circle key={c} cx="0" cy={14 + i * 21} r="8" className={`ws-tl ${c}${s.light === c ? ' on' : ''}`} />)}
        <rect x="-3" y="70" width="6" height="20" fill="#334155" />
      </g>
      {/* pedestrian signal driven by the circuit */}
      <g transform={`translate(${CROSS.kerb - 34},${bottom + 26})`}>
        <rect x="-18" y="-6" width="36" height="58" rx="6" fill="#111827" />
        <g transform="translate(0,10) scale(0.32)" className={`ws-figure red${!walk ? ' on' : ''}`}><Person x={0} y={30} walking={false} /></g>
        <g transform="translate(0,40) scale(0.32)" className={`ws-figure green${walk ? ' on' : ''}`}><Person x={0} y={30} walking={false} /></g>
        {hideOutputs && <Hidden x={0} y={-12} />}
        {uses('button') && (
          <g transform="translate(26,30)">
            <rect x="-8" y="-12" width="22" height="26" rx="4" fill="#facc15" />
            <circle cx="3" cy="1" r="6" className={`ws-wait${cond.button ? ' on' : ''}`} />
          </g>
        )}
      </g>
      {uses('stopped') && <Sensor x={CROSS.line - 20} y={top + 22} hit={!!cond.stopped} kind="beam" label="Traffic sensor" />}
      {s.cars.map((c, i) => <CarTop key={c.id} x={c.x} y={lane + 28} colour={['#2563eb', '#f59e0b', '#16a34a', '#7c3aed'][i % 4]} />)}
      {s.pupil.phase !== 'none' && (
        <g>
          <Person x={s.pupil.x} y={s.pupil.y} walking={!reduced && (s.pupil.phase === 'walking' || s.pupil.phase === 'crossing')} colour="#1d4ed8" scale={0.8} bags />
        </g>
      )}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Rollercoaster.

const trackAt = (p: number) => ({ x: 120 + 620 * p, y: 330 - (150 * Math.sin(Math.PI * p) + 60 * Math.sin(3 * Math.PI * p) * Math.sin(Math.PI * p)) });
const TRACK = Array.from({ length: 61 }, (_, i) => trackAt(i / 60));

function Coaster({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<CoasterState>) {
  const running = s.lap >= 0;
  const p = running ? (s.lap < 0.5 ? s.lap * 2 : 2 - s.lap * 2) : 0;
  const at = trackAt(p);
  const next = trackAt(Math.min(1, p + 0.01));
  const angle = (Math.atan2(next.y - at.y, next.x - at.x) * 180) / Math.PI;
  return (
    <Svg label={`Rollercoaster station. ${s.boarded} passengers on board. Gate ${s.barrier ? 'closed' : 'open'}. Restraints ${s.restraint ? 'locked' : 'unlocked'}. Ride ${running ? 'running' : 'stopped'}.`} bg="#fde7c7">
      <Sky night={0} t={s.t} ground={400} />
      <rect y="400" width={W} height={H - 400} fill="#65a30d" />
      {TRACK.filter((_, i) => i % 5 === 0).map((q, i) => <line key={i} x1={q.x} y1={q.y + 8} x2={q.x} y2="400" className="ws-strut" />)}
      <polyline points={TRACK.map((q) => `${q.x},${q.y}`).join(' ')} className="ws-track" />
      {/* station platform */}
      <rect x="20" y="338" width="210" height="62" fill="#a8a29e" />
      <rect x="20" y="250" width="210" height="12" fill="#7c2d12" />
      <rect x="24" y="262" width="8" height="76" fill="#7c2d12" />
      <rect x="218" y="262" width="8" height="76" fill="#7c2d12" />
      {/* the train */}
      <g transform={`translate(${at.x},${at.y}) rotate(${angle})`} className={running && !reduced ? 'ws-shake' : ''}>
        <rect x="-50" y="-30" width="100" height="26" rx="9" fill="#e11d48" />
        {Array.from({ length: s.boarded }, (_, i) => (
          <g key={i}>
            <circle cx={-34 + i * 22} cy="-38" r="8" fill={['#f2c9a0', '#8d5524', '#e0ac69', '#c68642'][i]} />
            {running && <path d={`M${-40 + i * 22},-48 l-4,-10 M${-28 + i * 22},-48 l4,-10`} stroke="#f2c9a0" strokeWidth="3" strokeLinecap="round" />}
          </g>
        ))}
        <path d={`M-46,${s.restraint ? -32 : -52} H46`} className={`ws-restraint${s.restraint ? ' on' : ''}`} />
        <circle cx="-30" cy="-2" r="6" fill="#334155" />
        <circle cx="30" cy="-2" r="6" fill="#334155" />
      </g>
      {/* queue */}
      {Array.from({ length: s.queue }, (_, i) => <Person key={i} x={40 + i * 26} y={400} walking={false} scale={0.7} colour={['#0ea5e9', '#a855f7', '#22c55e', '#f97316'][i]} />)}
      {/* station gate */}
      {uses('barrier') && (
        <g transform="translate(160,400)">
          <rect x="0" y={s.barrier ? -62 : -110} width="10" height="62" fill="#facc15" stroke="#854d0e" className="ws-gate" />
          <text x="5" y="22" textAnchor="middle" className="sp-label">Gate</text>
        </g>
      )}
      {/* operator console */}
      <g transform="translate(620,404)">
        <rect width="150" height="60" rx="8" fill="#334155" />
        {uses('operator') && <circle cx="40" cy="30" r="14" className={`ws-start${cond.operator ? ' on' : ''}`} />}
        {uses('estop') && <circle cx="104" cy="30" r="17" className={`ws-estop${cond.estop ? ' on' : ''}`} />}
        <circle cx="140" cy="10" r="5" className={`ws-led${outputs.ride && !hideOutputs ? ' on' : ''}`} />
      </g>
      {s.failed && <rect x="0" y="0" width={W} height="8" className="ws-warnbar" />}
      {hideOutputs && <Hidden x={700} y={390} />}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Car interior.

function Cabin({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<CabinState>) {
  const show = (k: string) => !hideOutputs && !!outputs[k];
  const dark = !!s.dark;
  return (
    <Svg label={`Inside a car. Engine ${s.engine ? 'running' : 'off'}. Seat belt ${s.belt ? 'fastened' : 'not fastened'}. Warning light ${hideOutputs ? 'hidden' : show('warning') ? 'on' : 'off'}.`} bg="#1f2937">
      {/* view through the windscreen */}
      <clipPath id="ws-screen">
        <path d="M60,30 Q400,-10 740,30 L700,250 H100 Z" />
      </clipPath>
      <g clipPath="url(#ws-screen)">
        <Sky night={dark ? 0.85 : 0} t={s.t} rain={s.rain} ground={170} />
        <rect y="170" width={W} height="100" fill={dark ? '#1e293b' : '#64748b'} />
        <polygon points="330,170 470,170 760,270 40,270" fill={dark ? '#0f172a' : '#334155'} />
        <rect x="396" y={180 + ((s.t * (s.engine ? 40 : 0)) % 40)} width="8" height="18" fill="#f8fafc" />
        {show('headlights') && <polygon points="300,270 500,270 440,176 360,176" className="ws-headbeam" />}
        {s.rain && <line x1="400" y1="250" x2={400 + Math.sin(s.t * 4) * 260} y2={250 - Math.abs(Math.cos(s.t * 4)) * 160} className={reduced ? 'ws-wiper' : 'ws-wiper'} />}
      </g>
      <path d="M60,30 Q400,-10 740,30 L700,250 H100 Z" fill="none" stroke="#111827" strokeWidth="14" />
      {/* dashboard */}
      <path d="M0,250 H800 V340 Q400,300 0,340 Z" fill="#374151" />
      <g transform="translate(250,270)">
        <rect x="-70" y="-6" width="140" height="56" rx="14" fill="#111827" />
        <text x="-36" y="28" textAnchor="middle" className="ws-dash">{s.engine ? '40' : '0'}</text>
        <text x="-36" y="42" textAnchor="middle" className="ws-dashsmall">mph</text>
        <g transform="translate(30,22)" className={`ws-beltlight${show('warning') ? (reduced ? ' steady' : ' on') : ''}`}>
          <circle r="16" />
          <path d="M-2,-10 a3,3 0 1 1 0.1,0 M-6,-4 h8 l4,10 M-6,-4 l-2,12 M6,-6 L-6,8" />
        </g>
        {show('chime') && <text x="0" y="-14" textAnchor="middle" className="ws-tag light">Door open!</text>}
        {hideOutputs && <Hidden x={30} y={-14} />}
      </g>
      {/* steering wheel, then the driver seen from the back seat */}
      <g transform="translate(250,318)">
        <ellipse rx="92" ry="40" fill="none" stroke="#111827" strokeWidth="16" />
        <rect x="-8" y="0" width="16" height="40" fill="#111827" />
      </g>
      <g transform="translate(250,0)">
        <rect x="-95" y="402" width="190" height="90" rx="40" fill="#1d4ed8" />
        <circle cx="0" cy="372" r="44" fill="#3b2a1e" />
        <ellipse cx="-44" cy="378" rx="8" ry="12" fill="#f2c9a0" />
        <ellipse cx="44" cy="378" rx="8" ry="12" fill="#f2c9a0" />
        {/* the seat belt slides across the shoulder */}
        <line x1="70" y1="404" x2={70 - 150 * s.beltPos} y2={404 + 76 * s.beltPos} className="ws-belt" opacity={s.beltPos > 0.02 ? 1 : 0} />
        <rect x="70" y="396" width="16" height="16" rx="3" fill={s.belt ? '#16a34a' : '#ef4444'} />
      </g>
      {/* ignition and door */}
      <g transform="translate(430,300)">
        <circle r="14" fill="#111827" />
        <rect x="-3" y="-12" width="6" height="22" rx="2" fill="#d4d4d8" transform={`rotate(${s.engine ? 70 : 0})`} />
        <text y="32" textAnchor="middle" className="sp-label light">Ignition</text>
      </g>
      <rect x={-40 - s.doorPos * 70} y="250" width="80" height="230" fill="#4b5563" />
      {uses('door') && <Sensor x={30} y={300} hit={!!cond.door} kind="beam" label="Door" />}
      {s.engine && !reduced && <text x="660" y="300" className="ws-tag light">brrrm</text>}
      {show('warning') && <text x="560" y="380" className="ws-tag light">Fasten your seat belt</text>}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Greenhouse, classroom and vending machine (condition-driven environments).

function Greenhouse({ state: g, outputs, cond, hideOutputs }: SceneProps<GreenState>) {
  const spray = !!outputs.sprinkler && !hideOutputs && g.tank > 0;
  const soil = mix('#c8a37a', '#4a2f1b', Math.min(1, g.moisture / 80));
  const grow = 0.55 + g.health / 220;
  const droop = g.moisture < 30 ? 18 : 0;
  return (
    <Svg label={`Greenhouse. Soil moisture ${Math.round(g.moisture)} percent, tank ${Math.round(g.tank)} percent, ${Math.round(g.temp)} degrees. ${g.raining ? 'Raining.' : 'Dry.'}`} bg="#bfe3fb">
      <Sky night={0} t={g.hour * 10} rain={g.raining} ground={410} />
      <rect y="410" width={W} height={H - 410} fill="#7bbf6a" />
      <polygon points="140,200 360,120 580,200" className="ws-glassroof" />
      <rect x="140" y="200" width="440" height="210" className="ws-glasshouse" />
      <rect x="360" y="124" width="120" height="10" transform={`rotate(${outputs.vent && !hideOutputs ? -26 : 18} 360 128)`} className="ws-vent" />
      <rect x="160" y="370" width="400" height="40" fill={soil} />
      {[200, 270, 340, 410, 480].map((p) => (
        <g key={p} transform={`translate(${p},372) scale(${grow})`}>
          <path d={`M0,0 v-46 m0,12 q-20,${-6 + droop} -26,${-22 + droop} m26,30 q20,${-6 + droop} 26,${-24 + droop}`} stroke="#16a34a" strokeWidth="5" fill="none" />
          <circle cx="0" cy="-50" r="6" fill={g.health > 60 ? '#f472b6' : '#a8a29e'} />
        </g>
      ))}
      <g transform="translate(620,260)">
        <rect width="60" height="140" rx="8" fill="#e2e8f0" stroke="#64748b" strokeWidth="2" />
        <rect x="4" y={4 + 132 * (1 - g.tank / 100)} width="52" height={132 * (g.tank / 100)} rx="6" fill="#38bdf8" />
        <text x="30" y="-8" textAnchor="middle" className="sp-label">Tank {Math.round(g.tank)}%</text>
      </g>
      <path d="M620,380 H590 V220 H360" fill="none" stroke="#64748b" strokeWidth="5" />
      <g transform="translate(360,220)">
        <rect x="-8" y="-4" width="16" height="10" rx="3" className={`ws-sprinklerhead${spray ? ' on' : ''}`} />
        {spray && <g className="ws-spray">{[-50, -25, 0, 25, 50].map((d) => <path key={d} d={`M0,8 L${d * 2.4},150`} />)}</g>}
      </g>
      <g transform="translate(90,240)">
        <rect width="14" height="100" rx="7" fill="#f8fafc" stroke="#94a3b8" />
        <rect x="3" y={100 - Math.max(6, (g.temp + 10) * 1.8)} width="8" height={Math.max(6, (g.temp + 10) * 1.8)} rx="4" fill={cond.hot ? '#ef4444' : '#3b82f6'} />
        <text x="7" y="-8" textAnchor="middle" className="sp-label">{Math.round(g.temp)}°C</text>
      </g>
    </Svg>
  );
}

function Classroom({ state: s, outputs, cond, hideOutputs, reduced }: SceneProps<FlagState>) {
  const show = (k: string) => !hideOutputs && !!outputs[k];
  return (
    <Svg label={`Classroom. ${cond.occupied ? 'Occupied.' : 'Empty.'} ${cond.dark ? 'Dark.' : 'Daylight.'}`} bg="#eef2f7">
      <rect width={W} height={H} fill={show('lights') ? '#fff7dc' : cond.dark ? '#3a4256' : '#eef2f7'} className="ws-fade" />
      <g transform="translate(40,80)">
        <rect width="200" height="150" fill={cond.dark ? '#14203a' : cond.rain ? '#8e9cb0' : '#9fd6fb'} />
        {cond.rain && <Rain t={s.t} x1={200} y1={150} n={10} />}
        <rect y={show('window') ? -100 : 0} width="200" height="150" className="ws-pane" />
        <rect width="200" height="150" fill="none" stroke="#f8fafc" strokeWidth="8" />
      </g>
      <rect x="300" y="80" width="260" height="160" fill="#f8fafc" stroke="#334155" strokeWidth="6" />
      {show('projector') && <polygon points="430,30 300,80 560,80" fill="rgba(255,255,255,0.5)" />}
      {show('projector') && <text x="430" y="170" textAnchor="middle" className="ws-tag">2.4 Boolean logic</text>}
      {[180, 430, 660].map((x) => (
        <g key={x}>
          <line x1={x} y1="0" x2={x} y2="30" stroke="#64748b" strokeWidth="3" />
          <ellipse cx={x} cy="36" rx="36" ry="9" className={`ws-ceiling${show('lights') ? ' on' : ''}`} />
        </g>
      ))}
      <g transform="translate(660,170)" className={show('fan') && !reduced ? 'ws-spin' : ''}>
        <circle r="8" fill="#475569" />
        {[0, 120, 240].map((a) => <ellipse key={a} cx="0" cy="-26" rx="8" ry="24" fill="#94a3b8" transform={`rotate(${a})`} />)}
      </g>
      {[120, 240, 360, 480, 600].map((x, i) => (
        <g key={x}>
          <rect x={x - 40} y="380" width="80" height="12" rx="3" fill="#a16207" />
          <rect x={x - 34} y="392" width="6" height="40" fill="#78350f" />
          <rect x={x + 28} y="392" width="6" height="40" fill="#78350f" />
          {cond.occupied && <Person x={x} y={392} walking={false} colour={['#2563eb', '#db2777', '#16a34a', '#ea580c', '#7c3aed'][i]} scale={0.7} />}
        </g>
      ))}
      <rect y="432" width={W} height={H - 432} fill="#cbd5e1" />
      {cond.teacher && <Person x={740} y={432} walking={false} colour="#0f766e" />}
    </Svg>
  );
}

function Vending({ outputs, cond, hideOutputs, reduced }: SceneProps<FlagState>) {
  const drop = !hideOutputs && !!outputs.dispenser;
  return (
    <Svg label={`Vending machine. ${cond.selected ? 'Product selected.' : ''} ${cond.paid ? 'Paid.' : ''} ${cond.stock ? 'In stock.' : 'Sold out.'}`} bg="#ede9fe">
      <rect width={W} height={H} fill="#ede9fe" />
      <rect y="440" width={W} height="40" fill="#c4b5fd" />
      <rect x="250" y="60" width="300" height="380" rx="16" fill="#7c3aed" />
      <rect x="270" y="80" width="180" height="250" rx="8" fill="#ddd6fe" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((k) => {
          const target = r === 1 && k === 1;
          return !target || cond.stock ? (
            <rect key={`${r}${k}`} x={284 + k * 56} y={96 + r * 78} width="40" height="54" rx="6" fill={['#f87171', '#fbbf24', '#34d399'][(r + k) % 3]} className={target && drop && !reduced ? 'ws-fall' : ''} stroke={target && cond.selected ? '#111827' : 'none'} strokeWidth="3" />
          ) : null;
        }),
      )}
      <rect x="470" y="90" width="64" height="40" rx="6" fill={!hideOutputs && outputs.error ? '#fecaca' : '#1e293b'} />
      <text x="502" y="115" textAnchor="middle" className="ws-dashsmall">{!hideOutputs && outputs.error ? 'ERROR' : cond.paid ? 'PAID' : '£1.20'}</text>
      <rect x="478" y="146" width="48" height="30" rx="6" fill={cond.paid ? '#16a34a' : '#334155'} />
      <circle cx="502" cy="210" r="14" className={`ws-start${cond.selected ? ' on' : ''}`} />
      <rect x="290" y="350" width="160" height="44" rx="6" fill="#1e1b4b" />
      {drop && <rect x="350" y="356" width="40" height="32" rx="6" fill="#34d399" />}
    </Svg>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
// ---------------------------------------------------------------------------
// Restaurant door in the evening.

function Restaurant({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<DinerState>) {
  const gap = s.door * 78;
  const mid = (DOORWAY.from + DOORWAY.to) / 2;
  const y = 400;
  const colours = ['#db2777', '#7c3aed', '#0891b2', '#ea580c'];
  return (
    <Svg label={`Restaurant at night. ${s.open ? 'Open' : 'Closed'}. Door ${Math.round(s.door * 100)} percent open. ${s.customers.length} diners.`} bg="#1e1b4b">
      <Sky night={0.8} t={s.t} ground={y} />
      <rect x="-400" y={y} width={W + 800} height={H - y + 400} className="ws-pavement" />
      {/* building, awning and name board */}
      <rect x="130" y="90" width="540" height={y - 90} fill="#7f1d1d" />
      <rect x="160" y="104" width="480" height="44" rx="8" fill="#fef3c7" />
      <text x="400" y="135" textAnchor="middle" className="ws-signtext" style={{ fill: '#7f1d1d' }}>LUNA TRATTORIA</text>
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={`M${130 + i * 45},160 h45 v26 a22.5,14 0 0 1 -45,0 Z`} fill={i % 2 ? '#fef2f2' : '#16a34a'} />
      ))}
      {/* windows with warm dining room inside */}
      {[[170, 'l'], [520, 'r']].map(([wx]) => (
        <g key={wx as number} transform={`translate(${wx},226)`}>
          <rect width="110" height="120" fill={s.open ? '#fcd34d' : '#334155'} opacity={s.open ? 0.95 : 1} />
          <rect x="15" y="80" width="80" height="8" fill="#78350f" />
          {s.open && <><rect x="50" y="64" width="6" height="16" fill="#fff" /><circle cx="53" cy="60" r="4" fill="#f97316" className={reduced ? '' : 'ws-flicker'} /></>}
          {s.open && <circle cx="25" cy="66" r="11" fill="#92400e" />}
          {s.open && <circle cx="85" cy="66" r="11" fill="#1e3a8a" />}
          <rect width="110" height="120" fill="none" stroke="#fef3c7" strokeWidth="6" />
        </g>
      ))}
      {/* OPEN / CLOSED sign */}
      {uses('open') && (
        <g transform="translate(400,206)">
          <rect x="-56" y="-18" width="112" height="30" rx="8" fill="#0f172a" stroke={s.open ? '#f472b6' : '#475569'} strokeWidth="3" />
          <text y="5" textAnchor="middle" className="ws-neon" style={{ fill: s.open ? '#f472b6' : '#64748b' }}>{s.open ? 'OPEN' : 'CLOSED'}</text>
        </g>
      )}
      {/* doorway */}
      <rect x={DOORWAY.from - 44} y="236" width={DOORWAY.to - DOORWAY.from + 88} height={y - 236} className="ws-doorframe" />
      <rect x={DOORWAY.from - 40} y="240" width={DOORWAY.to - DOORWAY.from + 80} height={y - 240} fill={s.open ? '#fde68a' : '#1e293b'} />
      <rect x={DOORWAY.from - 40 - gap} y="240" width="80" height={y - 240} className="ws-glass" />
      <rect x={DOORWAY.to - 40 + gap} y="240" width="80" height={y - 240} className="ws-glass" />
      {hideOutputs && <Hidden x={mid} y={320} />}
      {uses('motion') && (
        <>
          <path d={`M${mid},${232} L${mid - 170},${y} L${mid + 170},${y} Z`} className={`ws-zone${cond.motion ? ' hit' : ''}`} />
          <Sensor x={mid} y={228} hit={!!cond.motion} kind="pir" />
        </>
      )}
      {/* menu board */}
      <g transform="translate(90,330)">
        <rect width="54" height="70" rx="4" fill="#292524" />
        <text x="27" y="22" textAnchor="middle" className="sp-label" style={{ fill: '#fef3c7' }}>MENU</text>
        {[34, 44, 54].map((ly) => <rect key={ly} x="10" y={ly} width="34" height="3" fill="#fef3c7" opacity="0.7" />)}
      </g>
      {s.customers.map((c) => (
        <Person key={c.id} x={c.x} y={y} walking={!reduced && c.waiting === 0} colour={colours[c.id % colours.length]} flip={c.from === 'inside'} />
      ))}
      {s.customers.some((c) => c.waiting > 0.5) && (
        <text x={DOORWAY.from - 90} y="214" textAnchor="middle" className="ws-tag light">{s.open ? "Let us in, we're hungry!" : 'Oh no, closed!'}</text>
      )}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Fire alarm in a school food technology room.

function FireRoom({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<FireState>) {
  const bell = !!outputs.bell && !hideOutputs;
  const y = 400;
  const flash = bell && !reduced && Math.floor(s.t * 4) % 2 === 0;
  return (
    <Svg label={`Food technology room. ${s.source === 'pan' ? 'A pan is on fire.' : s.source === 'toast' ? 'Toast is burning.' : ''} Smoke ${Math.round(s.smoke * 100)} percent, ${Math.round(s.temp)} degrees. Bell ${hideOutputs ? 'hidden' : bell ? 'ringing' : 'silent'}.`} bg="#e2e8f0">
      <rect x="-400" y="-400" width={W + 800} height={y + 400} fill={flash ? '#fecaca' : '#f1f5f9'} />
      <rect x="-400" y={y} width={W + 800} height={H - y + 400} fill="#94a3b8" />
      <rect x="0" y="60" width={W} height="10" fill="#cbd5e1" />
      {/* cooker with toaster and pan */}
      <g transform="translate(560,300)">
        <rect width="120" height="100" fill="#e5e7eb" stroke="#64748b" strokeWidth="3" />
        <rect x="10" y="30" width="100" height="60" fill="#334155" />
        <rect x="-70" y="-6" width="58" height="40" rx="8" fill="#cbd5e1" stroke="#64748b" strokeWidth="2" />
        <rect x="-60" y="-14" width="14" height="10" fill={s.source === 'toast' ? '#44403c' : '#d6a35c'} />
        <rect x="-36" y="-14" width="14" height="10" fill={s.source === 'toast' ? '#44403c' : '#d6a35c'} />
        <rect x="20" y="-10" width="80" height="10" rx="4" fill="#1f2937" />
        <rect x="96" y="-8" width="40" height="6" rx="3" fill="#1f2937" />
        {s.source === 'pan' && (
          <g className={reduced ? '' : 'ws-flames'}>
            <path d="M28,-10 C30,-50 50,-40 46,-70 C66,-50 70,-30 74,-60 C90,-36 92,-20 92,-10 Z" fill="#f97316" />
            <path d="M40,-10 C44,-34 56,-30 58,-50 C70,-34 74,-24 80,-10 Z" fill="#fde047" />
          </g>
        )}
      </g>
      {/* smoke gathers under the ceiling and thickens downwards */}
      <defs>
        <linearGradient id="ws-smoke" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#475569" stopOpacity="0.95" />
          <stop offset="1" stopColor="#64748b" stopOpacity="0" />
        </linearGradient>
        <filter id="ws-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14" /></filter>
      </defs>
      {s.smoke > 0.01 && (
        <g opacity={Math.min(0.9, s.smoke * 1.4)}>
          <rect x="-400" y="70" width={W + 800} height={40 + s.smoke * 260} fill="url(#ws-smoke)" />
          <g filter="url(#ws-soft)">
            {[[610, 250], [590, 190], [520, 140], [420, 110], [300, 110], [680, 120], [180, 120]].map(([cx, cy], i) => (
              <ellipse key={i} cx={cx + (reduced ? 0 : Math.sin(s.t * 0.6 + i) * 8)} cy={cy} rx={60 + i * 6} ry={30 + i * 3} fill="#64748b" opacity="0.7" />
            ))}
          </g>
        </g>
      )}
      {/* ceiling sensors */}
      {uses('smoke') && (
        <g transform="translate(470,70)">
          <rect x="-26" y="0" width="52" height="14" rx="7" fill="#f8fafc" stroke="#94a3b8" />
          <circle cx="16" cy="7" r="3.5" fill={cond.smoke ? '#ef4444' : '#22c55e'} />
          <text y="34" textAnchor="middle" className="sp-label">Smoke sensor</text>
        </g>
      )}
      {uses('hot') && (
        <g transform="translate(300,70)">
          <rect x="-22" y="0" width="44" height="14" rx="7" fill="#f8fafc" stroke="#94a3b8" />
          <circle cx="12" cy="7" r="3.5" fill={cond.hot ? '#ef4444' : '#22c55e'} />
          <text y="34" textAnchor="middle" className="sp-label">Heat sensor {Math.round(s.temp)}°C</text>
        </g>
      )}
      {/* bell */}
      <g transform={`translate(150,120) rotate(${bell && !reduced ? Math.sin(s.t * 40) * 8 : 0})`}>
        <circle r="26" fill={bell ? '#ef4444' : '#b91c1c'} stroke="#7f1d1d" strokeWidth="3" />
        <circle r="6" fill="#7f1d1d" />
        {bell && <path d="M-40,-20 a40,40 0 0 0 0,40 M40,-20 a40,40 0 0 1 0,40" fill="none" stroke="#ef4444" strokeWidth="4" />}
        <text y="48" textAnchor="middle" className="sp-label">Fire alarm bell</text>
      </g>
      {hideOutputs && <Hidden x={150} y={128} />}
      {/* test button */}
      {uses('test') && (
        <g transform="translate(60,230)">
          <rect x="-18" y="-18" width="36" height="36" rx="4" fill="#dc2626" />
          <circle r="10" fill={s.test ? '#fca5a5' : '#f8fafc'} />
          <text y="34" textAnchor="middle" className="sp-label">Test</text>
        </g>
      )}
      {/* fire exit */}
      <g transform={`translate(${FIRE.exit - 30},250)`}>
        <rect width="70" height="150" fill="#166534" />
        <rect x="6" y="-30" width="58" height="22" rx="3" fill="#16a34a" />
        <text x="35" y="-14" textAnchor="middle" className="sp-label" style={{ fill: '#fff' }}>EXIT</text>
      </g>
      {/* desks */}
      {FIRE.desks.map((x) => (
        <g key={x}>
          <rect x={x - 40} y="330" width="80" height="10" fill="#a16207" />
          <rect x={x - 34} y="340" width="6" height="60" fill="#a16207" />
          <rect x={x + 28} y="340" width="6" height="60" fill="#a16207" />
        </g>
      ))}
      {s.pupils.map((x, i) => (
        <Person key={i} x={x} y={y} walking={!reduced && !FIRE.desks.includes(x)} colour={['#2563eb', '#16a34a', '#9333ea'][i % 3]} arm={s.silent > 0 ? 1 : 0} />
      ))}
      {s.out > 0 && !s.pupils.length && <text x="400" y="250" textAnchor="middle" className="ws-tag">Everyone got out safely</text>}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Bedroom with an alarm clock.

function Bedroom({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<BedState>) {
  const ring = !!outputs.alarm && !hideOutputs;
  const dawn = clampN((s.clock - (BED.wake - 8)) / 12);
  const hh = Math.floor(s.clock / 60);
  const mm = Math.floor(s.clock % 60);
  const time = `${hh}:${String(mm).padStart(2, '0')}`;
  const shake = ring && !reduced ? Math.sin(s.t * 50) * 4 : 0;
  const up = s.awake;
  const y = 400;
  return (
    <Svg label={`Bedroom. Clock shows ${time}. Alarm ${hideOutputs ? 'hidden' : ring ? 'ringing' : 'silent'}. ${up > 0.5 ? 'Awake.' : 'Asleep.'}`} bg="#1e1b4b">
      <rect x="-400" y="-400" width={W + 800} height={y + 400} fill={mix('#312e81', '#fde68a', dawn * 0.55)} />
      {/* window with sunrise */}
      <g transform="translate(470,80)">
        <clipPath id="ws-bedwin"><rect width="230" height="170" /></clipPath>
        <g clipPath="url(#ws-bedwin)">
          <rect width="230" height="170" fill={mix('#0f1a33', '#fbbf24', dawn)} />
          <circle cx="115" cy={200 - dawn * 110} r="30" fill="#fde047" opacity={dawn} />
          {dawn < 0.6 && [[30, 30], [90, 50], [170, 24], [200, 70]].map(([a, b]) => <circle key={a} cx={a} cy={b} r="1.8" fill="#fff" opacity={1 - dawn} />)}
        </g>
        <rect width="230" height="170" fill="none" stroke="#f8fafc" strokeWidth="10" />
        <line x1="115" y1="0" x2="115" y2="170" stroke="#f8fafc" strokeWidth="6" />
      </g>
      <rect x="-400" y={y} width={W + 800} height={H - y + 400} fill="#7c2d12" />
      {/* bed */}
      <rect x="90" y="300" width="330" height="70" rx="10" fill="#1d4ed8" />
      <rect x="70" y="250" width="26" height="150" rx="6" fill="#78350f" />
      <rect x="414" y="300" width="20" height="100" rx="6" fill="#78350f" />
      <rect x="100" y="370" width="10" height="30" fill="#78350f" />
      <rect x="96" y="286" width="70" height="26" rx="12" fill="#f8fafc" />
      {/* sleeper: lies down, then sits up as they wake */}
      <g transform={`translate(140,${300 - up * 40}) rotate(${-90 + up * 90})`}>
        <circle cx="0" cy="-40" r="22" fill="#f2c9a0" />
        <path d="M-22,-48 a22,22 0 0 1 44,0 Z" fill="#3b2a1e" />
        {up > 0.5 ? (
          <><circle cx="-8" cy="-40" r="3" fill="#0f172a" /><circle cx="8" cy="-40" r="3" fill="#0f172a" /><ellipse cx="0" cy="-30" rx="5" ry={ring ? 4 : 2} fill="#7f1d1d" /></>
        ) : (
          <><path d="M-12,-40 h8 M4,-40 h8" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" /></>
        )}
      </g>
      <rect x="160" y={292 - up * 6} width="250" height="40" rx="14" fill="#60a5fa" />
      {up < 0.5 && !reduced && (
        <g className="ws-zzz">
          <text x="190" y="230" className="ws-tag">z</text>
          <text x="210" y="205" className="ws-tag">Z</text>
          <text x="234" y="176" className="ws-tag">Z</text>
        </g>
      )}
      {up >= 0.5 && <text x="170" y="200" className="ws-tag">{ring ? 'I’m up, I’m up!' : 'Morning!'}</text>}
      {/* bedside table and clock */}
      <rect x="470" y="320" width="110" height="80" rx="6" fill="#92400e" />
      <g transform={`translate(${525 + shake},284)`}>
        {ring && <path d="M-60,-30 a50,50 0 0 0 0,50 M60,-30 a50,50 0 0 1 0,50" fill="none" stroke="#ef4444" strokeWidth="4" />}
        <rect x="-46" y="-30" width="92" height="56" rx="12" fill="#0f172a" />
        <text y="7" textAnchor="middle" className="ws-clock" style={{ fill: ring ? '#f87171' : '#4ade80' }}>{time}</text>
        {uses('snooze') && <rect x="-24" y="-40" width="48" height="10" rx="4" fill={cond.snooze ? '#f59e0b' : '#64748b'} />}
        <text y="44" textAnchor="middle" className="sp-label">alarm set for 7:00{cond.snooze ? ' · snoozing' : ''}</text>
      </g>
      {hideOutputs && <Hidden x={525} y={250} />}
    </Svg>
  );
}
const clampN = (v: number) => Math.max(0, Math.min(1, v));

export const SCENES: Record<EnvId, (p: SceneProps<any>) => JSX.Element> = {
  bench: Home,
  streetlight: Street,
  supermarket: Supermarket,
  alarm: Alarm,
  garden: Garden,
  petfeeder: PetFeeder,
  railway: Railway,
  stadium: Stadium,
  smartroom: SmartRoom,
  crossing: Crossing,
  themepark: Coaster,
  car: Cabin,
  greenhouse: Greenhouse,
  classroom: Classroom,
  vending: Vending,
  restaurant: Restaurant,
  firealarm: FireRoom,
  bedroom: Bedroom,
};
