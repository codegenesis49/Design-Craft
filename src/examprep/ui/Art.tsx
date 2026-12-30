// Original illustrations for ExamPrep. Each is a small, purposeful scene
// drawn with the topic colour; all are decorative (aria-hidden).
import { useMemo, type ReactNode } from 'react';
import { useLearning } from '../../learning/session';
import type { Drawing } from '../art/kit';
import { Enlarge, Shown } from './Viewer';
import { visualisation } from '../art/posters';
import { drawingUrl, useDiagram, useLibrary } from '../content/learning';
import type { IllustrationName, FigureName } from '../types';
import { StarlightFlowchart, StarlightTools } from './StarlightFigures';

export function TopicArt({
  name,
  colour,
  size = 72,
}: {
  name: IllustrationName;
  colour: string;
  size?: number;
}) {
  const soft = colour + '22';
  const mid = colour + '55';
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 72 72',
    'aria-hidden': true,
    className: 'ep-art',
  } as const;
  switch (name) {
    case 'design':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="64" height="64" rx="20" fill={soft} />
          <path
            d="M36 36 L18 20 M36 36 L54 22 M36 36 L20 54 M36 36 L54 52"
            stroke={colour}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="36" cy="36" r="9" fill={colour} />
          <circle
            cx="18"
            cy="20"
            r="5.5"
            fill="#fff"
            stroke={colour}
            strokeWidth="2.5"
          />
          <circle
            cx="54"
            cy="22"
            r="5.5"
            fill="#fff"
            stroke={colour}
            strokeWidth="2.5"
          />
          <rect
            x="14"
            y="49"
            width="12"
            height="10"
            rx="3"
            fill={mid}
            stroke={colour}
            strokeWidth="2"
          />
          <path
            d="M48 46 l6 6 -6 6 -6 -6z"
            fill="#fff"
            stroke={colour}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'hci':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="64" height="64" rx="20" fill={soft} />
          <rect
            x="22"
            y="12"
            width="28"
            height="46"
            rx="6"
            fill="#fff"
            stroke={colour}
            strokeWidth="2.5"
          />
          <rect x="27" y="19" width="18" height="6" rx="2" fill={mid} />
          <rect x="27" y="29" width="8" height="8" rx="2" fill={colour} />
          <rect x="37" y="29" width="8" height="8" rx="2" fill={mid} />
          <path
            d="M40 46c0-3 4-3 4 0v-6c0-3 4-3 4 0v4c0-2.5 4-2.5 4 0v8c0 6-4 10-10 10s-9-4-11-8l-2-4c-1-3 2-4 4-2l3 4z"
            fill="#fff"
            stroke={colour}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'data':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="64" height="64" rx="20" fill={soft} />
          <rect
            x="12"
            y="16"
            width="40"
            height="36"
            rx="5"
            fill="#fff"
            stroke={colour}
            strokeWidth="2.5"
          />
          <path d="M12 28h40M12 40h40M28 16v36" stroke={mid} strokeWidth="2" />
          <rect x="14" y="18" width="12" height="8" rx="1.5" fill={mid} />
          <circle cx="52" cy="50" r="11" fill={colour} />
          <path
            d="M46.5 50.5l4 4 7-8"
            stroke="#fff"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'security':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="64" height="64" rx="20" fill={soft} />
          <path
            d="M36 10l20 8v14c0 13-8 23-20 28-12-5-20-15-20-28V18z"
            fill="#fff"
            stroke={colour}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <rect x="27" y="33" width="18" height="14" rx="3" fill={colour} />
          <path
            d="M30.5 33v-4a5.5 5.5 0 0111 0v4"
            stroke={colour}
            strokeWidth="2.5"
            fill="none"
          />
          <circle cx="36" cy="40" r="2.2" fill="#fff" />
        </svg>
      );
    case 'comms':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="64" height="64" rx="20" fill={soft} />
          <path
            d="M14 30a31 31 0 0144 0M20 37a22 22 0 0132 0M26 44a13 13 0 0120 0"
            stroke={colour}
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
          <circle cx="36" cy="51" r="3.5" fill={colour} />
          <path
            d="M46 12h14a4 4 0 014 4v8a4 4 0 01-4 4h-6l-5 4v-4h-3a4 4 0 01-4-4v-8a4 4 0 014-4z"
            fill="#fff"
            stroke={colour}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'ioe':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="64" height="64" rx="20" fill={soft} />
          <path
            d="M16 36l20-18 20 18v20H16z"
            fill="#fff"
            stroke={colour}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="36" cy="42" r="5" fill={colour} />
          <path
            d="M36 42l-12 8M36 42l12 8M36 42v-12"
            stroke={colour}
            strokeWidth="2"
          />
          <circle
            cx="24"
            cy="50"
            r="3"
            fill={mid}
            stroke={colour}
            strokeWidth="1.5"
          />
          <circle
            cx="48"
            cy="50"
            r="3"
            fill={mid}
            stroke={colour}
            strokeWidth="1.5"
          />
          <circle
            cx="36"
            cy="30"
            r="3"
            fill={mid}
            stroke={colour}
            strokeWidth="1.5"
          />
        </svg>
      );
  }
}

