// One task, wherever it appears: answered by a pupil, reviewed by a teacher,
// or shown to the class. Question types and marking are ExamPrep's; SQL, code
// and circuits use the labs' own editors.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, ExternalLink, RotateCcw, Upload } from 'lucide-react';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/600.css';
import '../examprep/examprep.css';
import { lazyPart } from '../shared/updates';
import { useWorkspace } from '../data/workspace';
import { useLearning } from '../learning/session';
import { DesignCanvas } from './design/DesignCanvas';
import { DesignPicture, ModelAnswer } from './design/DesignPicture';
import { hasArt } from './design/doc';
import { Figure } from '../examprep/ui/Art';
import { Feedback } from '../examprep/ui/Feedback';
import { ReadAloud, speakable } from '../examprep/ui/Reading';
import { ResponseFor } from '../examprep/ui/Responses';
import { mark } from '../examprep/marking';
import { strip } from '../homework/marks';
import { QuestionArea } from '../homework/Review';
import { craftName, craftProgress } from './crafts';
import { BUCKET, message, type Extra, type ItemKind } from './api';
import { contextOf, isAnswered, toItem, type Support } from './marking';
import { Images } from '../examprep/ui/Viewer';
import { Marked, openFile, Picture } from './ui';

const LabView = lazyPart(() => import('./LabView'));
const SqlView = lazyPart(() => import('./SqlView'));

export type ViewTask = { id: string; kind: ItemKind; body: any; marks: number; extra?: Extra };
export type TaskProps = {
  task: ViewTask;
  response: any;
  onChange?: (response: any) => void;
  locked?: boolean;
  /** The answer may be shown, and the reasons with it. */
  shown?: boolean;
  explained?: boolean;
  support?: Support;
  number?: string;
  /** Where a pupil's uploaded file goes. */
  folder?: string;
  terms?: string[];
  /** The page around it already shows the number, the heading and the marks. */
  bare?: boolean;
  children?: ReactNode;
};
/** Where the files a pupil uploads for one task are kept. */
export const folder = (session: string, i: { id: string }, uid?: string) => `work/${session}/${i.id}/${uid ?? ''}`;
const none = () => {};

/** Hints open one at a time. How many were opened is saved with the answer, for the teacher. */
export function Hints({ list, used, onUse }: { list: string[]; used: number; onUse?: (n: number) => void }) {
  const [open, setOpen] = useState(0);
  const n = Math.min(list.length, Math.max(open, used));
  if (!list.length || (!onUse && !n)) return null;
  const more = () => { setOpen(n + 1); onUse?.(n + 1); };
  return (
    <div className="ls-hints" aria-live="polite">
      {list.slice(0, n).map((x, i) => <p key={i}><b>{list.length > 1 ? `Hint ${i + 1}` : 'Hint'}</b> {x}</p>)}
      {onUse && n < list.length && <button type="button" className="hw-quiet" onClick={more}>{n ? 'Show another hint' : 'Need a hint?'}</button>}
    </div>
  );
}

export const heading = (t: Pick<ViewTask, 'kind' | 'body'>): string => (t.kind === 'design' ? t.body.title || t.body.prompt : t.body.prompt || t.body.title) ?? '';
/** Hints the teacher wrote, and the question bank's where they are allowed. */
export const hintsOf = (extra: Extra = {}) => [...(extra.help ? [extra.help] : []), ...(extra.hints ?? [])];

