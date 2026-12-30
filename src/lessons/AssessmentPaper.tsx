// An assessment a teacher has set, answered in the same paper as ExamPrep. The
// server still decides everything that matters: when it opens and closes, how
// long is left, what is handed in, and when marks and answers can be seen.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CalendarClock, Check, CheckCircle2, Eye, EyeOff, Flag, LoaderCircle, PauseCircle, Pencil, Send, Timer, WifiOff } from 'lucide-react';
import { useLearning } from '../learning/session';
import { MarkCard } from '../examprep/ui/MarkCard';
import { Player, type PaperStatus } from '../examprep/ui/Player';
import { strip } from '../homework/marks';
import { QuestionArea } from '../homework/Review';
import type { PupilState } from './api';
import { TryAgain, useDeadline } from './Attempt';
import { clock } from './model';
import { has, lastPlace, marksFor, paperOf, recorded, type Kept, type Question } from './paper';
import { PracticeAgain, type PracticeKind } from './PracticeAgain';
import { folder, Hints, hintsOf, TaskView } from './TaskView';
import { useNow } from './ui';
import { useUid, type Answers } from './useAnswers';
import './paper.css';

const day = (at: string) => new Date(at).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function AssessmentPaper({ data, answers, session, online, offset, refresh, onAgain }: { data: PupilState; answers: Answers; session: string; online: boolean; offset: { current: number }; refresh: () => Promise<unknown>; onAgain: () => void }) {
  const { user } = useLearning();
  const uid = useUid();
  const navigate = useNavigate();
  const paper = useMemo(() => paperOf(data.workbooks), [data.workbooks]);
  const { questions } = paper;
  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const t = data.try;
  const up = useDeadline(t?.ends ?? null, offset, answers.flush, refresh);
  const over = !!t?.over || up;
  const mine = (q: Question) => answers.get(q.task);
  const kept = (q: Question) => mine(q)?.response as Kept | null | undefined;
  const sent = (q: Question) => mine(q)?.status === 'submitted';
  const fixed = !!t && !t.resubmit;
  const shut = (q: Question) => over || q.task.closed || q.task.shown || sent(q) || !!q.block.paused;
  const status = (q: Question): PaperStatus =>
    answers.waiting(q.task) && (has(q, kept(q)) || sent(q)) ? 'saving' : sent(q) ? 'sent' : recorded(q)?.returned ? 'improve' : has(q, kept(q)) ? 'saved' : 'todo';

  const open = questions.filter((q) => !over && !q.task.closed && !sent(q));
  const done = questions.length > 0 && !open.length;
  // Marks wait for the whole paper, so nothing can be left out of it.
  const whole = questions.some((q) => q.block.answers === 'on_finish');

  // The place in this browser is exact; another device goes to the last answer worked on.
  const key = `lesson-place-${session}-${t?.n ?? 1}`;
  const [place, setPlace] = useState(() => {
    let n = NaN;
    try { n = parseInt(sessionStorage.getItem(key) ?? '', 10); } catch { /* private mode */ }
    return Number.isNaN(n) ? lastPlace(questions, (q) => recorded(q)?.response) : Math.min(n, questions.length - 1);
  });
  const moved = (n: number) => { setPlace(n); try { sessionStorage.setItem(key, String(n)); } catch { /* private mode */ } };
  const [view, setView] = useState<'paper' | 'end' | PracticeKind>(() => (done ? 'end' : 'paper'));
  const [asking, setAsking] = useState<'hand-in' | 'leave' | null>(null);
  useEffect(() => { if (over) { setView('end'); setAsking(null); } }, [over]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (questions.some((q) => answers.waiting(q.task))) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [questions, answers]);

  const write = useCallback((q: Question, r: Kept) => {
    const was = answers.get(q.task)?.response as Kept | undefined;
    void answers.change(q.task, { ...(was?.hints ? { hints: was.hints } : {}), ...(was?.flag ? { flag: true } : {}), ...r, at: Date.now() + offset.current });
  }, [answers, offset]);
  /** Hands one answer in. The flag was only a note to come back, so it goes. */
  const hand = (q: Question) => {
    const { flag: _flag, ...r } = kept(q) ?? {};
    return answers.change(q.task, has(q, r) ? r : null, true);
  };
  const handIn = async () => {
    for (const q of open) if (has(q, kept(q)) || whole) void hand(q);
    const ok = await answers.flush();
    if (ok) { await refresh(); setAsking(null); setView('end'); }
    return ok;
  };
  const leave = async () => {
    const q = questions[place];
    // Where they stopped, for the next device they use.
    if (q && !shut(q)) write(q, kept(q) ?? {});
    return Promise.race([answers.flush(), new Promise<boolean>((no) => window.setTimeout(() => no(false), 12000))]);
  };

  if (!questions.length) return <QuestionArea><p className="ep-empty">This assessment has no questions yet.</p></QuestionArea>;
  if (view === 'similar' || view === 'retry') return <QuestionArea full><PracticeAgain kind={view} title={data.title} questions={questions} missed={missedOf(questions, kept)} contexts={paper.contexts} onExit={() => setView('end')} /></QuestionArea>;
  const late = !!t && Date.parse(t.due) < Date.parse(data.server_time) && Date.parse(t.closes) > Date.parse(t.due);
  if (view === 'end') return (
    <QuestionArea full>
      <End data={data} questions={questions} kept={kept} over={over} done={done} status={status} open={(n) => { moved(n); setView('paper'); }} practise={setView} home={() => navigate(user ? '/dashboard' : '/')}>
        {answers.problem && <p className="ep-alert" role="alert">{answers.problem}</p>}
        <TryAgain data={data} done={done} onAgain={onAgain} />
      </End>
    </QuestionArea>
  );

  const WORDS: Record<PaperStatus, string> = { todo: 'Not answered yet', saving: answers.state === 'offline' ? 'Not saved' : 'Saving…', saved: 'Saved, not handed in', sent: 'Handed in', improve: 'Improve this answer' };
  const finish = done ? <button type="button" className="ep-btn primary" onClick={() => setView('end')}><CheckCircle2 size={16} aria-hidden="true" /> See my results</button>
    : <button type="button" className="ep-btn primary" onClick={() => setAsking('hand-in')}><Send size={16} aria-hidden="true" /> Review and hand in</button>;
  return (
    <QuestionArea full>
      <Player
        title={data.title}
        ids={questions.map((q) => q.id)}
        items={questions.map((q) => q.item)}
        contexts={paper.contexts}
        labels={paper.labels}
        mode="exam"
        help={false}
        start={place}
        onIndex={moved}
        seed={data.shuffle_answers ? uid ?? session : ''}
        get={(id) => { const q = byId.get(id)!; return { value: strip(kept(q)?.value) }; }}
        set={(id, slot) => write(byId.get(id)!, { value: slot.value })}
        flags={questions.filter((q) => !sent(q) && kept(q)?.flag).map((q) => q.id)}
        onFlag={(id) => { const q = byId.get(id)!; write(q, { ...kept(q), flag: !kept(q)?.flag }); }}
        timer={t?.ends && !over ? <TimeLeft ends={t.ends} offset={offset} /> : t && !done ? <span className="ep-due"><CalendarClock size={16} aria-hidden="true" /> Due {day(t.due)}</span> : undefined}
        exitLabel={done ? 'Results' : 'Save and exit'}
        onExit={() => (done ? setView('end') : setAsking('leave'))}
        finish={finish}
        paper={{
          sections: paper.sections,
          status: (id) => status(byId.get(id)!),
          locked: (id) => shut(byId.get(id)!),
          reveal: (id) => { const q = byId.get(id)!; return q.task.shown && marksFor(q, kept(q)) !== null; },
          body: (id) => {
            const q = byId.get(id)!;
            if (q.task.kind === 'question') return undefined;
            return <TaskView bare task={q.task} response={kept(q)} locked={shut(q)} shown={q.task.shown} explained={q.task.explained} folder={folder(session, q.task, uid)} onChange={(r) => write(q, r)} />;
          },
          after: (id) => <After q={byId.get(id)!} response={kept(byId.get(id)!)} locked={shut(byId.get(id)!)} onHint={(n) => write(byId.get(id)!, { ...kept(byId.get(id)!), hints: n })} />,
          action: (id) => {
            const q = byId.get(id)!, s = status(q);
            return (
              <>
                <span className={'ep-saved ' + s} role="status">{over ? 'Time is up' : q.task.closed && !sent(q) ? 'Closed' : WORDS[s]}</span>
                {q.block.answers === 'on_submit' && !shut(q) && <button type="button" className="ep-btn primary" disabled={!has(q, kept(q))} onClick={() => void hand(q)}><Check size={18} aria-hidden="true" /> Check answer</button>}
                {sent(q) && !fixed && !over && !q.task.closed && !q.task.shown && !q.block.paused && <button type="button" className="ep-btn" onClick={() => write(q, { ...kept(q) })}><Pencil size={16} aria-hidden="true" /> Change my answer</button>}
              </>
            );
          },
          banner: (
            <>
              {answers.state === 'offline' && <p className="ep-alert" role="alert"><WifiOff size={18} aria-hidden="true" /> <span>Your last change is not saved yet. It is kept in this tab, so do not close it.</span> <button type="button" className="ep-btn small" onClick={() => void answers.flush()}>Try again</button></p>}
              {answers.problem && <p className="ep-alert" role="alert"><AlertTriangle size={18} aria-hidden="true" /> {answers.problem}</p>}
              {!online && answers.state !== 'offline' && <p className="ep-note" role="status">Reconnecting…</p>}
              {questions[place]?.block.paused && <p className="ep-note" role="status"><PauseCircle size={18} aria-hidden="true" /> Your teacher has paused this assessment. Your answers are saved.</p>}
              {late && !done && <p className="ep-note">This was due on {day(t!.due)}. You can still hand it in, and it will be marked as late.</p>}
              {t?.conditions === 'exam' && !done && <p className="ep-note">Examination conditions. Work on your own, without hints.</p>}
            </>
          ),
        }}
      />
      {asking === 'leave' && <Leave saved={questions.filter((q) => has(q, kept(q)) && !sent(q)).length} until={t ? day(t.closes) : ''} timed={!!t?.ends} save={leave} onStay={() => setAsking(null)} onGo={() => navigate(user ? '/dashboard' : '/')} />}
      {asking === 'hand-in' && <HandIn whole={whole} fixed={fixed} blank={open.filter((q) => !has(q, kept(q)))} ready={open.filter((q) => has(q, kept(q))).length} flagged={open.filter((q) => kept(q)?.flag)} onStay={() => setAsking(null)} send={handIn} />}
    </QuestionArea>
  );
}

