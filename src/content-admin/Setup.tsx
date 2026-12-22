// Scenarios, and the qualification structure.
import { useState } from 'react';
import { History as HistoryIcon, Plus } from 'lucide-react';
import type { ScenarioRow } from '../examprep/content/map';
import { newId, reason, useAdmin } from './api';
import {
  Area,
  discard,
  Lines,
  Modal,
  plain,
  Text,
  useUnsaved,
} from './controls';
import { HistoryPanel } from './History';

export function Scenarios({ open }: { open?: string }) {
  const { start, course } = useAdmin();
  const [edit, setEdit] = useState<ScenarioRow | undefined>(() =>
    start.scenarios.find((s) => s.id === open),
  );
  const list = start.scenarios.filter((s) => s.course === course);
  return (
    <>
      <div className="ca-head">
        <h2>Scenarios</h2>
        <button
          className="ep-btn primary"
          onClick={() =>
            setEdit({ id: '', course, title: '', paragraphs: [], facts: [] })
          }
        >
          <Plus size={18} aria-hidden="true" /> New scenario
        </button>
      </div>
      <p className="ca-muted">
        A scenario can be shared by many questions. A change shows in every
        question that uses it.
      </p>
      <ul className="ca-list">
        {list.map((s) => (
          <li key={s.id}>
            <button className="ca-open" onClick={() => setEdit(s)}>
              <strong>{s.title}</strong>
              <small>{s.paragraphs[0]}</small>
            </button>
            <span className="ca-muted">Version {s.version}</span>
          </li>
        ))}
      </ul>
      {edit && (
        <ScenarioEditor
          key={edit.id + edit.version}
          scenario={edit}
          onClose={() => setEdit(undefined)}
        />
      )}
    </>
  );
}

function ScenarioEditor({
  scenario,
  onClose,
}: {
  scenario: ScenarioRow;
  onClose: () => void;
}) {
  const { call, reload, say } = useAdmin();
  const [s, setS] = useState(scenario);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(false);
  useUnsaved(dirty);
  const set = (p: Partial<ScenarioRow>) => {
    setS((x) => ({ ...x, ...p }));
    setDirty(true);
  };
  async function save() {
    setBusy(true);
    setError('');
    try {
      await call('save_scenario', {
        scenario: { ...s, id: s.id || newId('sc') },
        expected: scenario.id ? scenario.version : null,
      });
      await reload();
      say('Scenario saved.');
      onClose();
    } catch (e) {
      setError(reason(e));
      setBusy(false);
    }
  }
  return (
    <Modal
      title={scenario.id ? 'Edit scenario' : 'New scenario'}
      onClose={() => discard(dirty) && onClose()}
    >
      {error && (
        <p className="ca-alert" role="alert">
          {error}
        </p>
      )}
      <div className="ca-grid">
        <Text
          label="Title"
          value={s.title}
          onChange={(title) => set({ title })}
        />
        <Lines
          label="Paragraphs"
          hint="One paragraph per line."
          rows={6}
          {...plain}
          value={s.paragraphs}
          onChange={(paragraphs) => set({ paragraphs })}
        />
        <Lines
          label="Key facts"
          hint="One per line, as label: detail. Optional."
          value={s.facts}
          read={(l): [string, string] => {
            const i = l.indexOf(':');
            return i < 0
              ? [l, '']
              : [l.slice(0, i).trim(), l.slice(i + 1).trim()];
          }}
          write={([a, b]) => `${a}: ${b}`}
          onChange={(facts) => set({ facts })}
        />
      </div>
      <div className="ca-actions">
        <button
          className="ep-btn primary"
          disabled={busy || !dirty || !s.title.trim()}
          onClick={() => void save()}
        >
          Save
        </button>
        {scenario.id && (
          <button className="ep-btn" onClick={() => setHistory(true)}>
            <HistoryIcon size={16} aria-hidden="true" /> History
          </button>
        )}
      </div>
      {history && (
        <HistoryPanel
          entity="scenario"
          id={scenario.id}
          current={scenario.version!}
          onClose={() => setHistory(false)}
          onRestored={() => {
            void reload();
            onClose();
          }}
        />
      )}
    </Modal>
  );
}

const EXAMPLE = JSON.stringify(
  {
    qualifications: [
      { id: 'j836', code: 'J836', title: 'Cambridge National in IT' },
    ],
    courses: [
      {
        id: 'j836-r060',
        qualification: 'j836',
        unit: 'R060',
        unitTitle: 'Data manipulation using spreadsheets',
        available: false,
      },
    ],
    units: [
      {
        id: 'j836-r060',
        course: 'j836-r060',
        code: 'R060',
        title: 'Data manipulation using spreadsheets',
        minutes: null,
        marks: null,
        structure: {},
      },
    ],
    topics: [
      {
        id: 'r060-ta1',
        unit: 'j836-r060',
        code: 'TA1',
        title: 'Planning and designing the spreadsheet solution',
        subtopics: [
          {
            id: 'r060-ta1-1',
            code: '1.1',
            title: 'Tools and techniques',
            notes: [],
          },
        ],
      },
    ],
    specs: [
      {
        unit: 'j836-r060',
        code: '1.1',
        topic: 'r060-ta1',
        title: 'Tools and techniques',
        elements: [],
        target: 6,
      },
    ],
  },
  null,
  2,
);

export function Structure() {
  const { start, call, reload, say } = useAdmin();
  const [json, setJson] = useState('');
  const [error, setError] = useState('');
  async function save() {
    setError('');
    try {
      await call('save_structure', JSON.parse(json) as object);
      await reload();
      setJson('');
      say('Structure saved.');
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? 'This is not valid JSON. ' + e.message
          : reason(e),
      );
    }
  }
  return (
    <>
      <div className="ca-head">
        <h2>Qualifications</h2>
      </div>
      {start.courses.map((c) => (
        <details className="ca-panel" key={c.id}>
          <summary>
            {c.code} {c.title}
            {c.unit ? ` · ${c.unit} ${c.unitTitle}` : ''}
            {c.available ? '' : ' (not open to students yet)'}
          </summary>
          {start.units
            .filter((u) => u.course === c.id)
            .map((u) => (
              <div key={u.id}>
                <h3>
                  {u.code} {u.title}
                </h3>
                <ul>
                  {start.topics
                    .filter((t) => t.unit === u.id)
                    .map((t) => (
                      <li key={t.id}>
                        <b>
                          {t.code} {t.title}
                        </b>
                        <ul>
                          {start.specs
                            .filter((s) => s.topic === t.id)
                            .map((s) => (
                              <li key={s.code}>
                                {s.code} {s.title}
                              </li>
                            ))}
                        </ul>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
        </details>
      ))}
      <section className="ca-panel ca-grid">
        <h3>Add a qualification, unit or topics</h3>
        <Area
          code
          rows={12}
          label="Structure as JSON"
          hint="Existing IDs keep their questions and take the new wording. Nothing is deleted."
          value={json}
          onChange={setJson}
        />
        {error && (
          <p className="ca-alert wide" role="alert">
            {error}
          </p>
        )}
        <div className="ca-actions wide">
          <button className="ep-btn small" onClick={() => setJson(EXAMPLE)}>
            Show an example
          </button>
          <button
            className="ep-btn small primary"
            disabled={!json.trim()}
            onClick={() => void save()}
          >
            Save structure
          </button>
        </div>
      </section>
    </>
  );
}
