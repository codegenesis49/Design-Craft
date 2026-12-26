import type { CSSProperties, ReactNode } from 'react';

const vars = (v: Record<string, string | number>) => v as CSSProperties;

/** The 3D hall behind the join page and the lobby: a floor that runs to the
 *  horizon, light beams and rising sparks. Drawn with CSS alone, so it costs
 *  a school computer next to nothing. */
export function Arena() {
  return (
    <div className="arena" aria-hidden="true">
      <div className="arena-beams">
        {[0, 1, 2, 3].map((i) => (
          <i key={i} style={vars({ '--i': i })} />
        ))}
      </div>
      <div className="arena-floor">
        <i />
      </div>
      <div className="arena-sparks">
        {Array.from({ length: 16 }, (_, i) => (
          <i key={i} style={vars({ '--x': `${(i * 37 + 5) % 100}%`, '--s': `${3 + ((i * 7) % 5)}px`, '--i': i })} />
        ))}
      </div>
    </div>
  );
}

/** A round stage of light for a character to stand on. */
export function Podest({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={'podest ' + className}>
      <span className="podest-disc" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {children}
    </span>
  );
}
