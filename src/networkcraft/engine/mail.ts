// Apply email results to device state. The simulator decides whether
// sending or reading succeeded; only then are messages written. A failed
// attempt returns the topology unchanged.

import { updateDevice } from './devices';
import type { Outcome, Simulator } from './sim';
import type { EmailAccount, Topology } from './types';

export type MailResult = { outcome: Outcome; topology: Topology };

export const emptyAccount = (): EmailAccount => ({
  address: '',
  password: '',
  server: '',
  incoming: 'IMAP',
  inbox: [],
  sent: [],
});

/** Send with SMTP; on success the recipient's mailbox and the sender's Sent folder change. */
export function sendMail(
  topo: Topology,
  sim: Simulator,
  sourceId: string,
  msg: { to: string; subject: string; body: string },
): MailResult {
  const outcome = sim.sendMail(sourceId, msg);
  const d = outcome.delivered;
  if (!outcome.ok || !d) return { outcome, topology: topo };
  let t = updateDevice(topo, d.server, (s) => ({
    ...s,
    services: {
      ...s.services,
      mail: {
        ...s.services!.mail!,
        mailboxes: s.services!.mail!.mailboxes.map((b) =>
          b.user === d.user ? { ...b, mail: [...b.mail, d.mail] } : b,
        ),
      },
    },
  }));
  t = updateDevice(t, sourceId, (s) => ({
    ...s,
    email: { ...s.email!, sent: [...s.email!.sent, d.mail] },
  }));
  return { outcome, topology: t };
}

/**
 * Check mail. IMAP shows the server's copy (nothing removed). POP3 moves
 * the messages to this device and deletes them from the server.
 */
export function checkMail(
  topo: Topology,
  sim: Simulator,
  sourceId: string,
): MailResult {
  const outcome = sim.fetchMail(sourceId);
  if (!outcome.ok || !outcome.mail || !outcome.server)
    return { outcome, topology: topo };
  const { mail, server, user, protocol } = outcome;
  let t = updateDevice(topo, sourceId, (s) => {
    const kept =
      protocol === 'IMAP'
        ? s.email!.inbox.filter((m) => m.via === 'POP3')
        : s.email!.inbox;
    const known = new Set(kept.map((m) => m.id));
    return {
      ...s,
      email: {
        ...s.email!,
        inbox: [...kept, ...mail.filter((m) => !known.has(m.id))],
      },
    };
  });
  if (protocol === 'POP3')
    t = updateDevice(t, server, (s) => ({
      ...s,
      services: {
        ...s.services,
        mail: {
          ...s.services!.mail!,
          mailboxes: s.services!.mail!.mailboxes.map((b) =>
            b.user === user ? { ...b, mail: [] } : b,
          ),
        },
      },
    }));
  return { outcome, topology: t };
}
