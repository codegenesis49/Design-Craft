// The teacher's own games: made once, hosted as often as they like, and added
// to lessons. The questions come from the question bank.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArrowDown, ArrowLeft, ArrowUp, Copy, CopyPlus, MoreHorizontal, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, useLessons, useLoad, type Brief, type GameSettings, type SavedGame } from '../lessons/api';
import { AddTo } from '../lessons/assessments/AddTo';
import { count, placesIn } from '../lessons/assessments/QuestionBank';
import { Ask, BankBrowser } from '../lessons/BankBrowser';
import { Assemble, useMyBank } from '../lessons/QuestionPicker';
import { covers, NO_FILTERS, placeName, type Filters } from '../lessons/questions';
import { useSelection } from '../lessons/selection';
import { gameBlock } from '../lessons/studio/AddPanel';
import { Menu } from '../lessons/studio/bits';
import { useBank } from '../lessons/Tasks';
import { Note, useAction } from '../lessons/ui';
import '../homework/homework.css';
import '../lessons/lessons.css';
import '../lessons/studio/studio.css';
import '../lessons/workspace.css';

const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
/** Opens a new round of a saved game and shows its PIN. */
function useHost() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const action = useAction();
  const host = async (id: string) => {
    const r = await action.run('host', () => lessons<{ id: string }>(client, 'game_host', { id }));
    if (r) navigate('/teacher/itcraft-live/host/' + r.id);
  };
  return { ...action, host };
}

export function SavedGames() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [archived, setArchived] = useState(false);
  const { data, error, load } = useLessons<SavedGame[]>(client, 'games', { archived });
  const { busy, note, run, host } = useHost();
  const [adding, setAdding] = useState<SavedGame>();
  const copy = (g: SavedGame) => run('copy', async () => { await lessons(client, 'game_save', { title: ('Copy of ' + g.title).slice(0, 80), questions: g.questions, settings: g.settings }); await load(); }, 'A copy is in your games.');
  const keep = (g: SavedGame) => run('keep', async () => { await lessons(client, 'game_archive', { id: g.id, on: !archived }); await load(); }, archived ? 'The game is back in your games.' : 'Archived. Past results are kept.');
  return (
    <section className="panel" aria-label="My games">
      <header className="ls-row"><h2>My games</h2><button type="button" className="hw-btn" aria-pressed={archived} onClick={() => setArchived(!archived)}>{archived ? 'Back to my games' : 'Archived'}</button></header>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      {!data ? !error && <p role="status">Loading…</p> : !data.length ? <p>{archived ? 'Nothing is archived.' : <>A game you make here can be hosted again and again, and added to a lesson. <Link to="/teacher/games/new">Create your first game</Link></>}</p> : (
        <div className="hw-scroll"><table className="as-table"><thead><tr><th scope="col">Game</th><th scope="col">Questions</th><th scope="col">Last hosted</th><th scope="col">Actions</th></tr></thead>
          <tbody>{data.map((g) => <tr key={g.id}><th scope="row"><Link to={'/teacher/games/' + g.id}>{g.title}</Link></th><td>{g.questions.length}</td><td>{g.hosted_at ? day(g.hosted_at) : 'Not yet'}</td>
            <td><span className="as-acts">{!archived && <button type="button" className="hw-btn primary" disabled={!!busy} onClick={() => void host(g.id)}><Play size={15} /> Host</button>}
              <Menu name={`More for ${g.title}`} side="right" className="icon-btn" float label={<MoreHorizontal size={17} />}>{(close) => <>
                <button type="button" className="st-item" onClick={() => navigate('/teacher/games/' + g.id)}><Pencil size={16} /> Edit</button>
                {!archived && <button type="button" className="st-item" onClick={() => { close(); setAdding(g); }}><CopyPlus size={16} /> Add to a lesson</button>}
                <button type="button" className="st-item" onClick={() => { close(); void copy(g); }}><Copy size={16} /> Duplicate</button>
                <button type="button" className="st-item" onClick={() => { close(); void keep(g); }}>{archived ? <RotateCcw size={16} /> : <Archive size={16} />} {archived ? 'Restore' : 'Archive'}</button></>}</Menu></span></td></tr>)}</tbody></table></div>
      )}
      {adding && <AddTo kind="lesson" what={{ blocks: [gameBlock(adding)] }} name={`“${adding.title}”`} onClose={() => setAdding(undefined)} />}
    </section>
  );
}

