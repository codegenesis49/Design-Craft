// Who may use ExamPrep: everyone, or people with an account. The database
// keeps the answer (qbank.settings) and applies it to every question.
import { useEffect, useState } from 'react';
import { expireBank } from '../examprep/content/remote';
import { useAdmin } from './api';

export function Access() {
  const { client, say } = useAdmin();
  const [open, setOpen] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    // Before the migration there is no switch, so nothing is shown.
    void client.rpc('examprep_access').then(({ data }) => live && data && setOpen((data as { open: boolean }).open));
    return () => {
      live = false;
    };
  }, [client]);
  if (open === undefined) return null;
  const change = async (next: boolean) => {
    setBusy(true);
    const { data, error } = await client.rpc('examprep_access', { open: next });
    setBusy(false);
    if (error) return say('That was not saved. Try again.', true);
    setOpen((data as { open: boolean }).open);
    expireBank();
    say(next ? 'ExamPrep is open to everyone.' : 'ExamPrep now needs an account.');
  };
  return (
    <label className="ca-access">
      <input type="checkbox" checked={open} disabled={busy} onChange={(e) => void change(e.target.checked)} />
      <span><b>Open ExamPrep to everyone, without an account</b>
        <small>{open ? 'Visitors can use every published question, practice paper and flashcard, with no daily limit.' : 'Questions, papers and flashcards need an account. Pupils can open 150 different questions a day. Work you set has no limit.'}</small></span>
    </label>
  );
}
