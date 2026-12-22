// Figures A to D for Specials 01 (Starlight Cinema): the four R050
// design tools side by side, and the flowchart on its own with labels.
import type { ReactNode } from 'react';
import { Badge } from './Art';

const ink = 'currentColor';
const card = 'var(--ep-card)';

function Text({ x, y, size = 10, bold, fill = ink, children }: {
  x: number; y: number; size?: number; bold?: boolean; fill?: string; children: ReactNode;
}) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={bold ? 800 : 400} textAnchor="middle" fill={fill}>
      {children}
    </text>
  );
}

const Fig = ({ id, box, label, children }: { id: string; box: string; label: string; children: ReactNode }) => (
  <figure>
    <svg viewBox={box} role="img" aria-label={`Figure ${id}: ${label}`}>
      {children}
    </svg>
    <figcaption>Figure {id}</figcaption>
  </figure>
);

function MindMap() {
  const branches: [number, number, string, [number, number, string][]][] = [
    [80, 62, 'Films', [[42, 22, 'Now showing'], [122, 22, 'Coming soon']]],
    [240, 62, 'Seats', [[204, 22, 'Seat map'], [282, 22, 'Wheelchair']]],
    [80, 158, 'Snacks', [[42, 200, 'Popcorn'], [122, 200, 'Drinks']]],
    [240, 158, 'Payment', [[204, 200, 'Card'], [282, 200, 'Gift voucher']]],
  ];
  return (
    <Fig id="A" box="0 0 320 220" label="Ticket kiosk in the centre, joined by lines to Films, Seats, Snacks and Payment. Each of these is joined to two smaller ideas, such as Now showing and Coming soon.">
      <g stroke={ink} strokeWidth="1.6" fill="none">
        {branches.map(([x, y, t, subs]) => (
          <g key={t}>
            <path d={`M160 110L${x} ${y}`} />
            {subs.map(([sx, sy, st]) => <path key={st} d={`M${x} ${y}L${sx} ${sy}`} />)}
          </g>
        ))}
        <rect x="112" y="94" width="96" height="32" rx="16" fill={card} strokeWidth="2" />
        {branches.map(([x, y, t, subs]) => (
          <g key={t} fill={card}>
            <rect x={x - 34} y={y - 11} width="68" height="22" rx="6" />
            {subs.map(([sx, sy, st]) => <rect key={st} x={sx - 35} y={sy - 9} width="70" height="18" rx="9" strokeWidth="1" />)}
          </g>
        ))}
      </g>
      <Text x={160} y={114} bold>Ticket kiosk</Text>
      {branches.map(([x, y, t, subs]) => (
        <g key={t}>
          <Text x={x} y={y + 4}>{t}</Text>
          {subs.map(([sx, sy, st]) => <Text key={st} x={sx} y={sy + 3} size={9}>{st}</Text>)}
        </g>
      ))}
    </Fig>
  );
}

export function StarlightFlowchart({ labels = true }: { labels?: boolean }) {
  return (
    <Fig id="B" box="0 0 320 330" label={`a Start shape leads to Enter number of tickets, then the question Are enough seats free? Yes leads to Take payment and then End. No leads to Show sold out message and then End.${labels ? ' A labels Enter number of tickets, drawn as a parallelogram. B labels the question, drawn as a diamond. C labels Take payment, drawn as a rectangle.' : ''}`}>
      <defs>
        <marker id="sl-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0l8 4-8 4z" fill={ink} />
        </marker>
      </defs>
      <g stroke={ink} strokeWidth="1.6" fill={card}>
        <rect x="90" y="8" width="80" height="28" rx="14" />
        <path d="M78 60h124l-16 34H62z" />
        <path d="M130 118l66 34-66 34-66-34z" />
        <rect x="76" y="218" width="108" height="32" />
        <path d="M228 135h88l-10 34h-88z" />
        <rect x="90" y="286" width="80" height="28" rx="14" />
      </g>
      <g stroke={ink} strokeWidth="1.5" fill="none" markerEnd="url(#sl-arrow)">
        <path d="M130 36v23M130 94v23M130 186v31M130 250v35M196 152h26M266 169v131h-95" />
      </g>
      <Text x={130} y={26}>Start</Text>
      <Text x={132} y={74}>Enter number</Text>
      <Text x={132} y={87}>of tickets</Text>
      <Text x={130} y={149}>Are enough</Text>
      <Text x={130} y={162}>seats free?</Text>
      <Text x={130} y={238}>Take payment</Text>
      <Text x={267} y={149}>Show “Sold</Text>
      <Text x={267} y={162}>out” message</Text>
      <Text x={130} y={304}>End</Text>
      <Text x={146} y={204} size={9}>Yes</Text>
      <Text x={208} y={146} size={9}>No</Text>
      {labels && (
        <>
          <Badge x={44} y={77} id="A" />
          <Badge x={44} y={152} id="B" />
          <Badge x={56} y={234} id="C" />
        </>
      )}
    </Fig>
  );
}

