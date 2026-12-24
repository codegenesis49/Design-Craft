import { useId } from 'react';

// Every nickname gets its own original character, worked out from the letters,
// so the teacher's screen and the pupil's screen match with nothing to store.
const COLOURS = [
  ['#ff8fab', '#d6336c'],
  ['#ffc078', '#e8590c'],
  ['#ffe066', '#e0a100'],
  ['#8ce99a', '#2b8a3e'],
  ['#7ce7dc', '#0c8599'],
  ['#8ec5ff', '#1c6fd6'],
  ['#b9b4ff', '#5f3dc4'],
  ['#eebefa', '#ae3ec9'],
];
const BODIES = [
  'M50 16c25 0 34 18 34 40 0 24-11 34-34 34S16 80 16 56c0-22 9-40 34-40z',
  'M30 20h40c9 0 14 5 14 14v40c0 9-5 14-14 14H30c-9 0-14-5-14-14V34c0-9 5-14 14-14z',
  'M50 14c22 0 32 16 32 38v36l-10.7-7-10.6 7L50 81l-10.7 7-10.6-7L18 88V52c0-22 10-38 32-38z',
  'M20 12l17 11c8-2 18-2 26 0l17-11c4 12 6 28 6 42 0 24-14 35-36 35S14 78 14 54c0-14 2-30 6-42z',
  'M50 12l31 18c3 2 5 5 5 9v26c0 4-2 7-5 9L50 91 19 74c-3-2-5-5-5-9V39c0-4 2-7 5-9z',
];

/** Same result for the same nickname, whatever the capitals or extra spaces. */
export function critterFor(nickname: string) {
  let h = 2166136261;
  for (const c of nickname.trim().replace(/\s+/g, ' ').toLowerCase())
    h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  const take = (n: number) => {
    const v = h % n;
    h = Math.floor(h / n);
    return v;
  };
  return { colour: take(8), body: take(5), eyes: take(4), mouth: take(4), top: take(6), spots: take(2) };
}

export function Critter({ name, size = 48 }: { name: string; size?: number }) {
  const id = useId();
  const c = critterFor(name);
  const [light, dark] = COLOURS[c.colour];
  const ink = '#241a38';
  return (
    <svg className="critter" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx=".35" cy=".25" r=".95">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      </defs>
      {c.top === 0 && (
        <g stroke={ink} strokeWidth="3" fill="#ffd43b">
          <path d="M50 18V7" />
          <circle cx="50" cy="6" r="4.5" stroke="none" />
        </g>
      )}
      {c.top === 1 && <path d="M43 18c-9-14-19-9-17-2 6-1 10 1 12 5zm14 0c9-14 19-9 17-2-6-1-10 1-12 5z" fill={dark} />}
      <path d={BODIES[c.body]} fill={`url(#${id})`} />
      {c.spots === 1 && (
        <g fill="#fff" opacity=".3">
          <circle cx="29" cy="72" r="4" />
          <circle cx="38" cy="79" r="3" />
          <circle cx="71" cy="73" r="4.5" />
        </g>
      )}
      <ellipse cx="36" cy="29" rx="9" ry="4.5" fill="#fff" opacity=".45" transform="rotate(-24 36 29)" />
      {c.eyes === 0 &&
        [36, 64].map((x) => (
          <g key={x}>
            <circle cx={x} cy="50" r="10" fill="#fff" />
            <circle cx={x + 1.5} cy="51" r="5.5" fill={ink} />
            <circle cx={x + 3.5} cy="48.5" r="1.8" fill="#fff" />
          </g>
        ))}
      {c.eyes === 1 && (
        <g>
          <circle cx="50" cy="48" r="15" fill="#fff" />
          <circle cx="51" cy="50" r="8" fill={ink} />
          <circle cx="54" cy="46" r="2.5" fill="#fff" />
        </g>
      )}
      {c.eyes === 2 && (
        <g>
          <rect x="24" y="39" width="52" height="21" rx="10" fill={ink} />
          <circle cx="38" cy="49.5" r="4.5" fill="#7cf5d4" />
          <circle cx="62" cy="49.5" r="4.5" fill="#7cf5d4" />
        </g>
      )}
      {c.eyes === 3 && (
        <g fill={ink}>
          <ellipse cx="37" cy="50" rx="5" ry="7" />
          <ellipse cx="63" cy="50" rx="5" ry="7" />
          <circle cx="39" cy="47" r="2" fill="#fff" />
          <circle cx="65" cy="47" r="2" fill="#fff" />
        </g>
      )}
      {c.mouth === 0 && <path d="M40 67q10 10 20 0" fill="none" stroke={ink} strokeWidth="3.5" strokeLinecap="round" />}
      {c.mouth === 1 && <path d="M38 66h24q-2 13-12 13T38 66z" fill={ink} />}
      {c.mouth === 2 && (
        <g>
          <path d="M39 67h22" stroke={ink} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M44 67h6v6h-6z" fill="#fff" />
        </g>
      )}
      {c.mouth === 3 && <ellipse cx="50" cy="70" rx="5" ry="6" fill={ink} />}
      {c.top === 2 && (
        <g>
          <path d="M28 25q22-22 44 0z" fill="#4054d8" />
          <path d="M66 22q16 0 19 7-9 1-19-3z" fill="#2f3fae" />
        </g>
      )}
      {c.top === 3 && <path d="M34 20l-3-15 10 8 9-11 9 11 10-8-3 15q-16-6-32 0z" fill="#ffd43b" stroke="#c98a00" strokeWidth="1.5" />}
      {c.top === 4 && (
        <g>
          <path d="M18 48C18 6 82 6 82 48" fill="none" stroke={ink} strokeWidth="5" />
          <rect x="9" y="42" width="13" height="20" rx="6" fill="#ff6b6b" />
          <rect x="78" y="42" width="13" height="20" rx="6" fill="#ff6b6b" />
        </g>
      )}
    </svg>
  );
}
