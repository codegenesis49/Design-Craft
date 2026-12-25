// The story scenes: traffic light with a duck family, traffic light timer,
// zebra crossing, train barrier, castle rescue and corridor. Like scenes.tsx, they only
// draw the world state and the outputs of the pupil's circuit. Every
// character is original.
import type { ReactNode } from 'react';
import { Hidden, Sky, Svg, W, type SceneProps } from './stage';
import { Car, Cat, Cloud, Dog, Person, Sensor, WallSwitch, type Coat } from './sprites';
import {
  CASTLE, CORRIDOR, PHASES, TRAFFIC, TRAIN, ZEBRA, duckY, sequenceLamps, timers,
  type CastleState, type CorridorState, type Lamps, type RoadCar, type SequenceState, type TrafficState, type TrainState, type ZebraState,
} from './storyModels';

const CAR_COLOURS = ['#dc2626', '#2563eb', '#f59e0b', '#7c3aed', '#0d9488'];
const COATS: Record<'bella' | 'max' | 'biscuit', Coat> = {
  bella: { body: '#f5deb3', ear: '#d6a05c', snout: '#fff7e6', collar: '#ec4899' },
  max: { body: '#64748b', ear: '#334155', snout: '#e2e8f0', collar: '#0d9488' },
  biscuit: { body: '#c2691c', ear: '#78350f', snout: '#fcd34d', collar: '#dc2626' },
};

// ---------------------------------------------------------------------------
// Props

function Duck({ x, y, scale = 1, chick = false, waddle = 0 }: { x: number; y: number; scale?: number; chick?: boolean; waddle?: number }) {
  const body = chick ? '#facc15' : '#f8fafc';
  return (
    <g transform={`translate(${x},${y}) scale(${scale}) rotate(${waddle})`}>
      <path d="M-7,-6 v6 h-5 M5,-6 v6 h-5" stroke="#f97316" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M-24,-24 q-6,-6 -8,-12 q10,4 16,6 Z" fill={body} stroke="#94a3b8" strokeWidth="1.2" />
      <ellipse cx="-3" cy="-17" rx="21" ry="13" fill={body} stroke="#94a3b8" strokeWidth="1.2" />
      <path d="M-14,-20 q10,12 20,0" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
      <circle cx="14" cy="-36" r="11" fill={body} stroke="#94a3b8" strokeWidth="1.2" />
      <path d="M4,-28 q10,8 18,2 l-2,8 q-10,4 -16,-2 Z" fill={body} />
      <path d="M23,-38 l14,4 l-14,4 Z" fill="#f97316" />
      <circle cx="17" cy="-39" r="2.2" fill="#0f172a" />
      {!chick && <path d="M8,-46 q6,-10 14,-2 l3,-6 l1,12 q-9,-4 -18,-4 Z" fill="#ec4899" />}
    </g>
  );
}

function Tree({ x, y, s = 1, colour = '#16a34a' }: { x: number; y: number; s?: number; colour?: string }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <rect x="-6" y="-50" width="12" height="50" fill="#7c2d12" />
      <circle cx="0" cy="-78" r="34" fill={colour} />
      <circle cx="-22" cy="-60" r="22" fill={colour} />
      <circle cx="22" cy="-60" r="22" fill={colour} />
    </g>
  );
}

function House({ x, y, w, h, wall, roof }: { x: number; y: number; w: number; h: number; wall: string; roof: string }) {
  return (
    <g transform={`translate(${x},${y - h})`}>
      <polygon points={`-10,0 ${w / 2},-46 ${w + 10},0`} fill={roof} />
      <rect width={w} height={h} fill={wall} />
      {[0.12, 0.62].map((k) => (
        <g key={k} transform={`translate(${w * k},${h * 0.18})`}>
          <rect width={w * 0.26} height={h * 0.28} rx="3" fill="#bae6fd" stroke="#fff" strokeWidth="4" />
        </g>
      ))}
      <rect x={w / 2 - 14} y={h - 50} width="28" height="50" rx="4" fill={roof} />
      <circle cx={w / 2 + 8} cy={h - 24} r="2.5" fill="#fde68a" />
    </g>
  );
}

/** A big, friendly traffic light. The foot of the pole is at (x, y). */
function LightHead({ x, y, red, amber, green, hidden }: { x: number; y: number; red: boolean; amber: boolean; green: boolean; hidden?: boolean }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x="-5" y="-110" width="10" height="110" fill="#334155" />
      <rect x="-14" y="-6" width="28" height="8" rx="3" fill="#1e293b" />
      <rect x="-33" y="-256" width="66" height="154" rx="16" fill="#111827" stroke="#f8fafc" strokeWidth="4" />
      {([['red', red], ['amber', amber], ['green', green]] as const).map(([c, on], i) => (
        <g key={c} transform={`translate(0,${-229 + i * 50})`}>
          <circle r="19" className={`ws-bigtl ${c}${on ? ' on' : ''}`} />
          <path d="M-20,-8 a20,20 0 0 1 40,0" fill="none" stroke="#000" strokeWidth="5" />
        </g>
      ))}
      {hidden && <Hidden x={0} y={-166} />}
    </g>
  );
}

const lampsOf = (l: Lamps) => ({ red: l === 'red' || l === 'redamber', amber: l === 'amber' || l === 'redamber', green: l === 'green' });

