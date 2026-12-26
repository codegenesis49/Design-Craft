import type { CSSProperties } from 'react';
import { Check, X } from 'lucide-react';

// Colour is never the only cue: every tile also has a shape and a letter.
export const TILES = [
  { colour: '#BE185D', edge: '#831043', shape: 'bolt', letter: 'A' },
  { colour: '#5B3FD6', edge: '#3B2795', shape: 'cloud', letter: 'B' },
  { colour: '#0B7285', edge: '#084C59', shape: 'chip', letter: 'C' },
  { colour: '#B45309', edge: '#7C3A06', shape: 'gear', letter: 'D' },
] as const;

export function Shape({ index, size = 26 }: { index: number; size?: number }) {
  const shape = TILES[index % 4].shape;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="tile-shape"
      fill="currentColor"
    >
      {shape === 'bolt' && <path d="M14 1 4 14h6l-2 9 11-14h-7z" />}
      {shape === 'cloud' && (
        <path d="M7 20a5.5 5.5 0 0 1-.6-11A6.5 6.5 0 0 1 19 10.5 4.8 4.8 0 0 1 18 20z" />
      )}
      {shape === 'chip' && (
        <path
          fillRule="evenodd"
          d="M8 1h2v3h4V1h2v3h4v4h3v2h-3v4h3v2h-3v4h-4v3h-2v-3h-4v3H8v-3H4v-4H1v-2h3v-4H1V8h3V4h4zm1 8v6h6V9z"
        />
      )}
      {shape === 'gear' && (
        <path
          fillRule="evenodd"
          d="M10 1h4l.6 3 2 .8L19 3.2 21.8 6l-1.7 2.5.8 2 3 .5v3l-3 .6-.8 2 1.7 2.5-2.8 2.7-2.5-1.7-2 .8L14 23h-4l-.6-3-2-.8L5 20.8 2.2 18l1.7-2.5-.8-2L.1 13v-3l3-.6.8-2L2.2 5 5 2.2l2.5 1.7 2-.8zm2 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"
        />
      )}
    </svg>
  );
}

export function AnswerTiles({
  options,
  correct,
  chosen,
  counts,
  onChoose,
  disabled,
  waiting,
  onLook,
}: {
  options: string[];
  correct?: number;
  chosen?: number;
  counts?: number[];
  onChoose?: (index: number) => void;
  disabled?: boolean;
  /** The player has answered: the other tiles step back. */
  waiting?: boolean;
  /** The tile under the pointer or in focus, for the character to look at. */
  onLook?: (tile: Element | null) => void;
}) {
  const revealed = correct !== undefined && correct !== null;
  const look = onLook && ((e: { target: EventTarget }) => onLook((e.target as Element).closest('.live-tile')));
  return (
    <div
      className="live-tiles"
      data-count={options.length}
      data-waiting={waiting || undefined}
      data-revealed={revealed || undefined}
      onPointerOver={look}
      onFocus={look}
      onPointerLeave={onLook && (() => onLook(null))}
      onBlur={onLook && (() => onLook(null))}
    >
      {options.map((text, i) => {
        const tile = TILES[i % 4];
        const right = revealed && i === correct;
        const faded = revealed && !right;
        const Tag = onChoose ? 'button' : 'div';
        return (
          <Tag
            key={i}
            className="live-tile"
            data-faded={faded || undefined}
            data-right={right || undefined}
            data-chosen={chosen === i || undefined}
            style={
              {
                background: tile.colour,
                '--edge': tile.edge,
                '--i': i,
              } as CSSProperties
            }
            {...(onChoose
              ? {
                  type: 'button' as const,
                  disabled,
                  'aria-pressed': chosen === i,
                  'aria-label': `Answer ${tile.letter}: ${text}`,
                  onClick: () => onChoose(i),
                }
              : {})}
          >
            <Shape index={i} />
            <span className="tile-letter">{tile.letter}</span>
            <span className="tile-text">{text}</span>
            {counts && <span className="tile-count">{counts[i] ?? 0}</span>}
            {right && (
              <span className="tile-mark" aria-label="Correct answer">
                <Check size={22} />
              </span>
            )}
            {revealed && chosen === i && !right && (
              <span className="tile-mark" aria-label="Your answer">
                <X size={22} />
              </span>
            )}
          </Tag>
        );
      })}
    </div>
  );
}
