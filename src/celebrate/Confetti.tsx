import { useEffect, useRef } from 'react';
import { useReducedMotion } from './motion';

const COLOURS = ['#fbbf24', '#f472b6', '#60a5fa', '#34d399', '#a78bfa', '#fb923c'];
// Some pieces are bits and brackets, so the confetti belongs to a computing site.
const GLYPHS = ['0', '1', '{ }', '< >', ';'];

/** A few seconds of falling confetti over the page. Never catches clicks. */
export default function Confetti({
  pieces = 120,
  delay = 0,
}: {
  pieces?: number;
  delay?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext('2d');
    if (!canvas || !c || reduced) return;
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * scale;
    canvas.height = h * scale;
    c.scale(scale, scale);
    c.textAlign = 'center';
    const bits = Array.from({ length: pieces }, (_, i) => {
      const left = i % 2 === 0;
      return {
        x: left ? -10 : w + 10,
        y: h * (0.45 + Math.random() * 0.25),
        vx: (left ? 1 : -1) * w * (0.15 + Math.random() * 0.6),
        vy: -h * (0.5 + Math.random() * 0.75),
        turn: Math.random() * 6,
        spin: (Math.random() - 0.5) * 10,
        size: 8 + Math.random() * 8,
        colour: COLOURS[i % COLOURS.length],
        glyph: i % 4 === 0 ? GLYPHS[(i / 4) % GLYPHS.length] : '',
      };
    });
    const start = performance.now() + delay;
    let last = start;
    let id = 0;
    const draw = (now: number) => {
      if (now < start) {
        id = requestAnimationFrame(draw);
        return;
      }
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      c.clearRect(0, 0, w, h);
      c.globalAlpha = Math.max(0, Math.min(1, (4200 - (now - start)) / 900));
      for (const b of bits) {
        b.vy += h * 1.1 * dt;
        b.vx *= 1 - 0.9 * dt;
        b.vy = Math.min(b.vy, h * 0.38);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.turn += b.spin * dt;
        c.save();
        c.translate(b.x, b.y);
        c.rotate(b.turn * 0.5);
        c.fillStyle = b.colour;
        if (b.glyph) {
          c.font = `800 ${b.size * 1.7}px ui-monospace, Menlo, monospace`;
          c.fillText(b.glyph, 0, 0);
        } else {
          c.scale(1, Math.cos(b.turn));
          c.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66);
        }
        c.restore();
      }
      if (now - start < 4200) id = requestAnimationFrame(draw);
      else c.clearRect(0, 0, w, h);
    };
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [pieces, delay, reduced]);
  return reduced ? null : <canvas ref={ref} className="confetti" aria-hidden="true" />;
}
