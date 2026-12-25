// Diagrams for the ready-made lessons and the curriculum library. They are
// drawn in code so they stay sharp on a projector and follow the page colour.
import type { ComponentType, ReactNode } from 'react';

const Svg = ({ w, h, label, children }: { w: number; h: number; label: string; children: ReactNode }) => (
  <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="ls-svg">{children}</svg>
);
const Box = ({ x, y, w, h, text, sub, tone = 1 }: { x: number; y: number; w: number; h: number; text: string; sub?: string; tone?: 1 | 2 | 3 | 4 }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={10} className={'a-box t' + tone} />
    <text x={x + w / 2} y={y + h / 2 + (sub ? -4 : 6)} textAnchor="middle" className="a-label">{text}</text>
    {sub && <text x={x + w / 2} y={y + h / 2 + 16} textAnchor="middle" className="a-sub">{sub}</text>}
  </g>
);
const Arrow = ({ d, both }: { d: string; both?: boolean }) => <path d={d} className="a-line" markerEnd={`url(#a-tip${both ? '-small' : ''})`} markerStart={both ? 'url(#a-tip-small)' : undefined} />;
const Tip = () => <defs><marker id="a-tip-small" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" className="a-tip" /></marker><marker id="a-tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" className="a-tip" /></marker></defs>;

