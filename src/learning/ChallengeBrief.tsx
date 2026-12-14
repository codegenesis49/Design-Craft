import type { ReactNode } from "react";
import type { Brief } from "./model";
import { questions, success } from "./workbook";

// Document-style challenge page. Every panel is drawn from the workbook data in
// workbook.ts; database stages are marked as extensions to the form task.
const checkNames = [
  "Presence check",
  "Data type check",
  "Range check",
  "Length check",
  "Format check",
  "Lookup check",
  "Input mask",
];

function Panel({
  title,
  tag,
  children,
}: {
  title: string;
  tag?: string;
  children: ReactNode;
}) {
  return (
    <section
      className="panel brief-panel"
      aria-labelledby={"brief-" + title.replace(/\W+/g, "-")}
    >
      <h2 id={"brief-" + title.replace(/\W+/g, "-")}>
        {title}
        {tag && <span className="brief-tag">{tag}</span>}
      </h2>
      {children}
    </section>
  );
}

export function ChallengeBrief({
  p,
  level,
  levelPicker,
}: {
  p: Brief;
  level: string;
  levelPicker: ReactNode;
}) {
  const rows = p.levels[level as keyof typeof p.levels] ?? p.levels.Foundation;
  const inputs = rows.filter((r) => r[1] !== "Button");
  const validation = inputs.filter((r) =>
    checkNames.some((c) => r[3].toLowerCase().includes(c.toLowerCase())),
  );
  const verification = inputs.filter((r) => /verification/i.test(r[3]));
  const storable = inputs.filter((r) => !/confirm|password/i.test(r[0]));
  const column = (name: string) => name.replace(/[^a-zA-Z]/g, "");
  const sqlType = (type: string) =>
    type === "Integer" ? "INTEGER" : type === "Currency" ? "REAL" : "TEXT";
  const relevantTests = p.tests.filter((t) =>
    inputs.some((r) => r[0] === t[1]),
  );
  return (
    <div className="challenge-brief">
      <Panel title="Client brief">
        <p>{p.brief}</p>
        <p>
          Use only fictional identities, contact details, passwords and payment
          values.
        </p>
        <div className="brief-level">
          <strong>Pathway</strong>
          {levelPicker}
        </div>
      </Panel>
      <Panel title="Problem statement">
        <p>{p.problem}</p>
      </Panel>
      <Panel title="Objectives">
        <ul>
          {p.objectives.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      </Panel>
      <Panel title="Functional requirements">
        <ol>
          <li>The form collects: {inputs.map((r) => r[0]).join(", ")}.</li>
          {validation.length > 0 && (
            <li>
              Each field rejects invalid data with a clear error message before
              submission.
            </li>
          )}
          {verification.length > 0 && (
            <li>
              Verification is applied to:{" "}
              {verification.map((r) => r[0]).join(", ")}.
            </li>
          )}
          {rows.some((r) => r[1] === "Button") && (
            <li>A Submit button sends the completed form.</li>
          )}
        </ol>
      </Panel>
      <Panel title="Required fields" tag={level}>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Field</th>
                <th>Control</th>
                <th>Data type</th>
                <th>Requirement</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r[0]}>
                  {r.map((v, i) => (
                    <td key={i}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Validation and verification">
        <div className="brief-columns">
          <div>
            <h3>Validation</h3>
            <ul>
              {validation.map((r) => (
                <li key={r[0]}>
                  <b>{r[0]}</b>: {r[3]}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Verification</h3>
            {verification.length ? (
              <ul>
                {verification.map((r) => (
                  <li key={r[0]}>
                    <b>{r[0]}</b>: {r[3]}
                  </li>
                ))}
              </ul>
            ) : (
              <p>This pathway has no verification field.</p>
            )}
          </div>
        </div>
      </Panel>
      <Panel title="Database requirements" tag="Extension">
        <p>
          Extension stages 5, 6, 7 and 9 connect the form to a database. Create{" "}
          <code>{p.db}</code> in SQLCraft with a table named{" "}
          <code>{p.table}</code> and an INTEGER primary key. Suggested columns
          from the required fields:
        </p>
        <table>
          <thead>
            <tr>
              <th>Column</th>
              <th>SQLite type</th>
            </tr>
          </thead>
          <tbody>
            {storable.map((r) => (
              <tr key={r[0]}>
                <td>
                  <code>{column(r[0])}</code>
                </td>
                <td>{sqlType(r[2])}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="live-hint">
          Confirmation fields and passwords are checked on the form but never
          stored in the database.
        </p>
      </Panel>
      <Panel title="Technical testing">
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Check</th>
                <th>Field</th>
                <th>Test data</th>
                <th>Expected result</th>
              </tr>
            </thead>
            <tbody>
              {(relevantTests.length ? relevantTests : p.tests).map((t) => (
                <tr key={t.join("|")}>
                  {t.map((v, i) => (
                    <td key={i}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="User testing">
        <p>Ask a partner to use your form, then record their answers.</p>
        <ol>
          {questions.slice(0, 8).map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ol>
        <p>Evaluation questions:</p>
        <ol start={9}>
          {questions.slice(8).map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ol>
      </Panel>
      <Panel title="Success criteria">
        <ul className="brief-checks">
          {success.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