/** The town road shared by the two traffic light scenes. */
function TownRoad({ t, label, light, cars, children, between }: { t: number; label: string; light: ReactNode; cars: RoadCar[]; children?: ReactNode; between?: ReactNode }) {
  return (
    <Svg label={label} bg="#8ecdf7">
      <Sky night={0} t={t} ground={300} />
      <rect x="-400" y="262" width={W + 800} height="60" fill="#86c26a" />
      <House x={24} y={304} w={118} h={110} wall="#fde68a" roof="#b45309" />
      <House x={176} y={304} w={104} h={132} wall="#fecaca" roof="#9f1239" />
      <House x={640} y={304} w={130} h={118} wall="#ddd6fe" roof="#5b21b6" />
      <Tree x={318} y={304} s={0.9} />
      <Tree x={604} y={306} s={0.75} colour="#15803d" />
      <rect x="-400" y="304" width={W + 800} height="30" className="ws-pavement" />
      <rect x="-400" y={TRAFFIC.road.from} width={W + 800} height={TRAFFIC.road.to - TRAFFIC.road.from} className="ws-road" />
      {[-340, -240, -140, -40, 60, 160, 260, 640, 740, 840, 940, 1040].map((d) => <rect key={d} x={d} y="385" width="54" height="5" className="ws-lane" />)}
      {/* the crossing and the stop line */}
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={TRAFFIC.crossX - 52} y={340 + i * 20} width="104" height="11" fill="#f8fafc" />)}
      <rect x={TRAFFIC.stop + 76} y={TRAFFIC.road.from} width="7" height={TRAFFIC.road.to - TRAFFIC.road.from} fill="#f8fafc" />
      <rect x="-400" y={TRAFFIC.road.to} width={W + 800} height="440" className="ws-pavement" />
      {light}
      {between}
      {cars.map((c) => <Car key={c.id} x={c.x} y={424} scale={1.12} colour={CAR_COLOURS[c.id % CAR_COLOURS.length]} />)}
      {children}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Traffic light with the duck family

export function TrafficLight({ state: s, cond, uses, hideOutputs, reduced }: SceneProps<TrafficState>) {
  const l = lampsOf(hideOutputs ? 'off' : s.lamps);
  const ducks = s.ducks === null ? [] : Array.from({ length: TRAFFIC.ducks }, (_, i) => ({ i, y: duckY(s.ducks!, i) }));
  const name = hideOutputs ? 'hidden' : { off: 'not connected', red: 'red', redamber: 'red and amber', green: 'green', amber: 'amber' }[s.lamps];
  return (
    <TownRoad
      t={s.t}
      label={`Town road. Traffic light ${name}. ${cond.ducks ? 'Ducks on the crossing.' : 'No ducks on the crossing.'} ${s.cars.length} car${s.cars.length === 1 ? '' : 's'}.`}
      cars={s.cars}
      light={<LightHead x={TRAFFIC.stop + 96} y={330} {...l} hidden={hideOutputs} />}
      between={
        <>
          {uses('car') && (
            <g>
              <rect x={TRAFFIC.pad.from} y="348" width={TRAFFIC.pad.to - TRAFFIC.pad.from} height="82" rx="8" className={`ws-carpad${cond.car ? ' on' : ''}`} />
              <text x={(TRAFFIC.pad.from + TRAFFIC.pad.to) / 2} y="466" textAnchor="middle" className="sp-label">Car pad</text>
            </g>
          )}
          {uses('ducks') && <ellipse cx={TRAFFIC.crossX} cy="388" rx="66" ry="56" className={`ws-zone${cond.ducks ? ' hit' : ''}`} />}
        </>
      }
    >
      {/* duck sensor on its own post */}
      {uses('ducks') && (
        <g>
          <rect x={TRAFFIC.crossX + 74} y="232" width="6" height="96" fill="#475569" />
          <Sensor x={TRAFFIC.crossX + 77} y={228} hit={!!cond.ducks} kind="pir" label="Duck sensor" />
        </g>
      )}
      {ducks.map(({ i, y }) => (
        <Duck key={i} x={TRAFFIC.crossX + 26 - i * 22} y={y} chick={i > 0} scale={(i ? 0.72 : 1.25) * (0.85 + (y - 320) / 500)} waddle={reduced || y <= TRAFFIC.kerb - 13 ? 0 : Math.sin(s.t * 9 + i) * 7} />
      ))}
      {ducks.length > 0 && cond.ducks && <text x={TRAFFIC.crossX + 82} y={Math.min(440, duckY(s.ducks!, 0)) - 34} className="ws-tag">Quack!</text>}
      {s.brake > 1 && s.cars.some((c) => !c.away && c.x > 200) && <text x={TRAFFIC.stop - 60} y="332" textAnchor="middle" className="ws-tag">Screech!</text>}
    </TownRoad>
  );
}

// ---------------------------------------------------------------------------
// Traffic light timer

export function LightSequence({ state: s, outputs, hideOutputs }: SceneProps<SequenceState>) {
  const l = sequenceLamps(s.phase, outputs);
  const { timerA, timerB } = timers(s.phase);
  const lamps = hideOutputs ? { ...l, green: false } : l;
  const names = (['red', 'amber', 'green'] as const).filter((k) => lamps[k]);
  return (
    <TownRoad
      t={s.t}
      label={`Town road. Timer step ${s.phase + 1} of 4. Lamps lit: ${names.join(' and ') || 'none'}.`}
      cars={s.cars}
      light={<LightHead x={TRAFFIC.stop + 96} y={330} {...lamps} hidden={hideOutputs} />}
    >
      {/* timer box: the four steps with the values of A and B */}
      <g transform="translate(520,52)">
        <rect width="256" height="126" rx="14" fill="#0f172a" opacity="0.94" />
        <text x="16" y="27" className="ws-boxtitle">Timer: step {s.phase + 1} of 4</text>
        {[0, 1, 2, 3].map((i) => {
          const t = timers(i);
          return (
            <g key={i} transform={`translate(${14 + i * 58},40)`}>
              <rect width="54" height="48" rx="9" className={`ws-step${i === s.phase ? ' on' : ''}`} />
              <text x="27" y="20" textAnchor="middle" className="ws-steptext">A {t.timerA ? 1 : 0}</text>
              <text x="27" y="39" textAnchor="middle" className="ws-steptext">B {t.timerB ? 1 : 0}</text>
            </g>
          );
        })}
        <text x="16" y="112" className="ws-boxnote">{PHASES[s.phase]}</text>
        <title>{`Timer A is ${timerA ? 1 : 0}, timer B is ${timerB ? 1 : 0}`}</title>
      </g>
    </TownRoad>
  );
}

