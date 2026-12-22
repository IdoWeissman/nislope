import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';

it('stays open when a dialog inside it closes (Esc)', () => {
  const outer = vi.fn();
  const inner = vi.fn();
  render(
    <Dialog open onClose={outer} title="Outer">
      <Dialog open onClose={inner} title="Inner">
        Hello
      </Dialog>
    </Dialog>,
  );
  const [outerDialog, innerDialog] = [...document.querySelectorAll('dialog')];
  fireEvent(innerDialog!, new Event('close'));
  expect(inner).toHaveBeenCalledTimes(1);
  expect(outer).not.toHaveBeenCalled();
  fireEvent(outerDialog!, new Event('close'));
  expect(outer).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Hello')).toBeInTheDocument();
});
