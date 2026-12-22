import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { CloseIcon } from './Icons';
import { PortalContainerContext } from './PortalContainer';
import { useMessages } from '../lib/language';
import { ignoreSecondTap } from '../lib/secondTap';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Full-screen sheet on phones, centered card from `sm` up. */
  wide?: boolean;
  /** Two-pane flows (e.g. reviewing imported bookings). */
  extraWide?: boolean;
  /** The actions, on the bottom edge outside the scrolling part, so they never cover it. */
  footer?: ReactNode;
  /** Something was typed: Esc, the backdrop and Close ask before throwing it away. */
  dirty?: boolean;
}

const FOOTER =
  'flex flex-wrap items-center justify-end gap-3 border-t border-border bg-surface px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]';

/** Native <dialog>: focus trapping, Esc and backdrop come from the browser. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  wide = false,
  extraWide = false,
  footer,
  dirty = false,
}: DialogProps) {
  const t = useMessages();
  const ref = useRef<HTMLDialogElement>(null);
  const [container, setContainer] = useState<HTMLDialogElement | null>(null);
  const [asking, setAsking] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);
  const askedFrom = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal?.();
      // React focuses an autoFocus field before the dialog is shown, which does nothing.
      el.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!open && el.open) el.close?.();
  }, [open]);

  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  // A dialog taken off the page doesn't give focus back by itself: return it to what opened it.
  useEffect(() => {
    if (!open) return;
    ignoreSecondTap();
    return () => {
      ignoreSecondTap();
      setTimeout(() => {
        if (opener?.isConnected && document.activeElement === document.body) opener.focus();
      });
    };
  }, [open, opener]);

  useEffect(() => {
    if (asking) keepRef.current?.focus();
  }, [asking]);

  const close = useCallback(() => {
    if (!dirty) return onClose();
    askedFrom.current = document.activeElement as HTMLElement | null;
    setAsking(true);
  }, [dirty, onClose]);
  const keepEditing = () => {
    setAsking(false);
    askedFrom.current?.focus();
  };

  return (
    <dialog
      ref={(el) => {
        ref.current = el;
        setContainer(el);
      }}
      onClose={(e) => e.target === ref.current && onClose()}
      // Esc: a list open inside the dialog takes it first (and marks it handled).
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        e.preventDefault();
        if (asking) keepEditing();
        else close();
      }}
      // The phone's back gesture asks the dialog to close without a key press.
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === ref.current && close()}
      aria-label={title}
      className={`m-0 h-full max-h-none w-full max-w-none bg-surface p-0 text-ink backdrop:bg-ink/40 sm:m-auto sm:h-fit sm:max-h-[90vh] sm:overflow-hidden sm:rounded-card sm:border sm:border-border ${
        extraWide ? 'sm:max-w-[1000px]' : wide ? 'sm:max-w-[560px]' : 'sm:max-w-[440px]'
      }`}
    >
      {open && (
        <PortalContainerContext.Provider value={container}>
          {/* Phones: full-height sheet. From sm: as tall as the content, capped at 90vh minus the 2px border so the dialog itself never scrolls; only the body does. */}
          <div className="flex h-full flex-col sm:h-auto sm:max-h-[calc(90vh-2px)]">
            <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
              <h2 className="min-w-0 text-[17px] font-bold text-balance wrap-anywhere">
                <bdi dir="auto">{title}</bdi>
              </h2>
              <button
                type="button"
                aria-label={t.common.close}
                onClick={close}
                className="flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary hover:bg-surface-muted"
              >
                <CloseIcon />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
            {/* Keyed: reusing "Keep editing"'s button for Save would let the same click submit. */}
            {asking ? (
              <div key="ask" role="alertdialog" aria-label={t.common.discardAsk} className={FOOTER}>
                <p className="me-auto text-sm font-semibold max-sm:w-full">{t.common.discardAsk}</p>
                <Button ref={keepRef} variant="secondary" onClick={keepEditing}>
                  {t.common.keepEditing}
                </Button>
                <Button variant="danger" onClick={onClose}>
                  {t.common.discard}
                </Button>
              </div>
            ) : (
              footer && (
                <div key="footer" className={FOOTER}>
                  {footer}
                </div>
              )
            )}
          </div>
        </PortalContainerContext.Provider>
      )}
    </dialog>
  );
}
