// What a student can open from the help area beside one question.
import { useEffect, useState } from 'react';
import type { Extras, Item } from '../examprep/types';
import { useAdmin, type PageSummary, type TermRow } from './api';
import { Lines, plain, Select, Text } from './controls';

export function HelpFields({ item, set }: { item: Item; set: (p: Partial<Item>) => void }) {
  const { call, course } = useAdmin();
  const [pages, setPages] = useState<PageSummary[]>([]);
  const [terms, setTerms] = useState<TermRow[]>([]);
  useEffect(() => {
    let live = true;
    // Without them the fields still work: names are typed by hand.
    call<PageSummary[]>('pages', { course }).then((p) => live && setPages(p)).catch(() => {});
    call<TermRow[]>('terms', { course }).then((t) => live && setTerms(t)).catch(() => {});
    return () => {
      live = false;
    };
  }, [call, course]);
  const x = item.extras ?? {};
  const put = (patch: Extras) => {
    const next = Object.fromEntries(
      Object.entries({ ...x, ...patch }).filter(([, v]) => (Array.isArray(v) ? v.length : typeof v === 'object' ? v && Object.values(v).some(Boolean) : v)),
    ) as Extras;
    set({ extras: Object.keys(next).length ? next : undefined });
  };
  const spec = x.lesson?.spec || item.spec;
  const page = pages.find((p) => p.spec === spec);
  const places = page?.page?.places ?? (page?.page?.sections ?? []).map((s): [string, string] => [s, s]);
  const section = x.lesson?.section;
  const unknown = [...(x.terms ?? []), ...(x.define ?? [])].filter((t) => terms.length && !terms.some((y) => y.id === t));
  return (
    <section className="ca-panel ca-grid" aria-label="Help for students">
      <h3>Help for students</h3>
      <Select
        label="Lesson page"
        none={`This question’s point (${item.spec})`}
        value={x.lesson?.spec ?? ''}
        options={pages.map((p) => [p.spec, `${p.spec} ${p.title}`])}
        onChange={(s) => put({ lesson: s ? { spec: s } : undefined })}
      />
      <Select
        label="Section that opens"
        none="Best match"
        value={section ?? ''}
        options={section && !places.some((s) => s[0] === section) ? [...places, [section, section]] : places}
        onChange={(s) => put({ lesson: { ...x.lesson, section: s || undefined } })}
      />
      {page && !page.page && <p className="ca-note">There is no lesson page for {spec} yet. Add one in Lesson pages.</p>}
      {page?.page?.status === 'draft' && <p className="ca-note">The lesson page for {spec} is a draft, so students do not see it yet.</p>}
      <Lines
        label="Terminology beside the question"
        hint="One term ID per line. Terms in the wording are found without being listed."
        rows={2}
        {...plain}
        value={x.terms ?? []}
        onChange={(t) => put({ terms: t })}
      />
      <Lines
        label="Definitions shown with the feedback"
        hint="One term ID per line. The wording comes from Terminology."
        rows={2}
        {...plain}
        value={x.define ?? []}
        onChange={(t) => put({ define: t })}
      />
      {!!unknown.length && <p className="ca-note">Not in Terminology: {unknown.join(', ')}</p>}
      <Lines label="Flashcards to revise" hint="One card ID per line. Left empty, cards on the same point are used." rows={2} {...plain} value={x.cards ?? []} onChange={(c) => put({ cards: c })} />
      <Text label="Simpler example" hint="ID of an easier question. Left empty, one is chosen from the same point." value={x.simpler} onChange={(s) => put({ simpler: s.trim() || undefined })} />
      <Lines
        label="Older questions this one replaces"
        hint="One question ID per line. Quick Marks leaves them out once this question is published. Papers keep them."
        rows={2}
        {...plain}
        value={x.replaces ?? []}
        onChange={(r) => put({ replaces: r })}
      />
    </section>
  );
}
