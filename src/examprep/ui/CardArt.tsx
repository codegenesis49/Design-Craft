import type { CardVisual } from '../bank/flashcards';
import { Figure } from './Art';
import { Still } from './Viewer';

/** Small drawings of the DesignCraft symbols used on recognition cards. */
export function CardArt({ visual }: { visual: CardVisual }) {
  const s = {
    fill: 'var(--ep-card)',
    stroke: 'var(--ep-ink)',
    strokeWidth: 3,
  };
  const art: Partial<Record<CardVisual, JSX.Element>> = {
    'flow-terminator': (
      <rect x="20" y="30" width="160" height="60" rx="30" {...s} />
    ),
    'flow-process': <rect x="30" y="30" width="140" height="60" {...s} />,
    'flow-decision': <polygon points="100,15 175,60 100,105 25,60" {...s} />,
    'flow-io': <polygon points="50,30 180,30 150,90 20,90" {...s} />,
    'flow-arrow': (
      <g {...s}>
        <line x1="30" y1="60" x2="160" y2="60" />
        <polygon points="160,48 182,60 160,72" fill="var(--ep-ink)" />
      </g>
    ),
    'wire-image': (
      <g {...s}>
        <rect x="40" y="15" width="120" height="90" />
        <line x1="40" y1="15" x2="160" y2="105" />
        <line x1="160" y1="15" x2="40" y2="105" />
      </g>
    ),
    'wire-nav': (
      <g {...s}>
        <rect x="10" y="20" width="180" height="80" fill="none" />
        <rect x="10" y="20" width="180" height="22" fill="var(--ep-soft)" />
        {[30, 70, 110, 150].map((x) => (
          <line key={x} x1={x} y1="31" x2={x + 25} y2="31" />
        ))}
      </g>
    ),
    'wire-text': (
      <g {...s}>
        {[30, 50, 70, 90].map((y, n) => (
          <line key={y} x1="30" y1={y} x2={n === 3 ? 120 : 170} y2={y} />
        ))}
      </g>
    ),
    'wire-button': <rect x="50" y="40" width="100" height="40" rx="8" {...s} />,
    'mind-central': <MindArt hi="central" />,
    'mind-sub': <MindArt hi="sub" />,
  };
  const el = art[visual];
  if (!el)
    return (
      <span className="ep-fc-figure">
        <Still.Provider value><Figure name={visual as never} /></Still.Provider>
      </span>
    );
  return (
    <svg className="ep-fc-art" viewBox="0 0 200 120" aria-hidden="true">
      {el}
    </svg>
  );
}

function MindArt({ hi }: { hi: 'central' | 'sub' }) {
  const on = (x: boolean) => ({
    fill: x ? 'var(--ep-primary)' : 'var(--ep-card)',
    stroke: 'var(--ep-ink)',
    strokeWidth: 2.5,
  });
  return (
    <g>
      <g stroke="var(--ep-ink)" strokeWidth="2">
        <line x1="100" y1="60" x2="45" y2="30" />
        <line x1="100" y1="60" x2="155" y2="30" />
        <line x1="100" y1="60" x2="155" y2="92" />
        <line x1="45" y1="30" x2="15" y2="12" />
        <line x1="45" y1="30" x2="15" y2="52" />
      </g>
      <ellipse cx="100" cy="60" rx="30" ry="16" {...on(hi === 'central')} />
      <rect x="25" y="22" width="40" height="16" rx="6" {...on(false)} />
      <rect x="135" y="22" width="40" height="16" rx="6" {...on(false)} />
      <rect x="135" y="84" width="40" height="16" rx="6" {...on(false)} />
      <circle cx="15" cy="12" r="7" {...on(hi === 'sub')} />
      <circle cx="15" cy="52" r="7" {...on(hi === 'sub')} />
    </g>
  );
}
