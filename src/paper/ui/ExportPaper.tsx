// Export one full ExamPrep paper: #/teacher/papers/ID. Nothing has to be
// attempted or assigned first.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { Note, Screen, ThemeControls } from '../../lessons/ui';
import { paperExport, usual, type FullPaper, type Saved } from '../api';
import type { Setup } from '../build';
import { fromPaper, paperSetup } from '../convert';
import { Preview } from './Preview';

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
  const id = decodeURIComponent(useLocation().pathname.split('/')[3] ?? ''), { client } = useLearning(), navigate = useNavigate();
  const [data, setData] = useState<FullPaper>(), [setup, setSetup] = useState<Setup>(), [error, setError] = useState(''), keep = useUsual();
  useEffect(() => {
    let stop = false;
    setData(undefined); setError('');
    Promise.all([paperExport<FullPaper>(client, 'paper', { id }), paperExport<Saved>(client, 'settings').catch(() => ({ look: {}, logo: null }) as Saved)]).then(
      ([full, saved]) => { if (!stop) { setData(full); setSetup(paperSetup(full.paper, full.unit, { ...saved.look, logo: saved.logo ?? '' })); } },
      (e: Error) => !stop && setError(e.message));
    return () => { stop = true; };
  }, [client, id]);
  const source = useMemo(() => data && fromPaper(data.paper, data.questions, data.scenarios), [data]);
  const change = (c: Partial<Setup>) => { if (setup) { const next = { ...setup, ...c }; setSetup(next); keep(next, c); } };
  return (
    <Screen title={source ? `Export ${source.name}` : 'Export paper'} className="pp-screen">
      <header className="ls-bar">
        <button type="button" className="icon-btn" aria-label="Back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/examprep'))}><ArrowLeft size={18} /></button>
        <span className="ls-title"><strong>{source?.name ?? 'Export paper'}</strong><small>{data ? data.paper.title : ''}</small></span>
        <span className="ls-space" /><ThemeControls />
      </header>
      {error ? <main className="ls-main hw"><Note note={{ text: error, bad: true }} /><Link className="hw-btn" to="/examprep">Go to ExamPrep</Link></main>
        : source && setup ? <Preview source={source} setup={setup} onSetup={change} /> : <main className="ls-main"><p role="status">Loading the paper…</p></main>}
    </Screen>
  );
}
