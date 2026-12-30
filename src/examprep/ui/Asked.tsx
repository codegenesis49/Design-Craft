// The words of a question. Facts that belong to this question only are normal
// text; what the student has to do is bold. Every word the author wrote is
// shown, in the order they wrote it.

const COMMANDS = 'add|analyse|annotate|calculate|choose|circle|classify|compare|complete|convert|create|decide|define|describe|design|discuss|draw|evaluate|explain|fill|give|group|identify|justify|label|link|list|match|name|order|outline|pick|place|put|recommend|select|show|sketch|sort|state|suggest|tick|use|write';
const STARTS = new RegExp(`^(?:${COMMANDS}|what|which|who|why|how|when|where)\\b`, 'i');

export type Split = { facts: string[]; lead: string; ask: string };
/** Where the asking starts. When that is not clear, the whole last paragraph is the question. */
export function splitPrompt(text: string): Split {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  // A list or table under the question belongs to it.
  let at = paragraphs.length - 1;
  while (at > 0 && !asks(paragraphs[at]) && paragraphs.slice(0, at).some(asks)) at--;
  const last = paragraphs.slice(at).join('\n\n');
  const start = asking(last);
  return { facts: paragraphs.slice(0, at), lead: last.slice(0, start).trim(), ask: last.slice(start).trim() || last };
}
/** Sentences, without breaking "e.g. this" or "2.5". */
const sentences = (p: string) => [...p.matchAll(/(?:^|(?<=[.!?:]["”’)]?\s+))(?=["“(]?[A-Z])/g)].map((m) => m.index!);
function asking(p: string): number {
  for (const i of sentences(p)) {
    const rest = p.slice(i);
    if (STARTS.test(rest) || /^[^.!?]*\?/.test(rest)) return i;
  }
  return 0;
}
const asks = (p: string) => sentences(p).some((i) => STARTS.test(p.slice(i)) || /^[^.!?]*\?/.test(p.slice(i)));

export function Asked({ text, number }: { text: string; number?: string }) {
  const { facts, lead, ask } = splitPrompt(text);
  return (
    <>
      {facts.map((f, i) => <p key={i} className="ep-q-fact">{f}</p>)}
      {lead && <p className="ep-q-fact">{lead}</p>}
      <h2 className="ep-q-ask">{number && <span className="ep-sr">Question {number}. </span>}{ask}</h2>
    </>
  );
}
