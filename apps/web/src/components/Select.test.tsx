import { fireEvent, render, screen } from '@testing-library/react';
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