/** Exam figures. Labels A–C are drawn as letter badges the student names. */
export function Figure({ name }: { name: FigureName }) {
  const { client } = useLearning();
  // A drawing in the diagram library replaces the built-in one of the same name.
  return useLibrary(client).diagrams[name] ? <Kept name={name} fallback={<BuiltIn name={name} />} /> : <BuiltIn name={name} />;
}

const spinPoster = () => visualisation('spin-class', { big: true });
const libraryPage = () => ({
  ...visualisation('library-page', {
    big: true,
    letters: { heading: 'A', picture: 'B' },
    tags: { colours: 'C', size: 'D', font: 'E', button: 'F' },
  }),
  alt: 'A visualisation diagram of a library web page. A points to the large words Summer Reading Challenge; B points to a drawing of a stack of books; C is a note saying navy and yellow; D is a note on the books saying 40% of the page width; E is a note on the words at the top saying bold and rounded, 32 pt; F is a note on the Sign up button saying centred at the bottom.',
});

/** A drawing from the diagram library, with a larger view. */
function Kept({ name, fallback = null }: { name: string; fallback?: ReactNode }) {
  const { client } = useLearning();
  const d = useDiagram(client, name, true);
  if (d === undefined) return <p className="ep-muted" role="status">Loading the diagram…</p>;
  if (!d) return fallback ? <>{fallback}</> : <p className="ep-muted" role="status">This diagram could not be loaded. Check your connection and try again.</p>;
  return <Picture drawing={d} />;
}

/** Any drawing kept as SVG text. It is shown as a picture, never as page code. */
export function Picture({ drawing, caption, wide }: { drawing: Pick<Drawing, 'alt' | 'svg'>; caption?: string; wide?: boolean }) {
  const src = useMemo(() => drawingUrl(drawing.svg), [drawing.svg]);
  const img = <img src={src} alt={drawing.alt} draggable={false} />;
  return (
    <figure className={'ep-pic' + (wide ? ' wide' : '') + (/^(a )?visualisation diagram/i.test(drawing.alt) ? ' vis' : '')}>
      {img}
      <figcaption>{caption} <Enlarge name={caption ?? 'picture'}>{img}</Enlarge></figcaption>
    </figure>
  );
}

