// Email Client app inside a virtual device. Sending uses SMTP; checking
// mail uses IMAP or POP3. Everything goes through the shared Simulator,
// and messages are only written when the simulator reports success.

import { useState } from 'react';
import type { Outcome, Simulator } from './engine/sim';
import type { Device, Mail, Topology } from './engine/types';
import { checkMail, emptyAccount, sendMail } from './engine/mail';
import { Field } from './forms';

export default function EmailApp({
  device,
  topology,
  sim,
  onChange,
  onTopology,
  onOutcome,
}: {
  device: Device;
  topology: Topology;
  sim: Simulator;
  onChange: (d: Device) => void;
  onTopology: (t: Topology) => void;
  onOutcome: (label: string, o: Outcome) => void;
}) {
  const account = device.email ?? emptyAccount();
  const ready = !!(account.address && account.server);
  const [tab, setTab] = useState<'inbox' | 'compose' | 'sent' | 'account'>(
    ready ? 'inbox' : 'account',
  );
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [reading, setReading] = useState<Mail | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const setAccount = (a: Partial<typeof account>) =>
    onChange({ ...device, email: { ...account, ...a } });

  function send() {
    const r = sendMail(topology, sim, device.id, { to, subject, body });
    onOutcome(`Email: ${device.name} sends to ${to}`, r.outcome);
    setStatus({ ok: r.outcome.ok, text: r.outcome.message });
    if (r.outcome.ok) {
      onTopology(r.topology);
      setTo('');
      setSubject('');
      setBody('');
    }
  }

  function check() {
    const r = checkMail(topology, sim, device.id);
    onOutcome(
      `Email: ${device.name} checks mail (${account.incoming})`,
      r.outcome,
    );
    setStatus({ ok: r.outcome.ok, text: r.outcome.message });
    if (r.outcome.ok) onTopology(r.topology);
  }

  const list = (mail: Mail[], sent = false) =>
    mail.length ? (
      <ul className="nc-fm-list" aria-label={sent ? 'Sent' : 'Inbox'}>
        {mail
          .slice()
          .reverse()
          .map((m) => (
            <li key={m.id}>
              <button
                className={reading?.id === m.id ? 'nc-fm-sel' : ''}
                onClick={() => setReading(m)}
              >
                <strong>{m.subject}</strong>{' '}
                <small>
                  {sent ? `to ${m.to}` : `from ${m.from}`}
                  {m.via ? ` · ${m.via}` : ''}
                </small>
              </button>
            </li>
          ))}
      </ul>
    ) : (
      <p className="nc-hint">
        {sent ? 'Nothing sent yet.' : 'No messages. Press Check mail.'}
      </p>
    );

  return (
    <div className="nc-email">
      <div className="nc-row" role="tablist" aria-label="Email">
        {(
          [
            ['inbox', 'Inbox'],
            ['compose', 'New email'],
            ['sent', 'Sent'],
            ['account', 'Account settings'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={`nc-btn ${tab === id ? 'nc-btn-primary' : ''}`}
            onClick={() => {
              setTab(id);
              setReading(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {status && (
        <p className={status.ok ? 'nc-ok' : 'nc-error'} role="status">
          {status.text}
        </p>
      )}
      {tab === 'inbox' && (
        <>
          <div className="nc-row">
            <button
              className="nc-btn nc-btn-primary"
              disabled={!ready}
              onClick={check}
            >
              Check mail ({account.incoming})
            </button>
            <span className="nc-meta">{account.address || 'No account'}</span>
          </div>
          {list(account.inbox)}
        </>
      )}
      {tab === 'sent' && list(account.sent, true)}
      {reading && (tab === 'inbox' || tab === 'sent') && (
        <div className="nc-file-view">
          <strong>{reading.subject}</strong>
          <p className="nc-meta">
            From {reading.from} to {reading.to}
          </p>
          <pre>{reading.body}</pre>
        </div>
      )}
      {tab === 'compose' && (
        <form
          className="nc-form"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <Field
            label="To"
            value={to}
            placeholder="ben@office.example"
            onChange={setTo}
          />
          <Field
            label="Subject"
            value={subject}
            mono={false}
            onChange={setSubject}
          />
          <label className="nc-field">
            <span>Message (fictional)</span>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <button
            className="nc-btn nc-btn-primary"
            type="submit"
            disabled={!ready || !to.trim()}
          >
            Send (SMTP)
          </button>
          {!ready && <p className="nc-hint">Set up the account first.</p>}
        </form>
      )}
      {tab === 'account' && (
        <div className="nc-form">
          <Field
            label="Email address"
            value={account.address}
            placeholder="amy@office.example"
            onChange={(address) =>
              setAccount({ address: address.trim().toLowerCase() })
            }
          />
          <Field
            label="Password (fictional)"
            value={account.password}
            onChange={(password) => setAccount({ password })}
          />
          <Field
            label="Mail server"
            value={account.server}
            placeholder="Mail-1 or 192.168.1.30"
            hint="The server that sends (SMTP) and stores (IMAP/POP3) your email."
            onChange={(server) => setAccount({ server: server.trim() })}
          />
          <label className="nc-field">
            <span>Incoming mail</span>
            <select
              value={account.incoming}
              onChange={(e) =>
                setAccount({ incoming: e.target.value as 'IMAP' | 'POP3' })
              }
            >
              <option value="IMAP">
                IMAP – read on the server (copies stay for every device)
              </option>
              <option value="POP3">
                POP3 – download to this device and remove from the server
              </option>
            </select>
          </label>
        </div>
      )}
    </div>
  );
}
