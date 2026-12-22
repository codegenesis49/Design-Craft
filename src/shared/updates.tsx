// Keeps the site usable for a tab that was open while a new version was
// published. Each version has its own file names, so the old tab can ask for a
// part that no longer exists. Only that part is replaced by a short message;
// the rest of the page, and any work on it, stays as it is.
import {
  Component,
  lazy,
  useEffect,
  useState,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from 'react';

const RELOADED = 'itcraft.updated';

/** The main script named by a copy of index.html. */
export const mainScript = (html: string) =>
  /<script[^>]+src="[^"]*?(assets\/index-[\w-]+\.js)"/.exec(html)?.[1] ?? null;

/** 'new': a newer version is published. 'same': this is it. 'offline': no answer. */
export async function checkVersion(
  current = mainScript(document.documentElement.outerHTML),
): Promise<'new' | 'same' | 'offline'> {
  try {
    const r = await fetch(new URL('index.html', document.baseURI), { cache: 'no-store' });
    const published = r.ok ? mainScript(await r.text()) : null;
    if (!published || !current) return 'offline';
    return published === current ? 'same' : 'new';
  } catch {
    return 'offline';
  }
}

/** Asks the page's own "leave site?" handlers whether work would be lost. */
export function hasUnsavedWork() {
  const e = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
}

/** Allows one automatic reload for each version this tab has run. */
export function mayReload(from: string | null) {
  try {
    if (!from || sessionStorage.getItem(RELOADED) === from) return false;
    sessionStorage.setItem(RELOADED, from);
    return sessionStorage.getItem(RELOADED) === from;
  } catch {
    return false; // without a record of the last reload, never reload alone
  }
}

function Unavailable({ auto }: { auto: boolean }) {
  const [state, setState] = useState<'checking' | 'new' | 'same' | 'offline'>('checking');
  useEffect(() => {
    let active = true;
    void checkVersion().then((found) => {
      if (!active) return;
      if (
        auto &&
        found === 'new' &&
        !hasUnsavedWork() &&
        mayReload(mainScript(document.documentElement.outerHTML))
      )
        window.location.reload();
      else setState(found);
    });
    return () => {
      active = false;
    };
  }, [auto]);
  if (state === 'checking') return <p role="status">Loading…</p>;
  return (
    <section className="update-notice" role="alert">
      <h2>{state === 'new' ? 'ITCraft Lab has been updated' : 'This part did not load'}</h2>
      <p>
        {state === 'new'
          ? 'Refresh to open this part. Save or copy anything you are still working on first.'
          : 'Check your internet connection, then refresh. Save or copy anything you are still working on first.'}
      </p>
      <button type="button" onClick={() => window.location.reload()}>
        Refresh
      </button>
    </section>
  );
}

type Loader<T> = () => Promise<{ default: T }>;
// A second try covers a brief network drop. Browsers may remember a failed
// module, in which case it fails again and the message is shown.
const attempt = <T,>(load: Loader<T>) =>
  load().catch(() => new Promise<void>((r) => setTimeout(r, 800)).then(load));

/** React.lazy for a whole page. May refresh by itself, once, after an update. */
export const lazyPage = <T extends ComponentType<any>>(load: Loader<T>) =>
  lazy<T>(() =>
    attempt(load).catch(() => ({ default: (() => <Unavailable auto />) as unknown as T })),
  );

/** React.lazy for a part of a page. Never refreshes by itself. */
export const lazyPart = <T extends ComponentType<any>>(load: Loader<T>) =>
  lazy<T>(() =>
    attempt(load).catch(() => ({ default: (() => <Unavailable auto={false} />) as unknown as T })),
  );

/** Shows a way back instead of a blank page when something unexpected breaks. */
export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    // Stays in this browser's console. Nothing is sent anywhere.
    console.error(error, info.componentStack);
  }
  componentDidMount() {
    window.addEventListener('hashchange', this.reset);
  }
  componentWillUnmount() {
    window.removeEventListener('hashchange', this.reset);
  }
  reset = () => this.state.failed && this.setState({ failed: false });
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="update-notice" role="alert">
        <h2>Something went wrong on this page</h2>
        <p>Work that was already saved has not been removed. Refresh to try again.</p>
        <button type="button" onClick={() => window.location.reload()}>
          Refresh
        </button>{' '}
        <a href="#/">Go to the start page</a>
      </section>
    );
  }
}
