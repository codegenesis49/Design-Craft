// ITCraft Lab hardware illustrations. Original artwork (no third-party
// licence or attribution needed), drawn front-on like real equipment so
// pupils recognise a router, switch or server. Shared by NetworkCraft and,
// as missions move into the app, CyberCraft.
//
// Every asset sits on a 48×48 grid and is designed for the CyberCraft
// node box (dark tile, coloured status border), so 24–40px is the
// intended display size.

export type HardwareAsset =
  | 'desktop'
  | 'laptop'
  | 'phone'
  | 'printer'
  | 'router'
  | 'switch'
  | 'hub'
  | 'ap'
  | 'firewall'
  | 'server'
  | 'dns-server'
  | 'web-server'
  | 'email-server'
  | 'file-server'
  | 'dhcp-server'
  | 'internet'
  | 'wan'
  | 'ethernet'
  | 'wireless';

const C = {
  body: '#22384a',
  face: '#2f4a60',
  edge: '#9cc3d6',
  dark: '#0b141c',
  screen: '#1d6fa3',
  glass: '#4fb3e8',
  cyan: '#33e6e0',
  green: '#39e896',
  amber: '#ffb648',
  red: '#ff3f52',
};

function Leds({
  x,
  y,
  n,
  gap = 4,
}: {
  x: number;
  y: number;
  n: number;
  gap?: number;
}) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <circle
          key={i}
          cx={x + i * gap}
          cy={y}
          r="1.1"
          fill={i % 3 === 2 ? C.amber : C.green}
        />
      ))}
    </>
  );
}

function Ports({
  x,
  y,
  n,
  w = 3.4,
  gap = 4.6,
}: {
  x: number;
  y: number;
  n: number;
  w?: number;
  gap?: number;
}) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <rect
          key={i}
          x={x + i * gap}
          y={y}
          width={w}
          height="3"
          rx=".4"
          fill={C.dark}
          stroke={C.edge}
          strokeWidth=".4"
        />
      ))}
    </>
  );
}

function Tower({
  badge,
}: {
  badge?: 'dns' | 'web' | 'email' | 'file' | 'dhcp';
}) {
  return (
    <g>
      <rect
        x="12"
        y="4"
        width="24"
        height="40"
        rx="2.5"
        fill={C.body}
        stroke={C.edge}
        strokeWidth="1.2"
      />
      {[9, 16, 23].map((y) => (
        <g key={y}>
          <rect
            x="15"
            y={y}
            width="18"
            height="5"
            rx="1"
            fill={C.face}
            stroke={C.edge}
            strokeWidth=".5"
          />
          <circle cx="30" cy={y + 2.5} r="1" fill={C.green} />
          <path
            d={`M17 ${y + 2.5}h8`}
            stroke={C.edge}
            strokeWidth=".7"
            opacity=".6"
          />
        </g>
      ))}
      <circle
        cx="24"
        cy="36"
        r="2.4"
        fill="none"
        stroke={C.cyan}
        strokeWidth="1"
      />
      {badge && <Badge kind={badge} />}
    </g>
  );
}

function Badge({ kind }: { kind: 'dns' | 'web' | 'email' | 'file' | 'dhcp' }) {
  const fill = {
    dns: '#7c63d6',
    web: '#1e9e5a',
    email: '#d9772b',
    file: '#c59b1c',
    dhcp: '#2b7fd9',
  }[kind];
  return (
    <g transform="translate(27 27)">
      <rect
        width="19"
        height="17"
        rx="4"
        fill={fill}
        stroke={C.dark}
        strokeWidth="1.2"
      />
      {kind === 'email' && (
        <path
          d="M4 5h11v8H4zM4 5l5.5 4.5L15 5"
          fill="none"
          stroke="#fff"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      )}
      {kind === 'file' && <path d="M4 6h4l1.5 1.6H15v6H4z" fill="#fff" />}
      {kind === 'web' && (
        <g fill="none" stroke="#fff" strokeWidth="1.1">
          <circle cx="9.5" cy="8.5" r="5" />
          <path d="M4.5 8.5h10M9.5 3.5c-2.6 3-2.6 7 0 10M9.5 3.5c2.6 3 2.6 7 0 10" />
        </g>
      )}
      {(kind === 'dns' || kind === 'dhcp') && (
        <text
          x="9.5"
          y="12"
          textAnchor="middle"
          fontSize="6.6"
          fontWeight="800"
          fill="#fff"
          fontFamily="system-ui,sans-serif"
        >
          {kind === 'dns' ? 'DNS' : 'IP'}
        </text>
      )}
    </g>
  );
}

function Cloud({ wan }: { wan?: boolean }) {
  return (
    <g>
      <path
        d="M13 36h23a8 8 0 0 0 1-15.9A11 11 0 0 0 16 17.5 9.5 9.5 0 0 0 13 36z"
        fill={C.face}
        stroke={C.edge}
        strokeWidth="1.3"
      />
      {wan ? (
        <path
          d="M14 29l5-5 4 4 5-6 6 6"
          fill="none"
          stroke={C.cyan}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <g fill="none" stroke={C.cyan} strokeWidth="1.2">
          <circle cx="24.5" cy="26.5" r="6" />
          <path d="M18.5 26.5h12M24.5 20.5c-3 3.4-3 8.6 0 12M24.5 20.5c3 3.4 3 8.6 0 12" />
        </g>
      )}
    </g>
  );
}

