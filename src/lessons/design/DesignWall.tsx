// Every pupil's work on one activity, as it is saved: small pictures that
// open to a large one with marks and feedback. The pictures are drawn from
// the work itself, so the rest of a pupil's device is never seen.
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, MonitorUp, Pause, Play, Plus } from 'lucide-react';
import type { Answer, LiveBlock, LiveItem, LiveState, View } from '../api';
import type { Act } from '../LiveParts';
import { answerText, keyOf, type Index, type Support } from '../marking';
import { MarkForm, nameOf, type SaveMark } from '../Results';
import { Dialog } from '../ui';
import { checkDesign } from '../../data/designActivities';
import { DesignPicture, ModelAnswer } from './DesignPicture';
import { countArt, hasArt, type DesignKey } from './doc';

/** One pupil's work as a picture. A new kind of practical work needs only a
 *  drawing here to have live thumbnails, feedback and projection. */
export function WorkPicture({ item, response, support = 'none', title }: { item: Pick<LiveItem, 'kind' | 'body' | 'marks' | 'id'>; response?: any; support?: Support; title?: string }) {
  if (item.kind === 'design') return <DesignPicture art={response?.artefact} type={item.body.map_type} title={title} />;
  const text = answerText(item as LiveItem, response, support);
  return <span className={'ls-preview' + (item.kind === 'sql' ? ' code' : '')}>{text.slice(0, 400) || <em>Nothing written yet</em>}</span>;
}
export const isDesign = (i: Pick<LiveItem, 'kind'>) => i.kind === 'design';

const STATE = { waiting: 'Not started', working: 'Working', returned: 'Improving', in: 'Handed in', marked: 'Marked' } as const;
const stateOf = (a?: Answer): keyof typeof STATE => (!a ? 'waiting' : a.status === 'submitted' ? (a.teacher !== null ? 'marked' : 'in') : a.returned ? 'returned' : hasArt(a.response?.artefact) ? 'working' : 'waiting');

