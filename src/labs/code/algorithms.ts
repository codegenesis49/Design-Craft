// The five searches and sorts in OCR J277 2.1.3. Each one is a pure function
// that turns a list into a series of steps: where every card is, what to say,
// which line of the code is running, and sometimes a question to ask first.
// src/tests/labs-algorithms.test.ts checks the steps against the real Python.

export type Mark = 'look' | 'done' | 'out' | 'found' | 'held';
export type Card = { id: number; value: number; x: number; row: number; mark?: Mark; label?: string };
export type Ask = { q: string; options: string[]; answer: number; why: string };
export type Step = {
  cards: Card[];
  text: string;
  /** Matches the tag of a line in the code. */
  tag: string;
  vars: [string, string][];
  /** Asked before this step is shown, in Test me. */
  ask?: Ask;
};
/** A line of code and the tag that lights it up. */
export type Line = [code: string, tag?: string];

export type Algorithm = {
  slug: string;
  kind: 'search' | 'sort';
  title: string;
  /** One sentence for the menu. */
  summary: string;
  how: string[];
  needs: string;
  good: string;
  bad: string;
  numbers: number[];
  target?: number;
  python: (numbers: number[], target: number) => Line[];
  /** OCR exam reference language. Left out for merge sort, which pupils do not need to read in it. */
  exam?: (numbers: number[], target: number) => Line[];
  steps: (numbers: number[], target: number) => Step[];
};

const list = (n: number[]) => `[${n.join(', ')}]`;
const row = (values: number[]): Card[] => values.map((value, id) => ({ id, value, x: id, row: 0 }));
/** The list with some cards marked. */
const show = (cards: Card[], marks: Record<number, [Mark?, string?]> = {}): Card[] =>
  cards.map((c) => {
    const m = marks[c.id];
    return m ? { ...c, mark: m[0], label: m[1] } : { ...c, mark: undefined, label: undefined };
  });
const yes = (q: string, answer: boolean, why: string): Ask => ({ q, options: ['Yes', 'No'], answer: answer ? 0 : 1, why });

function linearSteps(numbers: number[], target: number): Step[] {
  const cards = row(numbers);
  const steps: Step[] = [{ cards, text: `We are looking for ${target}. Start with the first item.`, tag: 'start', vars: [['target', `${target}`]] }];
  const options = ['Look at the next item', 'Stop: it is found', 'Stop: it is not in the list'];
  const passed: Record<number, [Mark?, string?]> = {};
  let ask: Ask | undefined;
  for (let i = 0; i < numbers.length; i++) {
    steps.push({
      cards: show(cards, { ...passed, [i]: ['look', 'i'] }),
      text: `Position ${i}: is ${numbers[i]} equal to ${target}? ${numbers[i] === target ? 'Yes.' : 'No.'}`,
      tag: 'compare',
      vars: [['i', `${i}`], ['items[i]', `${numbers[i]}`], ['Items checked', `${i + 1}`]],
      ask,
    });
    const q = `We have just checked ${numbers[i]}. What happens next?`;
    if (numbers[i] === target) {
      steps.push({
        cards: show(cards, { ...passed, [i]: ['found', 'found'] }),
        text: `Found ${target} at position ${i}. The search stops.`,
        tag: 'found',
        vars: [['i', `${i}`], ['Items checked', `${i + 1}`]],
        ask: { q, options, answer: 1, why: `${numbers[i]} is the number we want, so there is no need to look any further.` },
      });
      return steps;
    }
    passed[i] = ['out'];
    const last = i === numbers.length - 1;
    ask = { q, options, answer: last ? 2 : 0, why: last ? 'Every item has been checked.' : `${numbers[i]} is not ${target}, and there are more items to check.` };
  }
  steps.push({ cards: show(cards, passed), text: `Every item has been checked. ${target} is not in the list.`, tag: 'missing', vars: [['Items checked', `${numbers.length}`]], ask });
  return steps;
}