/** The names BuiltIn can draw. Everything else is in the diagram library. */
export const BUILT_IN: ReadonlySet<string> = new Set(['riverside-wireframe', 'riverside-poster', 'riverside-mindmap', 'riverside-flowchart', 'flowchart-symbols', 'wireframe-symbols', 'library-poster', 'kiosk-flowchart', 'starlight-tools', 'starlight-flowchart']);
export function BuiltIn({ name }: { name: FigureName }) {
  const ink = 'currentColor';
  switch (name) {
    case 'riverside-wireframe':
      return (
        <div className="ep-figures">
          <Shown caption="Figure A" className="tall">
            <svg
              viewBox="0 0 180 250"
              role="img"
              aria-label="Figure A: a phone screen layout with a crossed image box, grey text bars and three buttons, no colour"
            >
              <rect
                x="10"
                y="6"
                width="160"
                height="238"
                rx="16"
                fill="none"
                stroke={ink}
                strokeWidth="2"
              />
              <rect
                x="24"
                y="22"
                width="40"
                height="18"
                fill="none"
                stroke={ink}
              />
              <path d="M24 22l40 18M64 22l-40 18" stroke={ink} />
              <rect x="74" y="26" width="80" height="8" rx="2" fill="#9ca3af" />
              <rect
                x="24"
                y="52"
                width="132"
                height="66"
                fill="none"
                stroke={ink}
              />
              <path d="M24 52l132 66M156 52l-132 66" stroke={ink} />
              {[132, 146, 160].map((y) => (
                <rect
                  key={y}
                  x="24"
                  y={y}
                  width={y === 160 ? 80 : 132}
                  height="6"
                  rx="2"
                  fill="#9ca3af"
                />
              ))}
              {[180, 204].map((y) => (
                <rect
                  key={y}
                  x="24"
                  y={y}
                  width="132"
                  height="18"
                  rx="6"
                  fill="none"
                  stroke={ink}
                />
              ))}
              <text x="90" y="193" textAnchor="middle" fontSize="9" fill={ink}>
                Spin · Mon 6pm
              </text>
              <text x="90" y="217" textAnchor="middle" fontSize="9" fill={ink}>
                Book class
              </text>
            </svg>
          </Shown>
          <Picture drawing={spinPoster()} caption="Figure B" />
          <Figure name="riverside-mindmap" />
          <Figure name="riverside-flowchart" />
        </div>
      );
    case 'riverside-mindmap':
      return (
        <Shown caption="Figure C" className="wide map">
          <svg
            viewBox="-1 8 326 248"
            role="img"
            aria-label="Figure C: mind map. Centre: Class booking screen, labelled C. Branches: Content (Class times, Logo), Colour scheme (Navy blue, White text), Navigation (Home button, Back button), Accessibility (Large text, Voice). Label A marks the line from the centre to Navigation. Label B marks the Voice node."
          >
            <g stroke={ink} strokeWidth="1.6" fill="none">
              <path d="M160 110L80 60M160 110L240 60M160 110L80 160M160 110L240 160" />
              <path d="M80 60L40 24M80 60L120 24M240 60L202 24M240 60L284 24M80 160L40 200M80 160L120 200M240 160L202 200M240 160L284 200" />
            </g>
            <g fontSize="12" textAnchor="middle" fill={ink}>
              <rect
                x="84"
                y="94"
                width="152"
                height="32"
                rx="16"
                fill="var(--ep-card)"
                stroke={ink}
                strokeWidth="2"
              />
              <text x="160" y="114" fontWeight="700">
                Class booking screen
              </text>
              {[
                [80, 60, 'Content'],
                [240, 60, 'Colour scheme'],
                [80, 160, 'Navigation'],
                [240, 160, 'Accessibility'],
              ].map(([x, y, t]) => (
                <g key={t as string}>
                  <rect
                    x={(x as number) - 46}
                    y={(y as number) - 11}
                    width="92"
                    height="22"
                    rx="6"
                    fill="var(--ep-card)"
                    stroke={ink}
                  />
                  <text x={x as number} y={(y as number) + 4}>
                    {t}
                  </text>
                </g>
              ))}
              {[
                [40, 24, 'Class times'],
                [120, 24, 'Logo'],
                [202, 24, 'Navy blue'],
                [284, 24, 'White text'],
                [40, 200, 'Home button'],
                [120, 200, 'Back button'],
                [202, 200, 'Large text'],
                [284, 200, 'Voice'],
              ].map(([x, y, t]) => (
                <g key={t as string}>
                  <rect x={(x as number) - 38} y={(y as number) - 10} width="76" height="20" rx="9" fill="var(--ep-card)" stroke={ink} />
                  <text x={x as number} y={(y as number) + 4} fontSize="10.5">
                    {t}
                  </text>
                </g>
              ))}
            </g>
            <Pointer x={14} y={110} id="A" to={[119, 135.5]} along="M134 126L97 149" />
            <Pointer x={284} y={242} id="B" to={[284, 210]} />
            <Pointer x={286} y={110} id="C" to={[236, 110]} />
          </svg>
        </Shown>
      );
    case 'riverside-flowchart':
      return (
        <Shown caption="Figure D" className="wide flow">
          <svg
            viewBox="14 4 332 288"
            role="img"
            aria-label="Figure D: flowchart. B: rounded Start. Then Load class timetable. Then A: diamond Is the class full? Yes leads to Add member to waiting list. No leads to C: Confirm booking. Both lead to End."
          >
            <g stroke={ink} strokeWidth="1.6" fill="var(--ep-card)">
              <rect x="110" y="10" width="80" height="28" rx="14" />
              <rect x="82" y="60" width="136" height="32" />
              <path d="M150 110l64 34-64 34-64-34z" />
              <rect x="92" y="198" width="116" height="32" />
              <rect x="246" y="123" width="96" height="42" />
              <rect x="110" y="256" width="80" height="28" rx="14" />
            </g>
            <g
              stroke={ink}
              strokeWidth="1.6"
              fill="none"
              markerEnd="url(#ep-arrow)"
            >
              {['M150 38v20', 'M150 92v16', 'M150 178v18', 'M150 230v24', 'M214 144h30', 'M294 165v105h-102'].map((d) => <path key={d} d={d} />)}
            </g>
            <defs>
              <marker
                id="ep-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0 0L10 5L0 10z" fill={ink} />
              </marker>
            </defs>
            <g fontSize="12" textAnchor="middle" fill={ink}>
              <text x="150" y="28">
                Start
              </text>
              <text x="150" y="80">
                Load class timetable
              </text>
              <text x="150" y="142">
                Is the class
              </text>
              <text x="150" y="156">
                full?
              </text>
              <text x="150" y="218">
                Confirm booking
              </text>
              <text x="294" y="141" fontSize="11">
                Add member to
              </text>
              <text x="294" y="156" fontSize="11">
                waiting list
              </text>
              <text x="150" y="274">
                End
              </text>
              <text x="228" y="138" fontSize="11.5">
                Yes
              </text>
              <text x="132" y="191" fontSize="11.5">
                No
              </text>
            </g>
            <Pointer x={30} y={144} id="A" to={[86, 144]} />
            <Pointer x={30} y={24} id="B" to={[110, 24]} />
            <Pointer x={30} y={214} id="C" to={[92, 214]} />
          </svg>
        </Shown>
      );
    case 'flowchart-symbols':
      return (
        <Shown name="the flowchart shapes">
          <svg
            viewBox="0 4 330 74"
            role="img"
            aria-label="Four flowchart shapes: oval, diamond, rectangle, parallelogram"
          >
            <g stroke={ink} strokeWidth="1.8" fill="var(--ep-card)">
              <rect x="8" y="20" width="62" height="30" rx="15" />
              <path d="M120 12l30 23-30 23-30-23z" />
              <rect x="174" y="20" width="62" height="30" />
              <path d="M262 50l12-30h46l-12 30z" />
            </g>
            <g fontSize="9" textAnchor="middle" fill={ink}>
              <text x="39" y="71">
                Oval
              </text>
              <text x="120" y="71">
                Diamond
              </text>
              <text x="205" y="71">
                Rectangle
              </text>
              <text x="290" y="71">
                Parallelogram
              </text>
            </g>
          </svg>
        </Shown>
      );
    case 'wireframe-symbols': {
      const cell = (n: number) => ({
        x: 8 + ((n - 1) % 4) * 96,
        y: 8 + Math.floor((n - 1) / 4) * 84,
      });
      const Box = ({ n, children }: { n: number; children: JSX.Element }) => {
        const { x, y } = cell(n);
        return (
          <g transform={`translate(${x} ${y})`}>
            <rect
              width="88"
              height="76"
              rx="8"
              fill="none"
              stroke="var(--ep-line-2)"
            />
            <text x="8" y="16" fontSize="12" fontWeight="800" fill={ink} stroke="none">
              {n}
            </text>
            <g transform="translate(10 22)">{children}</g>
          </g>
        );
      };
      return (
        <Shown caption="Wireframe symbols 1 to 8">
          <svg
            viewBox="0 0 392 176"
            style={{ width: '100%', maxWidth: 560 }}
            role="img"
            aria-label="Eight wireframe symbols numbered 1 to 8: 1 three circles with text, one filled; 2 a box with a cross through it; 3 a rounded box with a word; 4 a box with a down arrow; 5 wiggly lines; 6 three small squares with ticks; 7 a long box with a magnifying glass; 8 an empty long box with a label"
          >
            <g stroke={ink} strokeWidth="1.6" fill="none">
              <Box n={1}>
                <g>
                  {[0, 1, 2].map((i) => (
                    <g key={i} transform={`translate(0 ${i * 15})`}>
                      <circle cx="6" cy="6" r="5" />
                      {i === 0 && <circle cx="6" cy="6" r="2.2" fill={ink} />}
                      <path
                        d="M16 6h40"
                        strokeWidth="3"
                        stroke="var(--ep-line-2)"
                      />
                    </g>
                  ))}
                </g>
              </Box>
              <Box n={2}>
                <g>
                  <rect width="68" height="44" />
                  <path d="M0 0l68 44M68 0L0 44" />
                </g>
              </Box>
              <Box n={3}>
                <g>
                  <rect y="10" width="68" height="24" rx="12" />
                  <text
                    x="34"
                    y="26"
                    fontSize="10"
                    textAnchor="middle"
                    fill={ink}
                    stroke="none"
                  >
                    SUBMIT
                  </text>
                </g>
              </Box>
              <Box n={4}>
                <g>
                  <rect y="10" width="68" height="22" />
                  <path d="M50 10v22" />
                  <path d="M55 18l4 5 4-5" />
                  <path
                    d="M6 21h34"
                    strokeWidth="3"
                    stroke="var(--ep-line-2)"
                  />
                </g>
              </Box>
              <Box n={5}>
                <path d="M0 8q5-6 10 0t10 0 10 0 10 0 10 0 10 0M0 24q5-6 10 0t10 0 10 0 10 0 10 0 10 0M0 40q5-6 10 0t10 0 10 0 10 0" />
              </Box>
              <Box n={6}>
                <g>
                  {[0, 1, 2].map((i) => (
                    <g key={i} transform={`translate(0 ${i * 15})`}>
                      <rect width="10" height="10" />
                      {i !== 1 && <path d="M2 5l3 3 5-7" />}
                      <path
                        d="M16 5h40"
                        strokeWidth="3"
                        stroke="var(--ep-line-2)"
                      />
                    </g>
                  ))}
                </g>
              </Box>
              <Box n={7}>
                <g>
                  <rect y="12" width="68" height="20" rx="10" />
                  <circle cx="56" cy="21" r="4.5" />
                  <path d="M59 24l4 4" />
                </g>
              </Box>
              <Box n={8}>
                <g>
                  <path d="M0 6h26" strokeWidth="3" stroke="var(--ep-line-2)" />
                  <rect y="14" width="68" height="20" />
                </g>
              </Box>
            </g>
          </svg>
        </Shown>
      );
    }
    case 'library-poster':
      return <Picture drawing={libraryPage()} caption="Fig. 5" />;
    case 'kiosk-flowchart':
      return (
        <Shown caption="Fig. 6">
          <svg
            viewBox="0 0 360 400"
            role="img"
            aria-label="Fig. 6 flowchart. R: Start. Q: Scan library card. P: Card valid? No: display Card not valid, then End. Yes: Books on loan fewer than 5? No: display Limit reached, then End. Yes: Scan book, then empty box X, then Print receipt, then End."
          >
            <defs>
              <marker
                id="kf-arrow"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="7"
                markerHeight="7"
                orient="auto"
              >
                <path d="M0 0l8 4-8 4z" fill={ink} />
              </marker>
            </defs>
            <g stroke={ink} strokeWidth="1.6" fill="var(--ep-card)">
              <rect x="70" y="8" width="90" height="28" rx="14" />
              <path d="M70 56h108l-14 30H56z" />
              <path d="M115 104l55 26-55 26-55-26z" />
              <path d="M115 176l62 28-62 28-62-28z" />
              <path d="M78 252h92l-14 30H64z" />
              <rect
                x="65"
                y="300"
                width="100"
                height="28"
                strokeDasharray="5 4"
              />
              <rect x="65" y="346" width="100" height="28" />
              <path d="M220 116h110l-10 28H210z" />
              <path d="M228 190h110l-10 28H218z" />
              <rect x="190" y="352" width="70" height="26" rx="13" />
            </g>
            <g
              stroke={ink}
              strokeWidth="1.5"
              fill="none"
              markerEnd="url(#kf-arrow)"
            >
              <path d="M115 36v20" />
              <path d="M115 86v18" />
              <path d="M115 156v20" />
              <path d="M115 232v20" />
              <path d="M115 282v18" />
              <path d="M115 328v18" />
              <path d="M165 360h25" />
              <path d="M170 130h45" />
              <path d="M177 204h46" />
              <path d="M275 144v12h74v209h-86" />
              <path d="M283 218v147" markerEnd="none" />
            </g>
            <g fontSize="10" textAnchor="middle" fill={ink}>
              <text x="115" y="26">
                Start
              </text>
              <text x="117" y="75">
                Scan library card
              </text>
              <text x="115" y="133">
                Card valid?
              </text>
              <text x="115" y="202">
                Books on loan
              </text>
              <text x="115" y="214">
                fewer than 5?
              </text>
              <text x="117" y="271">
                Scan book
              </text>
              <text x="115" y="318" fontWeight="800">
                X
              </text>
              <text x="115" y="364">
                Print receipt
              </text>
              <text x="270" y="127">
                Display
              </text>
              <text x="278" y="201">
                Display
              </text>
              <text x="225" y="369">
                End
              </text>
            </g>
            <g fontSize="9" textAnchor="middle" fill={ink}>
              <text x="270" y="139">
                “Card not valid”
              </text>
              <text x="278" y="213">
                “Limit reached”
              </text>
              <text x="190" y="125">
                No
              </text>
              <text x="198" y="198">
                No
              </text>
              <text x="129" y="168">
                Yes
              </text>
              <text x="129" y="244">
                Yes
              </text>
            </g>
            <Pointer x={16} y={130} id="P" to={[60, 130]} />
            <Pointer x={16} y={71} id="Q" to={[63, 71]} />
            <Pointer x={16} y={22} id="R" to={[70, 22]} />
          </svg>
        </Shown>
      );
    case 'starlight-tools':
      return <StarlightTools />;
    case 'starlight-flowchart':
      return <StarlightFlowchart />;
    case 'community-centre':
      return null;
    default:
      return <Kept name={name} />;
  }
}

/** A letter in clear space, with a dashed line to a dot on the exact part it
    names. `along` marks a length of line, for when the part is a line. */
export function Pointer({ x, y, id, to: [tx, ty], along }: { x: number; y: number; id: string; to: [number, number]; along?: string }) {
  return (
    <g className="ep-fig-badge" fill="none">
      {along && <path d={along} stroke="var(--ep-point)" strokeWidth="10" strokeLinecap="round" opacity="0.3" />}
      <path d={`M${x} ${y}L${tx} ${ty}`} stroke="var(--ep-card)" strokeWidth="4.5" />
      <path d={`M${x} ${y}L${tx} ${ty}`} stroke="var(--ep-point)" strokeWidth="1.8" strokeDasharray="5 3.5" />
      <circle cx={tx} cy={ty} r="3.6" fill="var(--ep-point)" stroke="var(--ep-card)" strokeWidth="1.2" />
      <circle cx={x} cy={y} r="11" fill="var(--ep-ink)" stroke="none" />
      <text x={x} y={y + 4} textAnchor="middle" fontSize="12" fontWeight="800" fill="var(--ep-card)" stroke="none">{id}</text>
    </g>
  );
}