// ---------------------------------------------------------------------------
// Zebra crossing

/** Front (or back) of a car, for roads that run towards us. */
function CarFacing({ x, y, scale, colour, rear = false, braking = false }: { x: number; y: number; scale: number; colour: string; rear?: boolean; braking?: boolean }) {
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <ellipse cx="0" cy="0" rx="54" ry="7" fill="rgba(15,23,42,0.3)" />
      <rect x="-46" y="-16" width="20" height="18" rx="5" fill="#111827" />
      <rect x="26" y="-16" width="20" height="18" rx="5" fill="#111827" />
      <path d="M-34,-48 L-26,-78 Q-24,-84 -16,-84 H16 Q24,-84 26,-78 L34,-48 Z" fill={colour} />
      <path d="M-27,-50 L-21,-74 H21 L27,-50 Z" className="sp-glass" />
      <rect x="-52" y="-50" width="104" height="38" rx="13" fill={colour} />
      {rear ? (
        <>
          <rect x="-47" y="-42" width="16" height="10" rx="3" fill={braking ? '#ff3b3b' : '#991b1b'} />
          <rect x="31" y="-42" width="16" height="10" rx="3" fill={braking ? '#ff3b3b' : '#991b1b'} />
          <rect x="-15" y="-32" width="30" height="11" rx="2" fill="#fde047" />
        </>
      ) : (
        <>
          <circle cx="-37" cy="-34" r="8" fill="#fef9c3" />
          <circle cx="37" cy="-34" r="8" fill="#fef9c3" />
          <path d="M-14,-28 q14,9 28,0" fill="none" stroke="#111827" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
    </g>
  );
}

function Ambulance({ x, y, scale, flash }: { x: number; y: number; scale: number; flash: boolean }) {
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <ellipse cx="0" cy="0" rx="58" ry="7" fill="rgba(15,23,42,0.3)" />
      <rect x="-48" y="-16" width="20" height="18" rx="5" fill="#111827" />
      <rect x="28" y="-16" width="20" height="18" rx="5" fill="#111827" />
      <rect x="-50" y="-122" width="100" height="110" rx="12" fill="#fde047" />
      <rect x="-40" y="-88" width="80" height="34" rx="6" className="sp-glass" />
      {[-44, -22, 0, 22].map((k, i) => <rect key={k} x={k} y="-46" width="22" height="13" fill={i % 2 ? '#facc15' : '#16a34a'} />)}
      <circle cx="-36" cy="-24" r="7" fill="#fef9c3" />
      <circle cx="36" cy="-24" r="7" fill="#fef9c3" />
      <text x="0" y="-97" textAnchor="middle" className="ws-ambulance">AMBULANCE</text>
      <rect x="-40" y="-134" width="30" height="13" rx="5" fill={flash ? '#2563eb' : '#bfdbfe'} />
      <rect x="10" y="-134" width="30" height="13" rx="5" fill={flash ? '#bfdbfe' : '#2563eb'} />
    </g>
  );
}

const HORIZON = 212;
const CROSS_Y = 372;
/** Position on the road for a distance d: 0 at the horizon, 1 at the crossing. */
const depth = (d: number) => {
  const k = Math.pow(Math.max(0, d), 1.7);
  return { y: HORIZON + (CROSS_Y - HORIZON) * k, scale: 0.12 + 0.98 * k };
};

