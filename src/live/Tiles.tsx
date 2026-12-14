import { Check, X } from "lucide-react";

// Colour is never the only cue: every tile also has a shape and a letter.
export const TILES = [
  { colour: "#B91C3C", shape: "triangle", letter: "A" },
  { colour: "#1D4ED8", shape: "diamond", letter: "B" },
  { colour: "#A16207", shape: "circle", letter: "C" },
  { colour: "#047857", shape: "square", letter: "D" },
] as const;

export function Shape({ index, size = 22 }: { index: number; size?: number }) {
  const shape = TILES[index % 4].shape;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="tile-shape"
    >
      {shape === "triangle" && (
        <polygon points="12,3 22,21 2,21" fill="currentColor" />
      )}
      {shape === "diamond" && (
        <polygon points="12,2 22,12 12,22 2,12" fill="currentColor" />
      )}
      {shape === "circle" && (
        <circle cx="12" cy="12" r="10" fill="currentColor" />
      )}
      {shape === "square" && (
        <rect x="3" y="3" width="18" height="18" rx="2" fill="currentColor" />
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
}: {
  options: string[];
  correct?: number;
  chosen?: number;
  counts?: number[];
  onChoose?: (index: number) => void;
  disabled?: boolean;
}) {
  const revealed = correct !== undefined && correct !== null;
  return (
    <div className="live-tiles" data-count={options.length}>
      {options.map((text, i) => {
        const tile = TILES[i % 4];
        const right = revealed && i === correct;
        const faded = revealed && !right;
        const Tag = onChoose ? "button" : "div";
        return (
          <Tag
            key={i}
            className="live-tile"
            data-faded={faded || undefined}
            data-chosen={chosen === i || undefined}
            style={{ background: tile.colour }}
            {...(onChoose
              ? {
                  type: "button" as const,
                  disabled,
                  "aria-pressed": chosen === i,
                  "aria-label": `Answer ${tile.letter}: ${text}`,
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