const missedOf = (questions: Question[], kept: (q: Question) => unknown) => questions.filter((q) => { const m = marksFor(q, kept(q)); return q.task.kind === 'question' && m != null && m < q.task.marks; });

/** Hints while answering; the mark and the teacher's words once they are out. */
function After({ q, response, locked, onHint }: { q: Question; response?: Kept | null; locked: boolean; onHint: (n: number) => void }) {
  const a = recorded(q), extra = q.task.extra ?? {};
  return (
    <>
      {q.task.kind === 'question' && (
        <>
          {extra.example && !q.task.shown && <details className="ep-panel"><summary>Worked example</summary><p>{extra.example}</p></details>}
          <Hints list={hintsOf(extra)} used={Number(response?.hints) || 0} onUse={locked ? undefined : onHint} />
          {q.task.shown && <MarkCard item={q.item} value={strip(response?.value)} given={a?.marks} explained={q.task.explained} />}
        </>
      )}
      {!(q.task.kind === 'question' && q.task.shown) && a?.marks != null && <p className="ep-mark-line"><strong>{a.marks}/{q.task.marks} marks</strong></p>}
      {a?.returned && <p className="ep-note">Your teacher has asked you to improve this. Change it and hand it in again.</p>}
      {a?.comment && <p className="ep-note"><strong>Teacher:</strong> {a.comment}</p>}
    </>
  );
}