const TIMES = [15, 20, 30, 45, 60];
const USUAL: GameSettings = { time_limit: 20, randomise_questions: true, randomise_answers: true, show_explanations: true, leaderboard: true, scoring: 'speed' };
export function GameEditor() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const page = useLocation().pathname.split('/')[3];
  const id = page === 'new' ? undefined : page;
  const { bank, error } = useBank();
  const mine = useMyBank();
  const chosen = useSelection();
  const { busy, note, setNote, run, host } = useHost();
  const start = useRef(params.get('from') === 'selection' ? chosen.list.filter((q) => q.kind === 'choice') : []);
  const [title, setTitle] = useState('');
  const [list, setList] = useState<Brief[]>(start.current);
  const [settings, setSettings] = useState<GameSettings>(USUAL);
  const [f, setF] = useState<Filters>({ ...NO_FILTERS, places: placesIn(params) });
  const [way, setWay] = useState<'pick' | 'auto'>('pick');
  const [game, setGame] = useState<SavedGame>();
  const [adding, setAdding] = useState(false);
  const { data: saved, error: failed } = useLoad<SavedGame[]>(() => (id ? lessons(client, 'games') : Promise.resolve([])), 'game' + id);
  const pool = useMemo(() => [...(mine.list ?? []), ...(bank?.questions ?? [])].filter((q) => q.kind === 'choice'), [mine.list, bank]);
  const opened = useRef('');
  useEffect(() => {
    if (!id || !saved || !bank || !mine.list || opened.current === id) return;
    opened.current = id;
    const g = saved.find((x) => x.id === id);
    if (!g) return setNote({ text: 'This game was not found. It may be archived.', bad: true });
    const found = g.questions.flatMap((q) => pool.find((p) => p.id === q.question) ?? []);
    setGame(g); setTitle(g.title); setSettings(g.settings); setList(found);
    if (found.length < g.questions.length) setNote({ text: `${count(g.questions.length - found.length, 'question')} in this game ${g.questions.length - found.length === 1 ? 'is' : 'are'} no longer in the bank.` });
    void lessons(client, 'seen', { kind: 'game', path: '/teacher/games/' + g.id, title: g.title }).catch(() => undefined);
  }, [id, saved, bank, mine.list, pool, client, setNote]);
  useEffect(() => { document.title = `${id ? 'Edit game' : 'New game'} · ITCraft Lab`; }, [id]);

  const flip = (q: Brief) => setList((l) => (l.some((x) => x.id === q.id) ? l.filter((x) => x.id !== q.id) : [...l, q].slice(0, 60)));
  const move = (i: number, by: number) => setList((l) => { const n = [...l]; [n[i], n[i + by]] = [n[i + by], n[i]]; return n; });
  const about = covers(list);
  const auto = bank ? (f.places.length === 1 ? placeName(f.places[0], bank) : bank.topics.find((t) => about.topics.length === 1 && t.id === about.topics[0])?.title ?? '') : '';
  const name = title.trim() || (auto ? `${auto} game` : 'My game').slice(0, 80);
  const save = () => run('save', async () => {
    const g = await lessons<SavedGame>(client, 'game_save', { id: game?.id, title: name, settings, questions: list.map((q) => (q.mine ? { kind: 'mine', question: q.id, v: q.version ?? 1 } : { kind: 'bank', question: q.id })) });
    setGame(g); setTitle(g.title);
    if (start.current.length) { chosen.clear(); start.current = []; }
    if (!id) { opened.current = g.id; navigate('/teacher/games/' + g.id, { replace: true }); }
    return g;
  }, 'Saved in your games.');
  const set = (s: Partial<GameSettings>) => setSettings({ ...settings, ...s });
  const tick = (key: keyof GameSettings, words: string) => <label className="ls-tick"><input type="checkbox" checked={!!settings[key]} onChange={(e) => set({ [key]: e.target.checked })} /> {words}</label>;
  const problem = note ?? (error || failed ? { text: error || failed || '', bad: true } : undefined);
  return (
    <div className="hw tw as-build">
      <header className="hw-head"><div><Link className="hw-quiet" to="/teacher/games"><ArrowLeft size={15} /> Games</Link><h1>{id ? 'Edit game' : 'New game'}</h1><p>A live quiz. Pupils join with a PIN and need no account.</p></div></header>
      <Note note={problem} />
      <section className="panel" aria-label="Game">
        <label>Name<input value={title} maxLength={80} placeholder={name} onChange={(e) => setTitle(e.target.value)} /></label>
        <div className="hw-row"><label>Time for each question<select value={settings.time_limit ?? ''} onChange={(e) => set({ time_limit: e.target.value ? Number(e.target.value) : null, ...(e.target.value ? {} : { scoring: 'accuracy' }) })}><option value="">No limit</option>{TIMES.map((t) => <option key={t} value={t}>{t} seconds</option>)}</select></label>
          <label>Points<select value={settings.scoring ?? 'accuracy'} disabled={!settings.time_limit} onChange={(e) => set({ scoring: e.target.value as 'speed' })}><option value="speed">Faster answers score more</option><option value="accuracy">The same for every right answer</option></select></label></div>
        <p className="hw-chips">{tick('randomise_questions', 'Mix the questions')}{tick('randomise_answers', 'Mix the choices')}{tick('show_explanations', 'Show explanations')}{tick('leaderboard', 'Show the leaderboard')}</p>
      </section>
      {list.length > 0 && <section className="panel" aria-label="Questions in the game"><h2>{count(list.length, 'question')}</h2>
        <ol className="gm-list">{list.map((q, i) => <li key={q.id}><span><Ask text={q.prompt} /><small>{[q.label, q.mine && 'My Question Bank'].filter(Boolean).join(' · ')}</small></span>
          <span className="as-acts"><button type="button" className="icon-btn" aria-label={`Move question ${i + 1} up`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={16} /></button><button type="button" className="icon-btn" aria-label={`Move question ${i + 1} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button><button type="button" className="icon-btn" aria-label={`Remove question ${i + 1}`} onClick={() => flip(q)}><Trash2 size={16} /></button></span></li>)}</ol></section>}
      <section className="panel" aria-label="Choose questions"><header className="ls-row"><h2>Choose questions</h2><div className="ml-seg" role="group" aria-label="How to choose">{([['pick', 'Pick them'], ['auto', 'Choose for me']] as const).map(([k, w]) => <button key={k} type="button" aria-pressed={way === k} onClick={() => setWay(k)}>{w}</button>)}</div></header>
        <p className="ls-soft">Games use multiple choice questions with up to four choices.</p>
        {!bank ? !error && <p role="status">Loading the question bank…</p>
          : way === 'pick' ? <BankBrowser bank={bank} pool={pool} f={f} set={setF} picked={list} flip={flip} />
          : <BankBrowser bank={bank} pool={pool.filter((q) => !list.some((x) => x.id === q.id))} f={f} set={setF} picked={[]} flip={() => undefined}>{(found) => <Assemble pool={found} amount={10} onAdd={(l) => { setList((x) => [...x, ...l].slice(0, 60)); setWay('pick'); window.scrollTo(0, 0); }} />}</BankBrowser>}
      </section>
      <div className="hw-bar"><span>{list.length ? <><b>{count(list.length, 'question')}</b>{!!settings.time_limit && ` · up to ${Math.max(1, Math.round((list.length * (settings.time_limit + 15)) / 60))} min`}</> : 'No questions yet'}</span>
        <span className="hw-chips"><button type="button" className="hw-btn" disabled={!!busy || !list.length} onClick={() => void save()}>Save</button>
          <button type="button" className="hw-btn" disabled={!!busy || !list.length} onClick={() => void save().then((g) => g && setAdding(true))}><Plus size={16} /> Add to a lesson</button>
          <button type="button" className="action primary" disabled={!!busy || !list.length} onClick={() => void save().then((g) => g && host(g.id))}><Play size={16} /> Save and host</button></span></div>
      {adding && game && <AddTo kind="lesson" what={{ blocks: [gameBlock(game)] }} about={{ unit: about.unit, specs: about.specs, details: { topics: about.topics, subtopics: about.subtopics } }} name={`“${game.title}”`} onClose={() => setAdding(false)} />}
    </div>
  );
}
