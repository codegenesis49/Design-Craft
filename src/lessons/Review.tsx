// One question under discussion: what the class wrote, what the board shows,
// and what to do next. Nothing reaches pupils until a button here sends it.
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookmarkPlus, Eye, EyeOff, Flag, Lightbulb, MessageCircleQuestion, MonitorUp, PenLine, RotateCcw, Shuffle, Users } from 'lucide-react';
import { VARIANTS, type LiveItem, type LiveState, type Variant, type View } from './api';
import { answerText, given, growth, isAnswered, itemStats, keyOf, keyText, markOf, percent } from './marking';
import { Bar, MarkDot, MarkForm, nameOf, type SaveMark } from './Results';
import { TaskView } from './TaskView';
import { Dialog } from './ui';
import type { Lesson } from './useLesson';

type Do = (name: string, action: string, payload?: object, done?: string) => Promise<any>;
export function Review({ lesson, data, item, onBack, act, project, onItem, save, ended, busy, onReturn }: {
  lesson: Lesson;
  data: LiveState;
  item: LiveItem;
  onBack: () => void;
  act: Do;
  project: (patch: View) => Promise<unknown>;
  onItem: (id: string) => void;
  save: SaveMark;
  ended: boolean;
  busy: string;
  /** Goes back to the activity this question belongs to. */
  onReturn?: () => void;
}) {
  const { answers } = lesson;
  const support = lesson.support(item.block);
  const { people } = data;
  const view = data.session.view;
  const block = data.blocks.find((b) => b.id === item.block)!;
  const [round, setRound] = useState(item.round);
  const [names, setNames] = useState(false);
  const [mine, setMine] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [dialog, setDialog] = useState<'' | 'explain' | 'variant'>('');
  useEffect(() => { setRound(item.round); setPicked([]); }, [item.id, item.round]);
  const parent = item.parent ? data.items.find((i) => i.id === item.parent) : undefined;
  const root = parent ?? item;
  const variants = useMemo(() => data.items.filter((i) => i.parent === root.id), [data.items, root.id]);
  const stats = itemStats(item, people, answers, round, support);
  const grown = growth(root, variants, people, answers);
  const shown = item.revealed || block.answers_out;
  const onBoard = view.item === item.id;
  const rows = people.map((p) => ({ p, a: answers.get(keyOf(item.id, p.id, round)) })).filter((r) => r.a && isAnswered(item, r.a.response, support));
  const live = !ended && data.session.current === item.block;
  const written = item.kind !== 'question' || item.body.kind === 'written' || stats.waiting > 0;
  const showSome = async () => {
    const chosen = picked.length ? rows.filter((r) => picked.includes(r.p.id)) : rows.filter((r) => r.a!.status === 'submitted').slice(0, 6);
    await project({ ...view, item: item.id, responses: chosen.slice(0, 12).map((r) => ({ item: item.id, user: r.p.id, attempt: round })) });
  };
  const showing = onBoard && (view.responses?.length ?? 0) > 0;
  const evidence = grown.second !== null || grown.variant !== null || grown.retaught !== null;

  return (
    <section className="ls-review hw">
      <header className="ls-review-head">
        <button type="button" className="hw-btn" onClick={onBack}><ArrowLeft size={16} /> All questions</button>
        <h2>{parent ? `${VARIANTS[item.variant ?? ''] ?? 'New question on the same idea'}` : block.title}</h2>
      </header>
      {!ended && (
        <div className="ls-tools" role="group" aria-label="Question controls">
          <button type="button" aria-pressed={onBoard} disabled={!!busy} onClick={() => void project(onBoard ? { terms: view.terms } : { terms: view.terms, item: item.id })}><MonitorUp size={17} /> {onBoard ? 'On the board' : 'Project question'}</button>
          <button type="button" aria-pressed={shown} disabled={!!busy || block.answers_out} onClick={() => void act('reveal', 'item', { item: item.id, op: 'reveal', on: !item.revealed }, item.revealed ? 'Answer hidden again.' : 'Correct answer shown to pupils.')}>{shown ? <Eye size={17} /> : <EyeOff size={17} />} {shown ? 'Answer revealed' : 'Reveal correct answer'}</button>
          <button type="button" aria-pressed={item.explained} disabled={!!busy} onClick={() => void act('explain', 'item', { item: item.id, op: 'explain', on: !item.explained }, item.explained ? 'Explanation hidden.' : 'Answer and explanation shown to pupils.')}><Lightbulb size={17} /> {item.explained ? 'Explanation shown' : 'Reveal explanation'}</button>
          <button type="button" aria-pressed={showing} disabled={!!busy || (!rows.length && !showing)} onClick={() => void (showing ? project({ ...view, responses: [] }) : showSome())}><Users size={17} /> {showing ? 'Hide responses' : picked.length ? `Show ${picked.length} anonymously` : 'Show anonymous responses'}</button>
          <button type="button" disabled={!!busy || !live} onClick={() => setDialog('explain')}><MessageCircleQuestion size={17} /> Explain further</button>
          <button type="button" disabled={!!busy || !live} onClick={() => void act('reattempt', 'item', { item: item.id, op: 'reattempt' }, 'Pupils can try the same question again. Their first answers are kept.')}><RotateCcw size={17} /> Reattempt question</button>
          <button type="button" disabled={!!busy || !live} onClick={() => setDialog('variant')}><Shuffle size={17} /> Try another variant</button>
          <button type="button" disabled={!!busy || !live} onClick={() => void act('board', 'board', { op: 'blank' })}><PenLine size={17} /> Launch whiteboard</button>
          <button type="button" aria-pressed={item.reteach} disabled={!!busy} onClick={() => void act('reteach', 'item', { item: item.id, op: 'reteach', on: !item.reteach }, item.reteach ? '' : 'Flagged. It is on your reteaching list.')}><Flag size={17} /> {item.reteach ? 'Flagged for reteaching' : 'Flag for reteaching'}</button>
          <button type="button" aria-pressed={item.retrieval} disabled={!!busy} onClick={() => void act('retrieval', 'item', { item: item.id, op: 'retrieval', on: !item.retrieval }, item.retrieval ? '' : 'Added. Use it in a future Do Now.')}><BookmarkPlus size={17} /> {item.retrieval ? 'In future retrieval' : 'Add to future retrieval'}</button>
        </div>
      )}
      {!live && !ended && <p className="hw-notice">To ask a follow-up, a similar question or this one again, go back to “{block.title}”. {onReturn && <button type="button" className="hw-btn" disabled={!!busy} onClick={onReturn}>Go back to it</button>}</p>}
      <div className="ls-two">
        <div className="panel">
          <p className="ls-row"><span className="ls-soft">{mine ? 'Only you can see the answer here.' : 'This is what pupils see.'}</span><button type="button" className="hw-quiet" onClick={() => setMine(!mine)}>{mine ? 'Hide answer' : 'Show answer to me'}</button></p>
          <TaskView task={item} response={undefined} locked shown={mine} explained={false} support={support} />
          {mine && keyText(item) && <p className="ls-key"><b>Answer:</b> {keyText(item)}</p>}
          {mine && item.body.model && <p className="ls-key"><b>Model answer:</b> {String(item.body.model).replace(/\[\[([^|\]]*)\|[^\]]*\]\]/g, '$1')}</p>}
          {mine && (item.body.answer?.why || item.body.misconceptions?.[0]) && <p className="ls-key"><b>Why:</b> {item.body.answer?.why ?? item.body.misconceptions[0]}</p>}
        </div>
        <div className="panel">
          <p className="ls-row"><b>{round === 1 ? 'First answers' : `Try ${round}`}</b>
            {item.round > 1 && <select aria-label="Which try" value={round} onChange={(e) => setRound(Number(e.target.value))}>{Array.from({ length: item.round }, (_, n) => <option key={n} value={n + 1}>{n === 0 ? 'First answers' : `Try ${n + 1}`}</option>)}</select>}
            {stats.accuracy !== null && <strong className="ls-big">{percent(stats.accuracy)} accuracy</strong>}</p>
          <Bar stats={stats} total={people.length} />
          {stats.common.length > 0 && (
            <section className="ls-wrong"><h3>Most frequent wrong answers</h3>
              <ol>{stats.common.map((c) => <li key={c.text}><span>{c.text}</span><b>{c.count} {c.count === 1 ? 'pupil' : 'pupils'}</b></li>)}</ol></section>
          )}
          {evidence && (
            <section className="ls-growth"><h3>Has it improved?</h3>
              <dl>
                <div><dt>First attempt</dt><dd>{percent(grown.first)}</dd></div>
                {grown.second !== null && <div><dt>Second attempt</dt><dd>{percent(grown.second)}</dd></div>}
                {grown.retaught !== null && <div><dt>After reteaching</dt><dd>{percent(grown.retaught)}</dd></div>}
                {grown.variant !== null && <div><dt>On a new question</dt><dd>{percent(grown.variant)}</dd></div>}
              </dl>
              {grown.understood.length > 0 && <p><b>Shown understanding on a different question:</b> {grown.understood.map((p) => p.name).join(', ')}</p>}
              {grown.repeatOnly.length > 0 && <p><b>Right on the repeat only, may be remembering:</b> {grown.repeatOnly.map((p) => p.name).join(', ')}</p>}
              {grown.support.length > 0 && <p><b>Still need support:</b> {grown.support.map((p) => p.name).join(', ')}</p>}
            </section>
          )}
          {(parent || variants.length > 0) && <p className="hw-chips">{[root, ...variants].map((i) => <button key={i.id} type="button" className="hw-btn" aria-pressed={i.id === item.id} onClick={() => onItem(i.id)}>{i.id === root.id ? 'Original question' : VARIANTS[i.variant ?? ''] ?? 'New question'}</button>)}</p>}
        </div>
      </div>
      <section className="ls-responses">
        <header className="ls-row"><h3>Responses ({rows.length})</h3>
          <label className="ls-tick"><input type="checkbox" checked={names} onChange={(e) => setNames(e.target.checked)} /> Show names on my screen</label>
          {!ended && rows.length > 0 && <span className="ls-soft">Tick answers to put them on the board without names.</span>}</header>
        <ul>
          {rows.map(({ p, a }, n) => (
            <li key={p.id} className={'panel' + (picked.includes(p.id) ? ' picked' : '')}>
              <label className="ls-tick">
                {!ended && <input type="checkbox" checked={picked.includes(p.id)} disabled={!picked.includes(p.id) && picked.length >= 12} onChange={() => setPicked(picked.includes(p.id) ? picked.filter((x) => x !== p.id) : [...picked, p.id])} />}
                <b>{names ? p.name : `Pupil ${n + 1}`}</b> <MarkDot mark={markOf(item, a)} />
              </label>
              <p className={item.kind === 'sql' ? 'ls-code' : 'ls-answer'}>{answerText(item, a!.response, support)}</p>
              {written && <MarkForm item={item} user={p.id} answer={a} save={save} />}
              {!written && given(a) !== null && <span className="ls-soft">{given(a)} out of {item.marks}</span>}
            </li>
          ))}
          {!rows.length && <li className="ls-soft">No answers yet.</li>}
        </ul>
      </section>
      {dialog === 'explain' && <Explain item={item} act={act} onClose={() => setDialog('')} />}
      {dialog === 'variant' && <Variants item={item} act={act} onClose={() => setDialog('')} onAsked={onItem} />}
    </section>
  );
}