function TimeLeft({ ends, offset }: { ends: string; offset: { current: number } }) {
  const now = useNow(offset);
  const [hidden, setHidden] = useState(false);
  const left = Math.max(0, (Date.parse(ends) - now) / 1000), mins = Math.ceil(left / 60);
  const say = [30, 10, 5, 1].includes(mins) ? `${count(mins, 'minute')} left` : '';
  return (
    <div className={'ep-timer' + (left <= 300 ? ' low' : '')} role="timer" aria-label="Time left">
      <Timer size={16} aria-hidden="true" />
      <span className="ep-timer-time">{hidden && left > 60 ? 'Hidden' : clock(left)}</span>
      <button type="button" className="ep-icon" onClick={() => setHidden(!hidden)} aria-label={hidden ? 'Show time left' : 'Hide time left'}>{hidden ? <Eye size={14} /> : <EyeOff size={14} />}</button>
      <span className="ep-sr" aria-live="polite">{say}</span>
    </div>
  );
}

function Box({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current?.showModal?.(); }, []);
  return <dialog ref={box} className="ep-dialog" aria-labelledby="ep-box-h" onCancel={(e) => { e.preventDefault(); onClose(); }}><h2 id="ep-box-h">{title}</h2>{children}</dialog>;
}

/** Leaves only once the server says it has every answer. */
function Leave({ saved, until, timed, save, onStay, onGo }: { saved: number; until: string; timed: boolean; save: () => Promise<boolean>; onStay: () => void; onGo: () => void }) {
  const [state, setState] = useState<'saving' | 'saved' | 'failed'>('saving');
  const run = useRef(save);
  run.current = save;
  const go = useCallback(() => { setState('saving'); void run.current().then((ok) => setState(ok ? 'saved' : 'failed'), () => setState('failed')); }, []);
  useEffect(go, [go]);
  if (state === 'saving') return <Box title="Saving your answers" onClose={onStay}><p role="status"><LoaderCircle className="ep-spin" size={18} aria-hidden="true" /> One moment…</p></Box>;
  if (state === 'failed') return (
    <Box title="Your answers are not saved yet" onClose={onStay}>
      <p className="ep-alert" role="alert"><AlertTriangle size={18} aria-hidden="true" /> We could not reach ITCraft Lab. Stay on this page and check your connection. What you wrote is still here.</p>
      <div className="ep-row end"><button type="button" className="ep-btn" onClick={onStay}>Keep working</button><button type="button" className="ep-btn primary" autoFocus onClick={go}>Try again</button></div>
    </Box>
  );
  return (
    <Box title="All saved" onClose={onStay}>
      <p role="status"><CheckCircle2 size={18} aria-hidden="true" /> {saved ? `${count(saved, 'answer')} saved. ${saved === 1 ? 'It is' : 'They are'} not handed in yet.` : 'Your place is saved.'}</p>
      <p>{timed ? 'The clock keeps running while you are away.' : `Come back before ${until} to finish and hand in.`}</p>
      <div className="ep-row end"><button type="button" className="ep-btn" onClick={onStay}>Keep working</button><button type="button" className="ep-btn primary" autoFocus onClick={onGo}>Go to my dashboard</button></div>
    </Box>
  );
}

