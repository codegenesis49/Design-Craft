import { useId, useState, type ReactNode } from 'react';
import { BookOpen, GraduationCap, PenLine } from 'lucide-react';
import smartHome from '../platform/assets/iotcraft-smart-home.webp';

const reasons = [
  [BookOpen, 'Lessons and homework in one place.'],
  [PenLine, 'Live quizzes and whiteboards for the whole class.'],
  [GraduationCap, 'Practice for J277 and J836, with your results.'],
] as const;

/**
 * The frame around every account page: the form on the left, a picture and
 * what an account is for on the right. Small screens show the form only.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      {children}
      <aside aria-label="About ITCraft Lab accounts">
        <img src={smartHome} width={942} height={520} alt="" />
        <p className="auth-lead">Learn computing by building.</p>
        <ul>
          {reasons.map(([Icon, text]) => (
            <li key={text}>
              <Icon size={20} aria-hidden />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

/** A password box with a Show/Hide button. */
export function PasswordField({
  name,
  label,
  hint,
  minLength,
  autoComplete,
  autoFocus,
}: {
  name: string;
  label: string;
  hint?: string;
  minLength?: number;
  autoComplete: 'current-password' | 'new-password';
  autoFocus?: boolean;
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-box">
        <input
          required
          id={id}
          name={name}
          type={shown ? 'text' : 'password'}
          minLength={minLength}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={hint ? id + '-hint' : undefined}
        />
        <button type="button" onClick={() => setShown(!shown)}>
          {shown ? 'Hide' : 'Show'}{' '}
          <span className="sr-only">{label.toLowerCase()}</span>
        </button>
      </div>
      {hint && <small id={id + '-hint'}>{hint}</small>}
    </div>
  );
}
