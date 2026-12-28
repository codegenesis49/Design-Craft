// Python beside the OCR J277 exam reference language.
import { LabShell } from '../shell';
import { ACCENT, CODE_NAV } from './nav';
import { SHEET } from './sheet';
import './codecraft.css';

export function CheatSheet() {
  return (
    <LabShell title="CodeCraft" subtitle="Cheat sheet" accent={ACCENT} back="/codecraft" nav={CODE_NAV}>
      <div className="cx-page cx-sheet">
        <h1>Cheat sheet</h1>
        <p className="cx-lead">Python next to the OCR exam reference language. Exam questions show code in the exam language. When you write code in the exam, you can use either.</p>
        <nav aria-label="On this page">
          {SHEET.map((s) => (
            <button key={s.title} type="button" className="cx-btn ghost" onClick={() => document.getElementById(`sheet-${s.title}`)?.scrollIntoView({ block: 'start' })}>
              {s.title}
            </button>
          ))}
        </nav>
        {SHEET.map((s) => (
          <section key={s.title} id={`sheet-${s.title}`}>
            <h2>{s.title}</h2>
            <div className="cx-table-wrap">
              <table className="cx-table">
                <thead>
                  <tr>
                    <th scope="col">To do this</th>
                    <th scope="col">Python</th>
                    <th scope="col">OCR exam language</th>
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map(([what, python, exam]) => (
                    <tr key={what}>
                      <th scope="row">{what}</th>
                      <td data-label="Python"><pre>{python}</pre></td>
                      <td data-label="OCR exam language"><pre>{exam}</pre></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </LabShell>
  );
}
