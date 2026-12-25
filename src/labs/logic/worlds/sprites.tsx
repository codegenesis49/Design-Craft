// Shared, original characters and props for the LogicCraft scenes. Feet sit
// at (0,0) so a sprite is placed with translate(x, groundY). Walking motion is
// CSS (switched off with reduced motion); wheels turn with the distance
// travelled, so they stay in step with the world clock.
import type { CSSProperties, ReactNode } from 'react';

export const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  const k = Math.max(0, Math.min(1, t));
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')})`;
};

type At = { x: number; y: number; walking?: boolean; flip?: boolean; scale?: number };
const place = ({ x, y, flip, scale = 1 }: At) => `translate(${x},${y}) scale(${flip ? -scale : scale},${scale})`;

export function Cat({ walking = true, ...p }: At) {
  return (
    <g transform={place(p)} className={`sp-cat${walking ? ' walking' : ''}`}>
      <path className="sp-cat-tail" d="M-24,-22 C-42,-30 -44,-50 -34,-58" />
      <g className="sp-leg a"><rect x="-19" y="-16" width="6" height="16" rx="3" /></g>
      <g className="sp-leg b"><rect x="-9" y="-16" width="6" height="16" rx="3" /></g>
      <g className="sp-leg b"><rect x="7" y="-16" width="6" height="16" rx="3" /></g>
      <g className="sp-leg a"><rect x="15" y="-16" width="6" height="16" rx="3" /></g>
      <ellipse cx="0" cy="-24" rx="26" ry="12" className="sp-cat-body" />
      <circle cx="26" cy="-35" r="11" className="sp-cat-body" />
      <path d="M18,-43 L21,-56 L28,-46 Z M29,-46 L35,-56 L36,-42 Z" className="sp-cat-body" />
      <circle cx="30" cy="-37" r="1.8" className="sp-eye" />
      <path d="M-6,-30 q4,-4 8,0 M4,-31 q4,-4 8,0" className="sp-stripe" />
    </g>
  );
}

