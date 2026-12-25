// One section of a Read and Learn page. The curriculum library and the lesson
// drawer in ExamPrep show the same thing.
import { Figure } from '../examprep/ui/Art';
import { ART } from './art';
import type { Content } from './model';

export type Section = { heading: string; text: string; table?: Content['table']; art?: string; code?: string };
export type TopicBody = { intro: string; sections: Section[]; vocab: [string, string][]; links: { title: string; url: string }[] };

export function TopicSection({ section: s }: { section: Section }) {
  const Art = s.art ? ART[s.art] : undefined;
  return (
    <section><h2>{s.heading}</h2>
      {s.text.split(/\n{2,}/).map((p, i) => p.startsWith('- ') ? <ul key={i}>{p.split('\n').map((l) => <li key={l}>{l.replace(/^- /, '')}</li>)}</ul> : <p key={i}>{p}</p>)}
      {s.code && <pre className="ls-code"><code>{s.code}</code></pre>}
      {s.art && <figure className="ls-art">{Art ? <Art /> : <Figure name={s.art} />}</figure>}
      {s.table && <div className="hw-scroll"><table><thead><tr>{s.table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{s.table.rows.map((r, i) => <tr key={i}>{r.map((c, n) => <td key={n}>{c}</td>)}</tr>)}</tbody></table></div>}</section>
  );
}
