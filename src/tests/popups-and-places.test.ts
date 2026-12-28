// @vitest-environment jsdom
// Choosing places in the question bank, and telling a press on the page around
// a pop-up from a press on the pop-up's own scrollbar.
import { describe, expect, it } from 'vitest';
import { togglePlace } from '../lessons/BankBrowser';
import { onBackdrop } from '../shared/backdrop';

const leaf = (key: string) => ({ key, kids: [] });
const topic = { key: 't|a', kids: [leaf('s|u|1'), leaf('s|u|2')] };
const unit = { key: 'u|u', kids: [topic, leaf('t|b')] };

describe('choosing places', () => {
  it('replaces the unit with a topic inside it', () => expect(togglePlace(['u|u'], topic, ['u|u'])).toEqual(['t|a']));
  it('replaces the topic and the unit with a point', () => expect(togglePlace(['t|a', 't|b'], topic.kids[0], ['u|u', 't|a'])).toEqual(['t|b', 's|u|1']));
  it('replaces narrower places with the unit', () => expect(togglePlace(['t|b', 's|u|1', 't|other'], unit)).toEqual(['t|other', 'u|u']));
  it('keeps topics chosen side by side', () => expect(togglePlace(['t|a'], leaf('t|b'), ['u|u'])).toEqual(['t|a', 't|b']));
  it('takes a ticked place away', () => expect(togglePlace(['t|a', 't|b'], topic, ['u|u'])).toEqual(['t|b']));
});

describe('pressing around a pop-up', () => {
  const press = (tag: string, x: number, y: number, inside = false) => {
    const box = document.createElement(tag), child = box.appendChild(document.createElement('div'));
    box.getBoundingClientRect = () => ({ left: 100, top: 100, right: 500, bottom: 400 }) as DOMRect;
    Object.defineProperties(box, { clientWidth: { value: 385 }, clientHeight: { value: 300 } });
    return onBackdrop({ currentTarget: box, target: inside ? child : box, clientX: x, clientY: y } as never);
  };
  it('counts only the page outside a dialog', () => {
    expect(press('dialog', 20, 200)).toBe(true);
    expect(press('dialog', 495, 200)).toBe(false); // its scrollbar
    expect(press('dialog', 200, 200, true)).toBe(false);
  });
  it('leaves out the scrollbar of a full-screen backdrop', () => {
    expect(press('div', 200, 200)).toBe(true);
    expect(press('div', 495, 200)).toBe(false);
    expect(press('div', 200, 200, true)).toBe(false);
  });
});
