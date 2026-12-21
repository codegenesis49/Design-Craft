// Pupil side of an assignment: work through each activity, check it, and
// every check is saved as a submission with the structured artefact.
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Circle, Star } from 'lucide-react';
import { LabShell, Pill } from '../shell';
import { activity, visibleFeedback, type MarkResult } from '../core/activity';
import { useArtefact } from '../core/store';
import { MODE_LABEL } from '../core/CheckPanel';
import { renderActivity } from './renderers';
import { useStudio } from './Studio';
import { NEXT_STEPS, STAGES, type Assignment, type AssignmentItem, type Pupil } from './model';
import { useEffect } from 'react';

function Item({ a, item, pupil, onDone }: { a: Assignment; item: AssignmentItem; pupil: Pupil; onDone: (r: MarkResult) => void }) {
  const def = activity(item.activityId, item.version)!;
  const api = useStudio();
  const [artefact, setArtefact] = useArtefact(`assign.${a.id}.${pupil.id}.${item.activityId}`, def.initial);
  return renderActivity(item.activityId, {
    artefact,
    onChange: setArtefact,
    mode: item.mode,
    feedback: item.feedback,
    onCheck: (r) => {
      void api.submit({ assignmentId: a.id, activityId: def.id, version: def.version, pupilId: pupil.id, artefact, result: r });
      onDone(r);
    },
  });
}

export default function PupilAssignment() {
  const { id = '' } = useParams();
  const api = useStudio();
  const [a, setA] = useState<Assignment | null>(null);
  const [pupils, setPupils] = useState<Pupil[]>([]);
  const [pupil, setPupil] = useState<Pupil | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [results, setResults] = useState<Record<string, MarkResult>>({});
  useEffect(() => {
    void api.assignment(id).then(async (x) => {
      setA(x);
      const c = (await api.classes()).find((k) => k.id === x?.classId);
      setPupils(c?.pupils ?? []);
    });
  }, [api, id]);
  useEffect(() => {
    if (!pupil || !a) return;
    void api.submissions(a.id).then((subs) => {
      const best: Record<string, MarkResult> = {};
      for (const s of subs.filter((x) => x.pupilId === pupil.id)) if (!best[s.activityId] || best[s.activityId].score < s.result.score) best[s.activityId] = s.result;
      setResults(best);
    });
  }, [api, a, pupil]);
  if (!a) return <LabShell title="Assignment" accent="#4054d8"><p className="lab-pad">Loading…</p></LabShell>;
  const item = open !== null ? a.items[open] : null;
  const def = item && activity(item.activityId, item.version);
  const xp = Object.values(results).reduce((s, r) => s + r.score * 10, 0);
  return (
    <LabShell title={a.title} subtitle={def ? `Task ${open! + 1} of ${a.items.length}: ${def.title}` : 'Assignment'} accent="#4054d8" back="/studio">
      {!pupil ? (
        <div className="lab-hub">
          <h1>{a.title}</h1>
          {api.kind === 'local' && <p className="st-banner">Preview: choose a pupil from the class to try the assignment as them.</p>}
          <div className="lab-grid">
            {pupils.map((p) => (
              <button key={p.id} className="lab-card" onClick={() => setPupil(p)}>
                <h3>{p.name}</h3>
              </button>
            ))}
          </div>
        </div>
      ) : item && def ? (
        <>
          <div className="lab-modebar st-taskbar">
            <button className="lab-btn ghost sm" onClick={() => setOpen(null)}>
              <ArrowLeft size={14} /> All tasks
            </button>
            {item.stage && <Pill tone="info">{STAGES[item.stage]}</Pill>}
            <span>{MODE_LABEL[item.mode]}</span>
            {open! < a.items.length - 1 && (
              <button className="lab-btn sm" onClick={() => setOpen(open! + 1)}>
                Next task
              </button>
            )}
          </div>
          <Item key={`${pupil.id}${open}`} a={a} item={item} pupil={pupil} onDone={(r) => setResults((x) => ({ ...x, [def.id]: !x[def.id] || x[def.id].score < r.score ? r : x[def.id] }))} />
        </>
      ) : (
        <div className="lab-hub">
          <header>
            <h1>{a.title}</h1>
            <p>
              {pupil.name} · {a.kind}
              {a.due ? ` · due ${a.due}` : ''}
            </p>
            {a.instructions && <p>{a.instructions}</p>}
          </header>
          {a.gamified && (
            <p className="st-xp">
              <Star size={16} /> {xp} XP earned. XP rewards demonstrated skills; your teacher sees your marks against each objective.
            </p>
          )}
          <ol className="st-tasks">
            {a.items.map((it, i) => {
              const d = activity(it.activityId, it.version)!;
              const r = results[d.id];
              const shown = r && visibleFeedback(r, it.feedback);
              return (
                <li key={i}>
                  <button className="lab-card st-task" onClick={() => setOpen(i)}>
                    <h3>
                      {r && r.score === r.max ? <CheckCircle2 size={16} className="ok" /> : <Circle size={16} />} {i + 1}. {d.title}
                    </h3>
                    <p>{d.summary}</p>
                    <small>
                      {it.stage ? `${STAGES[it.stage]} · ` : ''}
                      {MODE_LABEL[it.mode]} · {d.criteria.reduce((s, c) => s + c.marks, 0)} marks
                      {shown ? ` · ${shown.score}/${shown.max}` : r && it.feedback === 'none' ? ' · submitted' : ''}
                    </small>
                  </button>
                  {shown &&
                    it.feedback !== 'score' &&
                    shown.criteria
                      .filter((c) => !c.met && c.misconception && NEXT_STEPS[c.misconception])
                      .slice(0, 1)
                      .map((c) =>
                        NEXT_STEPS[c.misconception!].route.endsWith('.html') ? null : (
                          <Link key={c.id} className="st-res" to={NEXT_STEPS[c.misconception!].route}>
                            Try next: {NEXT_STEPS[c.misconception!].label}
                          </Link>
                        ),
                      )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </LabShell>
  );
}
