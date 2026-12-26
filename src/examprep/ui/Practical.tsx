// Practical design questions: the DesignCraft editor opens inside the
// question, beside the brief, so learners never leave the assessment.
import { Suspense, useCallback, useRef, useState } from 'react';
import { lazyPart } from '../../shared/updates';
import { ReactFlowProvider } from '@xyflow/react';
import { Maximize2, Minimize2, PenTool, Save } from 'lucide-react';
import { useWorkspace } from '../../data/workspace';
import type { Project } from '../../data/projects';
import type { ArtifactData, MindMapType, SavedRecord } from '../../types';
import { matchNote } from '../../logic/annotations';
import { SaveWarningContext } from '../../components/builderShared';
import type { PracticalItem } from '../types';
import { contexts } from '../bank';
import type { PracticalValue } from '../marking';
import type { ResponseProps } from './Responses';

const MindMapBuilder = lazyPart(() => import('../../components/MindMapBuilder'));
const FlowchartBuilder = lazyPart(
  () => import('../../components/FlowchartBuilder'),
);
const LayoutBuilder = lazyPart(() => import('../../components/LayoutBuilder'));
const noop = () => {};

export function Practical({
  item,
  value,
  onChange,
  locked,
}: ResponseProps<PracticalItem>) {
  const workspace = useWorkspace();
  const v = (value as PracticalValue) ?? {};
  const [error, setError] = useState('');
  const [full, setFull] = useState(false);
  const [saved, setSaved] = useState<string>('');
  const [project, setProject] = useState<Project | undefined>(() => {
    try {
      return v.projectId ? workspace.projects.get(v.projectId) : undefined;
    } catch {
      return undefined;
    }
  });
  const latest = useRef(project);
  const update = useCallback(
    (patch: Partial<SavedRecord>) => {
      if (!latest.current || locked) return;
      const next = {
        ...latest.current,
        record: { ...latest.current.record, ...patch },
      };
      latest.current = next;
      try {
        const s = workspace.projects.save(next);
        latest.current = s;
        setProject(s);
        setSaved(
          new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        );
        setError('');
      } catch (e) {
        setProject(next);
        setError(
          e instanceof Error
            ? e.message
            : 'Your design could not be saved in this browser.',
        );
      }
    },
    [locked, workspace],
  );
  const guided = item.scaffold?.start === 'partial';
  const [style, setStyle] = useState<MindMapType>('library');
  function start() {
    try {
      let p = workspace.projects.create(
        'ExamPrep · ' + item.prompt.slice(0, 60),
        item.tool,
        item.brief + ' ' + item.requirements.join(' '),
      );
      // The editable design is saved, not a picture of it, so it reopens
      // exactly as it was left. Guided tasks start from a partial canvas.
      p = workspace.projects.save({
        ...p,
        record: {
          ...p.record,
          supportLevel: guided ? 'guided' : 'independent',
          selectedMindMapType: item.tool === 'mindmap' ? style : null,
          artifactData: guided ? seedFor(item) : { nodes: [], edges: [] },
        },
      });
      latest.current = p;
      setProject(p);
      onChange({ ...v, projectId: p.id, assessed: false });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not create a design in this browser.',
      );
    }
  }
  const words = guided ? (item.scaffold?.words ?? []) : [];
  const brief = (
    <aside className="ep-brief" aria-label="Task requirements">
      <div>
        <h3>Your task</h3>
        <p>{item.brief}</p>
        <h3>Requirements</h3>
        <ul>
          {item.requirements.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>
      <div>
        {words.length ? (
          <div className="ep-wordbank" role="group" aria-label="Word bank">
            <span className="ep-wordbank-label">Word bank</span>
            {words.map((w) => (
              <span key={w} className="ep-chip">
                {w}
              </span>
            ))}
          </div>
        ) : null}
        <p className="ep-muted">
          {item.marks} marks ·{' '}
          {guided
            ? 'Guided: the canvas is started for you.'
            : 'Independent: you start from an empty canvas.'}{' '}
          Your design saves automatically in My Projects and reopens after Save
          and exit.
        </p>
        <p className="ep-note">
          In the real exam you sketch this on paper. Practise here, then try a
          quick sketch too.
        </p>
      </div>
    </aside>
  );
  if (v.projectId && !project)
    return (
      <div className="ep-practical">
        {brief}
        <p role="alert" className="ep-alert">
          This design is not available in this browser. It may have been
          deleted, or it was made on another device.
        </p>
        {!locked && (
          <button className="ep-btn" onClick={start}>
            Start a new design
          </button>
        )}
      </div>
    );
  if (!project)
    return (
      <div className="ep-practical ep-practical-start">
        {brief}
        <div className="ep-start-card">
          <PenTool size={28} aria-hidden="true" />
          <p>
            Open the DesignCraft{' '}
            {item.tool === 'mindmap' ? 'mind-map' : item.tool} editor here, next
            to the requirements.
          </p>
          {item.tool === 'mindmap' && (
            <label className="ep-field">
              <span>Mind map type</span>
              <select
                className="ep-input"
                value={style}
                onChange={(e) => setStyle(e.target.value as MindMapType)}
              >
                <option value="library">Library</option>
                <option value="tunnel">Tunnel timeline</option>
                <option value="presentation">Presentation</option>
              </select>
            </label>
          )}
          <button className="ep-btn primary" onClick={start} disabled={locked}>
            Start design
          </button>
          {error && (
            <p role="alert" className="ep-alert">
              {error}
            </p>
          )}
        </div>
      </div>
    );
  return (
    <div className={'ep-practical' + (full ? ' ep-full' : '')}>
      {brief}
      <section className="ep-canvas" aria-label="Design canvas">
        <div className="ep-canvas-bar">
          <span className="ep-muted">
            <Save size={14} aria-hidden="true" />{' '}
            {locked
              ? 'Submitted · view only'
              : saved
                ? 'Saved ' + saved
                : 'Changes save automatically'}
          </span>
          <button
            className="ep-btn ghost small"
            onClick={() => setFull(!full)}
            aria-pressed={full}
          >
            {full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}{' '}
            {full ? 'Exit full screen' : 'Full screen'}
          </button>
        </div>
        {error && (
          <p role="alert" className="ep-alert">
            Not saved: {error}
          </p>
        )}
        <div
          className={'ep-canvas-body' + (locked ? ' ep-readonly' : '')}
          {...(locked ? { inert: '' } : {})}
        >
          <SaveWarningContext.Provider value={error}>
            <ReactFlowProvider>
              <Suspense fallback={<p role="status">Loading the editor…</p>}>
                {item.tool === 'mindmap' ? (
                  <MindMapBuilder
                    record={project.record}
                    update={update}
                    onStatus={noop}
                  />
                ) : item.tool === 'flowchart' ? (
                  <FlowchartBuilder
                    record={project.record}
                    update={update}
                    onStatus={noop}
                  />
                ) : (
                  <LayoutBuilder
                    moduleId={item.tool}
                    page={!full}
                    record={project.record}
                    update={update}
                    onStatus={noop}
                  />
                )}
              </Suspense>
            </ReactFlowProvider>
          </SaveWarningContext.Provider>
        </div>
      </section>
    </div>
  );
}

