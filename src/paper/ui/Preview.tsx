// The finished paper, as it will print, with everything a teacher can do with
// it: Word, PDF, print, the mark scheme, and the whole pack in one file.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FileArchive, FileText, FileType, Printer, SlidersHorizontal } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useLearning } from '../../learning/session';
import { WHICH, type Setup, type Which } from '../build';
import { download, makePack, makePdf, makeWord, type Made } from '../make';
import { problems, type Source } from '../source';
import { PaperSettings } from './Settings';
import { openPdf, printPdf, Viewer } from './Viewer';
import './paper.css';

/** Lays the paper out again a moment after each change, and keeps the last one on show until it is ready. */
export function usePaper(source: Source | undefined, setup: Setup, which: Which, wait = 350) {
  const { client } = useLearning();
  const [shown, setShown] = useState<{ pdf: PDFDocumentProxy; made: Made }>(), [busy, setBusy] = useState(true), [error, setError] = useState('');
  const first = useRef(true);
  useEffect(() => {
    if (!source) return;
    let stop = false;
    setBusy(true);
    const t = window.setTimeout(async () => {
      try {
        const made = await makePdf(client, source, setup, which);
        if (stop) return;
        const pdf = await openPdf(made.bytes);
        if (stop) { void pdf.loadingTask.destroy(); return; }
        setShown({ pdf, made }); setError('');
      } catch (e) { if (!stop) { console.error(e); setError(e instanceof Error ? e.message : 'The paper could not be made. Try again.'); } }
      finally { if (!stop) setBusy(false); }
    }, first.current ? 0 : wait);
    first.current = false;
    return () => { stop = true; window.clearTimeout(t); };
  }, [client, source, setup, which, wait]);
  const old = shown?.pdf;
  useEffect(() => () => { if (old) window.setTimeout(() => void old.loadingTask.destroy(), 3000); }, [old]);
  return { ...shown, busy, error };
}

/** Download Word, Download PDF and Print, for whichever document is on show. */
export function useFiles(source: Source | undefined, setup: Setup) {
  const { client } = useLearning(), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const act = (name: string, job: (src: Source) => Promise<void>) => async () => {
    if (!source || busy) return;
    setBusy(name); setError('');
    try { await job(source); } catch (e) { console.error(e); setError(e instanceof Error ? e.message : 'That did not work. Try again.'); } finally { setBusy(''); }
  };
  return {
    busy, error,
    word: (w: Which) => act('Making the Word file', async (s) => { const f = await makeWord(client, s, setup, w); download(f.bytes, f.file, 'docx'); }),
    pdf: (w: Which) => act('Making the PDF', async (s) => { const f = await makePdf(client, s, setup, w); download(f.bytes, f.file, 'pdf'); }),
    print: (w: Which) => act('Preparing to print', async (s) => { const f = await makePdf(client, s, setup, w); await printPdf(f.bytes, setBusy); }),
    pack: act('Making the pack', async (s) => { const f = await makePack(client, s, setup, (t) => setBusy(`Making the pack: ${t.toLowerCase()}`)); download(f.bytes, f.file, 'zip'); }),
  };
}

export function FileButtons({ files, which, ready = true, children }: { files: ReturnType<typeof useFiles>; which: Which; ready?: boolean; children?: ReactNode }) {
  const off = !ready || !!files.busy;
  return (
    <div className="pp-files">
      {children}
      <button type="button" className="hw-btn" disabled={off} onClick={files.word(which)}><FileType size={16} /> Word</button>
      <button type="button" className="hw-btn" disabled={off} onClick={files.pdf(which)}><FileText size={16} /> PDF</button>
      <button type="button" className="hw-btn" disabled={off} onClick={files.print(which)}><Printer size={16} /> Print</button>
      <button type="button" className="hw-btn" disabled={off} title="Student paper, mark scheme and model answers, in Word and PDF" onClick={files.pack}><FileArchive size={16} /> Complete pack</button>
    </div>
  );
}

export function Preview({ source, setup, onSetup, small, actions }: { source: Source; setup: Setup; onSetup: (change: Partial<Setup>) => void; small?: boolean; actions?: ReactNode }) {
  const [which, setWhich] = useState<Which>('student'), [panel, setPanel] = useState(() => window.innerWidth > 1000);
  const paper = usePaper(source, setup, which), files = useFiles(source, setup), wrong = useMemo(() => problems(source), [source]);
  const list: Which[] = ['student', ...(setup.answers === 'booklet' ? ['booklet' as const] : []), 'scheme', 'answers', ...(small ? ['both' as const] : [])];
  useEffect(() => { if (which === 'booklet' && setup.answers !== 'booklet') setWhich('student'); }, [which, setup.answers]);
  return (
    <div className="pp hw">
      <div className="pp-bar">
        <div className="pp-which" role="group" aria-label="Document">{list.map((w) => <button key={w} type="button" className="hw-btn" aria-pressed={which === w} onClick={() => setWhich(w)}>{WHICH[w]}</button>)}</div>
        <FileButtons files={files} which={which} ready={!!paper.pdf}>{actions}</FileButtons>
        <button type="button" className="hw-btn" aria-pressed={panel} aria-expanded={panel} onClick={() => setPanel(!panel)}><SlidersHorizontal size={16} /> Paper settings</button>
      </div>
      {(files.busy || files.error || paper.error) && <p className={files.busy ? 'hw-notice' : 'hw-alert'} role={files.busy ? 'status' : 'alert'}>{files.busy ? files.busy + '…' : files.error || paper.error}</p>}
      {!!wrong.length && <details className="pp-check"><summary>{wrong.length === 1 ? '1 thing' : `${wrong.length} things`} to check before you print</summary><ul>{wrong.map((x, i) => <li key={i}><b>Question {x.label}:</b> {x.text}</li>)}</ul></details>}
      <div className={'pp-main' + (panel ? ' open' : '')}>
        <Viewer pdf={paper.pdf} busy={paper.busy} />
        {panel && <aside className="pp-panel" aria-label="Paper settings"><PaperSettings setup={setup} onChange={onSetup} which={which} small={small} /></aside>}
      </div>
    </div>
  );
}
