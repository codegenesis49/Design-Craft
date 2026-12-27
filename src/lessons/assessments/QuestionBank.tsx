// The question bank page. Chosen questions stay chosen in the bar at the
// bottom while filters change, and can go to an assessment, a lesson or a game.
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArrowDown, ArrowUp, ClipboardList, CopyPlus, Eye, Gamepad2, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { lessons, type Bank, type Brief } from '../api';
import { BankBrowser, facts, taskOf } from '../BankBrowser';
import { move } from '../model';
import { EditMyQuestion, NewMyQuestion } from '../MyQuestion';
import { UploadQuestions, useMyBank } from '../QuestionPicker';
import { covers, minutesOf, NO_FILTERS, placesFrom, unitOf, type Filters } from '../questions';
import { useSelection } from '../selection';
import { TaskPreview, useBank } from '../Tasks';
import { Dialog, Note, useAction } from '../ui';
import { AddTo } from './AddTo';

export const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
const list = (v: string | null) => v?.split(',').filter(Boolean) ?? [];
/** Places named in an address, such as ?unit=j277-p1&specs=1.2.4 or, for a
 *  mixture, ?places=b|ta1-mind,s|j836-r050|1.2 */
export const placesIn = (p: URLSearchParams) => p.has('places') ? list(p.get('places')).filter((x) => /^[utsb]\|/.test(x)) : placesFrom({ unit: p.get('unit'), topics: list(p.get('topics')), specs: list(p.get('specs')), subtopics: list(p.get('subtopics')) });
type Source = 'lab' | 'mine' | 'both';

export function QuestionBank() {
  const { client } = useLearning();
  const { bank, error } = useBank();
  const mine = useMyBank();
  const picked = useSelection();
  const [params, setParams] = useSearchParams();
  const source: Source = params.get('bank') === 'mine' ? 'mine' : params.get('bank') === 'both' ? 'both' : 'lab';
  const [f, setF] = useState<Filters>(() => ({ ...NO_FILTERS, places: placesIn(params) }));
  const [pop, setPop] = useState<{ kind: 'edit'; q: Brief } | { kind: 'new' | 'upload' }>();
  const { busy, note, setNote, run } = useAction();
  const pool = useMemo(() => [...(source === 'lab' ? [] : mine.list ?? []), ...(source === 'mine' ? [] : bank?.questions ?? [])], [source, mine.list, bank]);
  if (!bank) return error ? <Note note={{ text: error, bad: true }} /> : <p role="status">Loading the question bank…</p>;
  const near = unitOf(f.places, bank);
  const saved = (text: string) => { setPop(undefined); setNote({ text }); void mine.load(); };
  return (
    <section className="tw-bank" aria-label="Question bank">
      <header className="ls-row"><span className="ml-seg" role="group" aria-label="Question source">{([['lab', 'ITCraft Lab'], ['mine', 'My Question Bank'], ['both', 'Both']] as const).map(([k, name]) => <button key={k} type="button" aria-pressed={source === k} onClick={() => setParams((p) => { if (k === 'lab') p.delete('bank'); else p.set('bank', k); return p; }, { replace: true })}>{name}</button>)}</span>
        <span className="hw-chips"><button type="button" className="hw-btn" onClick={() => setPop({ kind: 'upload' })}><Upload size={16} /> Upload</button><button type="button" className="hw-btn" onClick={() => setPop({ kind: 'new' })}><Plus size={16} /> New question</button></span></header>
      {source !== 'lab' && <p className="ls-soft">Only you can see your own questions. Changing one makes a new version, so earlier results keep the wording pupils saw.</p>}
      <Note note={note ?? (source !== 'lab' && mine.error ? { text: mine.error, bad: true } : undefined)} />
      <BankBrowser bank={bank} pool={pool} f={f} set={setF} picked={picked.list} flip={picked.flip} waiting={source !== 'lab' && !mine.list && !mine.error} empty="Your bank is empty. Write a question, upload a list, or copy one from ITCraft Lab."
        tools={(q) => q.mine ? <><button type="button" className="icon-btn" title="Edit" aria-label={`Edit: ${q.prompt.slice(0, 60)}`} onClick={() => setPop({ kind: 'edit', q })}><Pencil size={17} /></button>
          <button type="button" className="icon-btn" title="Archive" aria-label={`Archive: ${q.prompt.slice(0, 60)}`} disabled={!!busy} onClick={() => void run('archive', () => lessons(client, 'archive_my_question', { id: q.id }), 'Archived. Assessments that use it still work.').then(mine.load)}><Archive size={17} /></button></>
          : <button type="button" className="icon-btn" title="Copy to My Question Bank" aria-label={`Copy to My Question Bank: ${q.prompt.slice(0, 60)}`} disabled={!!busy} onClick={() => void run('copy', () => lessons<Brief>(client, 'copy_question', { question: q.id }), 'Copied to My Question Bank.').then(mine.load)}><CopyPlus size={17} /></button>} />
      <SelectionBar bank={bank} />
      {pop?.kind === 'edit' && <EditMyQuestion brief={pop.q} bank={bank} onClose={() => setPop(undefined)} onSaved={() => saved('Saved as a new version.')} />}
      {pop?.kind === 'new' && <NewMyQuestion bank={bank} unit={near} onClose={() => setPop(undefined)} onSaved={() => saved('Question saved in My Question Bank.')} />}
      {pop?.kind === 'upload' && <Dialog title="Upload questions" onClose={() => setPop(undefined)} wide><UploadQuestions bank={bank} unit={near} verb="Save" onDone={(l) => saved(`${count(l.length, 'question')} saved in My Question Bank.`)} /></Dialog>}
    </section>
  );
}

