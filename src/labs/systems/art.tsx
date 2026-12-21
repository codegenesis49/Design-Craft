// SystemsCraft illustrations. Original artwork drawn for ITCraft Lab (no
// third-party licence), in the CyberCraft palette: dark navy bodies, cyan
// edges, green and amber status lights. Every part sits on a 64×64 grid.
import type { ReactNode } from 'react';
import type { PartKind } from './builder';

const P = {
  pcb: '#1f7a4d',
  pcbDark: '#155c39',
  trace: '#5fd39a',
  metal: '#c9d6e2',
  metalDark: '#8ea2b4',
  body: '#22384a',
  face: '#2f4a60',
  edge: '#9cc3d6',
  dark: '#0b141c',
  gold: '#f2c14e',
  cyan: '#33e6e0',
  green: '#39e896',
  amber: '#ffb648',
  red: '#ff3f52',
  screen: '#1d6fa3',
};

function Fan({ cx, cy, r, spin }: { cx: number; cy: number; r: number; spin?: boolean }) {
  return (
    <g className={spin ? 'sx-spin' : undefined} style={{ transformOrigin: `${cx}px ${cy}px` }}>
      <circle cx={cx} cy={cy} r={r} fill={P.dark} stroke={P.edge} strokeWidth="1.2" />
      {[0, 72, 144, 216, 288].map((a) => (
        <path key={a} d={`M${cx} ${cy} q ${r * 0.2} ${-r * 0.9} ${r * 0.75} ${-r * 0.55} z`} fill={P.metalDark} transform={`rotate(${a} ${cx} ${cy})`} />
      ))}
      <circle cx={cx} cy={cy} r={r * 0.22} fill={P.face} stroke={P.edge} strokeWidth="0.8" />
    </g>
  );
}

