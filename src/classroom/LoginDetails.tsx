// Account settings for a student who joined with a class code.
import { Link } from 'react-router-dom';
import { LoginId, usePlaces } from '../auth/ClassAccount';
import { useLearning } from '../learning/session';

export default function LoginDetails() {
  const { client, user } = useLearning();
  const { me, error } = usePlaces(client, user);
  if (!me?.login_id) return <p role="status">{error || 'Loading your login ID…'}</p>;
  return (
    <>
      <LoginId id={me.login_id} />
      <p>Sign in with this and your password on any computer. To change your password, ask your teacher for a reset code, then <Link to="/reset-code">use it here</Link>. Your teacher can also correct your name.</p>
    </>
  );
}
