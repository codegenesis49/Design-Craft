import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  classroom,
  classroomEnabled,
  useLearning,
  type Visitor,
} from './session';
export function Join() {
  const { start, client } = useLearning(),
    navigate = useNavigate();
  const [params] = useSearchParams(),
    [resume, setResume] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Visitor>();
  const [recovery, setRecovery] = useState('');
  if (recovery)
    return (
      <section>
        <h2>Save your private recovery code</h2>
        <p>
          Keep this code private. You’ll need it to resume your class on another
          device. Your local designs stay on this device.
        </p>
        <code>{recovery}</code>
        <button
          onClick={() => {
            if (pending) start(pending);
            navigate('/dashboard');
          }}
        >
          Open dashboard
        </button>
      </section>
    );
  return (
    <form
      key={String(resume)}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          const { ticket, person, nickname, className, recovery } =
            await classroom(
              client,
              resume ? 'resume' : 'join',
              Object.fromEntries(new FormData(e.currentTarget)),
            );
          const visitor = { id: person, nickname, ticket, className };
          if (recovery) {
            setPending(visitor);
            setRecovery(recovery);
          } else {
            start(visitor);
            navigate('/dashboard');
          }
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>{resume ? 'Resume your class' : 'Join your class'}</h2>
      {resume ? (
        <label>
          Private recovery code
          <input required type="password" name="recovery" autoComplete="off" />
        </label>
      ) : (
        <>
          <label>
            Class code
            <input
              required
              name="code"
              defaultValue={params.get('code') ?? ''}
            />
          </label>
          <label>
            Fictional nickname
            <input required name="nickname" maxLength={32} />
          </label>
        </>
      )}
      {(!client || !classroomEnabled) && (
        <p role="status">
          Class sessions are unavailable until school approval and setup are
          complete. You can still explore as a guest.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={!classroomEnabled || !client || busy}>
        {resume ? 'Resume session' : 'Join class'}
      </button>
      <button
        type="button"
        className="plain"
        onClick={() => {
          setResume(!resume);
          setError('');
        }}
      >
        {resume ? 'Join a new class' : 'Resume an existing session'}
      </button>
    </form>
  );
}
