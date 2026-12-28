// Shows questions with the same components students use.
import { useMemo, useState } from 'react';
import { Player, type Slot } from '../examprep/ui/Player';
import type { Item, Paper } from '../examprep/types';
import {
  paperName,
  SUPPORT_LABEL,
  type SupportLevel,
} from '../examprep/support';
import { labels } from '../examprep/ui/Mocks';
import { toContext } from '../examprep/content/remote';
import { useAdmin } from './api';
import { Modal } from './controls';

export function Preview({
  items,
  paper,
  onClose,
}: {
  items: Item[];
  paper?: Paper;
  onClose: () => void;
}) {
  const { start } = useAdmin();
  const [slots, setSlots] = useState<Record<string, Slot>>({});
  const [flags, setFlags] = useState<string[]>([]);
  const [support, setSupport] = useState<SupportLevel>(
    paper?.support ?? 'reduced',
  );
  const [submitted, setSubmitted] = useState(false);
  const contexts = useMemo(
    () => Object.fromEntries(start.scenarios.map((s) => [s.id, toContext(s)])),
    [start.scenarios],
  );
  const ids = useMemo(() => items.map((i) => i.id), [items]);
  const title = paper ? paperName(paper) : 'Student preview';
  return (
    <Modal full title={title} onClose={onClose}>
      <div className="ca-preview-bar">
        <strong>Student preview</strong>
        <span>Nothing here is saved.</span>
        {!paper && (
          <label>
            Support level{' '}
            <select
              value={support}
              onChange={(e) => {
                setSupport(e.target.value as SupportLevel);
                setSlots({});
              }}
            >
              {Object.entries(SUPPORT_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        )}
        {paper && (
          <button
            className="ep-btn small"
            onClick={() => setSubmitted(!submitted)}
          >
            {submitted ? 'Back to answering' : 'Show marking'}
          </button>
        )}
        <button className="ep-btn small primary" onClick={onClose}>
          Close preview
        </button>
      </div>
        <Player
          key={support}
          title={title}
          ids={ids}
          items={items}
          contexts={contexts}
          mode={paper ? 'exam' : 'practice'}
          support={support}
          labels={paper ? labels(paper, items) : undefined}
          submitted={submitted}
          get={(id) => slots[id]}
          set={(id, slot) => setSlots((s) => ({ ...s, [id]: slot }))}
          flags={flags}
          onFlag={(id) =>
            setFlags((f) =>
              f.includes(id) ? f.filter((x) => x !== id) : [...f, id],
            )
          }
          onExit={onClose}
          exitLabel="Close"
        />
    </Modal>
  );
}
