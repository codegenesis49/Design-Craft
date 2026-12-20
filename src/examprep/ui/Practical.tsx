// Practical design questions: the DesignCraft editor opens inside the
// question, beside the brief, so learners never leave the assessment.
import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { Maximize2, Minimize2, PenTool, Save } from 'lucide-react';
import { useWorkspace } from '../../data/workspace';
import type { Project } from '../../data/projects';
import type { SavedRecord } from '../../types';
import { SaveWarningContext } from '../../components/builderShared';
import type { PracticalItem } from '../types';
import type { PracticalValue } from '../marking';
import type { ResponseProps } from './Responses';

const MindMapBuilder = lazy(() => import('../../components/MindMapBuilder'));
const FlowchartBuilder = lazy(
  () => import('../../components/FlowchartBuilder'),
);
const LayoutBuilder = lazy(() => import('../../components/LayoutBuilder'));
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
  function start() {
    try {
      const p = workspace.projects.create(
        'ExamPrep · ' + item.prompt.slice(0, 60),
        item.tool,
        item.brief + ' ' + item.requirements.join(' '),
      );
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
  const brief = (
    <aside className="ep-brief" aria-label="Task requirements">
      <h3>Requirements</h3>
      <ul>
        {item.requirements.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <p className="ep-muted">
        {item.marks} marks · Your design saves automatically in My Projects.
      </p>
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