/** What has been picked so far, and what can be done with it. */
export function SelectionBar({ bank }: { bank: Bank }) {
  const picked = useSelection();
  const navigate = useNavigate();
  const [open, setOpen] = useState<'' | 'look' | 'lesson' | 'assessment'>('');
  const l = picked.list;
  if (!l.length) return null;
  const about = covers(l), playable = l.filter((q) => q.kind === 'choice').length;
  return (
    <div className="hw-bar bk-bar" role="region" aria-label="Selected questions">
      <span><b>{count(l.length, 'question')} selected</b> · {count(l.reduce((n, q) => n + q.marks, 0), 'mark')} <button type="button" className="hw-quiet" onClick={picked.clear}>Clear</button></span>
      <span className="hw-chips"><button type="button" className="hw-btn" onClick={() => setOpen('look')}><Eye size={16} /> Preview</button><button type="button" className="hw-btn" onClick={() => setOpen('assessment')}><ClipboardList size={16} /> Add to assessment</button><button type="button" className="hw-btn" onClick={() => setOpen('lesson')}><CopyPlus size={16} /> Add to lesson</button>
        <button type="button" className="hw-btn" disabled={!playable} title={playable ? undefined : 'Games use multiple choice questions'} onClick={() => navigate('/teacher/games/new?from=selection')}><Gamepad2 size={16} /> Create game</button><button type="button" className="action primary" onClick={() => navigate('/teacher/assessments/new?from=selection')}><Plus size={16} /> Create assessment</button></span>
      {open === 'look' && <Selected bank={bank} onClose={() => setOpen('')} />}
      {(open === 'lesson' || open === 'assessment') && <AddTo kind={open} what={{ tasks: l.map(taskOf), minutes: minutesOf(l) }} name={count(l.length, 'question')} about={{ unit: about.unit, specs: about.specs, details: { topics: about.topics, subtopics: about.subtopics } }} onClose={() => setOpen('')} onAdded={picked.clear} />}
    </div>
  );
}
function Selected({ bank, onClose }: { bank: Bank; onClose: () => void }) {
  const picked = useSelection();
  const [open, setOpen] = useState('');
  return (
    <Dialog title="Selected questions" onClose={onClose} wide>
      <ol className="bk-list">{picked.list.map((q, i) => <li key={q.id}><div className="bk-row"><b>{i + 1}. {q.prompt}</b><p className="bk-facts"><small>{facts(q)}</small></p>
        <span className="bk-tools"><button type="button" className="hw-quiet" aria-expanded={open === q.id} onClick={() => setOpen(open === q.id ? '' : q.id)}>{open === q.id ? 'Close' : 'Preview'}</button><button type="button" className="icon-btn" aria-label={`Move question ${i + 1} up`} disabled={!i} onClick={() => picked.set(move(picked.list, i, i - 1))}><ArrowUp size={16} /></button><button type="button" className="icon-btn" aria-label={`Move question ${i + 1} down`} disabled={i === picked.list.length - 1} onClick={() => picked.set(move(picked.list, i, i + 1))}><ArrowDown size={16} /></button><button type="button" className="icon-btn" aria-label={`Remove question ${i + 1}`} onClick={() => picked.flip(q)}><Trash2 size={16} /></button></span></div>
        {open === q.id && <div className="bk-scheme own-scale"><TaskPreview task={taskOf(q)} bank={bank} /></div>}</li>)}</ol>
      {!picked.list.length && <p>Nothing is selected.</p>}
      <p className="hw-chips"><button type="button" className="hw-btn" onClick={onClose}>Done</button></p>
    </Dialog>
  );
}
