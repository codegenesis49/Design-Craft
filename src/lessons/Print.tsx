// A lesson on paper: the slides, the pupil's workbook, or the workbook with
// answers and teacher notes. Printed, or saved as a PDF, from the browser.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { useLearning } from '../learning/session';
import type { Item } from '../examprep/types';
import { Figure } from '../examprep/ui/Art';
import { challenges } from '../sqlcraft/challenges';
import { lessons, message, type Body, type FullLesson } from './api';
import { craftName } from './crafts';
import { contextOf, toItem } from './marking';
import { NOTES } from './LiveParts';
import { mins, type Block, type Task } from './model';
import { SlideView } from './canvas/SlideView';
import type { Design } from './canvas/doc';
import { BlockContent, Note, Picture, Screen, ThemeControls } from './ui';

type Copy = 'slides' | 'pupil' | 'teacher';
type Which = 'work' | 'all';
const COPIES: [Copy, string][] = [['slides', 'Slides'], ['pupil', 'Pupil workbook'], ['teacher', 'Teacher workbook with answers']];
const letter = (n: number) => String.fromCharCode(65 + n);
const Lines = ({ n }: { n: number }) => <div className="ls-lines" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} />)}</div>;
const Why = ({ text }: { text?: string }) => (text ? <p className="ls-key">{text}</p> : null);

export default function PrintPage() {
  const id = useLocation().pathname.split('/')[4] ?? '';
  const { client } = useLearning();
  const [data, setData] = useState<{ lesson: FullLesson; bodies: Record<string, Body> }>();
  const [error, setError] = useState('');
  const [copy, setCopy] = useState<Copy>('pupil');
  const [shown, setShown] = useState(true);
  const [which, setWhich] = useState<Which>('work');
  useEffect(() => {
    let stop = false;
    (async () => {
      const lesson = await lessons<FullLesson>(client, 'get', { id });
      const ids = [...new Set(lesson.list.flatMap((b) => b.tasks.flatMap((t) => (t.kind === 'bank' ? [t.question] : []))))];
      const rows = await Promise.all(ids.map((q) => lessons<Body>(client, 'question', { id: q }).catch(() => undefined)));
      const mine = lesson.list.flatMap((b) => b.tasks.flatMap((t) => (t.kind === 'mine' ? [t] : [])));
      const own = await Promise.all(mine.map((t) => lessons<{ q: Body }>(client, 'my_question', { id: t.question, v: t.v }).then((r) => [t.question, { ...r.q, id: t.question }] as const, () => undefined)));
      if (stop) return;
      setData({ lesson, bodies: { ...Object.fromEntries(rows.flatMap((r, i) => (r ? [[ids[i], r]] : []))), ...Object.fromEntries(own.flatMap((x) => (x ? [x] : []))) } });
      if (!lesson.list.some((b) => b.type === 'workbook')) setWhich('all');
    })().catch((e) => !stop && setError(message(e)));
    return () => { stop = true; };
  }, [client, id]);
  const lesson = data?.lesson;
  const answers = copy === 'teacher';
  const list = lesson?.list.filter((b) => !b.settings.hidden) ?? [];
  const slides = list.filter((b) => b.content.canvas);
  const books = list.filter((b) => b.type === 'workbook');
  const blocks = which === 'work' ? books : list.filter((b) => answers || ((b.settings.show ?? 'all') === 'all' && b.type !== 'title'));
  return (
    <Screen title={lesson ? `Print ${lesson.title}` : 'Print'}>
      <header className="ls-bar no-print">
        <Link className="hw-btn" to={'/teacher/lessons/edit/' + id}><ArrowLeft size={16} /> Lesson</Link>
        <span className="hw-chips hw" role="group" aria-label="What to print">
          {COPIES.map(([k, label]) => (k !== 'slides' || slides.length > 0) && <button key={k} type="button" className="hw-btn" aria-pressed={copy === k} onClick={() => setCopy(k)}>{label}</button>)}
        </span>
        {copy === 'slides' ? <label className="ls-tick"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} /> Show the answers</label>
          : books.length > 0 && <label className="ls-tick"><input type="checkbox" checked={which === 'all'} onChange={(e) => setWhich(e.target.checked ? 'all' : 'work')} /> Include the rest of the lesson</label>}
        <span className="ls-space" /><ThemeControls />
        <button type="button" className="action primary" disabled={!lesson} title="To save a PDF, choose Save as PDF as the printer" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button>
      </header>
      {lesson && copy === 'slides' ? (
        <main className="ls-sheets" aria-label="Slides">
          {slides.map((b, i) => <section key={b.id} className="ls-sheet"><SlideView canvas={b.content.canvas!} design={lesson.design} number={i + 1} steps={shown ? undefined : 0} label={`Slide ${i + 1}: ${b.title}`} /></section>)}
        </main>
      ) : (
        <main className="ls-paper">
          {error && <Note note={{ text: error, bad: true }} />}
          {!lesson && !error && <p role="status">Preparing the pages…</p>}
          {lesson && (
            <>
              <header><h1>{lesson.title}</h1>
                {answers ? <p>Teacher copy with answers · {[lesson.year_group, lesson.specs.join(', '), mins(lesson.minutes)].filter(Boolean).join(' · ')}</p>
                  : <p className="ls-nameline"><span>Name</span><span>Class</span><span>Date</span></p>}</header>
              {blocks.map((b) => <PaperBlock key={b.id} block={b} bodies={data!.bodies} answers={answers} design={lesson.design} />)}
            </>
          )}
        </main>
      )}
    </Screen>
  );
}

