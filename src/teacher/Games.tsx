// Games: something to host with a class, and something pupils play alone.
// ITCraft Live keeps its own pages, question sets and results.
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Gamepad2, Library, ListChecks, Trophy, Zap } from 'lucide-react';
import { useSessions } from './SessionActivity';
import '../homework/homework.css';
import '../lessons/workspace.css';

export default function TeacherGames() {
  const feed = useSessions();
  const now = feed?.rows.filter((r) => r.type !== 'Whiteboard' && r.active) ?? [];
  useEffect(() => { document.title = 'Games · ITCraft Lab'; }, []);
  return (
    <div className="hw tw">
      <header className="hw-head"><div><h1>Games</h1><p>Play a quiz with the whole class, or send pupils to a game of their own.</p></div></header>
      {now.length > 0 && <section className="panel"><h2>Running now</h2><ul className="tw-rows">{now.map((g) => <li key={g.id}><Link to={g.to}><span><b>{g.title}</b><small>{g.participants} joined</small></span><span className="hub-live">Resume</span></Link></li>)}</ul></section>}
      <ul className="tw-games">
        <li className="panel"><Zap size={34} aria-hidden="true" /><h2>ITCraft Live</h2><p>A live quiz on the board. Pupils join with a PIN and a nickname, with no account needed.</p>
          <p className="hw-chips"><Link className="action primary" to="/teacher/itcraft-live">Host a game</Link></p>
          <p className="hw-chips"><Link to="/teacher/itcraft-live/questions"><Library size={15} /> Questions</Link><Link to="/teacher/itcraft-live/sets"><ListChecks size={15} /> My quiz sets</Link><Link to="/teacher/itcraft-live/results"><Trophy size={15} /> Results</Link></p></li>
        <li className="panel"><Gamepad2 size={34} aria-hidden="true" /><h2>Cache Dash</h2><p>A 3D running game. Pupils race through computing questions at their own pace.</p>
          <p className="hw-chips"><Link className="hw-btn primary" to="/cache-dash">Play</Link></p></li>
      </ul>
    </div>
  );
}
