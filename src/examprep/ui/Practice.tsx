import { startDesignTools } from '../designToolsStart';
import { useMemo } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { findItems, getItem, getTopic, specPoints } from '../bank';
import { SignInPrompt, useMember } from '../content/load';
import { rules } from '../insights';
import { attemptsFor, papers as csPapers } from '../j277';
import { recordAttempt, toggle, type Store } from '../store';
import type { Item, TopicStyle } from '../types';
import { Player, type Slot } from './Player';
import { Stopwatch } from './Timer';
import { ArrowRight, Compass } from 'lucide-react';
import { TopicArt } from './Art';

// Easier questions first, so a session builds up to exam-style work.
const order: Record<TopicStyle, number> = {
  knowledge: 0,
  guided: 1,
  independent: 2,
  practical: 3,
  exam: 4,
};
const sortItems = (list: Item[]) =>
  [...list].sort(
    (a, b) =>
      order[a.style] - order[b.style] ||
      a.difficulty - b.difficulty ||
      (a.group ?? '').localeCompare(b.group ?? '', undefined, {
        numeric: true,
      }) ||
      (a.part ?? '').localeCompare(b.part ?? ''),
  );

const sortPaper = (list: Item[]) =>
  [...list].sort(
    (a, b) =>
      (a.section ?? 'B').localeCompare(b.section ?? 'B') ||
      (a.context ?? '').localeCompare(b.context ?? '') ||
      (a.group ?? '').localeCompare(b.group ?? '', undefined, {
        numeric: true,
      }) ||
      (a.part ?? '').localeCompare(b.part ?? '') ||
      a.difficulty - b.difficulty,
  );

export function Practice({ store }: { store: Store }) {
  const [params] = useSearchParams();
  // Quick Marks used to live here. Older links and bookmarks still work.
  if (params.get('set') === 'quick') {
    const keep = new URLSearchParams([...params].filter(([k]) => k !== 'set'));
    return <Navigate replace to={`/examprep/quick?${keep}`} />;
  }
  return <Session store={store} />;
}