function PaperBlock({ block: b, bodies, answers, design }: { block: Block; bodies: Record<string, Body>; answers: boolean; design?: Design }) {
  // Steps and stages are for the screen; a pupil's page keeps the teaching.
  const model = answers ? b.notes.model : undefined;
  const { canvas, ...content } = b.content;
  const asks = b.notes.asks?.filter((a) => a.q) ?? [];
  return (
    <section className="ls-paper-block">
      <h2>{b.title}{answers && <small> {mins(b.minutes)}</small>}</h2>
      {canvas && <div className="ls-paper-slide"><SlideView canvas={canvas} design={design} steps={answers ? undefined : 0} label={b.title} /></div>}
      <BlockContent block={{ ...b, content, model, timer: { stages: [], state: 'idle', hidden: true }, show: 'all' }} />
      {answers && NOTES.map(([k, label]) => b.notes[k] ? <aside key={k} className="ls-paper-note"><b>{label}</b><p>{String(b.notes[k])}</p></aside> : null)}
      {!b.tasks.length && asks.map((a, i) => <article key={i} className="ls-paper-task"><h3><span>{i + 1}.</span> <span>{a.q}</span></h3>{answers ? <Why text={a.a} /> : <Lines n={2} />}</article>)}
      {!answers && !b.tasks.length && !asks.length && b.content.question && <Lines n={4} />}
      {b.tasks.map((t, i) => <PaperTask key={i} n={i + 1} task={t} body={t.kind === 'bank' || t.kind === 'mine' ? bodies[t.question] : t.kind === 'own' ? ({ ...t.q, id: 'own' } as Body) : undefined} answers={answers} />)}
    </section>
  );
}

function PaperTask({ n, task: t, body, answers }: { n: number; task: Task; body?: Body; answers: boolean }) {
  const marks = body?.marks ?? ('marks' in t ? t.marks : 0) ?? 0;
  const context = body && contextOf(body);
  const title = body ? body.prompt : t.kind === 'bank' || t.kind === 'mine' ? 'This question is no longer in the bank.' : 'prompt' in t && t.prompt ? t.prompt : 'title' in t ? t.title ?? '' : '';
  return (
    <article className="ls-paper-task">
      {t.stretch && <p><b>Extension</b></p>}
      {t.example && <div className="ls-example"><b>Worked example</b><p>{t.example}</p></div>}
      {context && <div className="ls-example"><b>{context.title}</b>{context.paragraphs.map((p) => <p key={p}>{p}</p>)}{context.facts?.map(([k, v]) => <p key={k}><b>{k}:</b> {v}</p>)}</div>}
      <h3><span>{n}.</span> <span>{title}</span>{marks > 0 && <small>[{marks}]</small>}</h3>
      {body ? <PaperQuestion item={toItem(body, 'full')} answers={answers} /> : <Other t={t} answers={answers} />}
      {!answers && t.help && <p className="ls-soft">Hint: {t.help}</p>}
    </article>
  );
}

