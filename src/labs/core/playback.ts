import { useEffect, useRef, useState } from 'react';

/** Replays a recorded trace frame by frame. */
export function useFramePlayback(count: number, framesPerSecond: number, reduced: boolean) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let acc = 0;
    const step = (now: number) => {
      acc += ((now - last) / 1000) * framesPerSecond * (reduced ? 4 : 1);
      last = now;
      const n = Math.floor(acc);
      if (n > 0) {
        acc -= n;
        setI((v) => {
          const next = Math.min(count - 1, v + n);
          if (next >= count - 1) setPlaying(false);
          return next;
        });
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, count, framesPerSecond, reduced]);
  return { i: Math.min(i, Math.max(0, count - 1)), setI, playing, setPlaying };
}