export function DesignWall({ data, block, items, answers, support, act, project, save, busy, ended }: {
  data: LiveState; block: LiveBlock; items: LiveItem[]; answers: Index; support: Support; act: Act; project: (v: View) => Promise<unknown>; save: SaveMark; busy: string; ended: boolean;
}) {
  const [id, setId] = useState(items[0]?.id);
  const [open, setOpen] = useState<string>();
  const [names, setNames] = useState(true);
  const [mine, setMine] = useState(false);
  const item = items.find((i) => i.id === id) ?? items[0];
  const { people, session } = data;
  const rows = useMemo(() => people.map((p) => { const a = item && answers.get(keyOf(item.id, p.id, item.round)); return { p, a, state: stateOf(a) }; }), [people, answers, item]);
  if (!item) return null;
  const count = (s: (keyof typeof STATE)[]) => rows.filter((r) => s.includes(r.state)).length;
  const key = item.body.key as DesignKey | undefined;
  const out = item.revealed || block.answers_out;
  const view = session.view;
  const set = session.mode === 'set';
  const running = block.timer.state !== 'idle';
  const onBoard = view.item === item.id && !!view.responses?.length;
  const showing = (user: string) => onBoard && view.responses!.some((r) => r.user === user);
  // Pupils get the model answer beside their own work, and the board shows it too.
  const release = async () => {
    const on = !item.revealed;
    await act('reveal', 'item', { item: item.id, op: 'reveal', on }, on ? 'Pupils can see the model answer beside their own work. It is on the board too.' : 'The model answer is hidden again.');
    if (!ended && !set) await project(on ? { terms: view.terms, item: item.id } : { terms: view.terms });
  };
  const n = rows.findIndex((r) => r.p.id === open);
  return (
    <section className="ds-wall" aria-label="Class designs">
      <header className="ds-bar">
        {items.length > 1 ? <label className="ls-inline">Task <select value={item.id} onChange={(e) => setId(e.target.value)}>{items.map((i, k) => <option key={i.id} value={i.id}>{k + 1}. {i.body.title || nameOf(i).slice(0, 50)}</option>)}</select></label> : <h3>{item.body.title || 'Class designs'}</h3>}
        <p className="ds-counts"><span><b>{count(['working', 'returned'])}</b> working</span><span><b>{count(['in', 'marked'])}</b> handed in</span><span><b>{count(['waiting'])}</b> not started</span></p>
        <span className="ls-space" />
        <label className="ls-tick"><input type="checkbox" checked={names} onChange={(e) => setNames(e.target.checked)} /> Names</label>
      </header>
      <div className="hw-chips" role="group" aria-label="Activity controls">
        {!ended && !set && <button type="button" className={'hw-btn' + (block.paused ? ' primary' : '')} aria-pressed={!!block.paused} disabled={!!busy} onClick={() => void act('pause', 'block', { op: block.paused ? 'unpause' : 'pause', block: block.id }, block.paused ? 'Pupils can carry on.' : 'Paused. Pupils can see their work but not change it.')}>{block.paused ? <Play size={16} /> : <Pause size={16} />} {block.paused ? 'Resume activity' : 'Pause activity'}</button>}
        {!ended && running && [1, 5].map((m) => <button key={m} type="button" className="hw-btn" disabled={!!busy} onClick={() => void act('timer', 'timer', { op: 'add', block: block.id, seconds: m * 60 }, `${m} more ${m === 1 ? 'minute' : 'minutes'} added.`)}><Plus size={16} /> {m} min</button>)}
        {set && session.work_until && <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void act('settings', 'settings', { work_until: new Date(Math.max(Date.parse(session.work_until!), Date.now()) + 86_400_000).toISOString() }, 'One more day added.')}><Plus size={16} /> 1 day</button>}
        {key && <button type="button" className="hw-btn" aria-pressed={mine} onClick={() => setMine(!mine)}><Eye size={16} /> {mine ? 'Hide model answer' : 'View model answer'}</button>}
        {key && <button type="button" className={'hw-btn' + (out ? '' : ' primary')} aria-pressed={out} disabled={!!busy || block.answers_out} onClick={() => { if (out || count(['working', 'returned']) === 0 || confirm('Pupils cannot change their work after they see the model answer. Release it now?')) void release(); }}>{out ? <EyeOff size={16} /> : <Eye size={16} />} {out ? (block.answers_out ? 'Model answer released' : 'Hide from pupils') : 'Release model answer'}</button>}
        {onBoard && <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void project({ terms: view.terms })}><MonitorUp size={16} /> Take work off the board</button>}
      </div>
      {mine && key && <section className="panel ds-key"><ModelAnswer answer={key} type={item.body.map_type} /><p className="ls-soft">{out ? 'Pupils can see this.' : 'Only you can see this until you release it.'}</p></section>}
      <ul className="ds-thumbs">
        {rows.map(({ p, a, state }, k) => (
          <li key={p.id}><button type="button" className="panel" onClick={() => setOpen(p.id)} aria-label={`Open the work of ${names ? p.name : `pupil ${k + 1}`}. ${STATE[state]}`}>
            <WorkPicture item={item} response={a?.response} support={support} />
            <span className="ds-who"><b>{names ? p.name : `Pupil ${k + 1}`}</b><i className={'ls-online ' + (p.online ? 'on' : '')} title={p.online ? 'Online' : 'Not connected'} /><small className={'ds-state ' + state}>{STATE[state]}</small></span>
            <small>{item.kind === 'design' ? countArt(a?.response?.artefact) : ''}{showing(p.id) ? ' · On the board' : ''}</small>
          </button></li>
        ))}
        {!people.length && <li className="ls-soft">Nobody has joined yet. Work appears here as pupils draw.</li>}
      </ul>
      {open && rows[n] && <Enlarged item={item} row={rows[n]} name={names ? rows[n].p.name : `Pupil ${n + 1}`} ended={ended || set} showing={showing(open)} save={save} support={support}
        onMove={(d) => setOpen(rows[(n + d + rows.length) % rows.length].p.id)} onClose={() => setOpen(undefined)}
        onShow={() => void project(showing(open) ? { terms: view.terms } : { terms: view.terms, item: item.id, responses: [...(onBoard ? view.responses! : []), { item: item.id, user: open, attempt: item.round }].slice(-4) })} />}
    </section>
  );
}
function Enlarged({ item, row, name, ended, showing, save, support, onMove, onClose, onShow }: {
  item: LiveItem; row: { p: { id: string }; a?: Answer; state: keyof typeof STATE }; name: string; ended: boolean; showing: boolean; save: SaveMark; support: Support; onMove: (d: number) => void; onClose: () => void; onShow: () => void;
}) {
  const art = row.a?.response?.artefact;
  const checks = item.kind === 'design' && item.body.tool === 'mindmap' && hasArt(art) ? checkDesign({ tool: 'mindmap', needs: [], map_type: item.body.map_type ?? 'library' }, art) : [];
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('input, textarea, select')) return; if (e.key === 'ArrowRight') onMove(1); if (e.key === 'ArrowLeft') onMove(-1); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onMove]);
  return (
    <Dialog title={`${name}: ${STATE[row.state].toLowerCase()}`} onClose={onClose} wide>
      <div className="ds-large"><WorkPicture item={item} response={row.a?.response} support={support} /></div>
      {checks.length > 0 && <ul className="ds-checks">{checks.map((c) => <li key={c.id} className={c.status}>{c.status === 'pass' ? '✓' : '•'} {c.label}{c.status !== 'pass' && <small> {c.message}</small>}</li>)}</ul>}
      <MarkForm key={row.p.id} item={item} user={row.p.id} answer={row.a} save={save} corrections />
      <p className="ls-row"><span className="hw-chips"><button type="button" className="hw-btn" onClick={() => onMove(-1)}><ArrowLeft size={16} /> Previous pupil</button><button type="button" className="hw-btn" onClick={() => onMove(1)}>Next pupil <ArrowRight size={16} /></button></span>
        {!ended && <button type="button" className="hw-btn" aria-pressed={showing} disabled={!row.a} onClick={onShow}><MonitorUp size={16} /> {showing ? 'Take off the board' : 'Show to the class without a name'}</button>}</p>
    </Dialog>
  );
}