function binarySteps(numbers: number[], target: number): Step[] {
  const cards = row(numbers);
  const steps: Step[] = [{ cards, text: `We are looking for ${target}. The list is in order, so we can use a binary search.`, tag: 'start', vars: [['target', `${target}`]] }];
  let low = 0;
  let high = numbers.length - 1;
  let checked = 0;
  const outside = () => Object.fromEntries(cards.filter((c) => c.id < low || c.id > high).map((c) => [c.id, ['out'] as [Mark]]));
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    checked++;
    const part = numbers.slice(low, high + 1);
    const names = [low === mid && 'low', 'mid', high === mid && 'high'].filter(Boolean).join(' ');
    const ends: Record<number, [Mark?, string?]> = { [low]: [undefined, low === high ? 'low high' : 'low'], [high]: [undefined, low === high ? 'low high' : 'high'] };
    const vars: [string, string][] = [['low', `${low}`], ['high', `${high}`], ['mid', `${mid}`], ['Items checked', `${checked}`]];
    steps.push({
      cards: show(cards, { ...outside(), ...ends, [mid]: ['look', names] }),
      text: `Find the middle: (${low} + ${high}) DIV 2 = ${mid}. Position ${mid} holds ${numbers[mid]}.`,
      tag: 'mid',
      vars,
      ask:
        part.length > 1
          ? {
              q: `low is ${low} and high is ${high}. Which number is checked next?`,
              ...choose(numbers[mid], part),
              why: `(${low} + ${high}) DIV 2 is ${mid}, and position ${mid} holds ${numbers[mid]}.${(low + high) % 2 ? ' DIV rounds down, so with two middle items we take the left one.' : ''}`,
            }
          : undefined,
    });
    const options = [`It is ${target}, so stop`, `Keep the right side, after ${numbers[mid]}`, `Keep the left side, before ${numbers[mid]}`];
    const q = `We are looking for ${target}. The middle is ${numbers[mid]}. What happens next?`;
    if (numbers[mid] === target) {
      steps.push({ cards: show(cards, { ...outside(), [mid]: ['found', 'found'] }), text: `${numbers[mid]} is what we want. Found at position ${mid}.`, tag: 'found', vars, ask: { q, options, answer: 0, why: 'The middle item is the one we want.' } });
      return steps;
    }
    const right = numbers[mid] < target;
    if (right) low = mid + 1;
    else high = mid - 1;
    steps.push({
      cards: show(cards, outside()),
      text: right ? `${target} is bigger than ${numbers[mid]}, so throw away the middle and everything to its left.` : `${target} is smaller than ${numbers[mid]}, so throw away the middle and everything to its right.`,
      tag: right ? 'right' : 'left',
      vars: [['low', `${low}`], ['high', `${high}`], ['Items checked', `${checked}`]],
      ask: { q, options, answer: right ? 1 : 2, why: `${target} is ${right ? 'bigger' : 'smaller'} than ${numbers[mid]}. The list is in order, so it can only be on the ${right ? 'right' : 'left'}.` },
    });
  }
  steps.push({ cards: show(cards, outside()), text: `Nothing is left to check. ${target} is not in the list.`, tag: 'missing', vars: [['Items checked', `${checked}`]] });
  return steps;
}

/** Up to four different values from the part of the list still in play, including the right one, in list order. */
function choose(right: number, from: number[]) {
  const values = [...new Set(from)];
  const at = values.indexOf(right);
  const start = Math.max(0, Math.min(at - 1, values.length - 4));
  const options = values.slice(start, start + 4);
  return { options: options.map(String), answer: options.indexOf(right) };
}