function OsLayers() {
  return (
    <Svg w={620} h={330} label="The operating system sits between the user and applications above it, and the hardware below it.">
      <Tip />
      <Box x={60} y={10} w={500} h={50} text="User" tone={4} />
      <Arrow d="M310 64V86" both />
      <Box x={60} y={92} w={155} h={56} text="Web browser" tone={2} />
      <Box x={232} y={92} w={155} h={56} text="Word processor" tone={2} />
      <Box x={404} y={92} w={156} h={56} text="Game" tone={2} />
      <Arrow d="M310 152V174" both />
      <Box x={60} y={180} w={500} h={56} text="Operating system" sub="manages everything between software and hardware" tone={1} />
      <Arrow d="M310 240V262" both />
      <Box x={60} y={268} w={155} h={50} text="CPU" tone={3} />
      <Box x={232} y={268} w={155} h={50} text="RAM" tone={3} />
      <Box x={404} y={268} w={156} h={50} text="Peripherals" tone={3} />
    </Svg>
  );
}
function OsFunctions() {
  const f = [['User interface', 'how you give commands'], ['Memory management', 'shares out RAM'], ['Multitasking', 'shares CPU time'], ['Peripherals', 'uses device drivers'], ['User management', 'accounts and access'], ['File management', 'names, folders, moving']];
  return (
    <Svg w={640} h={250} label="Six functions of an operating system: user interface, memory management, multitasking, peripheral management and drivers, user management and file management.">
      {f.map(([a, b], i) => <Box key={a} x={10 + (i % 3) * 210} y={12 + Math.floor(i / 3) * 118} w={200} h={104} text={a} sub={b} tone={((i % 3) + 1) as 1 | 2 | 3} />)}
    </Svg>
  );
}
function VirtualMemory() {
  return (
    <Svg w={640} h={300} label="RAM is full with four programs. A page that is not being used is moved to virtual memory on secondary storage, and moved back when it is needed.">
      <Tip />
      <text x={130} y={24} textAnchor="middle" className="a-label">RAM (full)</text>
      {['Operating system', 'Web browser', 'Music player', 'Game'].map((t, i) => <Box key={t} x={30} y={36 + i * 62} w={200} h={54} text={t} tone={i === 0 ? 1 : 2} />)}
      <text x={510} y={24} textAnchor="middle" className="a-label">Secondary storage</text>
      <rect x={410} y={36} width={200} height={240} rx={12} className="a-box t3" />
      <Box x={426} y={60} w={168} h={90} text="Virtual memory" sub="photo editor (idle)" tone={4} />
      <text x={510} y={220} textAnchor="middle" className="a-sub">Files and programs</text>
      <Arrow d="M236 84C300 60 350 60 416 88" />
      <text x={325} y={54} textAnchor="middle" className="a-sub">idle data moves out</text>
      <Arrow d="M416 128C350 164 300 164 236 142" />
      <text x={325} y={180} textAnchor="middle" className="a-sub">needed data moves in</text>
    </Svg>
  );
}
function Gate({ kind, x, y }: { kind: 'and' | 'or' | 'not'; x: number; y: number }) {
  const shape = kind === 'and' ? 'M0 0H34C70 0 70 60 34 60H0Z' : kind === 'or' ? 'M0 0C40 0 62 12 74 30C62 48 40 60 0 60C16 40 16 20 0 0Z' : 'M4 4 60 30 4 56Z';
  const out = kind === 'and' ? 61 : kind === 'or' ? 74 : 74;
  return (
    <g transform={`translate(${x} ${y})`}>
      {kind === 'not' ? <path d="M-40 30H4" className="a-line" /> : <><path d="M-40 16H8" className="a-line" /><path d="M-40 44H8" className="a-line" /></>}
      <path d={`M${out} 30H${out + 40}`} className="a-line" />
      <path d={shape} className="a-box t1" />
      {kind === 'not' && <circle cx={67} cy={30} r={7} className="a-box t1" />}
      <text x={-50} y={kind === 'not' ? 35 : 21} className="a-label" textAnchor="end">A</text>
      {kind !== 'not' && <text x={-50} y={49} className="a-label" textAnchor="end">B</text>}
      <text x={out + 48} y={35} className="a-label">P</text>
    </g>
  );
}
function Gates() {
  return (
    <Svg w={660} h={150} label="The symbols for AND, OR and NOT gates. AND and OR have two inputs, A and B. NOT has one input, A. Each has one output, P.">
      {(['and', 'or', 'not'] as const).map((k, i) => <g key={k}><Gate kind={k} x={72 + i * 222} y={20} /><text x={108 + i * 222} y={126} textAnchor="middle" className="a-label">{k.toUpperCase()}</text></g>)}
    </Svg>
  );
}
function Streetlight() {
  return (
    <Svg w={640} h={260} label="A streetlight that switches on only when it is dark and someone moves nearby. The dark sensor and motion sensor feed an AND gate, which controls the lamp.">
      <Tip />
      <Box x={16} y={34} w={170} h={64} text="Dark sensor (A)" sub="1 when it is dark" tone={4} />
      <Box x={16} y={150} w={170} h={64} text="Motion sensor (B)" sub="1 when someone moves" tone={2} />
      <path d="M186 66H250V110H300M186 182H250V138H300" className="a-line" fill="none" />
      <path d="M294 94H336C376 94 376 154 336 154H294Z" className="a-box t1" />
      <text x={328} y={130} textAnchor="middle" className="a-label">AND</text>
      <Arrow d="M367 124H440" />
      <path d="M470 236V70Q470 40 504 40H546" className="a-post" fill="none" />
      <path d="M540 30H592L584 52H548Z" className="a-box t3" />
      <path d="M548 54 512 236H622L584 54Z" className="a-glow" />
      <text x={566} y={20} textAnchor="middle" className="a-label">Lamp (P)</text>
    </Svg>
  );
}
function SqlAnatomy() {
  const rows = [['SELECT', 'Title, Artist', 'which fields to show'], ['FROM', 'tblMusic', 'which table to look in'], ['WHERE', "Genre = 'Pop'", 'which records to keep']];
  return (
    <Svg w={660} h={216} label="A query has three parts. SELECT chooses the fields, FROM names the table, and WHERE is the condition each record must meet.">
      {rows.map(([k, v, why], i) => (
        <g key={k} transform={`translate(10 ${10 + i * 68})`}>
          <rect width={130} height={54} rx={10} className={'a-box t' + (i + 1)} />
          <text x={65} y={34} textAnchor="middle" className="a-label a-mono">{k}</text>
          <text x={156} y={34} className="a-label a-mono">{v}</text>
          <text x={400} y={33} className="a-sub">{why}</text>
        </g>
      ))}
    </Svg>
  );
}
function TableAnatomy() {
  const rows = [['TrackID', 'Title', 'Genre'], ['1', 'Neon Skies', 'Pop'], ['2', 'Paper Boats', 'Folk'], ['3', 'City Lights', 'Pop']];
  return (
    <Svg w={640} h={250} label="A database table. Each column is a field, each row is a record, and TrackID is the primary key.">
      <Tip />
      {rows.map((r, y) => r.map((t, x) => (
        <g key={`${x}-${y}`}><rect x={150 + x * 140} y={44 + y * 42} width={140} height={42} className={'a-cell' + (y === 0 ? ' head' : x === 1 ? ' col' : y === 2 ? ' row' : '')} />
          <text x={220 + x * 140} y={71 + y * 42} textAnchor="middle" className={y ? 'a-sub' : 'a-label'}>{t}</text></g>
      )))}
      <text x={360} y={18} textAnchor="middle" className="a-label">Field (a column)</text>
      <Arrow d="M360 24V40" />
      <text x={66} y={144} textAnchor="middle" className="a-label">Record</text>
      <text x={66} y={162} textAnchor="middle" className="a-sub">(a row)</text>
      <Arrow d="M106 148H146" />
      <text x={220} y={242} textAnchor="middle" className="a-label">Primary key: a unique ID</text>
    </Svg>
  );
}
export const ART: Record<string, ComponentType> = {
  'os-layers': OsLayers, 'os-functions': OsFunctions, 'virtual-memory': VirtualMemory,
  gates: Gates, streetlight: Streetlight, 'sql-anatomy': SqlAnatomy, 'table-anatomy': TableAnatomy,
};
export const ART_NAMES: Record<string, string> = {
  'os-layers': 'Where the operating system sits', 'os-functions': 'Functions of an operating system', 'virtual-memory': 'Virtual memory',
  gates: 'AND, OR and NOT gates', streetlight: 'Motion-activated streetlight', 'sql-anatomy': 'Parts of an SQL query', 'table-anatomy': 'Parts of a database table',
};