export function Hardware({
  asset,
  size = 32,
  title,
}: {
  asset: HardwareAsset;
  size?: number;
  title?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title && <title>{title}</title>}
      {asset === 'desktop' && (
        <g>
          <rect
            x="3"
            y="6"
            width="30"
            height="21"
            rx="2"
            fill={C.body}
            stroke={C.edge}
            strokeWidth="1.2"
          />
          <rect x="5.5" y="8.5" width="25" height="16" rx="1" fill={C.screen} />
          <path d="M7 21l6-5 4 3 6-6 6 5v3.5H7z" fill={C.glass} opacity=".55" />
          <path
            d="M15 27h6l1.5 6h-9z"
            fill={C.face}
            stroke={C.edge}
            strokeWidth=".8"
          />
          <rect
            x="10"
            y="33"
            width="16"
            height="2.5"
            rx="1"
            fill={C.body}
            stroke={C.edge}
            strokeWidth=".8"
          />
          <rect
            x="36"
            y="9"
            width="9"
            height="27"
            rx="1.5"
            fill={C.body}
            stroke={C.edge}
            strokeWidth="1.1"
          />
          <path d="M38.5 13h4M38.5 16h4" stroke={C.edge} strokeWidth=".8" />
          <circle cx="40.5" cy="31" r="1.4" fill={C.cyan} />
          <rect
            x="4"
            y="38"
            width="22"
            height="5"
            rx="1.2"
            fill={C.face}
            stroke={C.edge}
            strokeWidth=".7"
          />
          <path
            d="M6 40.5h18"
            stroke={C.edge}
            strokeWidth=".6"
            strokeDasharray="1.4 .8"
          />
        </g>
      )}
      {asset === 'laptop' && (
        <g>
          <path
            d="M9 9h30a1.5 1.5 0 0 1 1.5 1.5V32H7.5V10.5A1.5 1.5 0 0 1 9 9z"
            fill={C.body}
            stroke={C.edge}
            strokeWidth="1.2"
          />
          <rect x="10" y="11.5" width="28" height="18" rx="1" fill={C.screen} />
          <path
            d="M12 26l6-5 4 3 6-6 7 6v3.5H12z"
            fill={C.glass}
            opacity=".55"
          />
          <path
            d="M3 33h42l-3 5H6z"
            fill={C.face}
            stroke={C.edge}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path
            d="M20 35h8"
            stroke={C.edge}
            strokeWidth="1"
            strokeLinecap="round"
          />
        </g>
      )}
      {asset === 'phone' && (
        <g>
          <rect
            x="14"
            y="3"
            width="20"
            height="42"
            rx="4"
            fill={C.body}
            stroke={C.edge}
            strokeWidth="1.2"
          />
          <rect
            x="16.5"
            y="8"
            width="15"
            height="30"
            rx="1.2"
            fill={C.screen}
          />
          <path d="M18 33l4-4 3 2 5-5v9H18z" fill={C.glass} opacity=".55" />
          <rect x="21" y="5" width="6" height="1.3" rx=".6" fill={C.dark} />
          <circle
            cx="24"
            cy="41.5"
            r="1.6"
            fill="none"
            stroke={C.edge}
            strokeWidth=".8"
          />
        </g>
      )}
      {asset === 'printer' && (
        <g>
          <rect
            x="13"
            y="5"
            width="22"
            height="11"
            rx="1"
            fill="#e9f0f5"
            stroke={C.edge}
            strokeWidth="1"
          />
          <rect
            x="5"
            y="15"
            width="38"
            height="18"
            rx="3"
            fill={C.body}
            stroke={C.edge}
            strokeWidth="1.2"
          />
          <rect x="9" y="19" width="10" height="4" rx="1" fill={C.screen} />
          <Leds x={36} y={21} n={2} />
          <rect
            x="11"
            y="29"
            width="26"
            height="14"
            rx="1"
            fill="#e9f0f5"
            stroke={C.edge}
            strokeWidth="1"
          />
          <path d="M15 34h18M15 38h12" stroke="#9aa9b5" strokeWidth="1" />
        </g>
      )}
      {asset === 'router' && (
        <g>
          <path
            d="M12 21L9 6M36 21l3-15"
            stroke={C.edge}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="9" cy="6" r="1.6" fill={C.edge} />
          <circle cx="39" cy="6" r="1.6" fill={C.edge} />
          <path
            d="M5 22h38a2 2 0 0 1 2 2v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V24a2 2 0 0 1 2-2z"
            fill={C.body}
            stroke={C.edge}
            strokeWidth="1.3"
          />
          <path d="M5 27h38" stroke={C.edge} strokeWidth=".6" opacity=".5" />
          <Leds x={9} y={24.6} n={5} gap={3.4} />
          <Ports x={8} y={31} n={4} w={4} gap={5.6} />
          <rect
            x="33"
            y="30.5"
            width="7"
            height="4"
            rx=".6"
            fill={C.dark}
            stroke={C.cyan}
            strokeWidth=".7"
          />
          <g
            transform="translate(24 12)"
            fill="none"
            stroke={C.cyan}
            strokeWidth="1.3"
            strokeLinecap="round"
          >
            <path d="M-4 -1l4-3 4 3M-4 3l4 3 4-3" />
          </g>
        </g>
      )}
      {asset === 'switch' && (
        <g>
          <rect
            x="2"
            y="13"
            width="44"
            height="22"
            rx="2"
            fill={C.body}
            stroke={C.edge}
            strokeWidth="1.3"
          />
          <path d="M2 17h44" stroke={C.edge} strokeWidth=".5" opacity=".5" />
          <Ports x={5} y={20} n={8} w={3.6} gap={4.5} />
          <Ports x={5} y={26.5} n={8} w={3.6} gap={4.5} />
          <Leds x={6} y={15} n={8} gap={4.5} />
          <rect
            x="41"
            y="20"
            width="3"
            height="9.5"
            rx=".5"
            fill={C.dark}
            stroke={C.cyan}
            strokeWidth=".6"
          />
        </g>
      )}
      {asset === 'hub' && (
        <g>
          <rect
            x="8"
            y="17"
            width="32"
            height="15"
            rx="3"
            fill={C.face}
            stroke={C.edge}
            strokeWidth="1.3"
          />
          <Ports x={11.5} y={25} n={5} w={3.6} gap={5.2} />
          <Leds x={12.5} y={21} n={5} gap={5.2} />
          <path
            d="M24 12v5M24 32v5M16 12l2 5M32 12l-2 5"
            stroke={C.amber}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>
      )}
      {asset === 'ap' && (
        <g>
          <ellipse
            cx="24"
            cy="34"
            rx="18"
            ry="6"
            fill={C.face}
            stroke={C.edge}
            strokeWidth="1.2"
          />
          <path
            d="M6 34v-3.5c0-3.3 8-6 18-6s18 2.7 18 6V34"
            fill={C.body}
            stroke={C.edge}
            strokeWidth="1.2"
          />
          <circle cx="24" cy="30" r="1.6" fill={C.green} />
          <g
            fill="none"
            stroke={C.cyan}
            strokeWidth="1.6"
            strokeLinecap="round"
          >
            <path d="M17 17a10 10 0 0 1 14 0" />
            <path d="M13 12.5a16 16 0 0 1 22 0" opacity=".7" />
            <path d="M20.5 21a5 5 0 0 1 7 0" />
          </g>
        </g>
      )}
      {asset === 'firewall' && (
        <g>
          <rect
            x="4"
            y="12"
            width="40"
            height="26"
            rx="2.5"
            fill={C.body}
            stroke={C.edge}
            strokeWidth="1.3"
          />
          <g stroke={C.red} strokeWidth="1" fill="#5a2630">
            <rect x="8" y="16" width="10" height="5" />
            <rect x="19" y="16" width="10" height="5" />
            <rect x="30" y="16" width="10" height="5" />
            <rect x="13" y="22" width="10" height="5" />
            <rect x="24" y="22" width="10" height="5" />
            <rect x="8" y="28" width="10" height="5" />
            <rect x="19" y="28" width="10" height="5" />
            <rect x="30" y="28" width="10" height="5" />
          </g>
          <Leds x={9} y={35.5} n={3} />
        </g>
      )}
      {asset === 'server' && <Tower />}
      {asset === 'dns-server' && <Tower badge="dns" />}
      {asset === 'web-server' && <Tower badge="web" />}
      {asset === 'email-server' && <Tower badge="email" />}
      {asset === 'file-server' && <Tower badge="file" />}
      {asset === 'dhcp-server' && <Tower badge="dhcp" />}
      {asset === 'internet' && <Cloud />}
      {asset === 'wan' && <Cloud wan />}
      {asset === 'ethernet' && (
        <g>
          <path
            d="M24 4v12"
            stroke="#2b7fd9"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M15 16h18v14l-3 3H18l-3-3z"
            fill="#8fd0f5"
            stroke={C.edge}
            strokeWidth="1.2"
            opacity=".9"
          />
          <path
            d="M18 33v8h12v-8"
            fill="none"
            stroke={C.edge}
            strokeWidth="1.2"
          />
          {[19.5, 22.5, 25.5, 28.5].map((x) => (
            <path key={x} d={`M${x} 34v5`} stroke={C.amber} strokeWidth="1.2" />
          ))}
        </g>
      )}
      {asset === 'wireless' && (
        <g fill="none" stroke={C.cyan} strokeWidth="2.4" strokeLinecap="round">
          <path d="M8 20a23 23 0 0 1 32 0" />
          <path d="M14 26.5a14 14 0 0 1 20 0" />
          <path d="M19.5 33a6 6 0 0 1 9 0" />
          <circle cx="24" cy="38.5" r="2" fill={C.cyan} stroke="none" />
        </g>
      )}
    </svg>
  );
}
