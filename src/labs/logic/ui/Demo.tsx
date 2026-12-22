// Teacher demonstration controls: layouts, large labels, hiding outputs,
// gate names and values, pausing before the output so the class can predict,
// revealing, randomising inputs, introducing a fault, resetting, and sending
// a diagnostic question to the Digital Whiteboard.
import { useState } from 'react';
import { Send } from 'lucide-react';
import type { Circuit } from '../model';
import { COMPONENTS } from '../model';
import { ENVIRONMENTS } from '../environments';
import { expectedAst, outputDef, type Challenge } from '../challenges';
import { evalAst } from '../expr';
import type { World } from '../worlds/store';
import { uid } from './Canvas';
import { useLearning } from '../../../learning/session';
import { wb, type SessionSummary } from '../../../whiteboard/api';

export type DemoState = { hideOutputs: boolean; hideNames: boolean; hideValues: boolean; hold: boolean; large: boolean; original?: Circuit; fault?: string };

/** Introduces one fault: swaps an AND/OR gate, or bypasses a NOT gate. Pure, for tests. */
export function introduceFault(c: Circuit, pick = Math.random): { circuit: Circuit; description: string } | null {
  const gates = c.nodes.filter((n) => ['and', 'or', 'not'].includes(n.type));
  if (!gates.length) return null;
  const g = gates[Math.floor(pick() * gates.length)];
  if (g.type === 'not') {
    const into = c.wires.find((w) => w.to.node === g.id);
    const outs = c.wires.filter((w) => w.from.node === g.id);
    if (!into || !outs.length) return null;
    return {
      circuit: {
        nodes: c.nodes.filter((n) => n.id !== g.id),
        wires: [...c.wires.filter((w) => w.to.node !== g.id && w.from.node !== g.id), ...outs.map((w) => ({ ...w, id: uid('w'), from: into.from }))],
      },
      description: 'A NOT gate has been removed.',
    };
  }
  const swap = g.type === 'and' ? 'or' : 'and';
  return { circuit: { ...c, nodes: c.nodes.map((n) => (n.id === g.id ? { ...n, type: swap } : n)) }, description: `An ${g.type.toUpperCase()} gate has been swapped for ${swap.toUpperCase()}.` };
}

/** "It is daylight and movement is detected. Should the streetlight switch on? Explain your answer." */
export function diagnosticQuestion(challenge: Challenge | null, world: World, outputs: Record<string, boolean | undefined>) {
  const env = ENVIRONMENTS[world.env];
  const vars = challenge ? env.vars.filter((v) => challenge.vars.includes(v.id)) : env.vars.slice(0, 3);
  const clause = vars.map((v) => (world.conditions[v.id] ? v.on : v.off));
  const sentence = clause.length > 1 ? `${clause.slice(0, -1).join(', ')} and ${clause[clause.length - 1]}` : clause[0];
  const out = challenge ? outputDef(challenge) : env.outputs[0];
  const correct = challenge ? evalAst(expectedAst(challenge), world.conditions) : !!outputs[out.id];
  const verb = out.on.replace(/^(\w+?)(es|s)\b/, (_m, w: string, end: string) => (end === 'es' && /(ch|sh)$/.test(w) ? w : end === 'es' ? w + 'e' : w));
  const text = `${sentence[0].toUpperCase()}${sentence.slice(1)}. Should the ${out.label.toLowerCase()} ${verb}? Explain your answer.`;
  return { text, correct, explanation: `The ${out.label.toLowerCase()} should ${correct ? '' : 'not '}${verb} because ${sentence}.` };
}

