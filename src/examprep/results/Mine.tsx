// The pupil's own ExamPrep results and their class leaderboard.
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, GraduationCap, Trophy } from 'lucide-react';
import { useWorkspace } from '../../data/workspace';
import { useLearning } from '../../learning/session';
import { useExamState } from '../store';
import { COURSES, results, type Board, type Course, type Learner, type Period } from './api';
import { BoardList, LearnerDetail, LearnerStats, ordinal, Periods, Problem, RULES, SavedTick, TopicBars, useResults } from './parts';
import { send } from './sync';

function useMine(course: Course) {
  const { client } = useLearning();
  const { storage } = useWorkspace();
  // Marks still in this browser go first, so the page is up to date.
  const before = useCallback(async () => { if (client) await send(client, storage); }, [client, storage]);
  return useResults<Learner>(client, 'mine', { course }, before);
}

/** Two cards on the student dashboard. */
export function MyExamPrep({ course }: { course: Course }) {
  const mine = useMine(course);
  const { data } = mine;
  const about = data?.course === course ? data : undefined;
  return (
    <div className="er er-two er-home">
      <section className="panel" aria-labelledby="er-mine">
        <div className="er-head"><h2 id="er-mine"><GraduationCap size={20} aria-hidden="true" /> My ExamPrep results</h2><small>{COURSES[course]}</small></div>
        <Problem error={mine.error} retry={mine.load} />
        {!about && !mine.error && <p role="status">Loading your results…</p>}
        {about && (about.questions ? (
          <>
            <LearnerStats data={about} />
            <TopicBars topics={about.all_topics} tally={about.topics} />
            <Link to="/dashboard/progress">See all my results <ArrowRight size={16} aria-hidden="true" /></Link>
          </>
        ) : (
          <>
            <p>Answer some ExamPrep questions and your marks for each topic appear here.</p>
            <Link className="action primary" to={'/examprep/spec/' + course}>Start practising <ArrowRight size={16} aria-hidden="true" /></Link>
          </>
        ))}
      </section>
      {data && <Leaderboards />}
    </div>
  );
}

function Leaderboards() {
  const { client } = useLearning();
  const [period, setPeriod] = useState<Period>('week');
  const { data, error, load } = useResults<Board[]>(client, 'boards', { period });
  const [at, setAt] = useState(0);
  if (!data && !error) return null;
  const board = data?.[at] ?? data?.[0];
  const listed = board?.rows.some((r) => r.me);
  return (
    <section className="panel" aria-labelledby="er-board">
      <div className="er-head"><h2 id="er-board"><Trophy size={20} aria-hidden="true" /> Class leaderboard</h2>
        {data && data.length > 1
          ? <select aria-label="Class" value={at} onChange={(e) => setAt(Number(e.target.value))}>{data.map((b, i) => <option key={b.id} value={i}>{b.name}</option>)}</select>
          : <small>{board?.name}</small>}
      </div>
      <Problem error={error} retry={load} />
      {data && !board && <p>Your class leaderboard appears here once you join a class and your teacher has it switched on. <Link to="/dashboard/class">Join with a class code</Link></p>}
      {board && (
        <>
          <Periods label="Leaderboard period" value={period} onChange={setPeriod} />
          <BoardList board={board} />
          {board.me && (!listed || board.me.next !== null) && (
            <p className="er-me">
              {!listed && <>You are <strong>{ordinal(board.me.place)}</strong> with {board.me.score} {board.me.score === 1 ? 'mark' : 'marks'}. </>}
              {board.me.next !== null && <>{board.me.next} more {board.me.next === 1 ? 'mark' : 'marks'} to catch the next place.</>}
            </p>
          )}
          {!board.me && board.rows.length > 0 && <p className="er-me">Answer a question to join the leaderboard.</p>}
          <small>{RULES}</small>
          <SavedTick key={board.id} checked={!!board.hide_name} save={(hide) => results(client, 'hide_name', { class: board.id, hide }).then(load)}>Hide my name from classmates</SavedTick>
        </>
      )}
    </section>
  );
}

/** ExamPrep on the My Progress page. */
export default function MyResults() {
  const { state } = useExamState();
  const [course, setCourse] = useState<Course>(state.qualification === 'j277' ? 'j277' : 'j836-r050');
  const mine = useMine(course);
  const data = mine.data;
  return (
    <section className="er" aria-labelledby="er-results">
      <div className="er-head"><h2 id="er-results">ExamPrep</h2>
        <select aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value as Course)}>
          {Object.entries(COURSES).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </div>
      <Problem error={mine.error} retry={mine.load} />
      {!data && !mine.error && <p role="status">Loading your results…</p>}
      {data && (data.questions ? <LearnerDetail data={data} own /> : <p>No answers yet for this course. <Link to={'/examprep/spec/' + course}>Start practising</Link></p>)}
      <small>If you are in a class, your teacher can see these results.</small>
    </section>
  );
}
