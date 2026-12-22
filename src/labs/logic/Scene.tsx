// Animated scenario scenes. Each scene only draws state it is given: the
// sensor values (env) and whether the output is on, which come from the
// settled circuit. Nothing here decides the logic.
import { useEffect, useRef, useState } from 'react';
import { usePrefs } from '../shell';
import type { LogicScenario } from './scenarios';

type Props = {
  scenario: LogicScenario;
  env: Record<string, boolean>;
  on: boolean;
  setVar: (id: string, value: boolean) => void;
};

// The motion sensor on the pole looks down and to the left, towards the cat
// as it approaches (it walks left to right), and covers the pavement under
// the lamp. The same numbers drive the drawing and the detection.
const BEAM = [170, 420];

function Cat({ x, walking, flip }: { x: number; walking: boolean; flip?: boolean }) {
  return (
    <g transform={`translate(${x},226)${flip ? ' scale(-1,1)' : ''}`} className={`sc-cat${walking ? ' walking' : ''}`}>
      <path className="sc-cat-tail" d="M-30,-8 C-52,-18 -50,-44 -40,-50" />
      <ellipse cx="0" cy="-10" rx="30" ry="15" className="sc-cat-body" />
      <g className="sc-leg a"><rect x="-22" y="-2" width="7" height="18" rx="3" className="sc-cat-body" /></g>
      <g className="sc-leg b"><rect x="-8" y="-2" width="7" height="18" rx="3" className="sc-cat-body" /></g>
      <g className="sc-leg a"><rect x="8" y="-2" width="7" height="18" rx="3" className="sc-cat-body" /></g>
      <g className="sc-leg b"><rect x="18" y="-2" width="7" height="18" rx="3" className="sc-cat-body" /></g>
      <circle cx="30" cy="-24" r="13" className="sc-cat-body" />
      <path d="M21,-33 L24,-48 L32,-36 Z M33,-36 L40,-48 L41,-31 Z" className="sc-cat-body" />
      <circle cx="35" cy="-26" r="2" className="sc-cat-eye" />
    </g>
  );
}