export function Zebra({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<ZebraState>) {
  const on = !!outputs.lights && !hideOutputs;
  const flash = on && (reduced || Math.floor(s.t * 3) % 2 === 0);
  const pad = (side: 'left' | 'right') =>
    uses(side) && (
      <g>
        <ellipse cx={ZEBRA[side]} cy="422" rx="48" ry="12" className={`ws-pad${cond[side] ? ' on' : ''}`} />
        <text x={ZEBRA[side]} y="456" textAnchor="middle" className="sp-label">{side === 'left' ? 'Left pad' : 'Right pad'}</text>
      </g>
    );
  const vehicles = [...s.cars].sort((a, b) => a.d - b.d).map((c) => {
    const p = depth(c.d);
    return c.kind === 'ambulance' ? (
      <Ambulance key={c.id} x={400 + 34 * p.scale} y={p.y} scale={p.scale} flash={!reduced && Math.floor(s.t * 6) % 2 === 0} />
    ) : (
      <CarFacing key={c.id} x={400 + 34 * p.scale} y={p.y} scale={p.scale} colour={CAR_COLOURS[c.id % CAR_COLOURS.length]} />
    );
  });
  const beacon = (x: number) => (
    <g transform={`translate(${x},404)`}>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => <rect key={i} x="-6" y={-28 - i * 28} width="12" height="28" fill={i % 2 ? '#f8fafc' : '#111827'} stroke="#111827" strokeWidth="1" />)}
      {flash && <circle cx="0" cy="-216" r="46" className="ws-beaconglow" />}
      <circle cx="0" cy="-216" r="25" className={`ws-beacon${flash ? ' on' : ''}`} />
      {hideOutputs && <Hidden x={0} y={-206} />}
    </g>
  );
  return (
    <Svg
      label={`Zebra crossing. ${cond.left ? 'Someone waits on the left.' : ''} ${cond.right ? 'Someone waits on the right.' : ''} ${cond.ambulance && uses('ambulance') ? 'An ambulance is coming.' : ''} Crossing lights ${hideOutputs ? 'hidden' : on ? 'flashing' : 'off'}.`}
      bg="#8ecdf7"
    >
      <Sky night={0} t={s.t} ground={HORIZON} />
      <rect x="-400" y={HORIZON} width={W + 800} height="700" fill="#86c26a" />
      <Tree x={60} y={300} s={1.05} />
      <House x={600} y={318} w={150} h={104} wall="#fde68a" roof="#b91c1c" />
      <Tree x={300} y={252} s={0.45} colour="#15803d" />
      <Tree x={520} y={256} s={0.5} colour="#15803d" />
      {/* the road runs from the horizon towards us */}
      <polygon points={`388,${HORIZON} 412,${HORIZON} 620,520 180,520`} className="ws-road" />
      {[0.35, 0.55, 0.75].map((d) => {
        const a = depth(d);
        return <rect key={d} x={400 - 3 * a.scale} y={a.y} width={6 * a.scale} height={22 * a.scale} fill="#f8fafc" />;
      })}
      <polygon points="-400,384 268,384 224,448 -400,448" className="ws-pavement" />
      <polygon points="1200,384 532,384 576,448 1200,448" className="ws-pavement" />
      {/* the zebra stripes */}
      {Array.from({ length: 6 }, (_, i) => {
        const a = 276 + i * 44;
        const b = 236 + i * 58;
        return <polygon key={i} points={`${a},386 ${a + 26},386 ${b + 34},446 ${b},446`} fill="#f8fafc" />;
      })}
      {/* flashing studs along the crossing */}
      {Array.from({ length: 7 }, (_, i) => <circle key={i} cx={272 + i * 43} cy="380" r="5" className={`ws-stud${flash ? ' on' : ''}`} />)}
      {pad('left')}
      {pad('right')}
      {s.cars.some((c) => c.d <= 1) && vehicles.filter((_, i) => [...s.cars].sort((a, b) => a.d - b.d)[i].d <= 1)}
      {beacon(238)}
      {beacon(562)}
      {uses('ambulance') && <Sensor x={675} y={160} hit={!!cond.ambulance} kind="beam" label="Siren sensor" />}
      {uses('ambulance') && cond.ambulance && <text x="675" y="126" textAnchor="middle" className="ws-tag">Nee-naw!</text>}
      {s.people.map((p) => {
        const walking = !reduced && p.phase !== 'waiting';
        return p.kind === 'child' ? (
          <Person key={p.id} x={p.x} y={424} scale={1.12} walking={walking} colour="#0ea5e9" hair="#111827" skin="#c68642" flip={p.from === 'right'} bags />
        ) : (
          <Person key={p.id} x={p.x} y={424} scale={1.35} walking={walking} colour="#65a30d" hair="#e5e7eb" legs="#78716c" flip={p.from === 'right'}>
            <path d="M-13,-95 Q0,-112 13,-95 L20,-94 L-13,-93 Z" fill="#57534e" />
            <path d="M12,-46 L18,0" stroke="#78350f" strokeWidth="3.5" strokeLinecap="round" />
          </Person>
        );
      })}
      {vehicles.filter((_, i) => [...s.cars].sort((a, b) => a.d - b.d)[i].d > 1)}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Train barrier

function Train({ front, y, t, reduced }: { front: number; y: number; t: number; reduced: boolean }) {
  const wheel = (cx: number, r = 12) => (
    <g key={cx} transform={`translate(${cx},${-r}) rotate(${(front / r) * 57.3})`}>
      <circle r={r} fill="#1e293b" stroke="#cbd5e1" strokeWidth="3" />
      <path d={`M${-r + 3},0 H${r - 3}`} stroke="#cbd5e1" strokeWidth="2.5" />
    </g>
  );
  const carriage = (x: number, colour: string, faces: string[]) => (
    <g key={x} transform={`translate(${x},0)`}>
      <rect x="-10" y="-22" width="14" height="6" fill="#334155" />
      <rect x="0" y="-92" width="142" height="78" rx="10" fill={colour} />
      <rect x="-4" y="-98" width="150" height="10" rx="5" fill="#334155" />
      {faces.map((f, i) => (
        <g key={i} transform={`translate(${14 + i * 42},-78)`}>
          <rect width="32" height="34" rx="6" fill="#e0f2fe" />
          <circle cx="16" cy="21" r="9" fill={f} />
          <path d="M7,18 q9,-14 18,0 Z" fill={['#3b2a1e', '#111827', '#b45309'][i]} />
          <path d="M12,25 q4,4 8,0" stroke="#7f1d1d" strokeWidth="1.6" fill="none" />
          <rect y="30" width="32" height="6" fill={colour} />
        </g>
      ))}
      {[26, 116].map((c) => wheel(c))}
    </g>
  );
  return (
    <g transform={`translate(${front},${y})`}>
      {!reduced && [0, 1, 2].map((i) => {
        const k = (t * 0.8 + i / 3) % 1;
        return <circle key={i} cx={-46 - k * 90} cy={-128 - k * 46} r={9 + k * 16} fill="#f8fafc" opacity={0.85 * (1 - k)} />;
      })}
      {carriage(-TRAIN.length, '#f59e0b', ['#8d5524', '#f2c9a0', '#e0ac69'])}
      {carriage(-TRAIN.length + 154, '#0d9488', ['#f2c9a0', '#c68642', '#8d5524'])}
      {/* engine */}
      <g>
        <rect x="-162" y="-22" width="14" height="6" fill="#334155" />
        <rect x="-150" y="-104" width="60" height="90" rx="8" fill="#b91c1c" />
        <rect x="-156" y="-112" width="72" height="10" rx="5" fill="#334155" />
        <rect x="-140" y="-92" width="38" height="34" rx="6" fill="#e0f2fe" />
        <rect x="-94" y="-72" width="84" height="54" rx="20" fill="#dc2626" />
        <rect x="-58" y="-112" width="22" height="44" rx="4" fill="#1e293b" />
        <rect x="-63" y="-118" width="32" height="9" rx="4" fill="#facc15" />
        <rect x="-82" y="-72" width="6" height="54" fill="#facc15" />
        <circle cx="-8" cy="-50" r="10" fill="#fef9c3" stroke="#facc15" strokeWidth="3" />
        <polygon points="-16,-18 10,0 -30,0" fill="#334155" />
        {wheel(-128, 15)}
        {wheel(-82, 15)}
        {wheel(-44, 12)}
      </g>
    </g>
  );
}

export function TrainBarrier({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<TrainState>) {
  const on = !!outputs.barrier && !hideOutputs;
  const flash = Math.floor(s.t * 3) % 2 === 0;
  const k = s.keeper;
  const reaching = k.pressT > 0 || (k.press && Math.abs(k.x - k.goal) < 4);
  const ty = TRAIN.trackY;
  const carScale = (y: number) => 0.2 + ((y - 230) / 200) * 0.95;
  const carX = (y: number) => 360 - (y - 230) * 0.02;
  const car = (c: TrainState['cars'][number]) => <CarFacing key={c.id} x={carX(c.y)} y={c.y} scale={carScale(c.y)} colour={CAR_COLOURS[c.id % CAR_COLOURS.length]} rear braking={c.waiting > 0} />;
  const lamps = (x: number) => (
    <g transform={`translate(${x},${ty + 52})`}>
      <rect x="-4" y="-74" width="8" height="78" fill="#475569" />
      <rect x="-32" y="-104" width="64" height="32" rx="16" fill="#111827" stroke="#f8fafc" strokeWidth="3" />
      <circle cx="-15" cy="-88" r="10" className={`ws-warnlamp${on && (reduced || flash) ? ' on' : ''}`} />
      <circle cx="15" cy="-88" r="10" className={`ws-warnlamp${on && (reduced || !flash) ? ' on' : ''}`} />
    </g>
  );
  return (
    <Svg label={`Railway crossing. ${cond.train ? 'A train is coming.' : 'No train.'} Keeper’s switch ${s.sw ? 'on' : 'off'}. Barrier ${hideOutputs ? 'hidden' : on ? 'down' : 'up'}. ${s.cars.length} cars.`} bg="#8ecdf7">
      <Sky night={0} t={s.t} ground={226} />
      <path d="M-400,250 V200 Q-60,120 200,206 Q420,130 640,200 Q900,130 1200,210 V260 Z" fill="#a3d977" />
      <rect x="-400" y="224" width={W + 800} height="700" fill="#86c26a" />
      <Tree x={90} y={270} s={0.8} />
      <Tree x={186} y={258} s={0.55} colour="#15803d" />
      <Tree x={520} y={262} s={0.6} />
      {/* road running away from us */}
      <polygon points="346,226 374,226 520,520 190,520" className="ws-road" />
      {[250, 372, 412, 456].map((y) => <rect key={y} x={358} y={y} width={2 + (y - 226) * 0.02} height={6 + (y - 226) * 0.08} fill="#f8fafc" />)}
      {/* cars that have already crossed */}
      {s.cars.filter((c) => c.y < ty - 8).map(car)}
      {/* track */}
      <rect x="-400" y={ty - 12} width={W + 800} height="26" fill="#a8a29e" />
      {Array.from({ length: 62 }, (_, i) => <rect key={i} x={i * 26 - 400} y={ty - 6} width="13" height="16" fill="#78350f" />)}
      <rect x="-400" y={ty - 4} width={W + 800} height="4" fill="#475569" />
      <rect x="-400" y={ty + 7} width={W + 800} height="4" fill="#475569" />
      {uses('train') && (
        <g>
          <rect x="37" y={ty - 2} width="6" height="40" fill="#475569" />
          <Sensor x={40} y={ty + 40} hit={!!cond.train} kind="beam" />
          <text x="44" y={ty + 72} textAnchor="middle" className="sp-label">Track sensor</text>
        </g>
      )}
      {s.train !== null && <Train front={s.train} y={ty + 4} t={s.t} reduced={reduced} />}
      {s.train !== null && s.train < 260 && <text x={Math.max(90, s.train - 30)} y={ty - 150} textAnchor="middle" className="ws-tag">Choo choo!</text>}
      {s.cars.filter((c) => c.y >= ty - 8 && c.y < 396).map(car)}
      {/* warning lights and the barrier */}
      {lamps(218)}
      {lamps(510)}
      <g transform={`translate(${TRAIN.road.from - 6},${ty + 62})`}>
        <rect x="-16" y="-20" width="32" height="54" rx="6" fill="#475569" />
        <g transform={`rotate(${-(1 - s.barrier) * 78})`}>
          <rect x="-34" y="-9" width="40" height="18" rx="4" fill="#334155" />
          <rect x="0" y="-7" width="252" height="14" rx="6" fill="#f8fafc" stroke="#7f1d1d" strokeWidth="2" />
          {[22, 72, 122, 172, 222].map((x) => <rect key={x} x={x} y="-6" width="24" height="12" fill="#dc2626" />)}
        </g>
        <circle r="7" fill="#facc15" />
        {hideOutputs && <Hidden x={0} y={-60} />}
      </g>
      {/* keeper's hut with the switch */}
      <g transform="translate(610,232)">
        <polygon points="-16,0 82,-44 180,0" fill="#9f1239" />
        <rect width="164" height="166" fill="#fef3c7" />
        <rect x="18" y="22" width="46" height="42" rx="4" fill="#bae6fd" stroke="#fff" strokeWidth="5" />
        <text x="110" y="24" textAnchor="middle" className="sp-label">Keeper</text>
      </g>
      <rect x="560" y="398" width="640" height="14" className="ws-pavement" />
      {uses('keeper') && <WallSwitch x={TRAIN.switchX + 26} y={306} scale={1.3} on={s.sw} label="Switch" pressed={k.pressT > 0} />}
      <Person x={k.x} y={404} scale={1.25} walking={!reduced && k.x !== k.goal} colour="#1d4ed8" hair="#7c2d12" flip={k.goal < k.x} arm={reaching ? 1 : 0}>
        <path d="M-13,-94 Q0,-112 13,-94 L21,-92 H-13 Z" fill="#1e3a8a" />
        <path d="M-11,-62 L11,-50 M-11,-50 L11,-62" stroke="#facc15" strokeWidth="3" />
      </Person>
      {s.cars.filter((c) => c.y >= 396).reverse().sort((a, b) => a.y - b.y).map(car)}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Castle rescue

function Dragon({ awake, t, reduced }: { awake: boolean; t: number; reduced: boolean }) {
  const breath = reduced ? 0 : Math.sin(t * (awake ? 5 : 1.8)) * 0.03;
  return (
    <g transform={`translate(${CASTLE.dragon},410) scale(1,${1 + breath})`}>
      <path d="M30,-10 Q82,-6 78,-46 l-9,-6 l16,-9 l7,16 l-7,-1 Q92,8 30,4 Z" fill="#15803d" />
      <path d="M8,-52 Q30,-104 62,-84 Q50,-76 54,-64 Q42,-68 40,-52 Q28,-58 20,-40 Z" fill="#f59e0b" />
      <ellipse cx="8" cy="-30" rx="50" ry="32" fill="#22c55e" />
      <ellipse cx="2" cy="-20" rx="32" ry="19" fill="#bbf7d0" />
      {[-12, 6, 24].map((x) => <path key={x} d={`M${x},${-60 + Math.abs(x - 4) * 0.25} l8,-13 l8,14 Z`} fill="#f97316" />)}
      <g transform={awake ? 'translate(-42,-66)' : 'translate(-48,-24)'}>
        <ellipse rx="30" ry="23" fill="#22c55e" />
        <ellipse cx="-20" cy="7" rx="16" ry="12" fill="#4ade80" />
        <circle cx="-27" cy="4" r="2" fill="#14532d" />
        <circle cx="-18" cy="3" r="2" fill="#14532d" />
        <path d="M6,-20 l6,-17 l8,14 Z M-10,-21 l1,-15 l9,13 Z" fill="#fde68a" />
        {awake ? (
          <>
            <circle cx="-3" cy="-7" r="8" fill="#fff" />
            <circle cx="-5" cy="-7" r="4" fill="#0f172a" />
          </>
        ) : (
          <path d="M-11,-6 q7,6 14,0" fill="none" stroke="#14532d" strokeWidth="3" strokeLinecap="round" />
        )}
      </g>
      {awake && [0, 1].map((i) => <circle key={i} cx={-82 - i * 15} cy={-62 - i * 9 - (reduced ? 0 : Math.sin(t * 3 + i) * 3)} r={7 + i * 4} fill="#cbd5e1" opacity="0.8" />)}
    </g>
  );
}

export function Castle({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<CastleState>) {
  const y = 410;
  const lift = hideOutputs ? 0 : s.door;
  const rescued = s.puppy === CASTLE.meet;
  const back = !outputs.door;
  const running = s.puppy < CASTLE.door && !rescued;
  const wobble = !reduced && s.stuck > 0 && s.stuck < 0.8 ? Math.sin(s.t * 40) * 1.5 : 0;
  const stone = (f: 'stoneA' | 'stoneB', letter: string) =>
    uses(f) && (
      <g transform={`translate(${CASTLE.stones[f]},${y})`}>
        {cond[f] && <ellipse cx="0" cy="-6" rx="72" ry="32" className="ws-stoneglow" />}
        <rect x="-52" y={cond[f] ? -3 : -10} width="104" height="16" rx="5" className={`ws-stone${cond[f] ? ' on' : ''}`} />
        <text x="0" y="38" textAnchor="middle" className="ws-stoneletter">{letter}</text>
      </g>
    );
  const friend = (f: 'stoneA' | 'stoneB') => {
    const at = { x: s.x[f], y: cond[f] ? y - 3 : y, scale: 1.12, walking: !reduced && s.x[f] !== s.goal[f], flip: s.goal[f] < s.x[f], wag: !reduced };
    return f === 'stoneA' ? (
      <Dog {...at} coat={COATS.bella}>
        {/* a bow */}
        <path d="M30,-66 l-13,-8 v14 Z M30,-66 l13,-8 v14 Z" fill="#ec4899" />
        <circle cx="30" cy="-66" r="4" fill="#be185d" />
      </Dog>
    ) : (
      <Dog {...at} coat={COATS.max}>
        {/* a bandana */}
        <path d="M18,-40 L42,-33 L24,-18 Z" fill="#0d9488" />
        <circle cx="37" cy="-55" r="6.5" fill="#f8fafc" />
        <circle cx="38" cy="-55" r="2.4" fill="#0f172a" />
      </Dog>
    );
  };
  return (
    <Svg
      label={`Castle hall. ${cond.stoneA ? 'Bella is on stone A.' : 'Stone A is empty.'} ${cond.stoneB ? 'Max is on stone B.' : 'Stone B is empty.'} ${uses('awake') ? `The dragon is ${cond.awake ? 'awake' : 'asleep'}.` : ''} Gate ${hideOutputs ? 'hidden' : s.door > 0.9 ? 'open' : s.door > 0 ? 'moving' : 'shut'}. Biscuit is ${s.puppy < CASTLE.door ? 'out' : 'in the cage'}.`}
      bg="#c7bfd6"
    >
      <rect x="-400" y="-400" width={W + 800} height="900" fill="#c7bfd6" />
      {/* stone blocks */}
      {Array.from({ length: 17 }, (_, r) =>
        Array.from({ length: 13 }, (_, c) => <rect key={`${r}-${c}`} x={c * 92 - 138 - (r % 2) * 46} y={(r - 8) * 46} width="88" height="42" rx="5" fill={(r * 3 + c * 5) % 7 < 2 ? '#b9b0cc' : '#d3ccdf'} />),
      )}
      {/* arched window */}
      <path d="M50,240 V130 a48,48 0 0 1 96,0 V240 Z" fill="#8ecdf7" stroke="#8b80a5" strokeWidth="9" />
      <clipPath id="ws-castlewin"><path d="M55,236 V130 a43,43 0 0 1 86,0 V236 Z" /></clipPath>
      <g clipPath="url(#ws-castlewin)">
        <Cloud x={70 + ((s.t * 8) % 120)} y={140} s={0.6} />
        <path d="M50,240 V212 Q90,184 150,214 V240 Z" fill="#86c26a" />
      </g>
      <path d="M98,84 V240 M50,176 H146" stroke="#8b80a5" strokeWidth="5" />
      {/* banners and torches */}
      {[[222, '#7c3aed'], [392, '#0d9488']].map(([x, c]) => (
        <g key={x} transform={`translate(${x},56)`}>
          <rect x="-8" y="-8" width="76" height="8" rx="4" fill="#ca8a04" />
          <path d="M0,0 H60 V124 L30,100 L0,124 Z" fill={c as string} />
          <path d="M30,28 l7,15 l16,2 l-12,11 l3,16 l-14,-8 l-14,8 l3,-16 l-12,-11 l16,-2 Z" fill="#fde047" />
        </g>
      ))}
      {[336, 478, 704].map((x) => (
        <g key={x} transform={`translate(${x},196)`}>
          <circle cx="0" cy="-20" r="36" fill="#fde68a" opacity="0.35" />
          <path d="M-6,0 L6,0 L3,36 H-3 Z" fill="#78350f" />
          <path d="M0,-36 Q17,-12 0,2 Q-17,-12 0,-36 Z" fill="#f97316" className={reduced ? '' : 'ws-flicker'} />
          <path d="M0,-22 Q8,-8 0,1 Q-8,-8 0,-22 Z" fill="#fde047" />
        </g>
      ))}
      <rect x="-400" y={y - 6} width={W + 800} height="500" fill="#8b80a5" />
      <rect x="-400" y={y - 6} width={W + 800} height="7" fill="#a89fc0" />
      {/* doorway: the cage behind, then the barred gate that lifts */}
      <g transform={`translate(${CASTLE.door},${y - 6})`}>
        <clipPath id="ws-castledoor"><path d="M-64,0 V-150 a64,58 0 0 1 128,0 V0 Z" /></clipPath>
        <path d="M-78,0 V-152 a78,72 0 0 1 156,0 V0 Z" fill="#6b6085" />
        <g clipPath="url(#ws-castledoor)">
          <rect x="-70" y="-220" width="140" height="220" fill="#8f86a8" />
          <circle cx="0" cy="-70" r="86" fill="#c9bfe0" />
          <rect x="-70" y="-14" width="140" height="14" fill="#d6b48a" />
          {s.puppy === CASTLE.door && <Dog x={2} y={-6} scale={1} flip walking={false} wag={!reduced} coat={COATS.biscuit} />}
          <g transform={`translate(${wobble},${-lift * 192})`}>
            {/* bars, so Biscuit can always be seen */}
            {[-55, -33, -11, 11, 33, 55].map((x) => <path key={x} d={`M${x - 4},-212 V-10 L${x},0 L${x + 4},-10 V-212 Z`} fill="#475569" />)}
            {[-160, -104, -26].map((h) => <rect key={h} x="-66" y={h} width="132" height="9" fill="#334155" />)}
            <rect x="-13" y="-114" width="26" height="24" rx="5" fill="#fbbf24" stroke="#b45309" strokeWidth="2" />
            <circle cx="0" cy="-104" r="3.5" fill="#78350f" />
            <path d="M0,-103 v7" stroke="#78350f" strokeWidth="3" />
          </g>
        </g>
        {hideOutputs && <Hidden x={0} y={-160} />}
      </g>
      {stone('stoneA', 'A')}
      {stone('stoneB', 'B')}
      {uses('awake') && (
        <>
          <Dragon awake={!!cond.awake} t={s.t} reduced={reduced} />
          <Sensor x={746} y={262} hit={!!cond.awake} kind="pir" label="Dragon sensor" />
          {!cond.awake && (
            <g className="ws-zzz">
              <text x="640" y="352" className="ws-tag">z</text>
              <text x="654" y="334" className="ws-tag">Z</text>
            </g>
          )}
        </>
      )}
      {s.puppy < CASTLE.door && <Dog x={s.puppy} y={y - 6 + 32 * Math.min(1, (CASTLE.door - s.puppy) / 45)} scale={1} flip={!back} walking={running && !reduced} wag={!reduced} coat={COATS.biscuit} />}
      {friend('stoneA')}
      {friend('stoneB')}
      {s.puppy === CASTLE.door && lift < 0.2 && <text x={CASTLE.door} y="176" textAnchor="middle" className="ws-tag">Woof! Help!</text>}
      {rescued && !reduced && Array.from({ length: 14 }, (_, i) => <rect key={i} x={250 + ((i * 47) % 330)} y={150 + ((i * 61) % 170)} width="8" height="8" rx="2" transform={`rotate(${i * 31} ${250 + ((i * 47) % 330)} ${150 + ((i * 61) % 170)})`} fill={['#f472b6', '#facc15', '#34d399', '#60a5fa'][i % 4]} />)}
      {rescued && <text x="400" y="290" textAnchor="middle" className="ws-tag">Woof woof!</text>}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Corridor at night

export function Corridor({ state: s, outputs, cond, uses, hideOutputs, reduced }: SceneProps<CorridorState>) {
  const y = 404;
  const lit = !!outputs.led && !hideOutputs;
  const lampX = 405;
  const door = (x: number, label: string, colour: string) => (
    <g transform={`translate(${x},${y})`}>
      <rect x="-62" y="-248" width="124" height="248" rx="4" fill="#f5efe6" />
      <rect x="-52" y="-238" width="104" height="238" fill={colour} />
      <rect x="-38" y="-222" width="76" height="86" rx="4" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="4" />
      <rect x="-38" y="-118" width="76" height="96" rx="4" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="4" />
      <circle cx="38" cy="-122" r="6" fill="#fbbf24" />
      <rect x="-44" y="-196" width="88" height="28" rx="6" fill="#fffbeb" />
      <text x="0" y="-177" textAnchor="middle" className="sp-label">{label}</text>
    </g>
  );
  const walking = !reduced && s.child.x !== s.child.goal;
  return (
    <Svg label={`Corridor at night. ${cond.motion ? 'Someone is moving in the corridor.' : 'Nobody is in the corridor.'} LED night-light ${hideOutputs ? 'hidden' : lit ? 'on' : 'off'}.`} bg="#8fa3cf">
      <rect x="-400" y="-400" width={W + 800} height="900" fill="#b9c4e6" />
      {Array.from({ length: 34 }, (_, i) => <rect key={i} x={i * 48 - 400} y="-400" width="22" height="900" fill="#c7d0ec" />)}
      <rect x="-400" y="300" width={W + 800} height={y - 300} fill="#eef1fa" />
      <rect x="-400" y="296" width={W + 800} height="8" fill="#fff" />
      {/* moonlit window */}
      <g transform="translate(215,96)">
        <rect width="112" height="136" rx="6" fill="#14203a" />
        <circle cx="76" cy="40" r="17" fill="#f8f1d4" />
        <circle cx="84" cy="35" r="14" fill="#14203a" />
        {[[22, 26], [34, 92], [88, 98], [16, 62]].map(([a, b]) => <circle key={b} cx={a} cy={b} r="2" fill="#fff" />)}
        <path d="M56,0 V136 M0,68 H112" stroke="#fff" strokeWidth="6" />
        <rect width="112" height="136" rx="6" fill="none" stroke="#fff" strokeWidth="9" />
      </g>
      {/* family picture */}
      <g transform="translate(476,112)">
        <rect width="104" height="80" rx="4" fill="#fffbeb" stroke="#92400e" strokeWidth="7" />
        <path d="M8,72 Q36,34 58,60 Q76,40 96,72 Z" fill="#65a30d" />
        <circle cx="76" cy="26" r="9" fill="#f59e0b" />
      </g>
      {door(CORRIDOR.bed - 10, 'Bedroom', '#7c3aed')}
      {door(CORRIDOR.bath + 10, 'Bathroom', '#0d9488')}
      {/* floor and rug */}
      <rect x="-400" y={y - 8} width={W + 800} height="8" fill="#fff" />
      <rect x="-400" y={y} width={W + 800} height="500" fill="#a16207" />
      {Array.from({ length: 18 }, (_, i) => <line key={i} x1={i * 90 - 400} y1={y} x2={i * 90 - 440} y2="500" stroke="#854d0e" strokeWidth="2" />)}
      <path d={`M190,${y + 6} H620 L640,${y + 46} H170 Z`} fill="#be185d" />
      <path d={`M204,${y + 13} H606 L618,${y + 39} H192 Z`} fill="none" stroke="#fbcfe8" strokeWidth="3" />
      {/* the pool of light, behind the people so they stay clear */}
      <defs>
        <radialGradient id="ws-ledpool" gradientUnits="userSpaceOnUse" cx={lampX} cy="270" r="380">
          <stop offset="0" stopColor="#fff3b0" stopOpacity="0.85" />
          <stop offset="0.5" stopColor="#fde68a" stopOpacity="0.3" />
          <stop offset="1" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="-400" y="-400" width={W + 800} height="1000" fill="url(#ws-ledpool)" opacity={lit ? 1 : 0} className="ws-fade" pointerEvents="none" />
      {/* a toy brick somebody forgot */}
      <g transform={`translate(${CORRIDOR.brick},${y + 18})`}>
        <rect x="-13" y="-13" width="26" height="14" rx="2" fill="#ef4444" />
        <rect x="-9" y="-18" width="7" height="6" rx="1" fill="#ef4444" />
        <rect x="3" y="-18" width="7" height="6" rx="1" fill="#ef4444" />
      </g>
      {s.cat !== null && <Cat x={s.cat} y={y + 22} scale={1.1} walking={!reduced} />}
      <Person x={s.child.x} y={y + 22} scale={1.35} walking={walking} colour="#38bdf8" hair="#1c1917" skin="#8d5524" legs="#38bdf8" flip={s.child.goal < s.child.x}>
        <path d="M-7,-62 h3 M3,-56 h3 M-5,-46 h3" stroke="#fde047" strokeWidth="4" strokeLinecap="round" />
      </Person>
      {/* the night */}
      <rect x="-400" y="-400" width={W + 800} height="1000" fill="#0b1230" opacity={lit ? 0.06 : 0.58} className="ws-fade" pointerEvents="none" />
      {uses('motion') && <path d={`M${lampX},118 L${CORRIDOR.zone.from},${y} L${CORRIDOR.zone.to},${y} Z`} className={`ws-zone${cond.motion ? ' hit' : ''}`} />}
      {uses('motion') && <Sensor x={lampX} y={112} hit={!!cond.motion} kind="pir" label="Movement sensor" />}
      {/* dome-shaped LED night-light */}
      <g transform={`translate(${lampX},274)`}>
        <rect x="-42" y="0" width="84" height="11" rx="5" fill="#64748b" />
        <path d="M-34,0 a34,34 0 0 1 68,0 Z" className={`ws-nightled${lit ? ' on' : ''}`} />
        <text y="-44" textAnchor="middle" className="sp-label">LED night-light</text>
        {hideOutputs && <Hidden x={0} y={-4} />}
      </g>
      {s.ouch > 0 && <text x={s.child.x} y={y - 136} textAnchor="middle" className="ws-tag">Ouch!</text>}
    </Svg>
  );
}