function Wireframe() {
  return (
    <Fig id="C" box="0 0 180 250" label="a kiosk screen layout with crossed boxes for pictures, grey bars for text, a search box and plain buttons. No colours or photos.">
      <g stroke={ink} strokeWidth="1.4" fill="none">
        <rect x="10" y="6" width="160" height="238" rx="8" strokeWidth="2" />
        <rect x="22" y="18" width="30" height="22" />
        <path d="M22 18l30 22M52 18L22 40" />
        <rect x="62" y="20" width="96" height="18" rx="9" />
        <circle cx="148" cy="28" r="3.5" />
        <path d="M150.500 30.500l3 3" />
        {[52, 118].map((y) => [22, 94].map((x) => (
          <g key={`${x}-${y}`}>
            <rect x={x} y={y} width="64" height="40" />
            <path d={`M${x} ${y}l64 40M${x + 64} ${y}l-64 40`} />
          </g>
        )))}
        <rect x="22" y="188" width="60" height="22" rx="5" />
        <rect x="98" y="188" width="60" height="22" rx="5" />
      </g>
      {[98, 164].map((y) => [22, 94].map((x) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="50" height="6" rx="2" fill="#9ca3af" />
      )))}
      <Text x={52} y={203} size={9}>Back</Text>
      <Text x={128} y={203} size={9}>Next</Text>
      <rect x="50" y="222" width="80" height="6" rx="2" fill="#9ca3af" />
    </Fig>
  );
}

function Flyer() {
  const navy = '#3b1f5f';
  return (
    <Fig id="D" box="0 0 250 250" label="a flyer sketched in full colour with the headline Family Film Club, a picture of a film reel, the day, the price and a QR code. Notes around it give the font, the colours and where items go.">
      <rect x="62" y="6" width="126" height="238" fill="#fff" stroke={ink} strokeWidth="2" />
      <rect x="62" y="6" width="126" height="52" fill={navy} />
      <Text x={125} y={29} size={14} bold fill="#ffd34d">FAMILY</Text>
      <Text x={125} y={47} size={14} bold fill="#ffd34d">FILM CLUB</Text>
      <circle cx="125" cy="102" r="33" fill="#ffd34d" stroke={navy} strokeWidth="3" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={125 + 19 * Math.sin((a * Math.PI) / 180)} cy={102 - 19 * Math.cos((a * Math.PI) / 180)} r="7" fill={navy} />
      ))}
      <Text x={125} y={156} fill={navy}>Every Saturday · 10am</Text>
      <Text x={125} y={175} size={13} bold fill={navy}>Tickets £3</Text>
      <rect x="110" y="188" width="30" height="30" fill={navy} />
      <rect x="115" y="193" width="8" height="8" fill="#fff" />
      <rect x="127" y="205" width="8" height="8" fill="#fff" />
      <Text x={125} y={233} size={8} fill={navy}>Scan to book</Text>
      <g stroke={ink} strokeWidth="1" strokeDasharray="3 3">
        <path d="M46 32h22M46 102h44M204 32h-22M204 172h-38M46 204h62" />
      </g>
      <Text x={24} y={30} size={8}>Bold font,</Text>
      <Text x={24} y={40} size={8}>32 pt</Text>
      <Text x={24} y={100} size={8}>Film reel,</Text>
      <Text x={24} y={110} size={8}>centred</Text>
      <Text x={226} y={30} size={8}>Purple and</Text>
      <Text x={226} y={40} size={8}>yellow</Text>
      <Text x={226} y={170} size={8}>Price stands</Text>
      <Text x={226} y={180} size={8}>out</Text>
      <Text x={24} y={202} size={8}>Links to the</Text>
      <Text x={24} y={212} size={8}>website</Text>
    </Fig>
  );
}

export function StarlightTools() {
  return (
    <div className="ep-figures pairs">
      <MindMap />
      <StarlightFlowchart labels={false} />
      <Wireframe />
      <Flyer />
    </div>
  );
}
