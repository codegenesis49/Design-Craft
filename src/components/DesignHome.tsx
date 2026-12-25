// DesignCraft is where designs are made: a blank canvas, a challenge or a
// template. The teaching is in the curriculum library and opens beside it.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, GitBranch, Image, LayoutTemplate, Network, Palette } from 'lucide-react';
import { DesignActivity, useDesignActivities } from '../data/designActivities';
import { Project, ProjectTool, toolNames } from '../data/projects';
import { useWorkspace } from '../data/workspace';
import GuidedProject from './Dashboard';
import { ReadLesson } from './DesignLesson';
import { ProjectThumbnail } from './Projects';

const ICON: Record<ProjectTool, typeof Network> = { mindmap: Network, flowchart: GitBranch, visualisation: Image, wireframe: LayoutTemplate, moodboard: Palette };
const USE: Record<ProjectTool, string> = {
  mindmap: 'Organise ideas around a central theme.',
  flowchart: 'Show the steps and decisions in a process.',
  visualisation: 'Show how a finished product will look.',
  wireframe: 'Plan the layout of a screen.',
  moodboard: 'Collect colours, fonts and pictures.',
};
const TOOLS = Object.keys(toolNames) as ProjectTool[];
const LEVEL = ['', 'Finish a design', 'Start from blank', 'Stretch'];

function useProjects() {
  const { projects } = useWorkspace();
  const [list] = useState<Project[]>(() => {
    try {
      return projects.list();
    } catch {
      return [];
    }
  });
  return list;
}
const titled = (name: string) => { document.title = `${name} · DesignCraft`; };

export function EditorHome() {
  const recent = useProjects().slice(0, 3);
  useEffect(() => titled('Editor'), []);
  return (
    <div className="page dc-home">
      <h1>What would you like to design?</h1>
      <ul className="dc-tools">
        {TOOLS.map((t) => {
          const Icon = ICON[t];
          return (
            <li key={t}><Link className="card" to={`/designcraft/new?tool=${t}`}>
              <span className="glyph"><Icon size={22} aria-hidden="true" /></span>
              <span><strong>{toolNames[t]}</strong><span className="muted small">{USE[t]}</span></span>
              <ArrowRight size={17} aria-hidden="true" />
            </Link></li>
          );
        })}
      </ul>
      {recent.length > 0 && (
        <>
          <div className="section-title"><h2>Carry on with</h2><Link to="/designcraft/projects">All my projects</Link></div>
          <div className="grid-modules">
            {recent.map((p) => <Link key={p.id} className="card card-pad dc-recent" to={`/projects/${p.id}`}><ProjectThumbnail project={p} /><strong>{p.name}</strong><span className="small muted">{toolNames[p.tool]} · edited {new Date(p.updatedAt).toLocaleDateString('en-GB')}</span></Link>)}
          </div>
        </>
      )}
      <p className="muted">Need an idea? <Link to="/designcraft/challenges">Try a challenge</Link> or <Link to="/designcraft/templates">start from a template</Link>.</p>
    </div>
  );
}

function ToolFilter({ value, onChange }: { value: string; onChange: (t: string) => void }) {
  return (
    <div className="dc-filter" role="group" aria-label="Design tool">
      {['', ...TOOLS.filter((t) => t !== 'moodboard')].map((t) => <button key={t} type="button" className="btn btn-sm btn-secondary" aria-pressed={value === t} onClick={() => onChange(t)}>{t ? toolNames[t as ProjectTool] : 'All'}</button>)}
    </div>
  );
}

function ActivityRow({ a, mine }: { a: DesignActivity; mine?: Project }) {
  const Icon = ICON[a.tool];
  return (
    <li className="saved-row">
      <Icon size={20} aria-hidden="true" />
      <div>
        <strong>{a.title}</strong>
        <div className="small muted">{[toolNames[a.tool], a.kind === 'challenge' ? LEVEL[a.level] : a.brief, a.kind === 'challenge' && `about ${a.minutes} minutes`].filter(Boolean).join(' · ')}</div>
      </div>
      {a.status === 'draft' && <span className="badge badge-amber">Draft</span>}
      {mine?.checkedAt && <span className="badge badge-teal"><CheckCircle2 size={13} aria-hidden="true" /> Complete</span>}
      <ReadLesson tool={a.tool} at={a.lesson} className="btn btn-ghost btn-sm" back={a.kind === 'challenge' ? 'Back to Challenges' : 'Back to Templates'} />
      <Link className="btn btn-primary btn-sm" to={mine ? `/projects/${mine.id}?from=${encodeURIComponent('/designcraft/challenges')}` : `/designcraft/new?${a.kind}=${a.id}&from=${encodeURIComponent(`/designcraft/${a.kind}s`)}`}>
        {a.kind === 'template' ? 'Use this template' : mine ? 'Continue' : 'Start'}<span className="sr-only">: {a.title}</span>
      </Link>
    </li>
  );
}

