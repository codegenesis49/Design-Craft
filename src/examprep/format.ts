// What a learner actually does on screen. The OCR format names describe the
// printed paper ("Tick table"), which can be a different action here.
import { OCR_FORMATS } from './bank/structure';
import type { Item } from './types';

const COUNT = ['', 'one box', 'two boxes', 'three boxes', 'four boxes'];

export function formatLabel(item: Item): string {
  switch (item.kind) {
    case 'choice': return 'Tick one box';
    case 'multi': return item.stub ? 'Tick the boxes' : `Tick ${COUNT[item.answers.length] ?? 'the boxes'}`;
    case 'match': return 'Draw a line to link';
    case 'table': return 'Complete the table';
    case 'categorise': return 'Sort into groups';
    case 'label': return !item.stub && item.gallery ? 'Name each diagram' : 'Label the diagram';
    case 'hierarchy': return 'Build the mind map';
    default: return OCR_FORMATS.find((f) => f.id === item.format)?.name ?? (item.kind === 'short' ? 'Short answer' : '');
  }
}

/** Something to try when a question has no hint of its own. */
export function strategyFor(item: Item): string {
  switch (item.kind) {
    case 'choice': return 'Cross out the options you know are wrong first. Then check each one left against the exact words of the question.';
    case 'multi': return 'Decide whether each statement is true or false on its own, before you look at how many boxes to tick.';
    case 'match': return 'Start with the pair you are surest of. Look for one key word on each side that only fits together one way.';
    case 'table': return 'Read the column headings first. Fill in the row you are surest of, then use what is left for the others.';
    case 'categorise': return 'Say what each group means in your own words. Then ask which meaning each card fits.';
    case 'label': return 'Look at what each label points to. What job does that part do?';
    case 'hierarchy': return 'Find the widest idea first. Then ask which words are examples of another word.';
    case 'short': return 'Think of the exact term from your notes. One or two words are often enough.';
    default: return 'Read the question again and underline the command word and the key terms.';
  }
}
