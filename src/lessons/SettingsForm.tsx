import type { Settings } from './model';

/** How an activity behaves in class. Only the choices that apply are shown. */
export function SettingsForm({ settings: s, onChange, type, tasks = true, only }: { settings: Settings; onChange: (s: Settings) => void; type: string; tasks?: boolean; /** The editor sets the timer and who sees it elsewhere. */ only?: 'answers' }) {
  const set = (p: Partial<Settings>) => onChange({ ...s, ...p });
  const book = type === 'workbook';
  return (
    <div className="ls-fields">
      {tasks && (
        <>
          <label>When do pupils see the answers?
            <select value={s.answers ?? 'teacher'} onChange={(e) => set({ answers: e.target.value as Settings['answers'] })}>
              <option value="teacher">When I reveal them</option><option value="on_submit">As soon as they answer</option><option value="at_end">When the activity closes</option>
            </select></label>
          {!book && <label className="ls-tick"><input type="checkbox" checked={s.can_edit ?? true} disabled={s.answers === 'on_submit'} onChange={(e) => set({ can_edit: e.target.checked })} /> Pupils can change an answer after sending it</label>}
          <label className="ls-tick"><input type="checkbox" checked={!!s.autolock} onChange={(e) => set({ autolock: e.target.checked })} /> Lock answers when the timer ends</label>
          {!book && <label className="ls-tick"><input type="checkbox" checked={s.order === 'shuffle'} onChange={(e) => set({ order: e.target.checked ? 'shuffle' : 'set' })} /> Give each pupil the questions in a different order</label>}
          <label className="ls-tick"><input type="checkbox" checked={s.support === 'full'} onChange={(e) => set({ support: e.target.checked ? 'full' : 'none' })} /> Give support: word banks and sentence starters</label>
        </>
      )}
      {!only && <label className="ls-tick"><input type="checkbox" checked={!!s.autostart} onChange={(e) => set({ autostart: e.target.checked })} /> Start the timer as soon as this activity opens</label>}
      {!only && type !== 'do_now' && (
        <label>Who sees this activity?
          <select value={s.show ?? 'all'} onChange={(e) => set({ show: e.target.value as Settings['show'] })}>
            <option value="all">Pupils and the board</option><option value="projector">The board only</option><option value="teacher">Only me</option>
          </select></label>
      )}
    </div>
  );
}
