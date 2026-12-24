import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Select } from './Select';

const options = [
  { value: 'd4', label: 'Day 4' },
  { value: 'd5', label: 'Day 5' },
];

it('chooses by typing on a closed form field, but never on one that acts at once', () => {
  const field = vi.fn();
  const act = vi.fn();
  render(
    <>
      <Select aria-label="Day" value={undefined} onValueChange={field} options={options} />
      <Select aria-label="Move" value={undefined} onValueChange={act} options={options} acts />
    </>,
  );
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Day' }), { key: 'd' });
  expect(field).toHaveBeenCalledWith('d4');
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Move' }), { key: 'd' });
  expect(act).not.toHaveBeenCalled();
});

it('keeps the highlight on a chosen pinned option, and arrows from the last to where it opens', async () => {
  // jsdom has none, and Radix scrolls to the chosen option
  Element.prototype.scrollIntoView ??= () => undefined;
  render(
    <Select
      aria-label="Time"
      value="EVENING"
      onValueChange={vi.fn()}
      openAt="18:00"
      options={[
        { value: 'MORNING', label: 'Morning', pinned: true, detail: 'Until 12:00' },
        { value: 'EVENING', label: 'Evening', pinned: true, detail: 'Until midnight' },
        { value: '00:00', label: '00:00' },
        { value: '18:00', label: '18:00' },
      ]}
    />,
  );
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Time' }), { key: 'Enter' });
  const evening = await screen.findByRole('option', { name: 'Evening' });
  expect(evening).toHaveAccessibleDescription('Until midnight');
  await waitFor(() => expect(evening).toHaveFocus());
  // its two animation frames are over: still there
  await new Promise((r) => setTimeout(r, 60));
  expect(evening).toHaveFocus();
  fireEvent.keyDown(evening, { key: 'ArrowDown' });
  expect(screen.getByRole('option', { name: '18:00' })).toHaveFocus();
});

it('lets the pinned options scroll away when the list is too short for them and the times', async () => {
  Element.prototype.scrollIntoView ??= () => undefined;
  const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(110);
  render(
    <Select
      aria-label="Time"
      value="none"
      onValueChange={vi.fn()}
      openAt="18:00"
      options={[
        { value: 'none', label: 'Any time', pinned: true },
        { value: '00:00', label: '00:00' },
        { value: '18:00', label: '18:00' },
      ]}
    />,
  );
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Time' }), { key: 'Enter' });
  const at = await screen.findByRole('option', { name: '18:00' });
  // it opens at the times, as a list without pinned options does
  await waitFor(() => expect(at).toHaveFocus());
  expect(screen.getByRole('option', { name: 'Any time' }).parentElement).not.toHaveClass('sticky');
  height.mockRestore();
});
