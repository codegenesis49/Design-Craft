// Anonymous usage counts. Off unless the site is built with
// VITE_USAGE_COUNTS=true. What is sent: how many pages were viewed, which
// tools were opened, and whether this browser is here for the first time
// today, this week and this month. What is never sent: who the person is,
// their sign-in, any id, a page address, or anything they typed.
import { useEffect } from 'react';

const SESSION = 'itcraft.usage';
const LAST_DAY = 'itcraft.usage.day';
const OFF = 'itcraft.usage.off';
const HALF_HOUR = 30 * 60_000;

export const usageEnabled = import.meta.env.VITE_USAGE_COUNTS === 'true';

const tools: [RegExp, string][] = [
  [/^\/(teacher|host)?\/?whiteboard/, 'whiteboard'],
  [/^\/(join-game|teacher\/itcraft-live)/, 'live'],
  [/^\/examprep\/.*flashcards/, 'flashcards'],
  [/^\/examprep/, 'examprep'],
  [/^\/systemscraft\/logic/, 'logiccraft'],
  [/^\/systemscraft/, 'systemscraft'],
  [/^\/networkcraft/, 'networkcraft'],
  [/^\/sqlcraft/, 'sqlcraft'],
  [/^\/formcraft/, 'formcraft'],
  [/^\/((designcraft|lab)(\/|$)|projects\/.)/, 'designcraft'],
  [/^\/codecraft/, 'codecraft'],
  [/^\/emerging/, 'iotcraft'],
  [/^\/(h\/|dashboard\/homework|teacher\/assignments)/, 'homework'],
  [/^\/project\//, 'projects'],
];
export const toolFor = (path: string) => tools.find(([p]) => p.test(path))?.[1];

/** Which "first visit this…" counts a visit on `today` adds. Dates are YYYY-MM-DD. */
export function firstVisits(last: string | null, today: string) {
  const monday = (d: string) => {
    const t = new Date(d + 'T00:00:00Z');
    t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
    return t.toISOString().slice(0, 10);
  };
  const known = !!last && /^\d{4}-\d\d-\d\d$/.test(last);
  return {
    day: last !== today,
    week: !known || monday(last!) !== monday(today),
    month: !known || last!.slice(0, 7) !== today.slice(0, 7),
  };
}

export function usageOptedOut() {
  try {
    return (
      (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true ||
      localStorage.getItem(OFF) === '1'
    );
  } catch {
    return true;
  }
}
export function setUsageOptOut(off: boolean) {
  if (off) {
    localStorage.setItem(OFF, '1');
    localStorage.removeItem(LAST_DAY);
    sessionStorage.removeItem(SESSION);
  } else localStorage.removeItem(OFF);
}

let views = 0;
let open: Record<string, number> = {};
let tool: string | undefined;
let seen = false; // a real key press, tap or click
let newSession = false;
let sends = 0;

export function countView(path: string) {
  views++;
  const next = toolFor(path);
  if (next && next !== tool) open[next] = (open[next] ?? 0) + 1;
  tool = next;
}

/** Everything counted since the last summary, or null when there is nothing. */
export function takeSummary(now = new Date()) {
  if (!views && !Object.keys(open).length) return null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(now);
  // Visitors are people who did something, so a page nobody touched adds none.
  const first = seen ? firstVisits(localStorage.getItem(LAST_DAY), today) : null;
  if (seen) localStorage.setItem(LAST_DAY, today);
  const summary = {
    ...(newSession && { session: true, seen }),
    ...(navigator.webdriver && { auto: true }),
    ...(first?.day && { day: true }),
    ...(first?.week && { week: true }),
    ...(first?.month && { month: true }),
    views,
    open,
  };
  views = 0;
  open = {};
  newSession = false;
  return summary;
}

function send() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || usageOptedOut() || sends >= 12) return;
  try {
    const payload = takeSummary();
    if (!payload) return;
    sends++;
    sessionStorage.setItem(SESSION, String(Date.now()));
    // The person's sign-in is deliberately left out, so a count can never be
    // matched to an account. keepalive lets it finish as the tab closes.
    void fetch(url + '/rest/v1/rpc/usage_ping', {
      method: 'POST',
      keepalive: true,
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload }),
    }).catch(() => {});
  } catch {
    /* counting must never get in the way of a lesson */
  }
}

export function useUsage(path: string) {
  useEffect(() => {
    if (usageEnabled && !usageOptedOut()) countView(path);
  }, [path]);
  useEffect(() => {
    if (!usageEnabled || usageOptedOut()) return;
    const last = Number(sessionStorage.getItem(SESSION) || 0);
    newSession = Date.now() - last > HALF_HOUR;
    const act = (e: Event) => {
      if (!e.isTrusted) return;
      seen = true;
      // The CyberCraft missions are separate pages, counted as they are opened.
      const link = e.type === 'click' && (e.target as Element | null)?.closest?.('a[href*="cybercraft/"]');
      if (link) open.cybercraft = (open.cybercraft ?? 0) + 1;
    };
    const hide = () => document.visibilityState === 'hidden' && send();
    window.addEventListener('click', act, true);
    window.addEventListener('keydown', act, true);
    window.addEventListener('pointerdown', act, true);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('click', act, true);
      window.removeEventListener('keydown', act, true);
      window.removeEventListener('pointerdown', act, true);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);
}
