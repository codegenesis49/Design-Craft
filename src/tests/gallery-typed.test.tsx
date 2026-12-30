// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { LabelItem } from '../examprep/types';
import { ResponseFor } from '../examprep/ui/Responses';
import { Images } from '../examprep/ui/Viewer';

afterEach(cleanup);
const item = {
  id: 'g', kind: 'label', prompt: 'Match each mind map to its type.', marks: 2, figure: 'riverside-mindmap',
  gallery: ['riverside-mindmap', 'riverside-flowchart'], bank: [], recall: true,
  labels: [{ id: 'A', answer: ['Library'] }, { id: 'B', answer: ['Presentation'] }],
} as unknown as LabelItem;

it('can be answered without a word bank: a box to type in under each diagram', () => {
  const change = vi.fn();
  render(<ResponseFor item={item} value={{ A: 'Library' }} onChange={change} locked={false} reveal={false} />);
  expect(screen.queryByText('All placed')).toBeNull();
  fireEvent.change(screen.getByLabelText('Diagram B'), { target: { value: 'Presentation' } });
  expect(change).toHaveBeenCalledWith({ A: 'Library', B: 'Presentation' });
});

it('puts several uploaded pictures in the grid, each with Enlarge, and one on its own outside it', () => {
  const list = [{ src: 'a.png', alt: 'First' }, { src: 'b.png', alt: 'Second' }];
  const { container, rerender } = render(<Images list={list} />);
  expect(container.querySelectorAll('.ep-figures > figure')).toHaveLength(2);
  expect(screen.getAllByRole('button', { name: /Enlarge/ })).toHaveLength(2);
  rerender(<Images list={list.slice(0, 1)} />);
  expect(container.querySelector('.ep-figures')).toBeNull();
});
