import { Button } from './Button';
import { Dialog } from './Dialog';
import { useMessages } from '../lib/language';

interface Props {
  title: string;
  body: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Destructive actions always ask first — design rules §1.5. */
export function ConfirmDialog({ title, body, confirmLabel, busy, onConfirm, onClose }: Props) {
  const t = useMessages();
  return (
    <Dialog open onClose={onClose} title={title}>
      <p className="text-sm text-ink-secondary">{body}</p>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          {t.common.cancel}
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
