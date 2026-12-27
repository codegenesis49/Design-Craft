// The teacher models a diagram for the class: from a blank canvas, a
// part-finished one or a prepared example, or built up one step at a time.
// The board and pupils' screens get a picture of the diagram, sent a moment
// after each change. Nothing else on the teacher's screen is shared.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Maximize2, Minimize2, Pencil, Tag } from 'lucide-react';
import type { ArtifactData } from '../../types';
import { DesignCanvas } from './DesignCanvas';
import { DesignPicture } from './DesignPicture';
import { addIdea, artAt, boundsOf, EMPTY, hasArt, MAP_NAMES, stagesOf, TOOL_NAMES, WORD_NAMES, type Demo, type DesignSetup, type Word, type WordKind } from './doc';
import { KINDS, ScenarioText, WordAdder } from './Scenario';

type Way = 'blank' | 'start' | 'example' | 'steps';
const WAYS: [Way, string][] = [['blank', 'Blank canvas'], ['start', 'Part-finished'], ['steps', 'Step by step'], ['example', 'Prepared example']];

export function ModelDesk({ setup, demo, onDemo, title }: {
  setup: DesignSetup; demo?: Demo | null;
  /** Sends the picture to the class. Left out when there is no lesson running. */
  onDemo?: (d: Demo | null) => Promise<unknown>;
  title?: string;
}) {
  const { tool, scenario } = setup;
  const type = setup.map_type ?? 'library';
  const [way, setWay] = useState<Way | undefined>(demo && hasArt(demo.art) ? 'blank' : undefined);
  const [art, setArt] = useState<ArtifactData>(demo?.art ?? EMPTY);
  const [version, setVersion] = useState(0);
  const [step, setStep] = useState(1);
  const [marks, setMarks] = useState<Word[]>(demo?.marks ?? []);
  const [labels, setLabels] = useState(!!demo?.labels);
  const [on, setOn] = useState(!!demo && demo.on !== false);
  const [big, setBig] = useState(false);
  const [chosen, setChosen] = useState('');
  const [problem, setProblem] = useState('');
  const story = useRef<HTMLDivElement>(null);
  const example = setup.example;
  const stages = useMemo(() => (hasArt(example) ? stagesOf(example) : []), [example]);
  const frame = useMemo(() => (hasArt(example) ? boundsOf(example) : undefined), [example]);
  const shownArt = way === 'steps' && hasArt(example) ? artAt(example, step) : art;
  const caption = way === 'steps' ? stages[step - 1]?.say : undefined;

  const open = (w: Way) => {
    if (w !== 'steps' && way && way !== 'steps' && hasArt(art) && art !== setup.start && art !== example && !confirm('Start again? The diagram on the canvas will be replaced.')) return;
    setWay(w);
    if (w === 'steps') return setStep(1);
    setArt(w === 'start' ? setup.start ?? EMPTY : w === 'example' ? example ?? EMPTY : EMPTY);
    setVersion((v) => v + 1);
  };
  const edit = () => { setArt(shownArt); setWay('blank'); setVersion((v) => v + 1); };
  const add = (w: Word, parent?: string) => { setArt(addIdea(art, w.text, w.kind, parent)); setVersion((v) => v + 1); };
  const toggle = (w: Word) => setMarks((m) => (m.some((x) => x.text.toLowerCase() === w.text.toLowerCase()) ? m.filter((x) => x.text.toLowerCase() !== w.text.toLowerCase()) : [...m, w]));
  const mark = (kind: WordKind) => { toggle({ text: chosen, kind }); setChosen(''); window.getSelection()?.removeAllRanges(); };
  /** Words the teacher drags over in the scenario can be highlighted too. */
  const pick = () => {
    const s = window.getSelection();
    const text = s?.toString().replace(/\s+/g, ' ').trim() ?? '';
    setChosen(s?.anchorNode && story.current?.contains(s.anchorNode) && text.length > 1 && text.length <= 80 ? text : '');
  };

  // One send at a time, and always the newest: quick typing makes one picture.
  const wanted = useRef<Demo | null>(null);
  const send = useRef(onDemo);
  send.current = onDemo;
  const timer = useRef(0), sending = useRef(false), last = useRef(demo ? JSON.stringify({ ...demo }) : '');
  const push = useCallback(async () => {
    timer.current = 0;
    if (sending.current || !send.current) return;
    const d = wanted.current, text = JSON.stringify(d);
    if (text === last.current) return;
    sending.current = true;
    const ok = await send.current(d);
    sending.current = false;
    if (ok) { last.current = text; setProblem(''); } else setProblem('The class is not seeing your last change yet. Trying again…');
    if (JSON.stringify(wanted.current) !== last.current) timer.current = window.setTimeout(() => void push(), ok ? 900 : 4000);
  }, []);
  useEffect(() => {
    if (!onDemo || !way) return;
    if (!on && !last.current) return;
    wanted.current = { on, tool, map_type: type, art: shownArt, ...(scenario ? { scenario, marks } : {}), ...(caption ? { caption, frame } : {}), labels };
    if (!timer.current) timer.current = window.setTimeout(() => void push(), 900);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, way, art, step, marks, labels, push]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!big) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !(e.target as HTMLElement).closest('input, textarea, [contenteditable]') && setBig(false);
    document.documentElement.classList.add('ds-locked');
    window.addEventListener('keydown', key);
    return () => { document.documentElement.classList.remove('ds-locked'); window.removeEventListener('keydown', key); };
  }, [big]);

  const mains = art.nodes.filter((n) => n.data.kind === 'main').map((n) => ({ id: n.id, label: String(n.data.label ?? '') }));
  const used = (w: Word) => art.nodes.some((n) => String(n.data.label ?? '').trim().toLowerCase() === w.text.trim().toLowerCase());
  const able = (w: Way) => (w === 'start' ? hasArt(setup.start) : w === 'example' || w === 'steps' ? hasArt(example) : true);
  return (
    <section className={'ds-desk' + (big ? ' big' : '')} aria-label={title ?? 'Teacher modelling'}>
      <header className="ds-bar">
        <span className="hw-chips" role="group" aria-label="Start from">{WAYS.filter(([w]) => able(w)).map(([w, name]) => <button key={w} type="button" className={'hw-btn' + (way === w ? ' primary' : '')} aria-pressed={way === w} onClick={() => open(w)}>{name}</button>)}</span>
        <span className="ls-space" />
        <span className="hw-chips">
          {tool === 'mindmap' && <button type="button" className="hw-btn" aria-pressed={labels} onClick={() => setLabels(!labels)}><Tag size={16} /> Name the parts</button>}
          {onDemo && <button type="button" className={'hw-btn' + (on ? '' : ' primary')} aria-pressed={on} disabled={!way} onClick={() => setOn(!on)}>{on ? <EyeOff size={16} /> : <Eye size={16} />} {on ? 'Stop showing' : 'Show to the class'}</button>}
          <button type="button" className="hw-btn" aria-pressed={big} onClick={() => setBig(!big)}>{big ? <Minimize2 size={16} /> : <Maximize2 size={16} />} {big ? 'Smaller' : 'Full page'}</button>
        </span>
      </header>
      {onDemo && way && <p className="ds-status" role="status"><i className={on ? 'on' : ''} aria-hidden="true" /> {problem || (on ? 'The class can see this diagram.' : 'Only you can see this diagram.')}</p>}
      <div className={'ds-work' + (scenario ? '' : ' alone')}>
        {scenario && (
          <aside className="ds-side" ref={story} onMouseUp={pick} onKeyUp={pick}>
            <ScenarioText scenario={scenario} words={setup.words} marked={marks} onToggle={toggle} />
            {chosen ? <p className="ds-pick" role="group" aria-label={`Highlight ${chosen}`}><b>“{chosen}”</b>{KINDS.map((k) => <button key={k} type="button" className="hw-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => mark(k)}>{WORD_NAMES[k]}</button>)}</p>
              : <p className="ls-soft">Choose an underlined phrase to highlight it, or select any words.</p>}
            {tool === 'mindmap' && way && way !== 'steps' && <WordAdder marked={marks} mains={mains} done={used} onAdd={add} />}
          </aside>
        )}
        <div className="ds-canvas">
          {!way ? <div className="ds-choose"><h3>How do you want to begin?</h3><p>{TOOL_NAMES[tool]}{tool === 'mindmap' ? `, ${MAP_NAMES[type].toLowerCase()}` : ''}. You can change your mind at any time.</p><p className="hw-chips">{WAYS.filter(([w]) => able(w)).map(([w, name]) => <button key={w} type="button" className="hw-btn" onClick={() => open(w)}>{name}</button>)}</p></div>
            : way === 'steps' ? (
              <>
                <DesignPicture art={shownArt} type={type} labels={labels} frame={frame} />
                <footer className="ds-steps"><button type="button" className="hw-btn" disabled={step <= 1} onClick={() => setStep(step - 1)}><ArrowLeft size={16} /> Back</button>
                  <p aria-live="polite"><b>{caption}</b><small>Step {step} of {stages.length}</small></p>
                  <button type="button" className="action primary" disabled={step >= stages.length} onClick={() => setStep(step + 1)}>Next step <ArrowRight size={16} /></button>
                  <button type="button" className="hw-btn" onClick={edit}><Pencil size={16} /> Edit from here</button></footer>
              </>
            ) : <DesignCanvas className="ds-editor" tool={tool} mapType={type} brief={scenario?.text} value={art} version={version} onChange={setArt} />}
        </div>
      </div>
    </section>
  );
}