function Explain({ item, act, onClose }: { item: LiveItem; act: Do; onClose: () => void }) {
  const [list, setList] = useState<{ text: string; model: string }[]>();
  const [text, setText] = useState('');
  const [model, setModel] = useState('');
  useEffect(() => { void act('followups', 'followups', { item: item.id }).then((r) => setList(r ?? [])); }, [act, item.id]);
  const send = async () => {
    if (await act('board', 'board', { text: text.trim(), model: model.trim() })) {
      await act('taught', 'item', { item: item.id, op: 'taught', on: true }, 'Sent to the class whiteboard.');
      onClose();
    }
  };
  return (
    <Dialog title="Explain further" onClose={onClose}>
      <p>Pupils answer on the Digital Whiteboard inside this lesson. They do not need another code.</p>
      <p className="ls-soft">About: {nameOf(item)}</p>
      {list && list.length > 0 && (
        <fieldset className="hw-pick tall"><legend>Choose a follow-up question</legend>
          {list.map((f) => <label key={f.text}><input type="radio" name="follow" checked={text === f.text} onChange={() => { setText(f.text); setModel(f.model ?? ''); }} /> <span>{f.text}</span></label>)}</fieldset>
      )}
      <label>{list?.length ? 'Or write your own' : 'Your follow-up question'}<textarea autoFocus value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Why does more RAM stop the computer slowing down?" /></label>
      <label>Model answer (private until you reveal it)<textarea value={model} maxLength={2000} onChange={(e) => setModel(e.target.value)} /></label>
      <p className="hw-chips"><button type="button" className="action primary" disabled={text.trim().length < 3} onClick={() => void send()}>Ask the class</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}

function Variants({ item, act, onClose, onAsked }: { item: LiveItem; act: Do; onClose: () => void; onAsked: (id: string) => void }) {
  const [list, setList] = useState<Variant[]>();
  useEffect(() => { void act('variants', 'variants', { item: item.id }).then((r) => setList(r ?? [])); }, [act, item.id]);
  const fresh = list?.filter((v) => !v.used) ?? [];
  const ask = async (question?: string) => {
    const r = await act('variant', 'variant', { item: item.id, ...(question ? { question } : {}) }, 'New question sent. First answers to the original are kept.');
    if (r?.item) { onAsked(r.item); onClose(); }
  };
  return (
    <Dialog title="Try another variant" onClose={onClose}>
      {!list ? <p role="status">Looking in the question bank…</p> : !fresh.length ? <p>There is no other question on this in the bank yet. Use Explain further or Reattempt question.</p> : (
        <>
          <p>A different question on the same idea shows whether pupils understand it, not just remember the answer.</p>
          <button type="button" className="action primary" onClick={() => void ask()}><Shuffle size={16} /> Ask the best unseen match</button>
          <h3>Or choose one</h3>
          <ul className="ls-pick">
            {fresh.slice(0, 20).map((v) => (
              <li key={v.id}><button type="button" onClick={() => void ask(v.id)}>
                <span>{v.prompt}</span>
                <small>{[v.family ? VARIANTS[v.variant ?? ''] ?? 'Same question family' : 'Same specification point', v.kind, v.seen ? 'Class has seen this' : 'Not seen by this class'].filter(Boolean).join(' · ')}</small>
              </button></li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