export function DemoBar({
  demo,
  setDemo,
  setView,
  world,
  circuit,
  change,
  challenge,
  outputs,
  finish,
  held,
}: {
  demo: DemoState;
  setDemo: (d: DemoState | null) => void;
  setView: (v: 'split' | 'circuit' | 'scene') => void;
  world: World;
  circuit: Circuit;
  change: (c: Circuit) => void;
  challenge: Challenge | null;
  outputs: Record<string, boolean | undefined>;
  finish: () => void;
  held: boolean;
}) {
  const [note, setNote] = useState('');
  const [send, setSend] = useState(false);
  const [showFault, setShowFault] = useState(false);
  const flag = (k: keyof DemoState, label: string) => (
    <button className={`lg-ctl${demo[k] ? ' on' : ''}`} aria-pressed={!!demo[k]} onClick={() => setDemo({ ...demo, [k]: !demo[k] })}>
      {label}
    </button>
  );
  const vars = challenge?.vars ?? ENVIRONMENTS[world.env].vars.map((v) => v.id);
  return (
    <div className="lg-demobar" role="region" aria-label="Teacher demonstration controls">
      <div className="lg-seg" role="group" aria-label="Demonstration layout">
        <button onClick={() => setView('circuit')}>Circuit full screen</button>
        <button onClick={() => setView('split')}>Split screen</button>
        <button onClick={() => setView('scene')}>Environment full screen</button>
      </div>
      {flag('large', 'Large labels')}
      {flag('hideOutputs', 'Hide output')}
      {flag('hideNames', 'Hide gate names')}
      {flag('hideValues', 'Hide values')}
      {flag('hold', 'Pause before output')}
      <button className="lg-ctl" onClick={() => { setDemo({ ...demo, hold: true, hideOutputs: false }); setNote('Predict the next state, then press Reveal.'); }}>
        Predict the next state
      </button>
      <button className={`lg-ctl primary${held || demo.hideOutputs ? ' pulse' : ''}`} onClick={() => { finish(); setNote(''); }}>
        Reveal
      </button>
      <button className="lg-ctl" onClick={() => vars.forEach((v) => world.set(v, Math.random() < 0.5))}>
        Randomise inputs
      </button>
      <button
        className="lg-ctl"
        onClick={() => {
          const f = introduceFault(circuit);
          if (!f) return setNote('Add AND, OR or NOT gates first.');
          setDemo({ ...demo, original: demo.original ?? circuit, fault: f.description });
          change(f.circuit);
          setNote('A fault has been introduced. Ask the class to find it.');
        }}
      >
        Introduce a fault
      </button>
      <button
        className="lg-ctl"
        onClick={() => {
          if (demo.original) change(demo.original);
          world.reset();
          setDemo({ hideOutputs: false, hideNames: false, hideValues: false, hold: false, large: demo.large });
          setNote('Demonstration reset.');
        }}
      >
        Reset demonstration
      </button>
      <button className="lg-ctl" onClick={() => setSend((s) => !s)} aria-expanded={send}>
        <Send size={14} /> Send to Whiteboard
      </button>
      {demo.fault && (
        <button className="lg-chip warn" onClick={() => setShowFault((v) => !v)} aria-expanded={showFault} title="Reveal the fault to the class">
          {showFault ? `Fault: ${demo.fault}` : 'Fault active (click to reveal)'}
        </button>
      )}
      {note && <span className="lg-chip" role="status">{note}</span>}
      {send && <WhiteboardSend question={diagnosticQuestion(challenge, world, outputs)} onClose={() => setSend(false)} />}
    </div>
  );
}

/**
 * Sends the diagnostic question to one of the teacher's active Digital
 * Whiteboard sessions as a draft multiple-choice question (Yes / No) with a
 * model answer, using the existing whiteboard server function. The teacher
 * publishes it from the whiteboard and shows the animated explanation here
 * after collecting responses.
 */
function WhiteboardSend({ question, onClose }: { question: ReturnType<typeof diagnosticQuestion>; onClose: () => void }) {
  const { client } = useLearning();
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [msg, setMsg] = useState('');
  const [text, setText] = useState(question.text);
  const load = async () => {
    try {
      const all = await wb<SessionSummary[]>(client, 'sessions');
      setSessions(all.filter((s) => (s as unknown as { status?: string }).status !== 'ended'));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'The whiteboard is not available.');
      setSessions([]);
    }
  };
  const sendTo = async (id: string) => {
    try {
      await wb(client, 'save_question', {
        id,
        question_id: null,
        text,
        type: 'multiple_choice',
        options: [
          { text: 'Yes', correct: question.correct, feedback: question.explanation },
          { text: 'No', correct: !question.correct, feedback: question.explanation },
        ],
        model_answer: question.explanation,
        explanation: question.explanation,
        publish: false,
      });
      setMsg('Saved as a draft question in that whiteboard. Publish it there when you are ready.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not send the question.');
    }
  };
  return (
    <div className="lg-wbsend" role="dialog" aria-label="Send to Digital Whiteboard">
      <label className="lg-field">
        Question
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} />
      </label>
      <p className="lg-note">Answer key: {question.correct ? 'Yes' : 'No'}. {question.explanation}</p>
      <div className="lg-row">
        {sessions === null && <button className="lg-btn" onClick={load} disabled={!client}>Choose a live whiteboard</button>}
        {sessions?.map((s) => (
          <button key={s.id} className="lg-btn" onClick={() => sendTo(s.id)}>
            {s.title || s.class_name || 'Session'} · {s.code}
          </button>
        ))}
        {sessions && !sessions.length && !msg && <span className="lg-note">No active whiteboard sessions. Start one from Digital Whiteboard first.</span>}
        <button className="lg-btn" onClick={() => { void navigator.clipboard?.writeText(text); setMsg('Question copied.'); }}>Copy question</button>
        <button className="lg-btn" onClick={onClose}>Close</button>
      </div>
      {!client && <p className="lg-note">Sign in as a teacher to send questions to the whiteboard.</p>}
      {msg && <p className="lg-note" role="status">{msg}</p>}
    </div>
  );
}

export const gateCountByType = (c: Circuit) => c.nodes.reduce<Record<string, number>>((m, n) => (COMPONENTS[n.type]?.kind === 'gate' ? { ...m, [n.type]: (m[n.type] ?? 0) + 1 } : m), {});
