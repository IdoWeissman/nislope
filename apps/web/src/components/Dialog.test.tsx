import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { Dialog } from './Dialog';

const setup = (dirty: boolean) => {
  const onClose = vi.fn();
  const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
  render(
    <Dialog
      open
      title="Edit"
      dirty={dirty}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary">Cancel</Button>
          <Button type="submit" form="f">
            Save
          </Button>
        </>
      }
    >
      <form id="f" onSubmit={onSubmit}>
        <input aria-label="What" />
      </form>
    </Dialog>,
  );
  return { onClose, onSubmit };
};
const button = (name: string) => screen.getByRole('button', { name, hidden: true });
const escape = () => fireEvent.keyDown(screen.getByLabelText('What'), { key: 'Escape' });

describe('Dialog', () => {
  it('closes on Escape when nothing was typed', () => {
    const { onClose } = setup(false);
    escape();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('asks before throwing away what was typed, and Keep editing neither closes nor saves', () => {
    const { onClose, onSubmit } = setup(true);
    escape();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(button('Keep editing'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(button('Save')).toBeTruthy();

    fireEvent.click(button('Close'));
    fireEvent.click(button('Discard'));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
