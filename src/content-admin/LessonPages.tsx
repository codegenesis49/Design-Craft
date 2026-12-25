// Read and Learn pages, one for each point of the specification, and a check
// that every question has reading, hints and flashcards behind it.
import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, History as HistoryIcon, Plus, Trash2 } from 'lucide-react';
import { LessonQuestions, LessonTerms, slug, TopicSections, type Section } from '../lessons/TopicBody';
import '../lessons/read.css';
import { reason, useAdmin, type PageRow, type PageSummary, type TermRow } from './api';
import { BlockList } from './Blocks';
import { Area, Check, discard, Lines, locked, Modal, plain, Select, StatusPill, Text, useUnsaved } from './controls';
import { HistoryPanel } from './History';
import { useFigureOptions } from './kinds';

type Row = { unit: string; spec: string };
/** Drafts a page is made of are published with it. */
type Published = { questions?: number; terms?: number; activities?: number };
const withIt = (r: Published) => {
  const list = ([['questions', 'question'], ['terms', 'term'], ['activities', 'DesignCraft activity']] as const).flatMap(([k, name]) => (r[k] ? [`${r[k]} ${r[k] === 1 ? name : name === 'DesignCraft activity' ? 'DesignCraft activities' : name + 's'}`] : []));
  return list.length ? ` Published with it: ${list.join(', ')}.` : '';
};
export function LessonPages({ open }: { open?: string }) {
  const { call, course, say } = useAdmin();
  const [rows, setRows] = useState<PageSummary[]>();
  const [error, setError] = useState('');
  const [gaps, setGaps] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [edit, setEdit] = useState<PageRow>();
  const load = useCallback(async () => {
    try {
      setRows(await call<PageSummary[]>('pages', { course }));
      setError('');
    } catch (e) {
      setError(reason(e));
    }
  }, [call, course]);
  const show = useCallback(
    async ({ unit, spec }: Row, title = '') => {
      try {
        const p = await call<PageRow | null>('page', { unit, spec });
        setEdit(p ?? { unit, spec, title, body: { intro: '', sections: [{ heading: '', text: '', blocks: [] }], vocab: [], links: [] }, guidance: {}, status: 'draft', version: 0 });
      } catch (e) {
        setError(reason(e));
      }
    },
    [call],
  );
  useEffect(() => {
    setRows(undefined);
    setPicked([]);
    void load();
  }, [load]);
  useEffect(() => {
    if (open?.includes('/')) void show({ unit: open.split('/')[0], spec: open.split('/')[1] });
  }, [open, show]);
  async function publish(to: 'draft' | 'published') {
    try {
      const r = await call<Published & { changed: number }>('set_page_status', { ids: picked, status: to });
      say(`${r.changed} ${r.changed === 1 ? 'page is' : 'pages are'} now ${to === 'published' ? 'published' : 'hidden from students'}.${withIt(r)}`);
      setPicked([]);
      await load();
    } catch (e) {
      setError(reason(e));
    }
  }
  const missing = (r: PageSummary) => [
    !r.page && 'No lesson page',
    r.page?.status === 'draft' && 'Lesson page is a draft',
    r.broken.length && `${r.broken.length} questions open a section that is not on the page: ${r.broken.join(', ')}`,
    r.unhinted && `${r.unhinted} questions have no hint`,
    !r.cards && 'No flashcards',
  ].filter(Boolean) as string[];
  const shown = rows?.filter((r) => !gaps || missing(r).length);
  const key = (r: Row) => r.unit + '/' + r.spec;
  return (
    <>
      <div className="ca-head">
        <h2>Lesson pages</h2>
      </div>
      <p>“Read the lesson” beside a question opens the section named here. Points with something missing are marked.</p>
      {error && <p className="ca-alert" role="alert">{error}</p>}
      {!rows && !error && <p role="status">Loading lesson pages…</p>}
      {rows && (
        <div className="ca-bar">
          <Check label="Only show points with something missing" checked={gaps} onChange={setGaps} />
          <span className="ca-push" />
          <button className="ep-btn small" onClick={() => setPicked(picked.length ? [] : shown!.filter((r) => r.page).map(key))}>{picked.length ? 'Clear selection' : 'Select all shown'}</button>
          <button className="ep-btn small primary" disabled={!picked.length} onClick={() => void publish('published')}>Publish {picked.length || ''}</button>
          <button className="ep-btn small" disabled={!picked.length} onClick={() => void publish('draft')}>Unpublish</button>
        </div>
      )}
      <ul className="ca-list">
        {shown?.map((r) => (
          <li key={key(r)} className="ca-pick">
            <input type="checkbox" disabled={!r.page} aria-label={'Select ' + r.spec} checked={picked.includes(key(r))} onChange={(e) => setPicked(e.target.checked ? [...picked, key(r)] : picked.filter((x) => x !== key(r)))} />
            <button className="ca-open" onClick={() => void show(r, r.title)}>
              <strong>{r.spec} {r.page?.title ?? r.title}</strong> {r.page ? <StatusPill status={r.page.status} /> : <span className="ca-pill draft">Not written</span>}
              <small>{r.questions} published questions · {r.cards} flashcards · {r.terms} terms{r.page ? ` · ${r.page.sections.length} sections` : ''}</small>
              {missing(r).map((m) => <small key={m} className="ca-missing">{m}</small>)}
            </button>
          </li>
        ))}
      </ul>
      {edit && <PageEditor key={key(edit) + edit.version} page={edit} onClose={() => setEdit(undefined)} onSaved={async () => { setEdit(undefined); await load(); }} />}
    </>
  );
}