export function TaskView(props: TaskProps) {
  const { task: t, number, response: had, onChange } = props;
  const p: TaskProps = onChange && had?.hints ? { ...props, onChange: (r) => onChange({ hints: had.hints, ...r }) } : props;
  const extra = t.extra ?? {};
  return (
    <article className="ls-task">
      {extra.stretch && <span className="hw-tag on">Extension</span>}
      {extra.example && <section className="ls-example"><h4>Worked example</h4><p>{extra.example}</p></section>}
      {t.kind === 'question' ? <QuestionTask {...p} /> : (
        <>
          {/* A design task has a scenario to read, so its title is the heading. */}
          {!p.bare && <Heading number={number} text={heading(t)} marks={t.marks} terms={p.terms} />}
          {t.body.prompt && t.body.title && t.body.prompt !== t.body.title && (t.kind === 'design' ? <div className="ls-text">{String(t.body.prompt).split(/\n+/).map((x) => <p key={x}><Marked text={x} terms={p.terms} /></p>)}</div> : <p className="ls-soft">{t.body.title}</p>)}
          <Suspense fallback={<p role="status">Loading the activity…</p>}>
            {t.kind === 'sql' && <SqlView id={t.body.id} response={p.response} onChange={p.onChange ?? none} locked={!!p.locked || !p.onChange} starter={extra.starter as string | undefined} />}
            {t.kind === 'activity' && <LabView body={t.body} response={p.response} onChange={p.onChange ?? none} locked={!!p.locked || !p.onChange} />}
            {t.kind === 'craft' && <CraftTask {...p} />}
            {t.kind === 'file' && <FileTask {...p} />}
            {t.kind === 'design' && <DesignTask {...p} />}
          </Suspense>
        </>
      )}
      <Hints list={hintsOf(extra)} used={Number(p.response?.hints) || 0} onUse={p.onChange && !p.locked ? (n) => p.onChange!({ ...p.response, hints: n }) : undefined} />
      {p.children}
    </article>
  );
}

function Heading({ number, text, marks, terms }: { number?: string; text: string; marks: number; terms?: string[] }) {
  return (
    <header className="ls-task-head">
      {number && <span className="ls-number" aria-hidden="true">{number}</span>}
      <h3>{number && <span className="sr-only">Question {number}. </span>}<Marked text={text} terms={terms} /></h3>
      {marks > 0 && <span className="ls-marks">{marks} {marks === 1 ? 'mark' : 'marks'}</span>}
    </header>
  );
}

function QuestionTask({ task: t, response, onChange, locked, shown, explained, support = 'none', number, terms }: TaskProps) {
  const item = useMemo(() => toItem(t.body, support), [t.body, support]);
  const context = useMemo(() => contextOf(t.body), [t.body]);
  // A tick a pupil gave their own work is not evidence, so it is not kept.
  const value = strip(response?.value);
  const outcome = shown ? mark(item, value) : null;
  const done = isAnswered(t, response, support);
  return (
    <>
      {context && (
        <details className="ls-scenario" open>
          <summary>Scenario: {context.title}</summary>
          {context.paragraphs.map((x) => <p key={x}>{x}</p>)}
          {context.facts?.map(([k, v]) => <p key={k}><b>{k}:</b> {v}</p>)}
        </details>
      )}
      <Heading number={number} text={item.prompt} marks={t.marks} terms={terms} />
      <QuestionArea>
        {onChange && !locked && <ReadAloud text={speakable([item.prompt, 'options' in item && Array.isArray(item.options) ? item.options.join('. ') : undefined])} />}
        {item.figure && item.kind !== 'label' && <div className="ep-figure-box"><Figure name={item.figure} /></div>}
        <Images list={item.images} draw={(i) => <Picture className="ep-q-image" src={i.src} alt={i.alt} />} />
        <ResponseFor item={item} value={value} onChange={(v) => onChange?.({ value: v })} locked={!onChange || !!locked || !!shown} reveal={!!outcome && !outcome.pending} />
        {outcome && explained && (done || item.kind === 'written') && (
          outcome.pending ? null : <Feedback item={item} outcome={outcome} value={value} onChange={none} />
        )}
        {shown && explained && outcome?.pending && 'model' in item && item.model && (
          <div className="ep-model"><h4>Model answer</h4><p>{item.model.replace(/\[\[([^|\]]*)\|[^\]]*\]\]/g, '$1')}</p></div>
        )}
      </QuestionArea>
    </>
  );
}