function Session({ store }: { store: Store }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const s = store.state;
  const member = useMember();
  const topic = params.get('topic') ?? undefined;
  const sub = params.get('sub') ?? undefined;
  const style = params.get('style')?.split(',') as TopicStyle[] | undefined;
  const tag = params.get('tag') ?? undefined;
  const set = params.get('set');
  const kind = params.get('kind') ?? undefined;
  const spec = params.get('spec') ?? undefined;
  const paper = params.get('paper') ?? undefined; // J277: every topic in Paper 1 or 2
  // Older links have no course; every topic knows its own.
  const course =
    params.get('course') ??
    (topic ? getTopic(topic)?.qualification : undefined) ??
    'j836-r050';
  const support =
    (['full', 'reduced', 'none'] as const).find(
      (l) => l === params.get('support'),
    ) ??
    s.settings.practiceSupport ??
    'reduced';
  const found = useMemo(() => {
    if (params.get('ids'))
      return params
        .get('ids')!
        .split(',')
        .filter((id) => getItem(id));
    // A revision tag uses its rule's practice set (which may be a command word or sub-topic).
    const rule = tag ? rules.find((r) => r.tag === tag) : undefined;
    let list = rule
      ? findItems({ ...rule.practice.filter, qualification: 'j836-r050' })
      : findItems({
          qualification: course,
          topic,
          subtopic: sub,
          style,
          tag,
          kind: kind as Item['kind'] | undefined,
          spec,
        });
    if (paper) list = list.filter((i) => i.topic.startsWith(paper + '.'));
    if (set === 'review') {
      const attempts = attemptsFor(course, s);
      list = list.filter((i) => {
        const a = attempts[i.id];
        const last = a?.[a.length - 1];
        return (
          (last && !last.pending && last.score < last.max) ||
          s.flags.includes(i.id)
        );
      });
    }
    // A spec-point session runs like a paper: Section A recall first, then
    // the scenario questions with their parts kept together.
    if (course === 'j836-r050' && !sub && !kind && !tag && !set && !style &&
        (topic === 'r050-ta1' || spec === '1.1') && list.every(i => i.topic === 'r050-ta1')) {
      const ordered = (spec ? sortPaper(list) : sortItems(list)).map(i => i.id);
      return startDesignTools(ordered);
    }
    // A whole J277 paper keeps its topics in order.
    if (paper)
      return sortItems(list)
        .sort((a, b) => a.topic.localeCompare(b.topic, undefined, { numeric: true }))
        .map((i) => i.id);
    if (spec) return sortPaper(list).map((i) => i.id);
    return sortItems(list).map((i) => i.id);
    // The question list is fixed when the session opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, member]);
  // Without an account, only the free sample opens.
  const ids = useMemo(() => (member ? found : found.filter((id) => getItem(id)?.sample)), [found, member]);
  const t = topic ? getTopic(topic) : undefined;
  const specPoint = spec ? specPoints(course).find((x) => x.code === spec) : undefined;
  const title = specPoint
    ? `${specPoint.code} ${specPoint.title}`
    : tag
      ? (rules.find((r) => r.tag === tag)?.title ?? 'Targeted practice')
      : t
        ? `${t.code} · ${sub ? t.subtopics.find((x) => x.id === sub)?.title : t.title}`
        : kind === 'practical'
          ? 'Practical questions'
          : paper
            ? `Paper ${paper} · ${csPapers[Number(paper) - 1] ?? ''}`
            : set === 'review'
              ? 'Questions to review'
              : 'Practice';
  const back = specPoint
    ? `/examprep/spec/${course}/${getItem(ids[0])?.topic ?? ''}`
    : topic
      ? `/examprep/spec/${course}/${topic}`
      : tag
        ? '/examprep/revision'
        : course === 'j277'
          ? '/examprep/spec/j277' + (paper ? '?view=papers' : set ? '?view=progress' : '')
          : '/examprep';
  if (found.length && !ids.length)
    return (
      <>
        <SignInPrompt />
        <p className="ep-empty"><Link to={back}>Back</Link></p>
      </>
    );
  if (!ids.length)
    return (
      <div className="ep-empty">
        <h1>Nothing to practise here yet</h1>
        <p>
          {set === 'review'
            ? 'You have no questions to review. Questions you drop marks on, or flag, appear here.'
            : 'No questions match this choice.'}
        </p>
        {spec && topic && <Link className="ep-btn" to={'/examprep/practice?'+new URLSearchParams({course,topic})}>Practise the whole topic</Link>}
        <Link className="ep-btn primary" to={back}>
          Back
        </Link>
      </div>
    );
  // An answer to an earlier version of a question is kept until the learner
  // answers again, but never shown or marked against the new wording.
  const versionOf = (id: string) => getItem(id)?.version ?? 1;
  const saved = (id: string) => {
    const slot = s.responses[id] as Slot | undefined;
    return slot && (slot.v ?? 1) === versionOf(id) ? slot : undefined;
  };
  const firstOpen = Math.max(
    0,
    ids.findIndex((id) => !saved(id)?.checked),
  );
  return (
    <Player
      key={params.toString()}
      title={ids.length < found.length ? `${title} · free sample` : title}
      ids={ids}
      mode="practice"
      support={support}
      examples
      start={firstOpen}
      get={saved}
      set={(id, slot) =>
        store.update((st) => ({
          ...st,
          responses: {
            ...st.responses,
            [id]: versionOf(id) > 1 ? { ...slot, v: versionOf(id) } : slot,
          },
        }))
      }
      onChecked={(id, o) =>
        store.update((st) => recordAttempt(st, id, o, 'practice', support))
      }
      flags={s.flags}
      onFlag={(id) =>
        store.update((st) => ({ ...st, flags: toggle(st.flags, id) }))
      }
      timer={s.settings.practiceTimer ? <Stopwatch /> : undefined}
      onExit={() => navigate(back)}
      exitLabel="Exit"
    />
  );
}

export function PracticalList({ store }: { store: Store }) {
  const list = findItems({ kind: 'practical' });
  return (
    <>
      <div className="ep-page-head">
        <p className="ep-overline">Practical Questions</p>
        <h1>Design tasks</h1>
        <p>
          Read the brief, then build your design in the DesignCraft editor
          without leaving the question. Your work saves to My Projects.
        </p>
      </div>
      <div className="ep-practical-grid">
        {list.map((i) => {
          const t = getTopic(i.topic)!;
          const a = store.state.attempts[i.id];
          const done = a?.some((x) => !x.pending);
          return (
            <Link
              key={i.id}
              to={`/examprep/practice?ids=${i.id}`}
              className="ep-practical-card"
              style={{ '--topic': t.colour } as React.CSSProperties}
            >
              <TopicArt name="design" colour={t.colour} size={52} />
              <div>
                <span className="ep-pill marks">{i.marks} marks</span>
                <strong>{i.prompt ?? t.subtopics.find((x) => x.id === i.subtopic)?.title}</strong>
                <span className="ep-muted">
                  {i.kind === 'practical' && !i.stub
                    ? `${i.requirements.length} requirements · `
                    : ''}
                  {done
                    ? 'Completed'
                    : store.state.responses[i.id]
                      ? 'In progress'
                      : 'Not started'}
                </span>
              </div>
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          );
        })}
      </div>
      <Link className="ep-btn" to="/examprep/practice?kind=practical">
        <Compass size={16} aria-hidden="true" /> Work through all design tasks
      </Link>
    </>
  );
}
