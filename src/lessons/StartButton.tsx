// Start a lesson: choose the class once, then teach.
import { useState } from 'react';
import { Play } from 'lucide-react';
import { useClasses, useStart } from './start';
import { Dialog, Note } from './ui';

const LAST = 'itcraft.donow.class';
export function StartButton({ lesson, before, make, classId, planItem, slot, label = 'Start lesson', primary = false }: {
  lesson: string; before?: () => Promise<boolean>; /** Saves it first and gives its ID. */ make?: () => Promise<string | undefined>;
  classId?: string; planItem?: string; /** Its place in the timetable. */ slot?: string; label?: string; primary?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const { start, busy, error } = useStart();
  const go = async (id?: string) => {
    if (before && !(await before())) return;
    const made = make ? await make() : lesson;
    if (made) await start(made, id, planItem, slot);
  };
  return (
    <>
      <button type="button" className={primary ? 'action primary' : 'hw-btn primary'} disabled={busy} onClick={() => (classId ? void go(classId) : setAsking(true))}><Play size={16} /> {busy ? 'Starting…' : label}</button>
      {classId && error && <Note note={{ text: error, bad: true }} />}
      {asking && <Choose busy={busy} error={error} onClose={() => setAsking(false)} onStart={go} />}
    </>
  );
}
function Choose({ busy, error, onClose, onStart }: { busy: boolean; error: string; onClose: () => void; onStart: (id?: string) => Promise<void> }) {
  const { data: classes, error: failed } = useClasses();
  const [picked, setPicked] = useState<string>();
  const last = localStorage.getItem(LAST);
  const id = picked ?? classes?.find((c) => c.id === last)?.id ?? classes?.[0]?.id ?? '';
  return (
    <Dialog title="Start lesson" onClose={onClose}>
      <Note note={error || failed ? { text: error || failed, bad: true } : undefined} />
      <label>Which class?<select value={id} disabled={!classes} onChange={(e) => setPicked(e.target.value)}>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="">No class (join with a code)</option></select></label>
      <p>Pupils in the class see <b>Join live lesson</b> on their dashboard. The board and pupil screens follow you.</p>
      <p className="hw-chips"><button type="button" className="action primary" disabled={busy || !classes} onClick={() => { if (id) localStorage.setItem(LAST, id); void onStart(id || undefined); }}><Play size={16} /> {busy ? 'Starting…' : 'Start'}</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