function Streetlight({ env, on, setVar }: Props) {
  const { reduced } = usePrefs();
  const [walking, setWalking] = useState(false);
  const [x, setX] = useState(80);
  const frame = useRef(0);
  const inBeam = (v: number) => v >= BEAM[0] && v <= BEAM[1];

  // Cat position follows the motion value when it is set by a test row.
  useEffect(() => {
    if (walking) return;
    setX(env.motion ? 300 : 80);
  }, [env.motion, walking]);

  const walk = () => {
    cancelAnimationFrame(frame.current);
    if (reduced) {
      // Reduced motion: three still positions instead of a walk.
      setWalking(true);
      setX(300);
      setVar('motion', true);
      setTimeout(() => {
        setX(880);
        setVar('motion', false);
        setWalking(false);
      }, 1600);
      return;
    }
    setWalking(true);
    const start = performance.now();
    let last = env.motion;
    const step = (now: number) => {
      const v = -60 + (now - start) * 0.16;
      setX(v);
      const m = inBeam(v);
      if (m !== last) {
        last = m;
        setVar('motion', m);
      }
      if (v < 880) frame.current = requestAnimationFrame(step);
      else setWalking(false);
    };
    frame.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const dark = env.dark;
  const detected = env.motion;
  return (
    <div className="sc-wrap">
      <div className="sc-stage" style={{ background: dark ? '#141f38' : '#8ecdf7' }}>
      <svg viewBox="0 0 800 300" preserveAspectRatio="xMidYMid meet" className={`sc ${dark ? 'night' : 'day'}`} role="img" aria-label={`Street scene. ${dark ? 'Night' : 'Day'}. ${detected ? 'Cat detected under the sensor.' : 'No movement.'} Streetlight ${on ? 'on' : 'off'}.`}>
        <defs>
          <linearGradient id="sc-cone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff3b0" stopOpacity="0.7" />
            <stop offset="1" stopColor="#fff3b0" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        <rect width="800" height="300" className="sc-sky" />
        <g className="sc-stars" opacity={dark ? 1 : 0}>
          {[[60, 30], [210, 60], [330, 22], [470, 40], [610, 70], [720, 28], [150, 95], [540, 110]].map(([a, c]) => (
            <circle key={a} cx={a} cy={c} r="2" fill="#fff" />
          ))}
        </g>
        {dark ? (
          <path d="M690,40 a30,30 0 1 0 36,44 a24,24 0 1 1 -36,-44 Z" fill="#fbe7a6" />
        ) : (
          <circle cx="700" cy="60" r="28" fill="#ffd34d" />
        )}
        {[[20, 120, 130, 130], [160, 150, 110, 100], [300, 105, 150, 145], [480, 140, 120, 110], [630, 125, 150, 125]].map(([bx, by, bw, bh], i) => (
          <g key={i}>
            <rect x={bx} y={by} width={bw} height={bh} className="sc-building" />
            {[0, 1].map((r) =>
              [0, 1, 2].map((c) => (
                <rect key={`${r}${c}`} x={bx + 18 + c * 36} y={by + 18 + r * 40} width="16" height="22" className={`sc-win${dark && (i + r + c) % 3 ? ' lit' : ''}`} />
              )),
            )}
          </g>
        ))}
        <rect y="250" width="800" height="12" className="sc-pavement" />
        <rect y="262" width="800" height="38" className="sc-road" />
        {[40, 180, 320, 460, 600, 740].map((d) => (
          <rect key={d} x={d} y="279" width="60" height="4" className="sc-lane" />
        ))}
        {/* light cone */}
        <g className="sc-light" opacity={on ? 1 : 0}>
          <polygon points="345,92 395,92 470,258 250,258" fill="url(#sc-cone)" />
          <ellipse cx="360" cy="256" rx="130" ry="10" fill="#fff3b0" opacity="0.45" />
        </g>
        {/* detection beam */}
        <g className={`sc-beam${detected ? ' hit' : ''}`}>
          <line x1="396" y1="128" x2={BEAM[0]} y2="250" />
          <line x1="396" y1="128" x2={BEAM[1]} y2="250" />
        </g>
        <path d="M400,250 V96 Q400,76 380,76 H350" className="sc-post" />
        <rect x="330" y="72" width="50" height="22" rx="10" className={`sc-lamp${on ? ' on' : ''}`} />
        <rect x="394" y="120" width="16" height="12" rx="4" className={`sc-sensor${detected ? ' hit' : ''}`} />
        <circle cx="356" cy="68" r="5" className={`sc-ldr${dark ? ' hit' : ''}`} />
        <Cat x={x} walking={walking && !reduced} />
        <g transform="translate(690,250)">
          <circle r="7" cx="0" cy="-20" className={`sc-state-dot${on ? ' on' : ''}`} />
          <text x="14" y="-14" className="sc-state">
            {on ? 'ON' : 'OFF'}
          </text>
        </g>
      </svg>
      </div>
      <div className="sc-controls">
        <button className="lx-btn sm" aria-pressed={dark} onClick={() => setVar('dark', !dark)}>
          {dark ? 'Make it daytime' : 'Make it night-time'}
        </button>
        <button className="lx-btn sm" onClick={walk} disabled={walking}>
          {walking ? 'Cat walking…' : 'Walk the cat past'}
        </button>
        <button className="lx-btn ghost sm" aria-pressed={detected} disabled={walking} onClick={() => setVar('motion', !detected)}>
          {detected ? 'Move the cat away' : 'Keep the cat under the sensor'}
        </button>
      </div>
    </div>
  );
}

function Simple({ scenario, env, on, setVar }: Props) {
  const v = env;
  const s = scenario.scene;
  return (
    <div className="sc-wrap">
      <svg viewBox="0 0 800 300" preserveAspectRatio="xMidYMid meet" className={`sc simple ${s}`} role="img" aria-label={`${scenario.activity.title}. ${scenario.output.label} ${on ? scenario.output.on : scenario.output.off}.`}>
        <rect width="800" height="300" className="sc-sky" />
        {s === 'alarm' && (
          <g>
            <polygon points="260,130 400,40 540,130" className="sc-roof" />
            <rect x="280" y="130" width="240" height="140" className="sc-building" />
            <rect x="310" y="160" width="70" height="60" className={`sc-win${v.open ? ' open' : ''}`} />
            <rect x="420" y="190" width="60" height="80" className="sc-door" />
            <g className={`sc-siren${on ? ' on' : ''}`}>
              <rect x="470" y="140" width="34" height="24" rx="6" />
              <path d="M520,140 l26,-12 M520,152 h30 M520,164 l26,12" />
            </g>
            {v.motion && <circle cx="345" cy="245" r="14" className="sc-person" />}
            <text x="290" y="290" className="sc-caption">{v.armed ? 'Alarm set' : 'Alarm not set'}</text>
          </g>
        )}
        {s === 'door' && (
          <g>
            <rect x="200" y="60" width="400" height="210" className="sc-building" />
            <rect x="300" y="110" width="200" height="160" className="sc-frame" />
            <rect x={on ? 230 : 300} y="112" width="100" height="158" className="sc-glass" />
            <rect x={on ? 470 : 400} y="112" width="100" height="158" className="sc-glass" />
            <text x="400" y="96" textAnchor="middle" className="sc-caption">{v.locked ? 'CLOSED · night lock on' : 'OPEN FOR CUSTOMERS'}</text>
            <g transform={`translate(${v.near ? 400 : 680},270)`} className="sc-shopper">
              <circle cy="-90" r="14" />
              <rect x="-14" y="-74" width="28" height="56" rx="10" />
              <rect x="-12" y="-20" width="9" height="20" />
              <rect x="3" y="-20" width="9" height="20" />
            </g>
          </g>
        )}
        {s === 'machine' && (
          <g>
            <rect x="300" y="60" width="200" height="40" className="sc-building" />
            <rect x="390" y="100" width="20" height={on ? 110 : 50} className={`sc-ram${on ? ' on' : ''}`} />
            <rect x="320" y="230" width="160" height="30" className="sc-building" />
            {(['keyA', 'keyB'] as const).map((k, i) => (
              <g key={k} transform={`translate(${170 + i * 460},170)`} className={`sc-key${v[k] ? ' on' : ''}`}>
                <circle r="26" />
                <rect x="-4" y="-18" width="8" height="36" rx="3" transform={`rotate(${v[k] ? 90 : 0})`} />
                <text y="50" textAnchor="middle" className="sc-caption">{i ? 'Key B' : 'Key A'}</text>
              </g>
            ))}
            <text x="400" y="290" textAnchor="middle" className="sc-caption">{on ? 'Press running' : 'Press stopped'}</text>
          </g>
        )}
        {s === 'greenhouse' && (
          <g>
            {v.rain && [120, 220, 320, 440, 560, 660].map((d) => <line key={d} x1={d} y1="20" x2={d - 10} y2="60" className="sc-rain" />)}
            {!v.rain && <circle cx="680" cy="60" r="28" fill="#ffd34d" />}
            <polygon points="220,130 400,60 580,130" className="sc-glassroof" />
            <polygon points="400,60 580,130 580,130" />
            <rect x="220" y="130" width="360" height="140" className="sc-glass" />
            <rect x="400" y="62" width="110" height="10" transform={`rotate(${on ? -28 : 21} 400 62)`} className="sc-vent" />
            {[270, 340, 410, 480].map((p) => (
              <path key={p} d={`M${p},270 v-40 m0,10 q-18,-6 -22,-22 m22,30 q18,-6 22,-24`} className="sc-plant" />
            ))}
            <text x="240" y="290" className="sc-caption">{v.hot ? 'Too hot inside' : 'Comfortable'} · {v.rain ? 'Raining' : 'Dry'}</text>
          </g>
        )}
        <g transform="translate(690,272)">
          <circle r="7" cx="0" cy="-6" className={`sc-state-dot${on ? ' on' : ''}`} />
          <text x="14" y="0" className="sc-state">{on ? 'ON' : 'OFF'}</text>
        </g>
      </svg>
      <div className="sc-controls">
        {scenario.variables.map((x) => (
          <button key={x.id} className="lx-btn sm" aria-pressed={!!v[x.id]} onClick={() => setVar(x.id, !v[x.id])}>
            {x.label}: {v[x.id] ? x.on : x.off}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Scene(p: Props) {
  return p.scenario.scene === 'streetlight' ? <Streetlight {...p} /> : <Simple {...p} />;
}
