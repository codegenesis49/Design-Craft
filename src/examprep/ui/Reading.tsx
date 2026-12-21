// Reading support for dyslexic and less confident readers: read a question
// aloud with the browser's own speech, and a reading ruler that follows the
// pointer or keyboard focus so one line stands out at a time.
import { useEffect, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';

const canSpeak = () =>
  typeof window !== 'undefined' && 'speechSynthesis' in window;

export function ReadAloud({
  text,
  label = 'Read aloud',
}: {
  text: string;
  label?: string;
}) {
  const [speaking, setSpeaking] = useState(false);
  useEffect(
    () => () => {
      if (canSpeak()) window.speechSynthesis.cancel();
    },
    [text],
  );
  if (!canSpeak()) return null;
  const toggle = () => {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-GB';
    u.rate = 0.9;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(u);
  };
  return (
    <button
      type="button"
      className={'ep-tool' + (speaking ? ' on' : '')}
      aria-pressed={speaking}
      onClick={toggle}
    >
      {speaking ? (
        <Square size={16} aria-hidden="true" />
      ) : (
        <Volume2 size={16} aria-hidden="true" />
      )}
      {speaking ? 'Stop reading' : label}
    </button>
  );
}

export function ReadingRuler() {
  const [y, setY] = useState<number | null>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => setY(e.clientY);
    const focus = (e: FocusEvent) => {
      const r = (e.target as HTMLElement)?.getBoundingClientRect?.();
      if (r) setY(r.top + r.height / 2);
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('focusin', focus);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('focusin', focus);
    };
  }, []);
  if (y === null) return null;
  return (
    <div className="ep-ruler" aria-hidden="true">
      <div className="ep-ruler-top" style={{ height: Math.max(0, y - 28) }} />
      <div className="ep-ruler-bottom" style={{ top: y + 28 }} />
    </div>
  );
}

/** Plain text of a question for reading aloud. */
export function speakable(parts: (string | undefined | false)[]) {
  return parts.filter(Boolean).join('. ').replace(/\s+/g, ' ');
}