function Activities({ kind }: { kind: DesignActivity['kind'] }) {
  const { list, state } = useDesignActivities();
  const projects = useProjects();
  const [tool, setTool] = useState('');
  const all = list.filter((a) => a.kind === kind);
  if (state === 'loading') return <p role="status">Loading…</p>;
  if (!all.length) return <p>{state === 'failed' ? `The ${kind}s could not be loaded. Check your connection. ` : `New ${kind}s are on their way. `}You can still <Link to="/designcraft">start with a blank canvas</Link>.</p>;
  return (
    <>
      <ToolFilter value={tool} onChange={setTool} />
      <ul className="card dc-list">{all.filter((a) => !tool || a.tool === tool).map((a) => <ActivityRow key={a.id} a={a} mine={kind === 'challenge' ? projects.find((p) => p.challenge === a.id) : undefined} />)}</ul>
    </>
  );
}

export function Challenges() {
  useEffect(() => titled('Challenges'), []);
  return (
    <div className="page dc-home">
      <h1>Challenges</h1>
      <Activities kind="challenge" />
      <GuidedProject />
      <div className="section-title"><h2>More practice</h2></div>
      <div className="project-actions"><Link className="btn btn-secondary" to="/assessment">Final assessment</Link><Link className="btn btn-secondary" to="/resources">Visual examples</Link><Link className="btn btn-secondary" to="/glossary">Word bank</Link></div>
    </div>
  );
}
export function Templates() {
  useEffect(() => titled('Templates'), []);
  return <div className="page dc-home"><h1>Templates</h1><p className="muted">Each template opens as a new project. Change anything you like.</p><Activities kind="template" /></div>;
}

/** Only a page of this website, never another address. */
export const safeFrom = (from: string | null) => (from && /^\/(?![/\\])[\w\-/.?=&%~]*$/.test(from) ? from : '');

/** A link from a lesson, a teacher or DesignCraft: makes the project, then opens it. */
export function NewDesign() {
  const { projects } = useWorkspace();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { list, state } = useDesignActivities();
  const [error, setError] = useState('');
  const made = useRef(false);
  const from = safeFrom(params.get('from'));
  const tool = params.get('tool') as ProjectTool | null;
  const id = params.get('challenge') ?? params.get('template');
  const activity = list.find((a) => a.id === id);
  const [mine] = useState(() => {
    try {
      return params.get('challenge') ? projects.list().find((p) => p.challenge === params.get('challenge')) : undefined;
    } catch {
      return undefined;
    }
  });
  const open = (p: Project) => navigate(`/projects/${p.id}${from ? '?from=' + encodeURIComponent(from) : ''}`, { replace: true });
  const make = () => {
    if (made.current) return;
    made.current = true;
    try {
      if (activity)
        open(projects.create(activity.title, activity.tool, activity.kind === 'challenge' ? activity.brief : '', {
          start: activity.start, mapType: activity.map_type, challenge: activity.kind === 'challenge' ? activity.id : undefined,
        }));
      else if (tool && tool in toolNames) open(projects.create('', tool));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The project could not be saved on this browser.');
    }
  };
  const ready = id ? !!activity && !mine : !!tool && tool in toolNames;
  useEffect(() => { if (ready) make(); });
  if (error) return <div className="page"><h1>Your design could not be started</h1><p role="alert">{error}</p><Link to={from || '/designcraft'}>Go back</Link></div>;
  if (mine)
    return (
      <div className="page"><h1>{mine.name}</h1><p>You have already started this challenge.</p>
        <div className="project-actions"><button className="btn btn-primary" onClick={() => open(mine)}>Continue my design</button>
          {activity && <button className="btn btn-secondary" onClick={make}>Start a new copy</button>}</div>
        <p className="small muted">A new copy does not change the design you already have.</p></div>
    );
  if (ready || (id && state === 'loading')) return <div className="page"><p role="status">Opening the editor…</p></div>;
  return <div className="page"><h1>This activity is not available</h1><p>{state === 'failed' ? 'It could not be loaded. Check your connection and try again.' : 'It may not have been published yet.'}</p><div className="project-actions"><Link className="btn btn-primary" to="/designcraft">Start with a blank canvas</Link>{from && <Link className="btn btn-secondary" to={from}>Go back</Link>}</div></div>;
}
