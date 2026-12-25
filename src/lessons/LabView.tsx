// A lab activity inside a lesson. The lab marks it when the pupil selects
// Check; the best check is what the teacher sees.
import { useEffect, useState } from 'react';
import { activity, type MarkResult } from '../labs/core/activity';
import { ChallengeActivity } from '../labs/code/ChallengeActivity';
import { CHALLENGE_DEFS } from '../labs/code/challenges';
import { renderActivity } from '../labs/studio/renderers';
import { useTheme } from '../examprep/ui/Shell';
import '../labs/labs.css';

type Response = { artefact?: any; result?: MarkResult } | undefined;
export default function LabView({ body, response, onChange, locked }: {
  body: { id: string; version: number };
  response: Response;
  onChange: (r: { artefact: any; result?: MarkResult }) => void;
  locked: boolean;
}) {
  const [theme] = useTheme();
  const def = activity(body.id, body.version);
  const [artefact, setArtefact] = useState<any>(() => response?.artefact ?? def?.initial());
  useEffect(() => {
    if (locked && response?.artefact) setArtefact(response.artefact);
  }, [locked, response?.artefact]);
  if (!def) return <p>This activity has changed since the lesson was made.</p>;
  if (locked && !response?.artefact) return <p>Not started.</p>;
  const change = (next: any) => {
    const value = typeof next === 'function' ? next(artefact) : next;
    setArtefact(value);
    onChange({ artefact: value, result: response?.result });
  };
  const check = (result: MarkResult) => {
    const best = response?.result;
    if (!best || result.score >= best.score) onChange({ artefact, result });
  };
  const props = { artefact, onChange: change, mode: 'guided' as const, feedback: 'criteria' as const, onCheck: check };
  const python = CHALLENGE_DEFS.find((c) => c.def.id === body.id);
  return (
    <div className="lx-app ls-lab" data-theme={theme}>
      <div {...(locked ? { inert: '' } : {})}>
        {python ? <ChallengeActivity challenge={python.challenge} def={python.def} {...props} /> : renderActivity(body.id, props)}
      </div>
      {response?.result && <p className="ls-soft" role="status">Best check so far: {response.result.score} out of {response.result.max}.</p>}
    </div>
  );
}