const link = (route: string) => (route.startsWith('/') ? '#' + route : route);
/** Opens a Craft in another tab, so the lesson and its clock stay open. */
function CraftTask({ task: t, response, onChange, locked }: TaskProps) {
  const { storage } = useWorkspace();
  const { craft, ref, route } = t.body as { craft: string; ref: string; route: string };
  const [known, setKnown] = useState(() => craftProgress(storage, craft, ref));
  const sent = useRef('');
  sent.current = JSON.stringify([response?.done, response?.detail]);
  useEffect(() => {
    if (!onChange || locked) return;
    // The Craft saves its own progress; read it when the pupil comes back.
    const look = () => {
      const k = craftProgress(storage, craft, ref);
      setKnown(k);
      if (k && k.detail && sent.current !== JSON.stringify([k.done, k.detail]))
        onChange({ done: k.done, detail: k.detail, score: Math.round(k.share * t.marks) });
    };
    look();
    window.addEventListener('focus', look);
    window.addEventListener('storage', look);
    return () => { window.removeEventListener('focus', look); window.removeEventListener('storage', look); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storage, craft, ref, locked]);
  return (
    <div className="ls-craft">
      <p>{onChange ? <>This opens {craftName(craft)} in a new tab. Come back to this tab when you have finished.</> : craftName(craft)}</p>
      <p className="hw-chips">
        <a className="hw-btn primary" href={link(route)} target="_blank" rel="opener"><ExternalLink size={16} /> Open {craftName(craft)}</a>
        {response?.detail && <span className={'hw-tag ' + (response.done ? 'on' : 'off')}>{response.detail}</span>}
      </p>
      {!known && onChange && !locked && (
        <label className="ls-tick"><input type="checkbox" checked={!!response?.done} onChange={(e) => onChange({ done: e.target.checked, detail: e.target.checked ? 'Pupil says it is finished' : '' })} /> I have finished this activity</label>
      )}
    </div>
  );
}

const TYPES = '.pdf,.pptx,.docx,.xlsx,.png,.jpg,.jpeg,.webp,.txt,.csv';
function FileTask({ response, onChange, locked, folder }: TaskProps) {
  const { client } = useLearning();
  const [state, setState] = useState('');
  async function send(file: File) {
    if (file.size > 40 * 1024 * 1024) return setState('That file is over 40 MB. Choose a smaller one.');
    setState('Uploading…');
    // Each upload keeps its own name, so an earlier one is never overwritten.
    const path = `${folder}/${Date.now().toString(36)}-${file.name.replace(/[^\w.-]+/g, '-').slice(-60)}`;
    const { error } = (await client?.storage.from(BUCKET).upload(path, file, { contentType: file.type || 'text/plain' })) ?? { error: true };
    if (error) return setState('The file could not be uploaded. Check your connection and the file type.');
    setState('');
    onChange?.({ path, name: file.name.slice(0, 120) });
  }
  return (
    <div className="ls-file">
      {response?.path && (
        <p><CheckCircle2 size={17} aria-hidden="true" /> {response.name}{' '}
          <button type="button" className="hw-quiet" onClick={() => void openFile(client, response.path, response.name).catch((e) => setState(message(e)))}>Open</button></p>
      )}
      {onChange && !locked && (
        <label className="hw-btn ls-upload"><Upload size={16} /> {response?.path ? 'Replace the file' : 'Choose a file'}
          <input type="file" accept={TYPES} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void send(f); }} /></label>
      )}
      {state && <p role="status">{state}</p>}
      {!response?.path && !onChange && <p>No file handed in.</p>}
    </div>
  );
}

function DesignTask({ task: t, response, onChange, locked, shown }: TaskProps) {
  const starter = (t.body.starter ?? t.extra?.starter) as import('../types').ArtifactData | undefined;
  const [version, setVersion] = useState(0);
  const save = useCallback((artefact: unknown) => onChange?.({ artefact }), [onChange]);
  const art = response?.artefact;
  const free = !!onChange && !locked;
  // Once the model answer is out, the two are seen side by side.
  if (shown && t.body.key && !onChange && response === undefined) return <ModelAnswer answer={t.body.key} type={t.body.map_type} />;
  if (shown && t.body.key) return (
    <div className="ds-compare">
      <section className="ds-model"><h3>Your work</h3>{hasArt(art) ? <DesignPicture art={art} type={t.body.map_type} /> : <p>You did not draw anything.</p>}</section>
      <ModelAnswer answer={t.body.key} type={t.body.map_type} />
    </div>
  );
  return (
    <>
      {onChange ? (
        <>
          <DesignCanvas tool={t.body.tool} mapType={t.body.map_type} brief={t.body.prompt} value={art ?? starter} version={version} onChange={free ? save : undefined} />
          {free && hasArt(starter) && (
            <button type="button" className="hw-quiet" onClick={() => { if (confirm('Start again from your teacher’s template?')) { onChange({ artefact: starter }); window.setTimeout(() => setVersion((v) => v + 1), 0); } }}><RotateCcw size={14} /> Start again from the template</button>
          )}
        </>
      ) : hasArt(art) ? <div className="ds-large"><DesignPicture art={art} type={t.body.map_type} /></div> : response !== undefined && <p>Nothing drawn yet.</p>}
    </>
  );
}
