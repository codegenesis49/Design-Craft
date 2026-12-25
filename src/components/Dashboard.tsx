import { useWorkspace } from '../data/workspace';
import { Link } from 'react-router-dom';
import { Network, GitBranch, LayoutTemplate, Image, ArrowRight, FileCheck2 } from 'lucide-react';
import { PROJECT_BRIEF, SavedRecord } from '../types';
import { totalSteps } from './journeySteps';
import { toolNames } from '../data/projects';

const AVAILABLE = [
  {
    id: 'mindmap' as const,
    title: 'Mind Maps',
    icon: <Network size={22} />,
    desc: 'Organise and connect ideas around a central theme. Learn the Library, Tunnel Timeline and Presentation types.',
  },
  {
    id: 'flowchart' as const,
    title: 'Flowcharts',
    icon: <GitBranch size={22} />,
    desc: 'Plan a process with standard symbols — sequence, decisions, inputs, outputs and labelled routes.',
  },
  {
    id: 'visualisation' as const,
    title: 'Visualisation Diagrams',
    icon: <Image size={22} />,
    desc: 'Sketch how a static product will look, including its layout, text, images, colours and annotations.',
  },
  {
    id: 'wireframe' as const,
    title: 'Wireframes',
    icon: <LayoutTemplate size={22} />,
    desc: 'Plan what a screen contains and where each element will go using low- or high-fidelity layouts.',
  },
];

function progressOf(r: SavedRecord): number {
  if (r.completionStatus === 'complete') return 100;
  if (r.completionStatus === 'not-started') return 0;
  return Math.round((r.maxStep / (totalSteps(r.moduleId) - 1)) * 100);
}

/** The first DesignCraft course: one hospital brief, taken through all four tools. */
export default function GuidedProject() {
  const { lessons: dataService } = useWorkspace();

  const records = dataService.listAll();
  const saved = records.filter((r) => r.completionStatus !== 'not-started');

  return (
    <>
      <div className="section-title">
        <h2>Hospital project</h2>
        <span className="muted small">A longer guided project, one design tool at a time</span>
      </div>
      <p className="muted" style={{ maxWidth: 760 }}>{PROJECT_BRIEF}</p>
      <div className="grid-modules">
        {AVAILABLE.map((m) => {
          const rec = records.find((r) => r.moduleId === m.id)!;
          const pct = progressOf(rec);
          return (
            <div key={m.id} className="card module-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="glyph">{m.icon}</span>
                {rec.completionStatus === 'complete' ? (
                  <span className="badge badge-teal">Complete</span>
                ) : (
                  <span className="badge badge-blue">Available</span>
                )}
              </div>
              <h3 style={{ margin: 0 }}>{m.title}</h3>
              <p className="small muted" style={{ margin: 0, flex: 1 }}>{m.desc}</p>
              <div className="progress-track" aria-label={`Progress ${pct}%`}>
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="small muted">{pct}% of the steps</div>
              <Link to={`/lab/${m.id}`} className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }}>
                {pct === 0 ? 'Start' : pct === 100 ? 'Look back' : 'Continue'} <ArrowRight size={15} />
              </Link>
            </div>
          );
        })}
      </div>

      {saved.length > 0 && <>
      <h3 style={{ margin: '20px 0 10px' }}>My hospital project so far</h3>
      <div className="card">
        {saved.map((r) => (
            <div className="saved-row" key={r.moduleId}>
              <FileCheck2 size={18} color="var(--primary-deep)" aria-hidden="true" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{toolNames[r.moduleId]}</strong>
                <span className="muted small"> · Hospital appointment system</span>
                <div className="small muted">
                  {r.selectedMindMapType ? `Type: ${r.selectedMindMapType === 'tunnel' ? 'Tunnel Timeline' : r.selectedMindMapType[0].toUpperCase() + r.selectedMindMapType.slice(1)} · ` : ''}
                  {r.supportLevel ? `Support: ${r.supportLevel} · ` : ''}
                  {r.lastSavedAt ? `Last saved ${new Date(r.lastSavedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}
                </div>
              </div>
              {r.firstScore && <span className="badge badge-blue">First: {r.firstScore.score}/10</span>}
              {r.retryScore && <span className="badge badge-teal">Retry: {r.retryScore.score}/10</span>}
              <Link className="btn btn-secondary btn-sm" to={`/evidence/${r.moduleId}`}>Evidence</Link>
              <Link className="btn btn-ghost btn-sm" to={`/lab/${r.moduleId}`}>Open</Link>
            </div>
        ))}
      </div>
      </>}
    </>
  );
}
