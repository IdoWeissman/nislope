import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { Dialog } from './Dialog';
import { ToastProvider, useToast } from './Toast';

// jsdom has no showModal, and gives nothing in a closed dialog the focus.
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});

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

it('keeps what was typed when someone clicks outside', () => {
  const close = vi.fn();
  const { rerender } = render(
    <Dialog open onClose={close} title="Form" dirty>
      Hello
    </Dialog>,
  );
  fireEvent.click(document.querySelector('dialog')!);
  expect(close).not.toHaveBeenCalled();
  rerender(
    <Dialog open onClose={close} title="Form">
      Hello
    </Dialog>,
  );
  fireEvent.click(document.querySelector('dialog')!);
  expect(close).toHaveBeenCalledTimes(1);
});

function Screen({ opener = true }: { opener?: boolean }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <>
      {(opener || !open) && <button onClick={() => setOpen(true)}>Open</button>}
      <button id="fallback">Elsewhere</button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Form"
        returnFocus={() => document.getElementById('fallback')}
      >
        <input aria-label="Name" autoFocus />
        <button onClick={() => toast('Saved')}>Save</button>
      </Dialog>
    </>
  );
}

it('starts on the autofocused field and gives the focus back to what opened it', async () => {
  render(<Screen />);
  screen.getByText('Open').focus();
  fireEvent.click(screen.getByText('Open'));
  expect(screen.getByLabelText('Name')).toHaveFocus();
  fireEvent.click(screen.getByLabelText('Close'));
  await vi.waitFor(() => expect(screen.getByText('Open')).toHaveFocus());
});

it('gives the focus to the fallback when what opened it is gone', async () => {
  render(<Screen opener={false} />);
  screen.getByText('Open').focus();
  fireEvent.click(screen.getByText('Open'));
  // The screen puts a new "Open" back, but not the one that had the focus.
  fireEvent.click(screen.getByLabelText('Close'));
  await vi.waitFor(() => expect(screen.getByText('Elsewhere')).toHaveFocus());
});

it('shows toasts inside the open dialog, and back on the page once it closes', () => {
  render(
    <ToastProvider>
      <Screen />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByText('Open'));
  fireEvent.click(screen.getByText('Save'));
  expect(screen.getByText('Saved').closest('dialog')).not.toBeNull();
  fireEvent.click(screen.getByLabelText('Close'));
  expect(screen.getByText('Saved').closest('dialog')).toBeNull();
});
