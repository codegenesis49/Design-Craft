// Original illustrations for ExamPrep. Each is a small, purposeful scene
// drawn with the topic colour; all are decorative (aria-hidden).
import { onBackdrop } from '../../shared/backdrop';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { X, ZoomIn } from 'lucide-react';
import { useLearning } from '../../learning/session';
import type { Drawing } from '../art/kit';
import './picture.css';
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

const spinPoster = () => visualisation('spin-class');
const libraryPage = () => ({
  ...visualisation('library-page', {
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
  const [large, setLarge] = useState(false);
  const src = useMemo(() => drawingUrl(drawing.svg), [drawing.svg]);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (large) box.current?.showModal?.();
  }, [large]);
  return (
    <figure className={'ep-pic' + (wide ? ' wide' : '')}>
      <img src={src} alt={drawing.alt} draggable={false} />
      <figcaption>
        {caption}{' '}
        <button type="button" className="ep-zoom" onClick={() => setLarge(true)}>
          <ZoomIn size={16} aria-hidden="true" /> Larger<span className="ep-sr"> picture</span>
        </button>
      </figcaption>
      {large && (
        <dialog ref={box} className="ep-pic-large" aria-label="Larger picture" onClose={() => setLarge(false)} onClick={(e) => onBackdrop(e) && setLarge(false)}>
          <button type="button" className="ep-btn small" autoFocus onClick={() => setLarge(false)}>
            <X size={16} aria-hidden="true" /> Close
          </button>
          <div className="ep-pic-scroll"><img src={src} alt={drawing.alt} /></div>
        </dialog>
      )}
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
          <figure>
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
            <figcaption>Figure A</figcaption>
          </figure>
<Picture drawing={spinPoster()} caption="Figure B" wide />
          <Figure name="riverside-mindmap" />
          <Figure name="riverside-flowchart" />
        </div>
      );
    case 'riverside-mindmap':
      return (
        <figure>
          <svg
            viewBox="0 0 320 220"
            role="img"
            aria-label="Figure C: mind map. Centre: Class booking screen, labelled C. Branches: Content (Class times, Logo), Colour scheme (Navy blue, White text), Navigation (Home button, Back button), Accessibility (Large text, Voice). Label A marks the line from the centre to Navigation. Label B marks the Voice node."
          >
            <g stroke={ink} strokeWidth="1.6" fill="none">
              <path d="M160 110L80 60M160 110L240 60M160 110L80 160M160 110L240 160" />
              <path d="M80 60L40 24M80 60L120 24M240 60L200 24M240 60L284 24M80 160L40 200M80 160L124 200M240 160L196 200M240 160L284 200" />
            </g>
            <g fontSize="10" textAnchor="middle" fill={ink}>
              <rect
                x="98"
                y="94"
                width="124"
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
                    x={(x as number) - 38}
                    y={(y as number) - 11}
                    width="76"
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
                [200, 24, 'Navy blue'],
                [284, 24, 'White text'],
                [40, 200, 'Home button'],
                [124, 200, 'Back button'],
                [196, 200, 'Large text'],
                [284, 200, 'Voice'],
              ].map(([x, y, t]) => (
                <g key={t as string}>
                  <rect x={(x as number) - 31} y={(y as number) - 9} width="62" height="18" rx="9" fill="var(--ep-card)" stroke={ink} />
                  <text x={x as number} y={(y as number) + 3} fontSize="9">
                    {t}
                  </text>
                </g>
              ))}
            </g>
            <Badge x={118} y={136} id="A" />
            <Badge x={306} y={180} id="B" />
            <Badge x={236} y={104} id="C" />
          </svg>
          <figcaption>Figure C</figcaption>
        </figure>
      );
    case 'riverside-flowchart':
      return (
        <figure>
          <svg
            viewBox="0 0 300 300"
            role="img"
            aria-label="Figure D: flowchart. B: rounded Start. Then Load class timetable. Then A: diamond Is the class full? Yes leads to Add member to waiting list. No leads to C: Confirm booking. Both lead to End."
          >
            <g stroke={ink} strokeWidth="1.6" fill="var(--ep-card)">
              <rect x="110" y="10" width="80" height="28" rx="14" />
              <rect x="100" y="60" width="100" height="32" />
              <path d="M150 112l46 30-46 30-46-30z" />
              <rect x="96" y="194" width="108" height="32" />
              <rect x="214" y="126" width="80" height="32" />
              <rect x="110" y="256" width="80" height="28" rx="14" />
            </g>
            <g
              stroke={ink}
              strokeWidth="1.6"
              fill="none"
              markerEnd="url(#ep-arrow)"
            >
              <path d="M150 38v20M150 92v18M150 172v20M150 226v28M196 142h16M254 158v112h-62" />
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
            <g fontSize="10" textAnchor="middle" fill={ink}>
              <text x="150" y="28">
                Start
              </text>
              <text x="150" y="80">
                Load class timetable
              </text>
              <text x="150" y="140">
                Is the class
              </text>
              <text x="150" y="152">
                full?
              </text>
              <text x="150" y="214">
                Confirm booking
              </text>
              <text x="254" y="140">
                Add member to
              </text>
              <text x="254" y="151">
                waiting list
              </text>
              <text x="150" y="274">
                End
              </text>
              <text x="204" y="136" fontSize="9">
                Yes
              </text>
              <text x="140" y="186" fontSize="9">
                No
              </text>
            </g>
            <Badge x={86} y={142} id="A" />
            <Badge x={210} y={24} id="B" />
            <Badge x={84} y={210} id="C" />
          </svg>
          <figcaption>Figure D</figcaption>
        </figure>
      );
    case 'flowchart-symbols':
      return (
        <figure>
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
        </figure>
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
        <figure>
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
          <figcaption>Wireframe symbols 1 to 8</figcaption>
        </figure>
      );
    }
    case 'library-poster':
      return <Picture drawing={libraryPage()} caption="Fig. 5" />;
    case 'kiosk-flowchart':
      return (
        <figure>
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
              <path d="M78 56h92l-14 30H64z" />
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
            <Badge x={40} y={130} id="P" />
            <Badge x={40} y={70} id="Q" />
            <Badge x={40} y={22} id="R" />
          </svg>
          <figcaption>Fig. 6</figcaption>
        </figure>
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

export function Badge({ x, y, id }: { x: number; y: number; id: string }) {
  return (
    <g className="ep-fig-badge">
      <circle cx={x} cy={y} r="11" fill="var(--ep-ink)" stroke="none" />
      <text
        x={x}
        y={y + 4}
        textAnchor="middle"
        fontSize="12"
        fontWeight="800"
        fill="var(--ep-card)"
        stroke="none"
      >
        {id}
      </text>
    </g>
  );
}
