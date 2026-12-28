// Shared virtual device (desktop, laptop or phone screen) used by NetworkCraft
// and, as missions move into the app, CyberCraft. The look follows the
// CyberCraft analyst workstation: bezel frame, blue wallpaper, desktop
// shortcuts, a light taskbar with pinned apps and a system tray, and
// windowed apps. Apps are supplied by the caller, so each lab decides what
// the apps actually do.

import { onBackdrop } from '../backdrop';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import './virtual-device.css';

export type DeviceApp = {
  id: string;
  label: string;
  /** Emoji or small element shown as the shortcut glyph. */
  icon: ReactNode;
  render?: () => ReactNode;
  /** Shown instead of opening when the app is not available yet. */
  unavailable?: string;
  pinned?: boolean;
};

type Props = {
  title: string;
  subtitle?: string;
  status?: string;
  form?: 'desktop' | 'laptop' | 'phone';
  apps: DeviceApp[];
  initialApp?: string;
  tray?: ReactNode;
  onClose: () => void;
};

export default function VirtualDevice({
  title,
  subtitle,
  status,
  form = 'desktop',
  apps,
  initialApp,
  tray,
  onClose,
}: Props) {
  const [open, setOpen] = useState<string | null>(initialApp ?? null);
  const [notice, setNotice] = useState('');
  const dialog = useRef<HTMLDivElement>(null);
  const app = apps.find((a) => a.id === open);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      previous?.focus?.();
    };
  }, [onClose]);

  function launch(a: DeviceApp) {
    if (a.unavailable) {
      setNotice(`${a.label}: ${a.unavailable}`);
      return;
    }
    setNotice('');
    setOpen(a.id);
  }

  return (
    <div
      className="vd-backdrop"
      role="presentation"
      onMouseDown={(e) => onBackdrop(e) && onClose()}
    >
      <div
        className={`vd-shell vd-shell-${form}`}
        role="dialog"
        aria-modal="true"
        aria-label={`${title} virtual desktop`}
        tabIndex={-1}
        ref={dialog}
      >
        <div className="vd-toolbar">
          <span className="vd-session">REMOTE SESSION · {title}</span>
          {status && <span className="vd-status">{status}</span>}
          <button className="vd-close" onClick={onClose}>
            Close device ✕
          </button>
        </div>
        <div className={`vd-frame vd-${form}`}>
          <div className="vd-screen">
            <div className="vd-wallpaper">
              <div className="vd-shortcuts" role="list">
                {apps.map((a) => (
                  <button
                    key={a.id}
                    role="listitem"
                    className={`vd-shortcut ${a.unavailable ? 'vd-locked' : ''}`}
                    onClick={() => launch(a)}
                    title={
                      a.unavailable
                        ? `${a.label} (${a.unavailable})`
                        : `Open ${a.label}`
                    }
                  >
                    <span className="vd-glyph" aria-hidden="true">
                      {a.icon}
                    </span>
                    <span>{a.label}</span>
                    {a.unavailable && <span className="vd-soon">Soon</span>}
                  </button>
                ))}
              </div>
              <div className="vd-watermark">
                {title}
                {subtitle && (
                  <>
                    <br />
                    {subtitle}
                  </>
                )}
              </div>
              {notice && (
                <div className="vd-toast" role="status">
                  {notice}
                </div>
              )}
              {app?.render && (
                <section className="vd-window" aria-label={app.label}>
                  <header className="vd-whead">
                    <span>
                      <span aria-hidden="true">{app.icon}</span> {app.label}
                    </span>
                    <button
                      className="vd-wclose"
                      onClick={() => setOpen(null)}
                      aria-label={`Close ${app.label}`}
                    >
                      ✕
                    </button>
                  </header>
                  <div className="vd-wbody">{app.render()}</div>
                </section>
              )}
            </div>
            <div className="vd-taskbar">
              <span className="vd-start" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </span>
              <span className="vd-search">⌕ Search</span>
              <div className="vd-pins">
                {apps
                  .filter((a) => a.pinned)
                  .map((a) => (
                    <button
                      key={a.id}
                      className={`vd-pin ${open === a.id ? 'vd-pin-on' : ''}`}
                      onClick={() => launch(a)}
                      title={a.label}
                      aria-label={a.label}
                    >
                      {a.icon}
                    </button>
                  ))}
              </div>
              <span className="vd-tray">{tray}</span>
            </div>
          </div>
        </div>
        <p className="vd-help">
          Click an icon to open an app. Press Esc to close the device.
        </p>
      </div>
    </div>
  );
}
