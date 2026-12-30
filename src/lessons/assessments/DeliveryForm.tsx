// How an assessment is given to pupils. Only the choices that make a
// difference for that type, live or with a date, are shown.
import type { Assess, Delivery } from '../model';

export function DeliveryForm({ type, value: d, onChange, mode = d.mode ?? 'set', dates = false }: { type: Assess; value: Delivery; onChange: (d: Delivery) => void; mode?: 'live' | 'set'; /** Dates are chosen beside it, so late work is explained. */ dates?: boolean }) {
  const set = (p: Partial<Delivery>) => onChange({ ...d, ...p });
  const strict = d.conditions === 'exam';
  const alone = mode === 'set', exam = type === 'test' || type === 'unit_test' || type === 'mock';
  const num = (v: string, max: number) => { const n = Math.round(Number(v)); return n > 0 ? Math.min(max, n) : undefined; };
  return (
    <div className="hw-row as-delivery">
      <label>Answers and marks<select value={d.feedback ?? 'teacher'} onChange={(e) => set({ feedback: e.target.value as Delivery['feedback'] })}>
        <option value="teacher">When I reveal them</option><option value="on_submit" disabled={alone && strict}>As soon as each answer is sent</option><option value="on_finish">After the whole assessment is submitted</option><option value="at_end">{alone ? 'When the work closes' : 'When the activity closes'}</option></select></label>
      <label>Marking<select value={d.marking ?? 'auto'} onChange={(e) => set({ marking: e.target.value === 'teacher' ? 'teacher' : undefined })}>
        <option value="auto">Automatic where possible</option><option value="teacher">I mark every answer</option></select></label>
      {alone && <>
        <label>Conditions<select value={d.conditions ?? 'normal'} onChange={(e) => { const c = e.target.value as Delivery['conditions']; set(c === 'exam' ? { conditions: c, hints: false, resubmit: false, feedback: d.feedback === 'on_submit' ? 'teacher' : d.feedback } : { conditions: c, hints: c === 'guided' ? true : undefined }); }}>
          <option value="normal">Usual</option><option value="guided">Guided: word banks and starters</option><option value="exam">Examination: no help</option></select></label>
        {!strict && <label>Hints<select value={d.hints == null ? 'mine' : d.hints ? 'all' : 'none'} onChange={(e) => set({ hints: e.target.value === 'mine' ? undefined : e.target.value === 'all' })}>
          <option value="mine">Only hints I wrote</option><option value="all">Question bank hints too</option><option value="none">No hints</option></select></label>}
        <label>Time limit<span className="as-unit"><input type="number" min={1} max={300} value={d.time_limit ?? ''} placeholder="None" onChange={(e) => set({ time_limit: num(e.target.value, 300) })} /> min</span></label>
        <label>Attempts<select value={d.attempts ?? 1} onChange={(e) => set({ attempts: Number(e.target.value) })}>{[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}<option value={0}>No limit</option></select></label>
        <label>Late work<select value={d.late_days ?? 0} onChange={(e) => set({ late_days: Number(e.target.value) || undefined })}><option value={0}>Not accepted</option>{[1, 2, 3, 7, 14, 28].map((n) => <option key={n} value={n}>Accept for {n} {n === 1 ? 'day' : 'days'}</option>)}</select></label>
        <label>After handing in<select disabled={strict} value={d.resubmit === false || strict ? 'no' : 'yes'} onChange={(e) => set({ resubmit: e.target.value === 'no' ? false : undefined })}><option value="yes">Pupils can change an answer</option><option value="no">Answers cannot change</option></select></label>
      </>}
      <fieldset><legend>Order</legend><label className="ls-tick"><input type="checkbox" checked={!!d.shuffle_questions} onChange={(e) => set({ shuffle_questions: e.target.checked || undefined })} /> Mix the questions for each pupil</label>
        <label className="ls-tick"><input type="checkbox" checked={!!d.shuffle_answers} onChange={(e) => set({ shuffle_answers: e.target.checked || undefined })} /> Mix the choices for each pupil</label></fieldset>
      {alone && !!d.late_days && dates && <p className="ls-soft as-wide">Pupils see the due date. Work handed in after it is marked as late.</p>}
      {exam && alone && !d.time_limit && <p className="ls-soft as-wide">Without a time limit, pupils can stop and come back until it closes.</p>}
    </div>
  );
}
export function deliveryWords(d: Delivery = {}): string[] {
  return [
    d.mode === 'live' ? 'Live in class' : 'Self-paced', d.mode !== 'live' && (d.time_limit ? `${d.time_limit} minute limit` : 'No time limit'), d.mode !== 'live' && (d.attempts === 0 ? 'Any number of attempts' : `${d.attempts ?? 1} ${(d.attempts ?? 1) === 1 ? 'attempt' : 'attempts'}`),
    d.feedback === 'on_submit' ? 'Answers shown straight away' : d.feedback === 'on_finish' ? 'Answers shown after the whole assessment is submitted' : d.feedback === 'at_end' ? 'Answers shown at the end' : 'Answers shown when you reveal them', d.marking === 'teacher' && 'You mark every answer',
    d.mode !== 'live' && (d.conditions === 'exam' ? 'Examination conditions, no help' : d.conditions === 'guided' ? 'Guided, with word banks' : ''), d.mode !== 'live' && d.conditions !== 'exam' && (d.hints ? 'Question bank hints' : d.hints === false && 'No hints'),
    d.shuffle_questions && 'Questions mixed', d.shuffle_answers && 'Choices mixed', d.mode !== 'live' && (d.late_days ? `Late work for ${d.late_days} ${d.late_days === 1 ? 'day' : 'days'}` : 'No late work'), d.resubmit === false && 'Answers cannot change once sent',
  ].filter((x): x is string => !!x);
}
