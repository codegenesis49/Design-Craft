// The pupil's own ExamPrep results and their class leaderboard.
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, FileText, GraduationCap, Layers, Trophy, Zap } from 'lucide-react';
import { useWorkspace } from '../../data/workspace';
import { useLearning } from '../../learning/session';
import { useExamState } from '../store';
import { COURSES, results, type Board, type Course, type Learner, type Period } from './api';
import { BoardList, LearnerDetail, LearnerStats, ordinal, Periods, Problem, RevisePlan, RULES, SavedTick, TopicBars, useResults } from './parts';
import { send } from './sync';

function useMine(course: Course) {
  const { client } = useLearning();
  const { storage } = useWorkspace();
  // Marks still in this browser go first, so the page is up to date.
  const before = useCallback(async () => { if (client) await send(client, storage); }, [client, storage]);
  return useResults<Learner>(client, 'mine', { course }, before);
}

/** On the student dashboard: what to do next, results so far and the leaderboard. */
export function MyExamPrep({ course }: { course: Course }) {
  const mine = useMine(course);
  const { data } = mine;
  const about = data?.course === course ? data : undefined;
  return (
    <div className="er er-home">
      <Problem error={mine.error} retry={mine.load} />
      {mine.error && <p><Link className="action primary" to={'/examprep/spec/' + course}>Open ExamPrep</Link></p>}
      {!about && !mine.error && <p role="status">Loading your results…</p>}
      {about && <RevisePlan data={about} />}
      {data && (
        <div className="er-two">
          <section className="panel" aria-labelledby="er-mine">
            <div className="er-head"><h2 id="er-mine"><GraduationCap size={20} aria-hidden="true" /> My ExamPrep results</h2><small>{COURSES[course]}</small></div>
            {about && (about.questions ? <><LearnerStats data={about} /><TopicBars topics={about.all_topics} tally={about.topics} /></>
              : <p>Answer some ExamPrep questions and your marks for each topic appear here.</p>)}
            <Link to="/dashboard/exam-prep">See my progress, strengths and scores <ArrowRight size={16} aria-hidden="true" /></Link>
          </section>
          <Leaderboards />
        </div>
      )}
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

function useCoursePick() {
  const { state, update } = useExamState();
  const course: Course = state.qualification === 'j277' ? 'j277' : 'j836-r050';
  return [course, (value: Course) => update((s) => ({ ...s, qualification: value }))] as const;
}
const CoursePick = ({ course, pick }: { course: Course; pick: (c: Course) => void }) => (
  <select aria-label="Course" value={course} onChange={(e) => pick(e.target.value as Course)}>
    {Object.entries(COURSES).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
  </select>
);

/** /dashboard/exam-prep: how ready am I, and what should I do next? */
export default function ExamPrepHome() {
  const [course, pick] = useCoursePick();
  const mine = useMine(course);
  const data = mine.data?.course === course ? mine.data : undefined;
  const cs = course === 'j277';
  const base = '/examprep/spec/j277';
  return (
    <section className="er">
      <div className="er-head"><h1>ExamPrep</h1><CoursePick course={course} pick={pick} /></div>
      <nav className="er-filters" aria-label="ExamPrep">
        <Link className="action outline" to={'/examprep/spec/' + course}><BookOpen size={17} aria-hidden="true" /> All topics</Link>
        <Link className="action outline" to={'/examprep/quick?course=' + course}><Zap size={17} aria-hidden="true" /> Quick Marks</Link>
        <Link className="action outline" to={cs ? base + '/flashcards' : '/examprep/flashcards'}><Layers size={17} aria-hidden="true" /> Flashcards</Link>
        <Link className="action outline" to={cs ? base + '?view=papers' : '/examprep/mocks'}><FileText size={17} aria-hidden="true" /> Full papers</Link>
      </nav>
      <Problem error={mine.error} retry={mine.load} />
      {!data && !mine.error && <p role="status">Loading your results…</p>}
      {data && <RevisePlan data={data} />}
      {data && (data.questions
        ? <LearnerDetail data={data} own />
        : <div className="panel"><h2>Your progress will appear here</h2><p>Once you answer questions, this page shows your strengths, the points to work on, your scores and how your marks change each week.</p></div>)}
      <small>Topic marks use your first answer to each question. Strengths and points to work on use your latest answer, so they change as you improve. Answers you marked yourself are not counted. If you are in a class, your teacher can see these results.</small>
    </section>
  );
}

/** The short version on My Progress. */
export function MyResults() {
  const [course, pick] = useCoursePick();
  const mine = useMine(course);
  return (
    <section className="er" aria-labelledby="er-results">
      <div className="er-head"><h2 id="er-results">ExamPrep</h2><CoursePick course={course} pick={pick} /></div>
      <Problem error={mine.error} retry={mine.load} />
      {!mine.data && !mine.error && <p role="status">Loading your results…</p>}
      {mine.data && <LearnerStats data={mine.data} />}
      <Link to="/dashboard/exam-prep">See my progress, strengths and scores <ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
  );
}
