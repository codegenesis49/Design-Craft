// First and last name, asked once for accounts made before names were kept.
import { useState, type FormEvent } from 'react';
import { useLearning } from '../learning/session';
import { homework, message } from './api';

export function NameForm({ onSaved }: { onSaved: () => unknown }) {
  const { client } = useLearning();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      await homework(client, 'set_name', Object.fromEntries(new FormData(e.currentTarget)));
      await onSaved();
    } catch (x) {
      setError(message(x));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="hw-card" onSubmit={save}>
      <h2>Add your name</h2>
      <p>Your teacher sees this name next to your work.</p>
      <label>First name<input name="first_name" required maxLength={40} autoComplete="given-name" /></label>
      <label>Last name<input name="last_name" required maxLength={40} autoComplete="family-name" /></label>
      {error && <p role="alert">{error}</p>}
      <button className="hw-btn primary" disabled={busy}>Save name</button>
    </form>
  );
}
