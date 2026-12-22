import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Mail } from 'lucide-react';

export const CONTACT_EMAIL = 'support@itcraftlab.uk';

/** The address as text, so it can be read and copied where no mail app is set up. */
function EmailActions() {
  const [status, setStatus] = useState('Copy address');
  return (
    <div className="contact-email">
      <a className="contact-address" href={'mailto:' + CONTACT_EMAIL}>
        <Mail size={20} aria-hidden /> {CONTACT_EMAIL}
      </a>
      <button
        type="button"
        className="action outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(CONTACT_EMAIL);
            setStatus('Copied');
          } catch {
            setStatus('Select the address to copy it');
          }
        }}
      >
        {status === 'Copied' ? (
          <Check size={16} aria-hidden />
        ) : (
          <Copy size={16} aria-hidden />
        )}
        <span role="status">{status}</span>
      </button>
    </div>
  );
}

export function ContactSection() {
  return (
    <section className="start-contact" aria-labelledby="contact-heading">
      <div>
        <h2 id="contact-heading">Contact us</h2>
        <p>
          Need help, found a problem or want to use ITCraft Lab with your
          school? Send us an email.
        </p>
      </div>
      <EmailActions />
    </section>
  );
}

export function ContactPage() {
  return (
    <section className="contact-page">
      <h1>Contact us</h1>
      <p>Email us about anything to do with ITCraft Lab.</p>
      <EmailActions />
      <h2>What to include</h2>
      <ul>
        <li>
          <strong>Something is not working:</strong> the tool and activity you
          were using, what happened, and your device and browser.
        </li>
        <li>
          <strong>Your account:</strong> the email address you signed up with.
          Never send us your password.
        </li>
        <li>
          <strong>Schools and teachers:</strong> your school and what you would
          like to do with your classes.
        </li>
        <li>
          <strong>Your personal information:</strong> read the{' '}
          <Link to="/privacy">privacy notice</Link> to see what you can ask for.
        </li>
      </ul>
    </section>
  );
}
