// The stage shared by every LogicCraft scene: its props, frame and sky.
import type { ReactNode } from 'react';
import type { Outputs } from './kit';
import { Cloud, Rain, mix } from './sprites';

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

export const W = 800;
export const H = 480;

export function Svg({ label, children, bg }: { label: string; children: ReactNode; bg: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ws-svg" role="img" aria-label={label} preserveAspectRatio="xMidYMax meet" style={{ background: bg }}>
      {children}
    </svg>
  );
}

export const Hidden = ({ x, y }: { x: number; y: number }) => (
  <text x={x} y={y} textAnchor="middle" className="ws-hidden">
    ?
  </text>
);

/** Sky with sun, moon, stars and drifting clouds; `night` from 0 (day) to 1. */
export function Sky({ night, t, rain = false, ground = 400 }: { night: number; t: number; rain?: boolean; ground?: number }) {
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
