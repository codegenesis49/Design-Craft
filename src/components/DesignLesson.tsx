// The curriculum library's lesson, opened over the editor. The editor stays
// where it is, so the design, the zoom and the undo history are untouched.
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { BookOpen } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessonPage, sectionsAt, type Page, type Where } from '../lessons/pages';
import { ProjectTool } from '../data/projects';
import { LearningResources } from './LearningResources';

const Panel = lazy(() => import('./DesignLessonPanel'));
const GROUP: Record<Exclude<ProjectTool, 'moodboard'>, string> = { mindmap: 'mind-maps', flowchart: 'flowcharts', visualisation: 'visualisation-diagrams', wireframe: 'wireframes' };
export const lessonOf = (tool: Exclude<ProjectTool, 'moodboard'>): Where => ({ unit: 'j836-r050', spec: '1.1', group: GROUP[tool] });

/** undefined while loading; null when the lesson has not been published yet. */
export function useCentralLesson(tool: ProjectTool): Page | undefined {
  const { client } = useLearning();
  const [page, setPage] = useState<Page | undefined>(client ? undefined : null);
  useEffect(() => {
    if (tool === 'moodboard') return setPage(null);
    let live = true;
    const at = lessonOf(tool);
    lessonPage(client, at.unit, at.spec).then(
      (p) => live && setPage(p?.body && sectionsAt(p.body, at).others.some((s) => s.group) ? p : null),
      () => live && setPage(null),
    );
    return () => {
      live = false;
    };
  }, [client, tool]);
  return page;
}

export function ReadLesson({ tool, at, children = 'Read the lesson', className = 'btn btn-secondary btn-sm', back = 'Back to my design' }: { tool: ProjectTool; at?: Where; children?: ReactNode; className?: string; back?: string }) {
  const [open, setOpen] = useState(false);
  if (tool === 'moodboard') return null;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><BookOpen size={16} aria-hidden="true" /> {children}</button>
      {/* "nokey": the canvas ignores Delete and Backspace pressed in here. */}
      {open && <div className="nokey"><Suspense fallback={null}><Panel at={at ?? lessonOf(tool)} back={back} onClose={() => setOpen(false)} fallback={<LearningResources tool={tool} />} /></Suspense></div>}
    </>
  );
}