function Other({ t, answers }: { t: Task; answers: boolean }) {
  if (t.kind === 'sql') {
    const c = challenges.find((x) => x.id === t.id);
    return <>{c && <p className="ls-soft">Table: {c.tables.join(', ')}</p>}{answers && c ? <pre className="ls-code">{c.solution}</pre> : <Lines n={4} />}</>;
  }
  if (t.kind === 'activity' || t.kind === 'craft') return <p>Complete this on a computer{t.kind === 'craft' ? ` in ${craftName(t.craft)}` : ''}. Then write one thing you found out.{!answers && <Lines n={2} />}</p>;
  if (t.kind === 'design') return answers ? null : <div className="ls-drawbox" />;
  return t.kind === 'file' ? <p>Hand this in on paper or upload a file.</p> : null;
}

/** Every question type, laid out to be written on. */
export function PaperQuestion({ item, answers }: { item: Item; answers: boolean }) {
  const pictures = <>{item.figure && <div className="ls-paper-figure"><Figure name={item.figure} /></div>}{item.images?.map((i) => <Picture key={i.src} className="ls-image" src={i.src} alt={i.alt} />)}</>;
  switch (item.kind) {
    case 'choice':
    case 'multi': {
      const right = item.kind === 'choice' ? [item.answer] : item.answers;
      return (
        <>{pictures}{item.kind === 'multi' && <p className="ls-soft">Tick {item.answers.length} answers.</p>}
          <ol className="ls-paper-options">{item.options.map((o, i) => <li key={i} className={answers && right.includes(i) ? 'right' : ''}><i aria-hidden="true">{answers && right.includes(i) ? '✓' : ''}</i> {letter(i)}. {o}</li>)}</ol>
          {answers && <Why text={item.why} />}</>
      );
    }
    case 'match':
      return (
        <>{pictures}<div className="ls-paper-match"><ol>{item.left.map((l, i) => <li key={i}>{l} <b>{answers ? letter(item.pairs[i]) : '____'}</b></li>)}</ol><ol>{item.right.map((r, i) => <li key={i}>{letter(i)}. {r}</li>)}</ol></div>
          {answers && <Why text={item.why} />}</>
      );
    case 'categorise':
      return (
        <>{pictures}{!answers && <p>{item.cards.map((c) => c.text).join('   •   ')}</p>}
          <table><thead><tr>{item.categories.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody><tr>{item.categories.map((c, n) => <td key={c} className="ls-tall">{answers && item.cards.filter((x) => x.category === n).map((x) => <div key={x.text}>{x.text}</div>)}</td>)}</tr></tbody></table></>
      );
    case 'table':
      return (
        <>{pictures}{item.bank && <p className="ls-wordbank"><b>Words to use:</b> {item.bank.join(', ')}</p>}
          <table><thead><tr>{item.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
            <tbody>{item.rows.map((r, y) => <tr key={y}>{r.map((c, x) => <td key={x}>{'given' in c ? c.given : answers ? <b>{'bank' in c ? c.bank[0] : 'text' in c ? c.text : ''}</b> : ''}</td>)}</tr>)}</tbody></table></>
      );
    case 'short':
      return answers ? <>{pictures}<p><b>{item.accept.slice(0, 6).map((a) => a[0]).join(', ')}</b></p><Why text={item.why} /></> : <>{pictures}<Lines n={Math.max(1, item.answers)} /></>;
    case 'written':
      return answers ? <>{pictures}{!item.model && !item.points?.length && <p className="ls-soft">No model answer added yet.</p>}<Why text={String(item.model ?? '').replace(/\[\[([^|\]]*)\|[^\]]*\]\]/g, '$1')} />{(item.points?.length ?? 0) > 1 && <ul>{item.points!.map((p) => <li key={p.id}>{p.text}</li>)}</ul>}</> : <>{pictures}<Lines n={Math.min(12, Math.max(3, item.marks * 2))} /></>;
    case 'label':
      return <>{pictures}<ol>{item.labels.map((l) => <li key={l.id}>{l.id}: {answers ? <b>{l.answer[0]}</b> : '____________________'}</li>)}</ol></>;
    default:
      return <>{pictures}{answers ? null : <Lines n={4} />}</>;
  }
}
