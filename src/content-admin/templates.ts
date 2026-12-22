// Starting shapes for new questions, one per question type.
import type { Item, ItemKind, TopicStyle } from '../examprep/types';

type Place = {
  qualification: string;
  unit: string;
  topic: string;
  subtopic: string;
  spec: string;
};

const SPECIFIC: Record<ItemKind, Record<string, unknown>> = {
  choice: { options: ['', '', '', ''], answer: 0, why: '' },
  multi: { options: ['', '', '', ''], answers: [0, 1], why: '', marks: 2 },
  match: {
    left: ['', '', ''],
    right: ['', '', ''],
    pairs: [0, 1, 2],
    why: '',
    marks: 3,
  },
  short: { answers: 1, accept: [], why: '' },
  table: {
    columns: ['', ''],
    rows: [
      [{ given: '' }, { bank: [], why: '' }],
      [{ given: '' }, { bank: [], why: '' }],
    ],
    bank: [],
    marks: 2,
  },
  label: {
    figure: 'flowchart-symbols',
    labels: [{ id: 'A', answer: [], why: '' }],
    bank: [],
  },
  categorise: {
    categories: ['', ''],
    cards: [
      { text: '', category: 0, why: '' },
      { text: '', category: 1, why: '' },
    ],
    marks: 2,
  },
  hierarchy: {
    mode: 'build',
    root: '',
    mains: [{ label: '', subs: [], ask: '' }],
    marks: 4,
  },
  written: { lines: 4, points: [], model: '', marks: 2 },
  practical: {
    tool: 'wireframe',
    brief: '',
    requirements: [],
    criteria: [],
    marks: 8,
  },
};

export function blankItem(kind: ItemKind, place: Place): Item {
  const style: TopicStyle = kind === 'practical' ? 'practical' : 'exam';
  return {
    id: '',
    ...place,
    style,
    difficulty: 1,
    marks: 1,
    prompt: '',
    kind,
    ...structuredClone(SPECIFIC[kind]),
  } as unknown as Item;
}

/** Changes the type and keeps the wording, place and marks. */
export function changeKind(item: Item, kind: ItemKind): Item {
  const next = blankItem(kind, {
    qualification: item.qualification,
    unit: item.unit!,
    topic: item.topic,
    subtopic: item.subtopic,
    spec: item.spec!,
  });
  const keep: (keyof Item)[] = [
    'id',
    'section',
    'prompt',
    'context',
    'difficulty',
    'command',
    'group',
    'part',
    'images',
    'misconceptions',
    'improve',
    'tags',
    'hint',
    'hints',
    'source',
    'status',
    'version',
    'visibility',
    'marks',
  ];
  for (const k of keep)
    if (item[k] !== undefined) (next as Record<string, unknown>)[k] = item[k];
  if (item.figure && kind !== 'label' && item.kind !== 'label')
    next.figure = item.figure;
  return next;
}
