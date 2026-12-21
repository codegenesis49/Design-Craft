// Troubleshooting: support tickets for faulty computers.
import { useState } from 'react';
import { CheckCircle2, Search, XCircle } from 'lucide-react';
import { FAULTS, markFault, type Diagnosis, type Fault } from './faults';
import { Intro, Spec, SysShell, useLevel, useRecordVisit } from './common';

export function FaultCase({ fault, value, onChange, showResult = true }: { fault: Fault; value: Diagnosis; onChange: (d: Diagnosis) => void; showResult?: boolean }) {
  const [checked, setChecked] = useState(false);
  const m = markFault(fault, value);
  return (
    <article className="sx-ticket" aria-label={fault.title}>
      <header>
        <h3>
          {fault.title} <Spec>{fault.spec}</Spec>
        </h3>
        <p className="sx-report">“{fault.report}”</p>
      </header>
      <div className="sx-ticket-grid">
        <div className="sx-sick-pc" aria-label="The computer">
          <div className={`sx-sick-screen${fault.screen ? '' : ' blank'}`}>{fault.screen || ' '}</div>
          <p className="sx-small">👂 {fault.signs}</p>
        </div>
        <div>
          <h4>Run tests</h4>
          <div className="sx-tests">
            {fault.tests.map((t) => {
              const done = value.tests.includes(t.id);
              return (
                <div key={t.id} className={`sx-test${done ? ' done' : ''}`}>
                  <button className="lx-btn xs" disabled={done} onClick={() => onChange({ ...value, tests: [...value.tests, t.id] })}>
                    <Search size={13} /> {t.label}
                  </button>
                  {done && <p>{t.result}</p>}
                </div>
              );
            })}
          </div>
          <p className="sx-small">Tests used: {value.tests.length}. Good technicians collect evidence before deciding.</p>
        </div>
      </div>
      <div className="sx-diagnose">
        <label className="sx-prop">
          Cause
          <select value={value.cause ?? ''} onChange={(e) => onChange({ ...value, cause: e.target.value === '' ? null : Number(e.target.value) })} aria-label={`${fault.title}: cause`}>
            <option value="">Choose the cause…</option>
            {fault.causes.map((c, k) => (
              <option key={k} value={k}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="sx-prop">
          Fix
          <select value={value.fix ?? ''} onChange={(e) => onChange({ ...value, fix: e.target.value === '' ? null : Number(e.target.value) })} aria-label={`${fault.title}: fix`}>
            <option value="">Choose the fix…</option>
            {fault.fixes.map((c, k) => (
              <option key={k} value={k}>
                {c}
              </option>
            ))}
          </select>
        </label>
        {showResult && (
          <button className="lx-btn primary sm" disabled={value.cause === null || value.fix === null} onClick={() => setChecked(true)}>
            Repair the computer
          </button>
        )}
      </div>
      {showResult && checked && (
        <div className={`sx-outcome ${m.cause && m.fix ? 'ok' : 'fail'}`} role="status">
          {m.cause && m.fix ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
          <div>
            <strong>{m.cause && m.fix ? 'Fixed! The computer works again.' : m.cause ? 'Right cause, but that fix does not solve it.' : 'Still broken. That was not the cause.'}</strong>
            {m.cause && !m.evidence && <p>You got there, but you did not run the test that proves it. In an exam, explain your evidence.</p>}
            {m.cause && m.fix && <p>{fault.explain}</p>}
          </div>
        </div>
      )}
    </article>
  );
}

export function TroubleshootLab() {
  useRecordVisit('/systemscraft/troubleshoot', 'Troubleshooting');
  const { level } = useLevel();
  const list = FAULTS.filter((f) => level === 'challenge' || f.level !== 'challenge');
  const [id, setId] = useState(list[0].id);
  const [d, setD] = useState<Record<string, Diagnosis>>({});
  const f = FAULTS.find((x) => x.id === id) ?? list[0];
  return (
    <SysShell title="Troubleshooting">
      <Intro title="Troubleshooting" spec="KS3 · J277 1.2, 1.5">
        You are on the IT support desk. Pick a ticket, run tests to gather evidence, then choose the cause and the fix.
      </Intro>
      <div className="sx-trouble">
        <nav className="sx-ticket-list" aria-label="Tickets">
          {list.map((x) => (
            <button key={x.id} className={x.id === id ? 'on' : ''} onClick={() => setId(x.id)}>
              <strong>{x.title}</strong>
              <small>{x.spec}</small>
            </button>
          ))}
        </nav>
        <FaultCase key={f.id} fault={f} value={d[f.id] ?? { tests: [], cause: null, fix: null }} onChange={(v) => setD({ ...d, [f.id]: v })} />
      </div>
    </SysShell>
  );
}