function bubbleSteps(numbers: number[]): Step[] {
  let order = row(numbers);
  const steps: Step[] = [{ cards: order, text: 'Compare each pair of neighbours. Swap them if they are in the wrong order.', tag: 'start', vars: [] }];
  const placed = new Set<number>();
  const draw = (marks: Record<number, [Mark?, string?]> = {}) =>
    show(order.map((c, x) => ({ ...c, x })), { ...Object.fromEntries([...placed].map((id) => [id, ['done'] as [Mark]])), ...marks }).sort((a, b) => a.id - b.id);
  let n = numbers.length;
  let pass = 0;
  let swapped = true;
  let comparisons = 0;
  let swaps = 0;
  while (swapped) {
    pass++;
    swapped = false;
    const info = (): [string, string][] => [['Pass', `${pass}`], ['Swapped this pass', swapped ? 'True' : 'False'], ['Comparisons', `${comparisons}`], ['Swaps', `${swaps}`]];
    steps.push({
      cards: draw(),
      text: `Pass ${pass}. Start again from the left.`,
      tag: 'pass',
      vars: info(),
      ask: pass > 1 ? yes(`Pass ${pass - 1} is finished. Do we need another pass?`, true, 'There was a swap in the last pass, so we have to go through again to check.') : undefined,
    });
    for (let i = 0; i < n - 1; i++) {
      const [a, b] = [order[i], order[i + 1]];
      comparisons++;
      steps.push({ cards: draw({ [a.id]: ['look'], [b.id]: ['look'] }), text: `Compare ${a.value} and ${b.value}.`, tag: 'compare', vars: info() });
      const swap = a.value > b.value;
      if (swap) {
        order = order.map((c, x) => (x === i ? b : x === i + 1 ? a : c));
        swapped = true;
        swaps++;
      }
      steps.push({
        cards: draw({ [a.id]: ['look'], [b.id]: ['look'] }),
        text: swap ? `${a.value} is bigger than ${b.value}, so swap them.` : `${a.value} is not bigger than ${b.value}, so leave them.`,
        tag: swap ? 'swap' : 'compare',
        vars: info(),
        ask: yes(`Compare ${a.value} and ${b.value}. Do they swap?`, swap, swap ? `${a.value} is bigger than ${b.value}, and the bigger one belongs on the right.` : `${a.value} is not bigger than ${b.value}, so they are already in order.`),
      });
    }
    n--;
    if (order[n]) placed.add(order[n].id);
    if (swapped) steps.push({ cards: draw(), text: `End of pass ${pass}. ${order[n].value} is now in its final place.`, tag: 'shrink', vars: info() });
    else {
      order.forEach((c) => placed.add(c.id));
      steps.push({
        cards: draw(),
        text: `There were no swaps in pass ${pass}, so the list is sorted.`,
        tag: 'end',
        vars: info(),
        ask: yes(`There were no swaps in pass ${pass}. Do we need another pass?`, false, 'A pass with no swaps means that every pair is in order.'),
      });
    }
  }
  return steps;
}

