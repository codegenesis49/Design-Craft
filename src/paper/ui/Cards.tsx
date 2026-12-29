// Print flashcards: #/teacher/papers/cards?course=j836-r050&topic=r050-ta1.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, FileType, Printer } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { getTopic, topics as r050 } from '../../examprep/bank';
import type { CardKind } from '../../examprep/bank/flashcards';
import { useFlashcardCatalogue } from '../../examprep/catalogue';
import { deckCards } from '../../examprep/flash';
import { units } from '../../examprep/j277';
import { useLearning } from '../../learning/session';
import { Note, Screen, ThemeControls } from '../../lessons/ui';
import { wanted } from '../build';
import { cardsDoc, LAYOUTS, type Layout } from '../cards';
import { LOOK, type Look } from '../doc';
import { loadPictures, type Pictures } from '../figures';
import { download } from '../make';
import { openPdf, printPdf, Viewer } from './Viewer';
import './paper.css';

export default function Cards() {
  const { client } = useLearning(), navigate = useNavigate(), [params] = useSearchParams();
  const cs = params.get('course') === 'j277', state = useFlashcardCatalogue(client, cs ? 'j277' : 'j836-r050');
  const topic = params.get('topic') ?? '', spec = params.get('spec') ?? '', kinds = params.get('kinds') ?? '';
  const deck = useMemo(() => (state === 'loading' ? [] : deckCards({ topic: topic || undefined, spec: spec || undefined, kinds: kinds ? (kinds.split(',') as CardKind[]) : undefined })), [state, topic, spec, kinds]);
  const [off, setOff] = useState<Set<string>>(() => new Set()), [layout, setLayout] = useState<Layout>('fold'), [rows, setRows] = useState(4), [size, setSize] = useState(12), [cream, setCream] = useState(false), [mono, setMono] = useState(false);
  const about = spec ? spec : cs ? units.find((u) => u.code === topic)?.title : (getTopic(topic) ?? r050.find((t) => t.id === topic))?.title;
  const [title, setTitle] = useState(() => `Flashcards: ${about ?? (cs ? 'J277 Computer Science' : 'R050 IT in the digital world')}`);
  const list = useMemo(() => deck.filter((c) => !off.has(c.id)), [deck, off]);
  const doc = useMemo(() => cardsDoc(list, { title, layout, rows }), [list, title, layout, rows]);
  const look = useMemo<Look>(() => ({ ...LOOK, size, paper: cream ? 'cream' : 'white', mono, duplex: false }), [size, cream, mono]);
  // Drawings stay the same while the layout changes.
  const drawn = useRef<{ mono: boolean; pics: Pictures }>({ mono: false, pics: new Map() });
  const pictures = async () => {
    if (drawn.current.mono !== mono) drawn.current = { mono, pics: new Map() };
    const { pics } = drawn.current, need = wanted(doc).filter((x) => !pics.has(x.key));
    if (need.length) for (const [k, v] of await loadPictures(client, need, mono)) pics.set(k, v);
    return pics;
  };
  const [pdf, setPdf] = useState<{ bytes: Uint8Array; view: PDFDocumentProxy }>(), [busy, setBusy] = useState(true), [error, setError] = useState(''), [doing, setDoing] = useState('');
  useEffect(() => {
    if (!list.length) return;
    let stop = false; setBusy(true);
    const t = window.setTimeout(async () => {
      try {
        const [pics, { writePdf }] = await Promise.all([pictures(), import('../pdf')]);
        const { bytes } = await writePdf(doc, look, pics), view = await openPdf(bytes);
        if (stop) void view.loadingTask.destroy(); else { setPdf({ bytes, view }); setError(''); }
      } catch (e) { if (!stop) setError(e instanceof Error ? e.message : 'The cards could not be made. Try again.'); } finally { if (!stop) setBusy(false); }
    }, 300);
    return () => { stop = true; window.clearTimeout(t); };
  }, [client, doc, look, mono, list.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const old = pdf?.view;
  useEffect(() => () => { if (old) window.setTimeout(() => void old.loadingTask.destroy(), 3000); }, [old]);
  const act = (say: string, job: () => Promise<void>) => async () => { setDoing(say); setError(''); try { await job(); } catch (e) { setError(e instanceof Error ? e.message : 'That did not work. Try again.'); } finally { setDoing(''); } };
  const word = act('Making the Word file', async () => { const [pics, { writeWord }] = await Promise.all([pictures(), import('../word')]); download(await writeWord(doc, look, pics), doc.file, 'docx'); });
  const stuck = !!doing || busy || !pdf || !list.length;
  return (
    <Screen title="Print flashcards" className="pp-screen">
      <header className="ls-bar">
        <button type="button" className="icon-btn" aria-label="Back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(cs ? '/examprep/spec/j277/flashcards' : '/examprep/flashcards'))}><ArrowLeft size={18} /></button>
        <span className="ls-title"><strong>Print flashcards</strong><small>{list.length} {list.length === 1 ? 'card' : 'cards'}</small></span>
        <span className="ls-space" /><ThemeControls />
      </header>
      <div className="pp hw">
        <div className="pp-bar"><div className="pp-which" role="group" aria-label="Layout">{LAYOUTS.map(([k, name, hint]) => <button key={k} type="button" className="hw-btn" title={hint} aria-pressed={layout === k} onClick={() => setLayout(k)}>{name}</button>)}</div>
          <div className="pp-files">
            <button type="button" className="hw-btn" disabled={stuck} onClick={word}><FileType size={16} /> Word</button>
            <button type="button" className="hw-btn" disabled={stuck} onClick={() => pdf && download(pdf.bytes, doc.file, 'pdf')}><FileText size={16} /> PDF</button>
            <button type="button" className="hw-btn" disabled={stuck} onClick={act('Preparing to print', () => printPdf(pdf!.bytes, setDoing))}><Printer size={16} /> Print</button>
          </div></div>
        {(doing || error) && <Note note={{ text: doing ? doing + '…' : error, bad: !doing }} />}
        <div className="pp-main open">
          <Viewer pdf={list.length ? pdf?.view : undefined} busy={busy && !!list.length} empty={state === 'loading' ? 'Loading the cards…' : 'Choose at least one card.'} />
          <aside className="pp-panel" aria-label="Card settings"><div className="pp-settings hw">
            <details open><summary>Layout</summary><div>
              <p className="ls-soft">{LAYOUTS.find(([k]) => k === layout)![2]}</p>
              <label>Title<input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
              {(layout === 'fold' || layout === 'cards') && <label>Rows on each page<select value={rows} onChange={(e) => setRows(+e.target.value)}>{[3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
              <label>Text size<select value={size} onChange={(e) => setSize(+e.target.value)}>{[10, 11, 12, 14, 16, 18].map((n) => <option key={n} value={n}>{n} point</option>)}</select></label>
              <label className="ls-tick"><input type="checkbox" checked={cream} onChange={(e) => setCream(e.target.checked)} /> Cream paper</label>
              <label className="ls-tick"><input type="checkbox" checked={mono} onChange={(e) => setMono(e.target.checked)} /> Black and white</label>
            </div></details>
            <details><summary>Cards to print</summary><div>
              <p className="hw-chips"><button type="button" onClick={() => setOff(new Set())}>All</button><button type="button" onClick={() => setOff(new Set(deck.map((c) => c.id)))}>None</button></p>
              {deck.map((c) => <label key={c.id} className="ls-tick"><input type="checkbox" checked={!off.has(c.id)} onChange={() => setOff((o) => { const n = new Set(o); if (!n.delete(c.id)) n.add(c.id); return n; })} /> {c.front}</label>)}
            </div></details>
          </div></aside>
        </div>
      </div>
    </Screen>
  );
}