export function Person({ walking = true, colour = '#2563eb', hair = '#3b2a1e', skin = '#f2c9a0', legs = '#334155', bags = false, arm = 0, children, ...p }: At & { colour?: string; hair?: string; skin?: string; legs?: string; bags?: boolean; arm?: number; children?: ReactNode }) {
  return (
    <g transform={place(p)} className={`sp-person${walking ? ' walking' : ''}`}>
      <g className="sp-leg a"><rect x="-7" y="-34" width="8" height="34" rx="3.5" fill={legs} /></g>
      <g className="sp-leg b"><rect x="0" y="-34" width="8" height="34" rx="3.5" fill={legs} /></g>
      <rect x="-11" y="-74" width="22" height="44" rx="9" fill={colour} />
      {/* Reaching arm: 0 down, 1 raised forward (pressing a switch). */}
      <g transform={`rotate(${-arm * 80} 6 -68)`}>
        <rect x="2" y="-70" width="7" height="30" rx="3.5" fill={colour} style={{ filter: 'brightness(0.85)' }} />
        <circle cx="5.5" cy="-40" r="4" fill={skin} />
      </g>
      {bags && (
        <g>
          <path d="M8,-44 q8,-10 16,0" fill="none" stroke="#7c2d12" strokeWidth="2" />
          <rect x="6" y="-44" width="20" height="22" rx="3" fill="#f59e0b" />
          <path d="M12,-40 h8" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      <circle cx="0" cy="-86" r="11" fill={skin} />
      <path d="M-11,-90 Q0,-104 11,-90 L11,-94 Q0,-106 -11,-94 Z" fill={hair} />
      <circle cx="5" cy="-87" r="1.4" className="sp-eye" />
      {children}
    </g>
  );
}

export function Cyclist({ x, y, travelled }: { x: number; y: number; travelled: number }) {
  const turn = ((travelled / 15) * 180) / Math.PI;
  const wheel = (cx: number) => (
    <g transform={`translate(${cx},-15) rotate(${turn})`} className="sp-wheel">
      <circle r="15" />
      <line x1="-15" y1="0" x2="15" y2="0" />
      <line x1="0" y1="-15" x2="0" y2="15" />
      <line x1="-10.6" y1="-10.6" x2="10.6" y2="10.6" />
    </g>
  );
  return (
    <g transform={`translate(${x},${y})`} className="sp-bike">
      {wheel(-24)}
      {wheel(26)}
      <path d="M-24,-15 L-4,-38 L20,-38 L26,-15 M-4,-38 L4,-15 L-24,-15 M20,-38 L22,-47" className="sp-frame" />
      <rect x="-12" y="-80" width="17" height="34" rx="7" fill="#16a34a" transform="rotate(16 -4 -62)" />
      <path d="M2,-60 L20,-46" stroke="#16a34a" strokeWidth="6" strokeLinecap="round" />
      <path d="M-4,-46 L2,-24" stroke="#334155" strokeWidth="6" strokeLinecap="round" />
      <circle cx="4" cy="-88" r="10" fill="#f2c9a0" />
      <path d="M-7,-92 Q4,-106 16,-92 Z" fill="#e11d48" />
    </g>
  );
}

export function Car({ x, y, colour = '#2563eb', lights = false, scale = 1, flip = false }: { x: number; y: number; colour?: string; lights?: boolean; scale?: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x},${y}) scale(${flip ? -scale : scale},${scale})`} className="sp-car">
      {lights && <polygon points="62,-24 150,-36 150,-4 62,-14" className="sp-headbeam" />}
      <path d="M-62,-12 V-28 Q-58,-36 -40,-38 L-24,-56 Q-18,-62 -4,-62 H24 Q34,-62 42,-52 L52,-38 Q64,-36 64,-26 V-12 Z" fill={colour} />
      <path d="M-20,-40 L-8,-55 H8 V-40 Z M14,-40 V-55 H24 Q30,-55 36,-46 L40,-40 Z" className="sp-glass" />
      <rect x="56" y="-30" width="8" height="6" rx="2" fill={lights ? '#fde68a' : '#e2e8f0'} />
      <circle cx="-36" cy="-10" r="11" className="sp-tyre" />
      <circle cx="38" cy="-10" r="11" className="sp-tyre" />
    </g>
  );
}

/** Top-down car for the crossing and railway scenes, facing +x (rotate to turn). */
export function CarTop({ x, y, rot = 0, colour = '#2563eb' }: { x: number; y: number; rot?: number; colour?: string }) {
  return (
    <g transform={`translate(${x},${y}) rotate(${rot})`} className="sp-cartop">
      <rect x="-30" y="-16" width="60" height="32" rx="9" fill={colour} />
      <rect x="-12" y="-13" width="22" height="26" rx="5" className="sp-glass" />
      <rect x="26" y="-14" width="4" height="7" rx="2" fill="#fde68a" />
      <rect x="26" y="7" width="4" height="7" rx="2" fill="#fde68a" />
    </g>
  );
}

export type Coat = { body: string; ear: string; snout: string; collar: string };

export function Dog({ walking, wag = true, eating = false, coat, children, ...p }: At & { wag?: boolean; eating?: boolean; coat?: Coat; children?: ReactNode }) {
  const colours = coat && ({ '--dog-body': coat.body, '--dog-ear': coat.ear, '--dog-snout': coat.snout } as CSSProperties);
  return (
    <g transform={place(p)} className={`sp-dog${walking ? ' walking' : ''}${wag ? ' wag' : ''}${eating ? ' eating' : ''}`} style={colours}>
      <path className="sp-dog-tail" d="M-30,-40 q-16,-10 -14,-26" />
      <g className="sp-leg a"><rect x="-24" y="-22" width="8" height="22" rx="3" /></g>
      <g className="sp-leg b"><rect x="-12" y="-22" width="8" height="22" rx="3" /></g>
      <g className="sp-leg b"><rect x="10" y="-22" width="8" height="22" rx="3" /></g>
      <g className="sp-leg a"><rect x="20" y="-22" width="8" height="22" rx="3" /></g>
      <ellipse cx="0" cy="-34" rx="34" ry="16" className="sp-dog-body" />
      <g className="sp-dog-head">
        <circle cx="34" cy="-50" r="15" className="sp-dog-body" />
        <ellipse cx="47" cy="-44" rx="10" ry="7" className="sp-dog-snout" />
        <circle cx="55" cy="-46" r="3" className="sp-eye" />
        <circle cx="37" cy="-55" r="2" className="sp-eye" />
        <path d="M24,-60 q-10,10 -4,24 q8,-4 10,-18 Z" className="sp-dog-ear" />
        {children}
      </g>
      <rect x="22" y="-42" width="6" height="8" rx="2" fill={coat?.collar ?? '#dc2626'} />
    </g>
  );
}

export function Cloud({ x, y, s = 1, opacity = 0.9 }: { x: number; y: number; s?: number; opacity?: number }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`} opacity={opacity} className="sp-cloud">
      <ellipse cx="0" cy="0" rx="42" ry="15" />
      <ellipse cx="26" cy="-9" rx="27" ry="15" />
      <ellipse cx="-22" cy="-5" rx="21" ry="12" />
    </g>
  );
}

