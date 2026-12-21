// Small accessible SVG time chart for day-long simulations.
export type Series = { id: string; label: string; color: string; values: number[] };

export function DayChart({
  times,
  series,
  bands = [],
  bars = [],
  min,
  max,
  cursor,
  unit,
  label,
}: {
  times: number[];
  series: Series[];
  /** Shaded target ranges, e.g. 19 to 22 °C. */
  bands?: { from: number; to: number; label: string }[];
  /** On/off strips under the chart, e.g. heater on. */
  bars?: { label: string; color: string; values: boolean[] }[];
  min: number;
  max: number;
  cursor?: number;
  unit: string;
  label: string;
}) {
  const W = 640;
  const H = 170;
  const L = 36;
  const T = 8;
  const plotH = H - 30;
  const end = times[times.length - 1] || 1;
  const x = (t: number) => L + ((W - L - 8) * t) / end;
  const y = (v: number) => T + (plotH - T) * (1 - (v - min) / (max - min));
  const barH = 10;
  const total = H + bars.length * (barH + 4);
  const step = Math.max(1, Math.floor(times.length / 320));
  return (
    <svg viewBox={`0 0 ${W} ${total}`} className="lab-chart" role="img" aria-label={label}>
      {bands.map((b) => (
        <g key={b.label}>
          <rect x={L} width={W - L - 8} y={y(b.to)} height={y(b.from) - y(b.to)} className="lab-chart-band" />
          <text x={W - 10} y={y(b.to) + 12} textAnchor="end" className="lab-chart-tick">{b.label}</text>
        </g>
      ))}
      {[min, (min + max) / 2, max].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - 8} y1={y(v)} y2={y(v)} className="lab-chart-grid" />
          <text x={L - 4} y={y(v) + 4} textAnchor="end" className="lab-chart-tick">
            {Math.round(v)}
            {unit}
          </text>
        </g>
      ))}
      {[0, 6, 12, 18, 24].map((h) => (
        <text key={h} x={x((h / 24) * end)} y={plotH + 16} textAnchor="middle" className="lab-chart-tick">
          {String(h % 24).padStart(2, '0')}:00
        </text>
      ))}
      {series.map((s) => (
        <polyline
          key={s.id}
          fill="none"
          stroke={s.color}
          strokeWidth="2.5"
          points={s.values.filter((_, i) => i % step === 0).map((v, i) => `${x(times[i * step])},${y(Math.max(min, Math.min(max, v)))}`).join(' ')}
        />
      ))}
      {bars.map((b, j) => {
        const top = H + j * (barH + 4);
        const runs: [number, number][] = [];
        b.values.forEach((on, i) => {
          if (on && (i === 0 || !b.values[i - 1])) runs.push([times[i], times[i]]);
          if (on) runs[runs.length - 1][1] = times[Math.min(i + 1, times.length - 1)];
        });
        return (
          <g key={b.label}>
            <text x={L - 4} y={top + 9} textAnchor="end" className="lab-chart-tick">{b.label}</text>
            <rect x={L} y={top} width={W - L - 8} height={barH} className="lab-chart-track" />
            {runs.map(([a, z]) => (
              <rect key={a} x={x(a)} y={top} width={Math.max(1, x(z) - x(a))} height={barH} fill={b.color} />
            ))}
          </g>
        );
      })}
      {cursor !== undefined && <line x1={x(cursor)} x2={x(cursor)} y1={T} y2={total} className="lab-chart-cursor" />}
      <g transform={`translate(${L + 6},${T + 4})`}>
        {series.map((s, i) => (
          <g key={s.id} transform={`translate(${i * 150},0)`}>
            <rect width="10" height="10" fill={s.color} rx="2" />
            <text x="14" y="9" className="lab-chart-tick">{s.label}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