function HandIn({ blank, ready, flagged, whole, fixed, onStay, send }: { blank: Question[]; ready: number; flagged: Question[]; whole: boolean; fixed: boolean; onStay: () => void; send: () => Promise<boolean> }) {
  const [state, setState] = useState<'ask' | 'sending' | 'failed'>('ask');
  const go = () => { setState('sending'); void send().then((ok) => setState(ok ? 'ask' : 'failed'), () => setState('failed')); };
  const labels = (list: Question[]) => list.map((q) => q.label).join(', ');
  return (
    <Box title={whole ? 'Submit your assessment?' : 'Hand in your answers?'} onClose={onStay}>
      {blank.length ? <p className="ep-alert"><AlertTriangle size={16} aria-hidden="true" /> {blank.length} not answered: {labels(blank)}</p> : <p><CheckCircle2 size={16} aria-hidden="true" /> Every question has an answer.</p>}
      {flagged.length > 0 && <p><Flag size={16} aria-hidden="true" /> Flagged: {labels(flagged)}</p>}
      <p>{whole ? 'After this you cannot change anything, and questions without an answer get no marks. You will then see your marks.'
        : <>{count(ready, 'answer')} will be handed in.{fixed ? ' They cannot change afterwards.' : ''}{blank.length > 0 && ' You can still come back to the rest.'}</>}</p>
      {state === 'failed' && <p className="ep-alert" role="alert">Not everything was handed in. Check your connection, then try again.</p>}
      <div className="ep-row end">
        <button type="button" className="ep-btn" autoFocus onClick={onStay}>Keep working</button>
        <button type="button" className="ep-btn primary" disabled={state === 'sending' || (!ready && !whole)} onClick={go}>{state === 'sending' ? 'Sending…' : state === 'failed' ? 'Try again' : whole ? 'Submit assessment' : 'Hand in'}</button>
      </div>
    </Box>
  );
}

