// Original SVG device artwork for NetworkCraft. Each icon is drawn on a
// 48×48 grid with currentColor so states can recolour it, and states are
// always paired with a text label and a shape badge (never colour alone).

import type { DeviceKind } from './engine/types';

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.4,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export function DeviceIcon({
  kind,
  size = 40,
  server,
}: {
  kind: DeviceKind | 'web' | 'dns';
  size?: number;
  server?: 'web' | 'dns' | 'mail';
}) {
  const k = kind === 'web' || kind === 'dns' ? 'server' : kind;
  const badge = kind === 'web' ? 'web' : kind === 'dns' ? 'dns' : server;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      {k === 'pc' && (
        <g {...stroke}>
          <rect x="6" y="8" width="36" height="24" rx="3" />
          <path d="M19 40h10M24 32v8" />
          <path d="M10 28h28" opacity=".35" />
        </g>
      )}
      {k === 'laptop' && (
        <g {...stroke}>
          <rect x="10" y="10" width="28" height="20" rx="2" />
          <path d="M4 36h40l-4-6H8z" />
          <path d="M33 4a8 8 0 0 1 8 8M33 8a4 4 0 0 1 4 4" opacity=".7" />
        </g>
      )}
      {k === 'server' && (
        <g {...stroke}>
          <rect x="12" y="5" width="24" height="38" rx="3" />
          <path d="M16 13h16M16 20h16M16 27h16" />
          <circle cx="30" cy="36" r="1.6" fill="currentColor" />
        </g>
      )}
      {k === 'switch' && (
        <g {...stroke}>
          <rect x="4" y="16" width="40" height="16" rx="3" />
          {[10, 17, 24, 31, 38].map((x) => (
            <rect key={x} x={x - 2.5} y="22" width="5" height="5" rx="1" />
          ))}
          <path d="M14 10h20M30 6l4 4-4 4M34 38H14M18 34l-4 4 4 4" />
        </g>
      )}
      {k === 'router' && (
        <g {...stroke}>
          <ellipse cx="24" cy="30" rx="18" ry="7" />
          <path d="M6 30v-6M42 30v-6" />
          <ellipse cx="24" cy="24" rx="18" ry="7" />
          <path d="M18 22l6-4 6 4M30 26l-6 4-6-4" />
        </g>
      )}
      {k === 'ap' && (
        <g {...stroke}>
          <rect x="10" y="30" width="28" height="10" rx="3" />
          <path d="M24 30V22" />
          <path d="M16 18a11 11 0 0 1 16 0M12 13a17 17 0 0 1 24 0" />
          <circle cx="24" cy="21" r="1.6" fill="currentColor" />
        </g>
      )}
      {badge && (
        <g>
          <rect
            x="28"
            y="30"
            width="18"
            height="14"
            rx="4"
            fill="currentColor"
          />
          <text
            x="37"
            y="40.5"
            textAnchor="middle"
            fontSize="8"
            fontWeight="800"
            fill="var(--nc-badge-ink, #fff)"
            fontFamily="system-ui, sans-serif"
          >
            {badge === 'web' ? 'WWW' : badge === 'dns' ? 'DNS' : '@'}
          </text>
        </g>
      )}
    </svg>
  );
}

/** Shape-coded state badge so status never relies on colour alone. */
export function StateBadge({
  state,
}: {
  state: 'ok' | 'warn' | 'fail' | 'off';
}) {
  const label = {
    ok: 'Online',
    warn: 'Check settings',
    fail: 'Unreachable',
    off: 'Switched off',
  }[state];
  return (
    <span className={`nc-state nc-state-${state}`} title={label}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        {state === 'ok' && (
          <path
            d="M2 6.5l2.5 2.5L10 3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        )}
        {state === 'warn' && <path d="M6 1l5 10H1z" fill="currentColor" />}
        {state === 'fail' && (
          <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="2" />
        )}
        {state === 'off' && (
          <circle
            cx="6"
            cy="6"
            r="4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        )}
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}