/** A partial starting canvas for guided design tasks. */
export function seedFor(item: PracticalItem): ArtifactData {
  if (item.tool === 'mindmap')
    return {
      nodes: [
        {
          id: 'central',
          type: 'mind',
          position: { x: 0, y: 0 },
          data: {
            label:
              (item.context && contexts[item.context]?.title) || 'Central idea',
            kind: 'central',
            color: '#3d5ae0',
            icon: null,
          },
        },
      ],
      edges: [],
    };
  if (item.tool === 'flowchart')
    return {
      nodes: [
        {
          id: 'start',
          type: 'fc',
          position: { x: 0, y: 0 },
          data: { symbol: 'start', label: 'Start' },
        },
      ],
      edges: [],
    };
  return layoutSeed(item);
}

/**
 * The outline of the screen or page, a heading to finish and one annotation
 * already matched to it, so learners can see how the rest should be done.
 */
function layoutSeed(item: PracticalItem): ArtifactData {
  const words = [item.prompt, item.brief, ...item.requirements].join(' ');
  const vis = item.tool === 'visualisation';
  const name = /poster/i.test(words)
    ? 'Poster'
    : /leaflet|flyer/i.test(words)
      ? 'Leaflet'
      : /\b(phone|app|mobile)\b/i.test(words)
        ? 'Phone screen'
        : 'Screen';
  const [w, h] = name === 'Phone screen' ? [380, 660] : name === 'Screen' ? [540, 580] : [440, 620];
  const part = (
    id: string,
    kind: string,
    label: string,
    [x, y, width, height]: number[],
    more = {},
  ) => ({
    id,
    type: 'layout' as const,
    position: { x, y },
    data: { kind, label, ...more },
    width,
    height,
  });
  return {
    nodes: [
      part('page', vis ? 'panel' : 'section', name, [0, 0, w, h], vis ? { colour: '#ffffff' } : {}),
      part('heading', 'heading', vis ? 'Write the heading here' : 'Heading', [w / 2 - 150, 40, 300, vis ? 64 : 44]),
      part(
        'note',
        'annotation',
        vis
          ? 'Heading: font …, size …, colour … because …'
          : 'The heading is at the top so that …',
        [w + 40, 36, 200, 64],
      ),
    ],
    edges: matchNote([], 'note', 'heading'),
  };
}