function insertionSteps(numbers: number[]): Step[] {
  let order = row(numbers);
  const sorted = (n: number) => Object.fromEntries(order.slice(0, n).map((c) => [c.id, ['done'] as [Mark]]));
  const draw = (cards: Card[], marks: Record<number, [Mark?, string?]>) => show(cards, marks).sort((a, b) => a.id - b.id);
  let comparisons = 0;
  let shifts = 0;
  const steps: Step[] = [{ cards: draw(order, sorted(1)), text: `Start with the first item. On its own, ${numbers[0]} is already a sorted list.`, tag: 'start', vars: [] }];
  for (let i = 1; i < order.length; i++) {
    const held = order[i];
    const rest = order.filter((c) => c !== held);
    let gap = i;
    const info = (): [string, string][] => [['current', `${held.value}`], ['Comparisons', `${comparisons}`], ['Moves', `${shifts}`]];
    const place = (marks: Record<number, [Mark?, string?]> = {}) => {
      const cards = rest.map((c, j) => ({ ...c, x: j < gap ? j : j + 1 })).concat({ ...held, x: gap, row: -1 });
      return draw(cards, { ...sorted(i), [held.id]: ['held', 'current'], ...marks });
    };
    steps.push({ cards: place(), text: `Take out the next item, ${held.value}.`, tag: 'take', vars: info() });
    while (gap > 0) {
      const left = rest[gap - 1];
      const move = left.value > held.value;
      comparisons++;
      const ask = yes(`current is ${held.value}. The item to its left is ${left.value}. Does ${left.value} move to the right?`, move, move ? `${left.value} is bigger than ${held.value}, so it moves right to make space.` : `${left.value} is not bigger than ${held.value}, so ${held.value} goes in here.`);
      if (!move) {
        steps.push({ cards: place({ [left.id]: ['look'] }), text: `${left.value} is not bigger than ${held.value}, so stop here.`, tag: 'while', vars: info(), ask });
        break;
      }
      gap--;
      shifts++;
      steps.push({ cards: place({ [left.id]: ['look'] }), text: `${left.value} is bigger than ${held.value}, so ${left.value} moves right.`, tag: 'shift', vars: info(), ask });
    }
    order = rest.slice(0, gap).concat(held, rest.slice(gap)).map((c, x) => ({ ...c, x, row: 0 }));
    steps.push({
      cards: draw(order, { ...sorted(i + 1) }),
      text: `Put ${held.value} into the gap. The first ${i + 1} items are now in order.`,
      tag: 'insert',
      vars: info(),
    });
  }
  steps.push({ cards: draw(order, sorted(order.length)), text: 'Every item has been inserted. The list is sorted.', tag: 'end', vars: [['Comparisons', `${comparisons}`], ['Moves', `${shifts}`]] });
  return steps;
}