const cells = { read: (s: string) => s.split('|').map((x) => x.trim()), write: (v: string[]) => v.join(' | ') };
const pair = { read: (s: string): [string, string] => { const [a, ...b] = s.split('|'); return [a.trim(), b.join('|').trim()]; }, write: (v: [string, string]) => v.join(' | ') };
const guide = (g: PageRow['guidance'], k: string) => (Array.isArray(g[k]) ? (g[k] as string[]) : []);

function PageEditor({ page, onClose, onSaved }: { page: PageRow; onClose: () => void; onSaved: () => Promise<void> }) {
  const { call, say } = useAdmin();
  const figures = useFigureOptions();
  const [p, setP] = useState(page);
  const [preview, setPreview] = useState(false);
  const [history, setHistory] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(p) !== JSON.stringify(page);
  useUnsaved(dirty);
  const body = (b: Partial<PageRow['body']>) => setP({ ...p, body: { ...p.body, ...b } });
  const list = p.body.sections;
  const [terms, setTerms] = useState<TermRow[]>([]);
  const { course } = useAdmin();
  useEffect(() => {
    let live = true;
    call<TermRow[]>('terms', { course }).then((t) => live && setTerms(t)).catch(() => {});
    return () => {
      live = false;
    };
  }, [call, course]);
  const put = (i: number, s: Partial<Section>) => body({ sections: list.map((x, n) => (n === i ? { ...x, ...s } : x)) });
  const move = (i: number, by: number) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    body({ sections: next });
  };
  async function save(status: PageRow['status']) {
    setBusy(true);
    setError('');
    try {
      // A section keeps the ID it was given first, so links survive a new heading.
      const used = new Set(list.flatMap((s) => s.id ?? []));
      const sections = list.map((s) => {
        if (s.id || !s.blocks) return s;
        let id = slug(s.heading) || 'section';
        for (let n = 2; used.has(id); n++) id = `${slug(s.heading) || 'section'}-${n}`;
        used.add(id);
        return { id, ...s };
      });
      await call('save_page', { page: { ...p, body: { ...p.body, sections }, status }, expected: page.version || null });
      say(status === 'published' ? 'Saved. Students read this version from now on.' : 'Saved as a draft. Students do not see it.');
      await onSaved();
    } catch (e) {
      setError(reason(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={`${p.spec} ${p.title}`} onClose={() => discard(dirty) && onClose()}>
      <form {...locked(busy)} onSubmit={(e) => { e.preventDefault(); void save(p.status); }}>
        <div className="ca-bar">
          <StatusPill status={p.status} />
          <span className="ca-push" />
          <button type="button" className="ep-btn small" onClick={() => setPreview(!preview)}>{preview ? 'Back to editing' : 'Preview'}</button>
          {!!page.version && <button type="button" className="ep-btn small" onClick={() => setHistory(true)}><HistoryIcon size={16} aria-hidden="true" /> History</button>}
          <button className="ep-btn small primary" disabled={busy || !dirty}>Save</button>
          <button type="button" className="ep-btn small" disabled={busy} onClick={() => void save(p.status === 'published' ? 'draft' : 'published')}>{p.status === 'published' ? 'Unpublish' : 'Save and publish'}</button>
        </div>
        {error && <p className="ca-alert" role="alert">{error}</p>}
        {preview ? (
          <LessonTerms.Provider value={terms}><LessonQuestions.Provider value={(q) => <p className="ca-note"><b>{q.title}</b> Question <a href={`#/content-admin/questions?course=${course}&edit=${q.id}`} target="_blank" rel="noreferrer">{q.id}</a> opens here.</p>}>
            <div className="ep-reading">
              <p>{p.body.intro}</p>
              <TopicSections sections={list} />
            </div>
          </LessonQuestions.Provider></LessonTerms.Provider>
        ) : (
          <div className="ca-grid">
            <Text wide label="Title" value={p.title} onChange={(title) => setP({ ...p, title })} />
            <Area label="Introduction" rows={2} value={p.body.intro} onChange={(intro) => body({ intro })} />
            <Check label="Read together with the rest of its topic area, as one lesson" checked={!!p.body.continuous} onChange={(continuous) => body({ continuous: continuous || undefined })} />
            {list.map((s, i) => (
              <details className="ca-panel wide ca-section" key={s.id ?? 'new' + i} open={list.length < 4 || !s.heading || undefined}>
                <summary>{i + 1}. {s.group ? s.group + ': ' : ''}{s.heading || 'New section'}</summary>
                <div className="ca-actions">
                  <button type="button" className="ca-icon" aria-label={`Move section ${i + 1} up`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={16} aria-hidden="true" /></button>
                  <button type="button" className="ca-icon" aria-label={`Move section ${i + 1} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} aria-hidden="true" /></button>
                  <button type="button" className="ca-icon" aria-label={`Remove section ${i + 1}`} disabled={list.length < 2} onClick={() => window.confirm(`Remove “${s.heading || 'this section'}” from the page? History keeps the saved version.`) && body({ sections: list.filter((_, n) => n !== i) })}><Trash2 size={16} aria-hidden="true" /></button>
                </div>
                <div className="ca-grid">
                  <Text label="Heading" hint={s.id ? `Links and questions find it as “${s.id}”.` : 'Questions find the section by this heading.'} value={s.heading} onChange={(heading) => put(i, { heading })} />
                  <Text label="Lesson" hint="Only when one page holds several lessons, such as Mind maps in 1.1." value={s.group} onChange={(group) => put(i, { group: group || undefined })} />
                  <Check label="Show in the list of contents" checked={s.nav !== false} onChange={(on) => put(i, { nav: on ? undefined : false })} />
                  <Check label="Half width, beside the next half" checked={!!s.half} onChange={(half) => put(i, { half: half || undefined })} />
                  {(!s.blocks || !!s.text) && <Area label="Text" rows={5} hint="Leave a blank line between paragraphs. Start a line with “- ” for a list." value={s.text} onChange={(text) => put(i, { text })} />}
                  {(!s.blocks || !!s.art) && <Select label="Diagram" none="None" options={[...figures, ...(s.art && !figures.some((f) => f[0] === s.art) ? [[s.art, s.art] as [string, string]] : [])]} value={s.art ?? ''} onChange={(art) => put(i, { art: art || undefined })} />}
                  {(!s.blocks || !!s.table) && <Lines
                    label="Table"
                    hint="Optional. One row per line, with | between the columns. The first line is the headings."
                    rows={3}
                    {...cells}
                    value={s.table ? [s.table.head, ...s.table.rows] : []}
                    onChange={(t) => put(i, { table: t.length ? { head: t[0], rows: t.slice(1) } : undefined })}
                  />}
                </div>
                <BlockList blocks={s.blocks ?? []} terms={terms} figures={figures} onChange={(blocks) => put(i, { blocks: blocks.length || s.blocks ? blocks : undefined })} />
              </details>
            ))}
            <button type="button" className="ep-btn small" onClick={() => body({ sections: [...list, { heading: '', text: '', blocks: [] }] })}><Plus size={16} aria-hidden="true" /> Add section</button>
            <Lines label="Key words from Terminology" hint="One term ID per line." rows={4} {...plain} value={p.body.words ?? []} onChange={(words) => body({ words: words.length ? words : undefined })} />
            <Lines label="Other key words" hint="One per line: word | meaning" rows={5} {...pair} value={p.body.vocab} onChange={(vocab) => body({ vocab })} />
            {(['misconceptions', 'teaching'] as const).map((k) => (
              <Lines key={k} label={k === 'teaching' ? 'Teaching ideas (teachers only)' : 'Common misconceptions (teachers only)'} hint="One per line." rows={3} read={(x) => x} write={(x: string) => x} value={guide(p.guidance, k)} onChange={(v) => setP({ ...p, guidance: { ...p.guidance, [k]: v } })} />
            ))}
          </div>
        )}
      </form>
      {history && <HistoryPanel entity="page" id={page.unit + '/' + page.spec} current={page.version} onClose={() => setHistory(false)} onRestored={() => void onSaved()} />}
    </Modal>
  );
}
