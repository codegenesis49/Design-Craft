// Junction scene for CodeCraft. Draws only the state replayed from the
// program's trace: the lights, cars waiting on the sensor loop and cars
// that drove through on green.
import type { State } from './traffic';

export function Junction({
  state,
  waiting,
  passing,
  sensing,
  clock,
}: {
  state: State;
  /** Cars queued at the stop line. */
  waiting: number;
  /** Keys of cars currently driving through (animate once each). */
  passing: string[];
  sensing: boolean;
  clock: string;
}) {
  const red = state === 'R' || state === 'RA' || state === 'conflict';
  const amber = state === 'RA' || state === 'A';
  const green = state === 'G' || state === 'conflict';
  return (
    <svg viewBox="0 0 640 260" className="cc-junction" role="img" aria-label={`Traffic light showing ${[red && 'red', amber && 'amber', green && 'green'].filter(Boolean).join(' and ') || 'nothing'}. ${waiting} car${waiting === 1 ? '' : 's'} waiting.`}>
      <rect width="640" height="260" className="cc-j-sky" />
      <rect y="170" width="640" height="70" className="cc-j-road" />
      <rect y="166" width="640" height="6" className="cc-j-kerb" />
      {[30, 150, 390, 510].map((x) => (
        <rect key={x} x={x} y="203" width="60" height="4" className="cc-j-lane" />
      ))}
      <rect x="276" y="172" width="8" height="66" className="cc-j-stop" />
      <rect x="196" y="230" width="76" height="6" rx="3" className={`cc-j-loop${sensing ? ' on' : ''}`} />
      {/* traffic light */}
      <rect x="300" y="70" width="8" height="100" className="cc-j-pole" />
      <rect x="282" y="10" width="44" height="110" rx="10" className="cc-j-head" />
      <circle cx="304" cy="32" r="13" className={`cc-j-lamp red${red ? ' on' : ''}`} />
      <circle cx="304" cy="65" r="13" className={`cc-j-lamp amber${amber ? ' on' : ''}`} />
      <circle cx="304" cy="98" r="13" className={`cc-j-lamp green${green ? ' on' : ''}`} />
      {Array.from({ length: Math.min(waiting, 3) }, (_, i) => (
        <Car key={`w${i}`} x={196 - i * 84} />
      ))}
      {passing.map((k) => (
        <g key={k} className="cc-j-drive">
          <Car x={196} />
        </g>
      ))}
      <text x="620" y="30" textAnchor="end" className="cc-j-clock">
        {clock}
      </text>
    </svg>
  );
}

function Car({ x }: { x: number }) {
  return (
    <g transform={`translate(${x},180)`}>
      <rect x="0" y="10" width="74" height="22" rx="6" className="cc-j-car" />
      <path d="M14,10 L24,-4 H52 L62,10 Z" className="cc-j-car" />
      <path d="M27,0 H38 V9 H21 Z M42,0 H50 L56,9 H42 Z" className="cc-j-window" />
      <circle cx="18" cy="34" r="7" className="cc-j-wheel" />
      <circle cx="56" cy="34" r="7" className="cc-j-wheel" />
    </g>
  );
}