/** Space between two separate lists in merge sort, in card widths. */
const GAP = 0.45;
function mergeSteps(numbers: number[]): Step[] {
  type Node = { from: number; to: number };
  const cards = row(numbers);
  // The list at each level of splitting.
  const levels: Node[][] = [[{ from: 0, to: numbers.length }]];
  while (levels[levels.length - 1].some((g) => g.to - g.from > 1))
    levels.push(
      levels[levels.length - 1].flatMap((g) => {
        const mid = Math.floor((g.from + g.to) / 2);
        return g.to - g.from > 1 ? [{ from: g.from, to: mid }, { from: mid, to: g.to }] : [g];
      }),
    );
  const slot = (groups: Node[], place: number) => place + GAP * groups.findIndex((g) => place >= g.from && place < g.to);
  let order = cards.map((c) => c.id);
  const draw = (groups: Node[], marks: Record<number, [Mark?, string?]> = {}) =>
    show(order.map((id, place) => ({ ...cards[id], x: slot(groups, place), row: 0 })), marks).sort((a, b) => a.id - b.id);
  let comparisons = 0;
  const info = (): [string, string][] => [['Comparisons', `${comparisons}`]];
  const steps: Step[] = [{ cards: draw(levels[0]), text: 'First, keep splitting the list in half.', tag: 'start', vars: [] }];
  levels.slice(1).forEach((groups, l) => {
    const last = l === levels.length - 2;
    steps.push({ cards: draw(groups), text: last ? 'Now every list has one item in it. A list of one is already sorted.' : `Split each list in half. There are now ${groups.length} lists.`, tag: last ? 'one' : 'split', vars: [['Lists', `${groups.length}`]] });
  });
  for (let l = levels.length - 2; l >= 0; l--) {
    const parts = levels[l + 1];
    for (const g of levels[l]) {
      const kids = parts.filter((p) => p.from >= g.from && p.to <= g.to);
      if (kids.length < 2) continue;
      const left = order.slice(kids[0].from, kids[0].to);
      const right = order.slice(kids[1].from, kids[1].to);
      const out: number[] = [];
      const v = (id: number) => cards[id].value;
      // Cards wait where they are and drop to the row below as they are taken.
      const home = new Map(order.map((id, place) => [id, slot(parts, place)]));
      const start = (slot(parts, kids[0].from) + slot(parts, kids[1].to - 1) - (g.to - g.from - 1)) / 2;
      const scene = (marks: Record<number, [Mark?, string?]> = {}) =>
        show(cards.map((c) => (out.includes(c.id) ? { ...c, x: start + out.indexOf(c.id), row: 1 } : { ...c, x: home.get(c.id)!, row: 0 })), { ...Object.fromEntries(out.map((id) => [id, ['done'] as [Mark]])), ...marks });
      steps.push({ cards: scene(Object.fromEntries([...left, ...right].map((id) => [id, ['look']]))), text: `Merge ${list(left.map(v))} and ${list(right.map(v))}.`, tag: 'merge', vars: info() });
      const [a, b] = [[...left], [...right]];
      while (a.length && b.length) {
        const [x, y] = [a[0], b[0]];
        comparisons++;
        const takeLeft = v(x) <= v(y);
        out.push(takeLeft ? a.shift()! : b.shift()!);
        const taken = takeLeft ? v(x) : v(y);
        const other = takeLeft ? v(y) : v(x);
        steps.push({
          cards: scene(),
          text: taken === other ? `Compare the first item in each list. They are both ${taken}, so take the left one.` : `Compare the first item in each list: ${v(x)} and ${v(y)}. ${taken} is smaller, so take it.`,
          tag: takeLeft ? 'left' : 'right',
          vars: info(),
          ask: taken === other ? undefined : { q: `The first items are ${v(x)} and ${v(y)}. Which one is taken next?`, options: [`${v(x)}`, `${v(y)}`], answer: takeLeft ? 0 : 1, why: `${taken} is smaller. We always take the smaller of the two front items.` },
        });
      }
      const rest = [...a, ...b];
      out.push(...rest);
      steps.push({ cards: scene(), text: `One list is empty, so copy the rest of the other: ${rest.map(v).join(', ')}.`, tag: 'rest', vars: info() });
      order = [...order.slice(0, g.from), ...out, ...order.slice(g.to)];
      // The merged list joins the row again. Lists not merged yet keep their place.
      const now = [...levels[l].filter((p) => p.to <= g.to), ...parts.filter((p) => p.from >= g.to)];
      steps.push({ cards: draw(now, l ? {} : Object.fromEntries(order.map((id) => [id, ['done']]))), text: l ? `${list(out.map(v))} is now one sorted list.` : 'Everything is back in one list, and it is sorted.', tag: l ? 'join' : 'end', vars: info() });
    }
  }
  return steps;
}