/** After handing in: what is in, what it scored if that may be seen, and practice. */
function End({ data, questions, kept, over, done, status, open, practise, home, children }: { data: PupilState; questions: Question[]; kept: (q: Question) => Kept | null | undefined; over: boolean; done: boolean; status: (q: Question) => PaperStatus; open: (n: number) => void; practise: (k: PracticeKind) => void; home: () => void; children: ReactNode }) {
  const marks = questions.map((q) => marksFor(q, kept(q)));
  const seen = questions.filter((_, n) => typeof marks[n] === 'number'), waiting = marks.filter((m) => m === null).length, hidden = marks.filter((m) => m === undefined).length;
  const score = marks.reduce<number>((n, m) => n + (m ?? 0), 0), of = seen.reduce((n, q) => n + q.task.marks, 0);
  const missed = missedOf(questions, kept);
  const inNow = questions.filter((q) => status(q) === 'sent').length;
  const rule = questions[0].block.answers;
  return (
    <main className="ep-results ep-end">
      <header className="ep-results-head">
        <div>
          <p className="ep-overline">{data.class}</p>
          <h1>{data.title}</h1>
          <p role="status">{over ? 'Your time is up. Everything you wrote has been handed in.' : done ? 'All handed in. Well done.' : `${inNow} of ${questions.length} handed in. ${count(questions.length - inNow, 'question')} still to finish.`}</p>
        </div>
        {seen.length > 0 && <p className="ep-end-score"><strong>{score} / {of}</strong><span>{waiting || hidden ? 'marks so far' : 'marks'}</span></p>}
      </header>
      {children}
      {waiting > 0 && <p className="ep-note">{count(waiting, 'answer')} {waiting === 1 ? 'is' : 'are'} waiting for your teacher to mark.</p>}
      {hidden > 0 && done && <p className="ep-note">{rule === 'at_end' ? `Marks and answers appear here after ${day(data.try?.closes ?? data.work_until!)}.` : rule === 'on_finish' ? 'Marks and answers will appear here in a moment.' : 'Marks and answers appear here when your teacher releases them.'}</p>}
      {(done || over) && missed.length > 0 && (
        <section className="ep-panel ep-end-practice">
          <h2>Practise what you missed</h2>
          <p>You lost marks on {count(missed.length, 'question')}. This is practice only, so your mark stays the same.</p>
          <div className="ep-row">
            <button type="button" className="ep-btn primary" onClick={() => practise('similar')}>Try similar questions</button>
            {missed.some((q) => q.task.shown) && <button type="button" className="ep-btn" onClick={() => practise('retry')}>Retry the ones I missed</button>}
          </div>
        </section>
      )}
      <section className="ep-panel">
        <h2>Your answers</h2>
        <ul className="ep-end-list">
          {questions.map((q, n) => (
            <li key={q.id}>
              <button type="button" onClick={() => open(n)}>
                <span className="ep-q-number small">{q.label}</span>
                <span className="ep-end-ask">{q.item.prompt}</span>
                <b className={marks[n] == null ? '' : marks[n]! >= q.task.marks ? 'full' : marks[n]! > 0 ? 'part' : 'none'}>{typeof marks[n] === 'number' ? `${marks[n]}/${q.task.marks}` : marks[n] === null ? 'To be marked' : { todo: 'Not answered', saving: 'Saving…', saved: 'Not handed in', sent: 'Handed in', improve: 'Improve this' }[status(q)]}</b>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="ep-row end">
        {!done && !over && <button type="button" className="ep-btn primary" onClick={() => open(Math.max(0, questions.findIndex((q) => status(q) !== 'sent')))}>Carry on</button>}
        <button type="button" className={'ep-btn' + (done || over ? ' primary' : '')} onClick={home}>Go to my dashboard</button>
      </div>
    </main>
  );
}
