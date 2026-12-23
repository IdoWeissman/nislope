import type { ReactNode } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { useMessages } from '../lib/language';

interface Props {
  title: string;
  body: ReactNode;
  /** Why confirming failed; it stays open. */
  error?: string | null;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  /** See Dialog: what to focus when the thing that opened it is gone. */
  returnFocus?: () => HTMLElement | null | undefined;
}

/** Destructive actions always ask first — design rules §1.5. */
export function ConfirmDialog({
  title,
  body,
  error,
  confirmLabel,
  busy,
  onConfirm,
  onClose,
  returnFocus,
}: Props) {
  const t = useMessages();
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      returnFocus={returnFocus}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm text-ink-secondary">{body}</div>
      {error && (
        <p role="alert" className="mt-4 text-sm text-negative-ink">
          {error}
        </p>
      )}
    </Dialog>
  );
}