export const ALGORITHMS: Algorithm[] = [
  {
    slug: 'linear-search',
    kind: 'search',
    title: 'Linear search',
    summary: 'Check every item in turn until you find it.',
    how: ['Look at the first item.', 'If it is the one you want, stop.', 'If not, move to the next item.', 'Stop when you find it or reach the end.'],
    needs: 'Nothing. It works on a list in any order.',
    good: 'Simple, and works on any list.',
    bad: 'Slow on a long list, because it may check every item.',
    numbers: [12, 5, 31, 8, 24, 17],
    target: 24,
    python: (n, t) => [[`items = ${list(n)}`], [`target = ${t}`, 'start'], ['found = False'], ['i = 0'], ['while i < len(items) and not found:'], ['    if items[i] == target:', 'compare'], ['        found = True', 'found'], ['        print("Found at", i)'], ['    i = i + 1'], ['if not found:'], ['    print("Not in the list")', 'missing']],
    exam: (n, t) => [[`array items = ${list(n)}`], [`target = ${t}`, 'start'], ['found = False'], ['i = 0'], ['while i < items.length AND NOT found'], ['    if items[i] == target then', 'compare'], ['        found = True', 'found'], ['        print("Found at " + str(i))'], ['    endif'], ['    i = i + 1'], ['endwhile'], ['if NOT found then'], ['    print("Not in the list")', 'missing'], ['endif']],
    steps: linearSteps,
  },
  {
    slug: 'binary-search',
    kind: 'search',
    title: 'Binary search',
    summary: 'Check the middle, then throw half the list away.',
    how: ['Find the middle item.', 'If it is the one you want, stop.', 'If the item you want is bigger, keep the right side. If it is smaller, keep the left side.', 'Repeat until you find it or nothing is left.'],
    needs: 'The list must already be in order.',
    good: 'Very fast on a long list. Each check removes half of the items.',
    bad: 'Only works on a sorted list.',
    numbers: [3, 8, 14, 21, 27, 35, 42, 56, 63],
    target: 42,
    python: (n, t) => [[`items = ${list(n)}`], [`target = ${t}`, 'start'], ['found = False'], ['low = 0'], ['high = len(items) - 1'], ['while low <= high and not found:'], ['    mid = (low + high) // 2', 'mid'], ['    if items[mid] == target:'], ['        found = True', 'found'], ['        print("Found at", mid)'], ['    elif items[mid] < target:'], ['        low = mid + 1', 'right'], ['    else:'], ['        high = mid - 1', 'left'], ['if not found:'], ['    print("Not in the list")', 'missing']],
    exam: (n, t) => [[`array items = ${list(n)}`], [`target = ${t}`, 'start'], ['found = False'], ['low = 0'], ['high = items.length - 1'], ['while low <= high AND NOT found'], ['    mid = (low + high) DIV 2', 'mid'], ['    if items[mid] == target then'], ['        found = True', 'found'], ['        print("Found at " + str(mid))'], ['    elseif items[mid] < target then'], ['        low = mid + 1', 'right'], ['    else'], ['        high = mid - 1', 'left'], ['    endif'], ['endwhile'], ['if NOT found then'], ['    print("Not in the list")', 'missing'], ['endif']],
    steps: binarySteps,
  },
  {
    slug: 'bubble-sort',
    kind: 'sort',
    title: 'Bubble sort',
    summary: 'Swap neighbours until nothing needs to swap.',
    how: ['Compare the first two items. Swap them if they are in the wrong order.', 'Move along one place and compare the next pair.', 'At the end of the list, one pass is finished. Start another pass.', 'Stop after a pass with no swaps.'],
    needs: 'Nothing. The list can be in any order.',
    good: 'Simple. It can tell when the list is already sorted.',
    bad: 'Slow on a long list, because it needs many passes.',
    numbers: [5, 2, 8, 1, 6],
    python: (n) => [[`items = ${list(n)}`, 'start'], ['n = len(items)'], ['swapped = True'], ['while swapped:'], ['    swapped = False', 'pass'], ['    for i in range(n - 1):'], ['        if items[i] > items[i + 1]:', 'compare'], ['            temp = items[i]'], ['            items[i] = items[i + 1]', 'swap'], ['            items[i + 1] = temp'], ['            swapped = True'], ['    n = n - 1', 'shrink'], ['print(items)', 'end']],
    exam: (n) => [[`array items = ${list(n)}`, 'start'], ['n = items.length'], ['swapped = True'], ['while swapped == True'], ['    swapped = False', 'pass'], ['    for i = 0 to n - 2'], ['        if items[i] > items[i + 1] then', 'compare'], ['            temp = items[i]'], ['            items[i] = items[i + 1]', 'swap'], ['            items[i + 1] = temp'], ['            swapped = True'], ['        endif'], ['    next i'], ['    n = n - 1', 'shrink'], ['endwhile'], ['print(items)', 'end']],
    steps: bubbleSteps,
  },
  {
    slug: 'insertion-sort',
    kind: 'sort',
    title: 'Insertion sort',
    summary: 'Take each item and slide it into its place.',
    how: ['Treat the first item as a sorted list.', 'Take out the next item.', 'Move bigger items one place to the right.', 'Put the item into the gap. Repeat for every item.'],
    needs: 'Nothing. The list can be in any order.',
    good: 'Quick on a short list, or one that is almost sorted.',
    bad: 'Slow on a long list.',
    numbers: [7, 3, 9, 4, 2],
    python: (n) => [[`items = ${list(n)}`, 'start'], ['for i in range(1, len(items)):'], ['    current = items[i]', 'take'], ['    gap = i'], ['    while gap > 0 and items[gap - 1] > current:', 'while'], ['        items[gap] = items[gap - 1]', 'shift'], ['        gap = gap - 1'], ['    items[gap] = current', 'insert'], ['print(items)', 'end']],
    exam: (n) => [[`array items = ${list(n)}`, 'start'], ['for i = 1 to items.length - 1'], ['    current = items[i]', 'take'], ['    gap = i'], ['    while gap > 0 AND items[gap - 1] > current', 'while'], ['        items[gap] = items[gap - 1]', 'shift'], ['        gap = gap - 1'], ['    endwhile'], ['    items[gap] = current', 'insert'], ['next i'], ['print(items)', 'end']],
    steps: insertionSteps,
  },
  {
    slug: 'merge-sort',
    kind: 'sort',
    title: 'Merge sort',
    summary: 'Split into single items, then merge them in order.',
    how: ['Split the list in half. Keep splitting until every list has one item.', 'Take two lists and compare the first item in each.', 'Move the smaller one into a new list. Repeat until both are used up.', 'Keep merging until there is only one list.'],
    needs: 'Nothing. The list can be in any order.',
    good: 'Fast on a long list.',
    bad: 'Uses more memory, because it makes extra lists.',
    numbers: [6, 3, 8, 1, 7, 2],
    python: (n) => [['def merge_sort(items):'], ['    if len(items) <= 1:'], ['        return items', 'one'], ['    mid = len(items) // 2', 'split'], ['    left = merge_sort(items[:mid])'], ['    right = merge_sort(items[mid:])'], ['    merged = []', 'merge'], ['    while len(left) > 0 and len(right) > 0:'], ['        if left[0] <= right[0]:'], ['            merged.append(left.pop(0))', 'left'], ['        else:'], ['            merged.append(right.pop(0))', 'right'], ['    merged = merged + left + right', 'rest'], ['    return merged', 'join'], [''], [`items = ${list(n)}`, 'start'], ['print(merge_sort(items))', 'end']],
    steps: mergeSteps,
  },
];

