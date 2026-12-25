import { ColourMenu } from '../reading/colour';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Moon, PenLine, Sun } from 'lucide-react';
import qrcode from 'qrcode-generator';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';

export function Logo({ to = '/whiteboard' }: { to?: string }) {
  return (
    <Link className="wb-logo" to={to} aria-label="Digital Whiteboard home">
      <span className="wb-logo-mark" aria-hidden>
        <PenLine size={18} />
      </span>
      <span>Digital Whiteboard</span>
    </Link>
  );
}

/** A question. A long scenario in front of it is set smaller, so both fit. */
export function QuestionText({
  text,
  mark = (t) => t,
}: {
  text: string;
  mark?: (text: string) => ReactNode;
}) {
  const cut = text.length > 160 ? text.lastIndexOf('\n\n') : -1;
  if (cut < 0) return <>{mark(text)}</>;
  return (
    <>
      <span className="wb-context">{mark(text.slice(0, cut).trim())}</span>
      {mark(text.slice(cut).trim())}
    </>
  );
}

type Theme = 'light' | 'dark';
// Full-screen whiteboard pages share the ITCraft Lab theme preference.
export function useWhiteboardTheme() {
  const [value, setValue] = useState<Theme>(() => {
    try {
      const stored = JSON.parse(
        localStorage.getItem('itcraft.theme') || 'null',
      );
      if (stored === 'light' || stored === 'dark') return stored;
    } catch {
      /* fall through */
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  });
  useEffect(() => {
    try {
      localStorage.setItem('itcraft.theme', JSON.stringify(value));
    } catch {
      /* the page still works */
    }
  }, [value]);
  return { value, toggle: () => setValue(value === 'dark' ? 'light' : 'dark') };
}

export function ThemeButton({
  value,
  toggle,
}: {
  value: Theme;
  toggle: () => void;
}) {
  return (
    <>
      <ColourMenu
        className="wb-btn icon"
        size={18}
        dark={value === 'dark'}
        onPick={toggle}
      />
      <button
        className="wb-btn icon"
        onClick={toggle}
        aria-label={value === 'dark' ? 'Use light mode' : 'Use dark mode'}
        title={value === 'dark' ? 'Light mode' : 'Dark mode'}
      >
        {value === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      </button>
    </>
  );
}

export function QrCode({ text, size = 240 }: { text: string; size?: number }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }, [text]);
  return (
    <div
      className="wb-qr"
      style={{ width: size, height: size }}
      role="img"
      aria-label="QR code for the join link"
      // The SVG is generated locally from our own join link.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function timeAgo(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