export function Rain({ x0 = 0, x1 = 800, y0 = 0, y1 = 400, t, n = 26 }: { x0?: number; x1?: number; y0?: number; y1?: number; t: number; n?: number }) {
  const h = y1 - y0;
  return (
    <g className="sp-rain">
      {Array.from({ length: n }, (_, i) => {
        const x = x0 + ((i * 97) % (x1 - x0));
        const y = y0 + ((i * 53 + t * 420) % h);
        return <line key={i} x1={x} y1={y} x2={x - 6} y2={y + 16} />;
      })}
    </g>
  );
}

/** A real-looking wall rocker switch on a plate. */
export function WallSwitch({ x, y, on, label, pressed, scale = 1 }: { x: number; y: number; on: boolean; label?: string; pressed?: boolean; scale?: number }) {
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`} className={`sp-wallswitch${on ? ' on' : ''}${pressed ? ' pressed' : ''}`}>
      <rect x="-20" y="-26" width="40" height="52" rx="6" className="sp-plate" />
      <rect x="-9" y="-16" width="18" height="32" rx="3" className="sp-rocker-well" />
      <rect x="-8" y={on ? -15 : -1} width="16" height="16" rx="3" className="sp-rocker" />
      <circle cx="0" cy="-21" r="2.2" className="sp-indicator" />
      {label && (
        <text y="42" textAnchor="middle" className="sp-label">
          {label}
        </text>
      )}
    </g>
  );
}

export function Sensor({ x, y, hit, kind = 'pir', label }: { x: number; y: number; hit: boolean; kind?: 'pir' | 'ldr' | 'rain' | 'thermo' | 'soil' | 'beam'; label?: string }) {
  return (
    <g transform={`translate(${x},${y})`} className={`sp-sensor ${kind}${hit ? ' hit' : ''}`}>
      {kind === 'pir' ? (
        <>
          <rect x="-11" y="-8" width="22" height="16" rx="5" className="sp-sensor-box" />
          <circle cx="0" cy="2" r="6" className="sp-dome" />
        </>
      ) : (
        <>
          <rect x="-9" y="-9" width="18" height="18" rx="5" className="sp-sensor-box" />
          <circle cx="0" cy="0" r="4.5" className="sp-dome" />
        </>
      )}
      <circle cx="9" cy="-8" r="3" className="sp-sensor-led" />
      {label && (
        <text y="-16" textAnchor="middle" className="sp-label">
          {label}
        </text>
      )}
    </g>
  );
}