export const algorithm = (slug: string) => ALGORITHMS.find((a) => a.slug === slug);
export const algoProgressId = (a: Algorithm) => `code.algo.${a.slug}`;
export const codeText = (lines: Line[]) => `${lines.map((l) => l[0]).join('\n')}\n`;

/** Reads a list the pupil typed. Returns what is wrong as a string. */
export function readNumbers(text: string, sorted: boolean): number[] | string {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.some((p) => !/^\d{1,2}$/.test(p))) return 'Use whole numbers from 0 to 99, with commas between them.';
  if (parts.length < 2 || parts.length > (sorted ? 12 : 8)) return `Type between 2 and ${sorted ? 12 : 8} numbers.`;
  const numbers = parts.map(Number);
  return sorted ? numbers.sort((a, b) => a - b) : numbers;
}

export function randomNumbers(a: Algorithm, random = Math.random): { numbers: number[]; target: number } {
  const set = new Set<number>();
  while (set.size < a.numbers.length) set.add(1 + Math.floor(random() * 98));
  const numbers = [...set];
  if (a.slug === 'binary-search') numbers.sort((x, y) => x - y);
  // Now and then look for a number that is not there.
  const missing = random() < 0.2 ? [...Array(98).keys()].map((n) => n + 1).filter((n) => !set.has(n)) : numbers;
  return { numbers, target: missing[Math.floor(random() * missing.length)] };
}