export function PartArt({ kind, size = 48, spin = false, on = false }: { kind: PartKind; size?: number; spin?: boolean; on?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false" className="sx-art">
      {kind === 'motherboard' && (
        <g>
          <rect x="4" y="4" width="56" height="56" rx="3" fill={P.pcb} stroke={P.pcbDark} strokeWidth="2" />
          <path d="M10 14h14M10 18h10M40 52h14M30 30v20M34 30h20" stroke={P.trace} strokeWidth="1" opacity=".7" />
          <rect x="22" y="10" width="16" height="16" rx="1" fill={P.metal} stroke={P.metalDark} />
          <rect x="44" y="8" width="3" height="22" fill={P.dark} />
          <rect x="49" y="8" width="3" height="22" fill={P.dark} />
          <rect x="8" y="36" width="34" height="4" rx="1" fill={P.dark} />
          <rect x="8" y="44" width="20" height="3" rx="1" fill={P.dark} />
          <rect x="10" y="24" width="7" height="6" fill={P.dark} />
        </g>
      )}
      {kind === 'cpu' && (
        <g>
          {Array.from({ length: 7 }, (_, i) => (
            <g key={i} stroke={P.gold} strokeWidth="2">
              <path d={`M${14 + i * 6} 6v6M${14 + i * 6} 52v6M6 ${14 + i * 6}h6M52 ${14 + i * 6}h6`} />
            </g>
          ))}
          <rect x="11" y="11" width="42" height="42" rx="4" fill="#2a3f52" stroke={P.edge} strokeWidth="1.5" />
          <rect x="17" y="17" width="30" height="30" rx="3" fill="url(#sx-lid)" stroke={P.metalDark} />
          <defs>
            <linearGradient id="sx-lid" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="#e7eef5" />
              <stop offset="1" stopColor="#9fb3c5" />
            </linearGradient>
          </defs>
          <text x="32" y="36" textAnchor="middle" fontSize="10" fontWeight="700" fill="#22384a">CPU</text>
        </g>
      )}
      {kind === 'cooler' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="6" fill={P.face} stroke={P.edge} strokeWidth="1.5" />
          {[10, 16, 22, 28, 34, 40, 46, 52].map((y) => (
            <path key={y} d={`M8 ${y}h48`} stroke={P.metalDark} strokeWidth="1" opacity=".5" />
          ))}
          <Fan cx={32} cy={32} r={21} spin={spin} />
        </g>
      )}
      {kind === 'ram' && (
        <g>
          <rect x="4" y="18" width="56" height="26" rx="2" fill={P.pcb} stroke={P.pcbDark} strokeWidth="1.5" />
          {[8, 21, 34, 47].map((x) => (
            <rect key={x} x={x} y="22" width="10" height="13" rx="1" fill={P.dark} />
          ))}
          {Array.from({ length: 13 }, (_, i) => (
            <rect key={i} x={6 + i * 4.1} y="39" width="2.4" height="5" fill={P.gold} />
          ))}
          <rect x="30" y="39" width="3" height="6" fill={P.pcbDark} />
        </g>
      )}
      {kind === 'rom' && (
        <g>
          {[18, 26, 34, 42].map((x) => (
            <path key={x} d={`M${x} 16v-6M${x} 48v6`} stroke={P.metalDark} strokeWidth="2.5" />
          ))}
          <rect x="12" y="16" width="40" height="32" rx="3" fill={P.dark} stroke={P.edge} strokeWidth="1.2" />
          <circle cx="18" cy="22" r="2" fill={P.face} />
          <text x="32" y="36" textAnchor="middle" fontSize="10" fontWeight="700" fill={P.amber}>ROM</text>
        </g>
      )}
      {kind === 'hdd' && (
        <g>
          <rect x="8" y="6" width="48" height="52" rx="4" fill="url(#sx-hdd)" stroke={P.metalDark} />
          <defs>
            <linearGradient id="sx-hdd" x1="0" x2="1">
              <stop offset="0" stopColor="#dde6ee" />
              <stop offset="1" stopColor="#a9bccc" />
            </linearGradient>
          </defs>
          <g className={spin ? 'sx-spin' : undefined} style={{ transformOrigin: '30px 28px' }}>
            <circle cx="30" cy="28" r="17" fill="#6f8698" stroke={P.edge} />
            <circle cx="30" cy="28" r="10" fill="none" stroke="#9fb3c5" />
            <path d="M30 11v6" stroke="#c9d6e2" />
          </g>
          <circle cx="30" cy="28" r="3" fill={P.metal} />
          <path d="M48 48 L36 30" stroke={P.dark} strokeWidth="3" strokeLinecap="round" />
          <circle cx="48" cy="48" r="3.5" fill={P.dark} />
          <circle cx="14" cy="52" r="1.6" fill={on ? P.green : P.face} />
        </g>
      )}
      {kind === 'ssd' && (
        <g>
          <rect x="6" y="14" width="52" height="36" rx="4" fill={P.dark} stroke={P.edge} strokeWidth="1.2" />
          <rect x="6" y="14" width="52" height="10" rx="4" fill="#7c3aed" />
          <text x="32" y="40" textAnchor="middle" fontSize="9" fontWeight="700" fill={P.edge}>SSD</text>
          <circle cx="52" cy="44" r="1.8" fill={on ? P.green : P.face} />
        </g>
      )}
      {kind === 'optical' && (
        <g>
          <rect x="4" y="18" width="56" height="20" rx="2" fill={P.body} stroke={P.edge} />
          <rect x="8" y="24" width="36" height="3" rx="1" fill={P.dark} />
          <circle cx="52" cy="30" r="2" fill={P.amber} />
          <circle cx="32" cy="46" r="13" fill="url(#sx-disc)" stroke={P.edge} strokeWidth=".8" />
          <defs>
            <radialGradient id="sx-disc">
              <stop offset=".15" stopColor="#fff" />
              <stop offset=".5" stopColor="#a5f3fc" />
              <stop offset=".8" stopColor="#f0abfc" />
              <stop offset="1" stopColor="#c7d2fe" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="46" r="3" fill={P.dark} />
        </g>
      )}
      {kind === 'gpu' && (
        <g>
          <rect x="4" y="14" width="56" height="30" rx="3" fill={P.dark} stroke={P.edge} />
          <Fan cx={20} cy={29} r={11} spin={spin} />
          <Fan cx={44} cy={29} r={11} spin={spin} />
          <rect x="10" y="44" width="40" height="5" fill={P.gold} />
          <rect x="2" y="12" width="3" height="36" fill={P.metal} />
        </g>
      )}
      {kind === 'psu' && (
        <g>
          <rect x="4" y="12" width="56" height="40" rx="3" fill={P.body} stroke={P.edge} />
          <Fan cx={24} cy={32} r={15} spin={spin} />
          <rect x="44" y="20" width="10" height="8" rx="1" fill={P.dark} stroke={P.edge} strokeWidth=".6" />
          <rect x="44" y="34" width="10" height="5" rx="1" fill={on ? P.green : P.face} />
          <text x="49" y="48" textAnchor="middle" fontSize="6" fill={P.amber}>W</text>
        </g>
      )}
      {kind === 'fan' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="8" fill={P.body} stroke={P.edge} />
          <Fan cx={32} cy={32} r={22} spin={spin} />
          {[12, 52].map((x) => [12, 52].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="2" fill={P.dark} />))}
        </g>
      )}
      {kind === 'nic' && (
        <g>
          <rect x="6" y="16" width="46" height="26" rx="2" fill={P.pcb} stroke={P.pcbDark} />
          <rect x="14" y="21" width="12" height="10" fill={P.dark} />
          <rect x="52" y="12" width="6" height="34" fill={P.metal} />
          <rect x="53" y="20" width="4" height="7" fill={P.dark} />
          <rect x="12" y="42" width="24" height="4" fill={P.gold} />
          <circle cx="40" cy="26" r="1.8" fill={on ? P.green : P.amber} />
        </g>
      )}
      {kind === 'wifi' && (
        <g>
          <rect x="10" y="30" width="40" height="18" rx="2" fill={P.pcb} stroke={P.pcbDark} />
          <path d="M18 30V10M42 30V10" stroke={P.dark} strokeWidth="3" strokeLinecap="round" />
          <path d="M24 16a12 12 0 0 1 12 0M27 20a6 6 0 0 1 6 0" stroke={P.cyan} strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="16" y="48" width="22" height="4" fill={P.gold} />
        </g>
      )}
      {kind === 'monitor' && (
        <g>
          <rect x="4" y="8" width="56" height="36" rx="3" fill={P.body} stroke={P.edge} />
          <rect x="8" y="12" width="48" height="28" rx="1" fill={on ? P.screen : P.dark} />
          <path d="M28 44h8l3 8H25z" fill={P.face} />
          <rect x="18" y="52" width="28" height="4" rx="2" fill={P.face} />
        </g>
      )}
      {kind === 'keyboard' && (
        <g>
          <rect x="2" y="20" width="60" height="26" rx="4" fill={P.body} stroke={P.edge} />
          {Array.from({ length: 3 }, (_, r) =>
            Array.from({ length: 10 }, (_, c) => <rect key={`${r}-${c}`} x={6 + c * 5.4} y={24 + r * 6} width="4" height="4" rx="1" fill={P.edge} opacity=".75" />),
          )}
          <rect x="16" y="41" width="32" height="3" rx="1" fill={P.edge} opacity=".75" />
        </g>
      )}
      {kind === 'mouse' && (
        <g>
          <path d="M32 8c-11 0-16 9-16 20v10c0 11 7 18 16 18s16-7 16-18V28c0-11-5-20-16-20z" fill={P.body} stroke={P.edge} />
          <path d="M32 8v16M16 26h32" stroke={P.edge} />
          <rect x="30" y="13" width="4" height="7" rx="2" fill={P.cyan} />
        </g>
      )}
      {kind === 'printer' && (
        <g>
          <rect x="16" y="6" width="32" height="16" fill="#fff" stroke={P.metalDark} />
          <rect x="6" y="20" width="52" height="24" rx="4" fill={P.body} stroke={P.edge} />
          <rect x="16" y="40" width="32" height="18" fill="#fff" stroke={P.metalDark} />
          <path d="M20 46h24M20 51h18" stroke={P.metalDark} />
          <circle cx="50" cy="28" r="2" fill={on ? P.green : P.amber} />
        </g>
      )}
      {kind === 'speakers' && (
        <g>
          {[6, 36].map((x) => (
            <g key={x}>
              <rect x={x} y="10" width="22" height="44" rx="4" fill={P.body} stroke={P.edge} />
              <circle cx={x + 11} cy="38" r="8" fill={P.dark} stroke={P.edge} />
              <circle cx={x + 11} cy="38" r="3" fill={P.face} />
              <circle cx={x + 11} cy="20" r="4" fill={P.dark} stroke={P.edge} />
            </g>
          ))}
        </g>
      )}
      {kind === 'usb' && (
        <g>
          <rect x="22" y="22" width="22" height="36" rx="5" fill="#0ea5e9" stroke={P.edge} />
          <rect x="25" y="8" width="16" height="16" fill={P.metal} stroke={P.metalDark} />
          <rect x="28" y="12" width="3" height="3" fill={P.dark} />
          <rect x="35" y="12" width="3" height="3" fill={P.dark} />
          <circle cx="33" cy="50" r="2" fill={on ? P.green : '#e0f2fe'} />
        </g>
      )}
    </svg>
  );
}

