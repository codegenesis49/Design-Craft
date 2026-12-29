// Print or download anything as a paper: #/teacher/papers/ID, where the ID is
// a full ExamPrep paper or a saved assessment, Do Now or lesson. `questions`
// takes a list of questions, and `cards` prints flashcards.
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, PencilLine } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { ASSESS } from '../../lessons/assess';
import { Note, Screen, ThemeControls } from '../../lessons/ui';
import { paperExport, usual, type FullPaper, type Saved } from '../api';
import type { Setup } from '../build';
import { fromPaper, paperSetup } from '../convert';
import { openQuestions, openSaved, type Opened } from '../saved';
import { SMALL } from '../sheet';
import type { Source } from '../source';
import { lazyPart } from '../../shared/updates';
import { StartMarks } from './Marks';
import { Preview } from './Preview';

const Cards = lazyPart(() => import('./Cards'));

/** Keeps a teacher's usual look on their account, a moment after they change it. */
export function useUsual() {
  const { client } = useLearning(), wait = useRef(0), last = useRef<{ look?: Partial<Setup>; logo?: string }>({});
  const flush = useCallback(() => {
    window.clearTimeout(wait.current);
    const send = last.current; last.current = {};
    if (send.look || send.logo !== undefined) paperExport(client, 'save_settings', send).catch(() => undefined);
  }, [client]);
  useEffect(() => flush, [flush]);
  return useCallback((next: Setup, change: Partial<Setup>) => {
    if (Object.keys(usual(change as Setup)).length) last.current.look = usual(next);
    if (change.logo !== undefined) last.current.logo = change.logo;
    window.clearTimeout(wait.current);
    wait.current = window.setTimeout(flush, 1200);
  }, [flush]);
}

export default function ExportPaper() {
  const { pathname, search } = useLocation(), id = decodeURIComponent(pathname.split('/')[3] ?? '');
  if (id === 'cards') return <Suspense fallback={<p role="status">Loading the cards…</p>}><Cards key={search} /></Suspense>;
  return <OnePaper key={id + search} id={id} search={search} />;
}
function OnePaper({ id, search }: { id: string; search: string }) {
  const { client } = useLearning(), navigate = useNavigate();
  const [data, setData] = useState<{ source: Source; about: string; small?: boolean }>(), [setup, setSetup] = useState<Setup>(), [error, setError] = useState(''), keep = useUsual();
  useEffect(() => {
    let stop = false;
    setData(undefined); setError('');
    // A saved assessment has a long ID; a published paper has a short name.
    const saved = client && (id === 'questions' ? openQuestions(client, new URLSearchParams(search)) : /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(id) ? openSaved(client, id) : undefined);
    if (saved) saved.then((x: Opened) => { if (!stop) { setData({ source: x.source, about: ASSESS[x.sheet.type].name, small: SMALL.includes(x.sheet.type) }); setSetup(x.setup); } }, (e: Error) => !stop && setError(e.message));
    else Promise.all([paperExport<FullPaper>(client, 'paper', { id }), paperExport<Saved>(client, 'settings').catch(() => ({ look: {}, logo: null }) as Saved)]).then(
      ([full, saved]) => { if (!stop) { setData({ source: fromPaper(full.paper, full.questions, full.scenarios), about: full.paper.title }); setSetup(paperSetup(full.paper, full.unit, { ...saved.look, logo: saved.logo ?? '' })); } },
      (e: Error) => !stop && setError(e.message));
    return () => { stop = true; };
  }, [client, id, search]);
  const source = data?.source, [marks, setMarks] = useState(false);
  const change = (c: Partial<Setup>) => { if (setup) { const next = { ...setup, ...c }; setSetup(next); keep(next, c); } };
  return (
    <Screen title={source ? `Export ${source.name}` : 'Export paper'} className="pp-screen">
      <header className="ls-bar">
        <button type="button" className="icon-btn" aria-label="Back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/examprep'))}><ArrowLeft size={18} /></button>
        <span className="ls-title"><strong>{source?.name ?? 'Export paper'}</strong><small>{data?.about ?? ''}</small></span>
        <span className="ls-space" /><ThemeControls />
      </header>
      {error ? <main className="ls-main hw"><Note note={{ text: error, bad: true }} /><Link className="hw-btn" to="/teacher/assessments">Go to Assessments</Link></main>
        : source && setup ? <Preview source={source} setup={setup} onSetup={change} small={data?.small} actions={id !== 'questions' && <button type="button" className="hw-btn" onClick={() => setMarks(true)}><PencilLine size={16} /> Enter marks</button>} /> : <main className="ls-main"><p role="status">Loading the paper…</p></main>}
      {marks && source && <StartMarks what={/^[0-9a-f]{8}-/.test(id) ? { lesson: id } : { paper: id }} title={setup?.title || source.name} load={async () => source} onClose={() => setMarks(false)} />}
    </Screen>
  );
}
