// Toolbar directly above the canvas: undo, network labels, and the ways to
// start again (reset the activity, or empty the canvas).

import { Eraser, FilePlus2, Redo2, RotateCcw, Tag, Undo2 } from 'lucide-react';

export default function CanvasBar({
  activity,
  empty,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onLabel,
  onReset,
  onBlank,
  onClear,
}: {
  /** An activity (template, challenge or incident) is loaded. */
  activity: boolean;
  empty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onLabel: () => void;
  onReset: () => void;
  onBlank: () => void;
  onClear: () => void;
}) {
  return (
    <div className="nc-canvas-bar" role="toolbar" aria-label="Canvas">
      <button
        className="nc-tool"
        onClick={onUndo}
        disabled={!canUndo}
        aria-label="Undo"
        title="Undo (Ctrl+Z)"
      >
        <Undo2 size={16} />
      </button>
      <button
        className="nc-tool"
        onClick={onRedo}
        disabled={!canRedo}
        aria-label="Redo"
        title="Redo (Ctrl+Shift+Z)"
      >
        <Redo2 size={16} />
      </button>
      <button
        className="nc-tool"
        onClick={onLabel}
        aria-label="Network label"
        title="Add a labelled box to mark a LAN or WAN"
      >
        <Tag size={16} aria-hidden="true" />
        <span className="nc-tool-text">Network label</span>
      </button>
      <span className="nc-spacer" />
      {activity ? (
        <>
          <button
            className="nc-tool"
            onClick={onReset}
            title="Put this activity back to how it started"
          >
            <RotateCcw size={16} aria-hidden="true" />
            Reset activity
          </button>
          <button
            className="nc-tool"
            onClick={onBlank}
            title="Leave this activity and start with an empty canvas"
          >
            <FilePlus2 size={16} aria-hidden="true" />
            New blank canvas
          </button>
        </>
      ) : (
        <button
          className="nc-tool"
          onClick={onClear}
          disabled={empty}
          title="Remove everything from the canvas"
        >
          <Eraser size={16} aria-hidden="true" />
          Clear canvas
        </button>
      )}
    </div>
  );
}