/** Homepage illustration: a desk computer with every part selectable. */
export type HotspotId = 'cpu' | 'ram' | 'storage' | 'monitor' | 'embedded' | 'utility' | 'fan' | 'logic' | 'board' | 'troubleshoot';

export function HomeComputer({ onPick, active, onHover }: { onPick: (id: HotspotId) => void; active?: HotspotId; onHover?: (id: HotspotId | undefined) => void }) {
  const spot = (id: HotspotId, label: string, children: ReactNode) => (
    <g
      className={`sx-hot${active === id ? ' active' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={() => onPick(id)}
      onMouseEnter={() => onHover?.(id)}
      onFocus={() => onHover?.(id)}
      onMouseLeave={() => onHover?.(undefined)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(id))}
    >
      <title>{label}</title>
      {children}
    </g>
  );
  return (
    <svg viewBox="0 0 860 470" className="sx-home-art" role="group" aria-label="Interactive computer: choose a part to open its lab">
      <defs>
        <linearGradient id="sx-wall" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--sx-wall-a)" />
          <stop offset="1" stopColor="var(--sx-wall-b)" />
        </linearGradient>
        <linearGradient id="sx-glass" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#0f2638" />
          <stop offset="1" stopColor="#0a1620" />
        </linearGradient>
      </defs>
      <rect width="860" height="470" rx="18" fill="url(#sx-wall)" />
      {/* desk */}
      <rect x="0" y="392" width="860" height="78" fill="var(--sx-desk)" />
      <rect x="0" y="388" width="860" height="8" fill="var(--sx-desk-edge)" />
      {/* monitor */}
      {spot(
        'monitor',
        'Monitor: Operating Systems Lab',
        <g>
          <rect x="300" y="70" width="330" height="214" rx="12" fill="#22384a" stroke="#9cc3d6" strokeWidth="2" />
          <rect x="314" y="84" width="302" height="174" rx="4" fill="#1d6fa3" />
          <rect x="314" y="240" width="302" height="18" fill="#e8eef5" opacity=".9" />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={330} y={100 + i * 34} width="22" height="22" rx="4" fill="#cfe8ff" opacity=".85" />
          ))}
          <rect x="400" y="112" width="160" height="100" rx="6" fill="#f8fbff" />
          <rect x="400" y="112" width="160" height="14" rx="6" fill="#7c3aed" />
          <path d="M412 140h120M412 152h90M412 164h110" stroke="#94a3b8" strokeWidth="5" strokeLinecap="round" />
          <path d="M450 284h30l8 40h-46z" fill="#2f4a60" />
          <rect x="420" y="322" width="90" height="10" rx="5" fill="#2f4a60" />
        </g>,
      )}
      {/* tower with glass side panel */}
      <rect x="40" y="70" width="230" height="318" rx="14" fill="#22384a" stroke="#9cc3d6" strokeWidth="2" />
      <rect x="54" y="84" width="202" height="290" rx="8" fill="url(#sx-glass)" stroke="#33e6e0" strokeOpacity=".35" />
      {spot(
        'board',
        'Motherboard: Computer Builder',
        <rect x="66" y="96" width="150" height="190" rx="4" fill="#1f7a4d" stroke="#155c39" strokeWidth="2" />,
      )}
      {spot(
        'cpu',
        'Processor: CPU Lab',
        <g>
          <rect x="96" y="118" width="56" height="56" rx="6" fill="#2a3f52" stroke="#9cc3d6" />
          <rect x="106" y="128" width="36" height="36" rx="4" fill="#c9d6e2" />
          <text x="124" y="151" textAnchor="middle" fontSize="12" fontWeight="700" fill="#22384a">CPU</text>
        </g>,
      )}
      {spot(
        'ram',
        'RAM: Memory Lab',
        <g>
          <rect x="168" y="108" width="12" height="84" rx="2" fill="#1f7a4d" stroke="#5fd39a" />
          <rect x="186" y="108" width="12" height="84" rx="2" fill="#1f7a4d" stroke="#5fd39a" />
          {[118, 136, 154, 172].map((y) => (
            <g key={y}>
              <rect x="170" y={y} width="8" height="12" fill="#0b141c" />
              <rect x="188" y={y} width="8" height="12" fill="#0b141c" />
            </g>
          ))}
        </g>,
      )}
      {spot(
        'utility',
        'Firmware and utilities: Utility Software Lab',
        <g>
          <rect x="80" y="196" width="30" height="20" rx="2" fill="#0b141c" stroke="#ffb648" />
          <text x="95" y="210" textAnchor="middle" fontSize="8" fill="#ffb648">ROM</text>
        </g>,
      )}
      {spot(
        'fan',
        'Graphics card and cooling: Performance Lab',
        <g>
          <rect x="72" y="234" width="136" height="34" rx="4" fill="#0b141c" stroke="#9cc3d6" />
          <circle cx="106" cy="251" r="12" fill="#2f4a60" stroke="#9cc3d6" />
          <circle cx="174" cy="251" r="12" fill="#2f4a60" stroke="#9cc3d6" />
          <g className="sx-spin" style={{ transformOrigin: '106px 251px' }}>
            <path d="M106 251l0 -10M106 251l9 5M106 251l-9 5" stroke="#9cc3d6" strokeWidth="3" />
          </g>
          <g className="sx-spin" style={{ transformOrigin: '174px 251px' }}>
            <path d="M174 251l0 -10M174 251l9 5M174 251l-9 5" stroke="#9cc3d6" strokeWidth="3" />
          </g>
        </g>,
      )}
      {spot(
        'storage',
        'Storage drives: Storage Lab',
        <g>
          <rect x="226" y="100" width="22" height="70" rx="3" fill="#c9d6e2" stroke="#8ea2b4" />
          <rect x="226" y="178" width="22" height="50" rx="3" fill="#0b141c" stroke="#7c3aed" strokeWidth="2" />
          <circle cx="237" cy="122" r="7" fill="#6f8698" />
        </g>,
      )}
      {spot(
        'troubleshoot',
        'Power supply: Troubleshooting',
        <g>
          <rect x="66" y="298" width="150" height="64" rx="4" fill="#2f4a60" stroke="#9cc3d6" />
          <circle cx="104" cy="330" r="20" fill="#0b141c" stroke="#9cc3d6" />
          <path d="M104 314v32M88 330h32" stroke="#8ea2b4" strokeWidth="2" />
          <path d="M184 316 l-10 14h10l-8 14" stroke="#ffb648" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>,
      )}
      <circle cx="248" cy="360" r="5" fill="#39e896" className="sx-blink" />
      {/* keyboard and mouse */}
      <rect x="320" y="352" width="230" height="30" rx="6" fill="#22384a" stroke="#9cc3d6" />
      {Array.from({ length: 3 }, (_, r) => Array.from({ length: 18 }, (_, c) => <rect key={`${r}${c}`} x={328 + c * 12.2} y={357 + r * 8} width="9" height="5" rx="1" fill="#9cc3d6" opacity=".6" />))}
      <path d="M590 352c-10 0-14 8-14 16v6c0 8 6 12 14 12s14-4 14-12v-6c0-8-4-16-14-16z" fill="#22384a" stroke="#9cc3d6" />
      {/* embedded devices */}
      {spot(
        'embedded',
        'Smart thermostat and embedded devices: Embedded Systems Lab',
        <g>
          <rect x="690" y="120" width="96" height="96" rx="22" fill="#f8fbff" stroke="#e11d48" strokeWidth="3" />
          <circle cx="738" cy="168" r="32" fill="#fff1f2" stroke="#e11d48" strokeWidth="3" />
          <text x="738" y="175" textAnchor="middle" fontSize="20" fontWeight="700" fill="#be123c">21°</text>
          <rect x="668" y="276" width="140" height="112" rx="10" fill="#e8eef5" stroke="#8ea2b4" strokeWidth="2" />
          <rect x="680" y="288" width="116" height="16" rx="4" fill="#0b141c" />
          <text x="738" y="300" textAnchor="middle" fontSize="9" fill="#39e896">40° COTTON 1:12</text>
          <circle cx="738" cy="346" r="30" fill="#cbd5e1" stroke="#64748b" strokeWidth="3" />
          <circle cx="738" cy="346" r="20" fill="#93c5fd" opacity=".8" />
        </g>,
      )}
      {spot(
        'logic',
        'Logic chip: LogicCraft',
        <g>
          <rect x="640" y="20" width="76" height="40" rx="6" fill="#0b141c" stroke="#33e6e0" />
          <path d="M656 30h14a10 10 0 0 1 0 20h-14z" fill="none" stroke="#33e6e0" strokeWidth="2.5" />
          <path d="M646 34h10M646 46h10M680 40h26" stroke="#ffb648" strokeWidth="2.5" />
        </g>,
      )}
    </svg>
  );
}
