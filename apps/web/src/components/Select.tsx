import { useCallback, useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import * as RadixSelect from '@radix-ui/react-select';
import { CheckIcon, ChevronDownIcon } from './Icons';
import { usePortalContainer } from './PortalContainer';
import { useMessages, useLocale } from '../lib/language';
import { isRtl } from '../lib/i18n/locale';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  /** Muted, at the end of its row in the list ("Until 18:00"). */
  detail?: string;
  disabled?: boolean;
  /** Decorative, before the label (in the list and on the field when chosen). */
  icon?: ReactNode;
  /** An action ("New category…") rather than a choice: always in view, under the choices. */
  action?: boolean;
  /** In view above the choices that scroll, unless the list is too short to show both. */
  pinned?: boolean;
}

export interface SelectProps<T extends string> {
  options: SelectOption<T>[];
  /** Controlled value. `undefined` shows the placeholder. */
  value: T | undefined;
  onValueChange: (value: T) => void;
  placeholder?: string;
  id?: string;
  /** The id of the label that names it; names the open list too. */
  labelledBy?: string;
  disabled?: boolean;
  /** `md` = form field (44px), `sm` = inline control in rows/cards (40px tall, 44px touch area). */
  size?: 'md' | 'sm';
  className?: string;
  /**
   * Opens the list at this option instead of the chosen one: highlighted, not chosen. With pinned
   * choices the highlight stays on the chosen one, and the arrow down from the last goes here.
   */
  openAt?: T;
  /**
   * Choosing acts at once (a move, not a form field): typing a letter on the closed select must
   * not choose, as it otherwise does.
   */
  acts?: boolean;
  /** The dialog it is in starts here (see Dialog). */
  autoFocus?: boolean;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

/** Choices that scroll, in px, that must fit under the pinned ones: three rows. */
const ROOM_UNDER_PINNED = 120;

/**
 * Styled, accessible select (Radix): keyboard type-ahead, arrow keys, Esc, screen-reader labels.
 * Design rules §1.5 · Select.
 */
export function Select<T extends string>({
  options,
  value,
  onValueChange,
  placeholder,
  id,
  labelledBy,
  disabled,
  size = 'md',
  className = '',
  openAt,
  acts = false,
  autoFocus,
  ...aria
}: SelectProps<T>) {
  const container = usePortalContainer();
  const t = useMessages();
  const openAtRef = useRef<HTMLDivElement>(null);
  const lastPinnedRef = useRef<HTMLDivElement>(null);
  const detailId = useId();
  // On a short screen (a phone on its side, a zoomed page) pinned choices would cover the rest.
  const pinnedRef = useRef<HTMLDivElement>(null);
  const [sticks, setSticks] = useState(true);
  const fitsPinned = (list: HTMLElement | null | undefined) =>
    !list?.clientHeight ||
    list.clientHeight >= (pinnedRef.current?.offsetHeight ?? 0) + ROOM_UNDER_PINNED;
  const watchHeight = useCallback((list: HTMLDivElement | null) => {
    if (!list || typeof ResizeObserver === 'undefined') return;
    const seen = new ResizeObserver(() => setSticks(fitsPinned(list)));
    seen.observe(list);
    return () => seen.disconnect();
  }, []);
  const pinned = options.filter((o) => o.pinned);
  /** After Radix has placed the list and focused the chosen option. */
  const goToOpenAt = (open: boolean) => {
    if (!open || !openAt) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const chosen = options.find((o) => o.value === value);
        const inView = fitsPinned(pinnedRef.current?.parentElement);
        // its room is known now, and scrolling depends on it
        flushSync(() => setSticks(inView));
        // a chosen part of the day stays in sight when it can't stay pinned
        if (!inView && chosen?.detail)
          return document.activeElement?.scrollIntoView?.({ block: 'center' });
        if (!chosen?.pinned || !inView) openAtRef.current?.focus();
        openAtRef.current?.scrollIntoView?.({ block: 'center' });
      }),
    );
  };
  const item = (o: SelectOption<T>) => (
    <RadixSelect.Item
      key={o.value}
      ref={
        o.value === openAt ? openAtRef : o.pinned && o === pinned.at(-1) ? lastPinnedRef : undefined
      }
      aria-describedby={o.detail && `${detailId}-${o.value}`}
      value={o.value}
      disabled={o.disabled}
      className={`relative flex min-h-10 cursor-pointer items-center gap-2 rounded-control pe-9 ps-3 text-sm outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:text-ink-muted data-[highlighted]:bg-surface-muted data-[state=checked]:font-semibold data-[state=checked]:text-accent-strong ${
        o.action ? 'font-semibold text-accent-strong' : ''
      }`}
    >
      {o.icon}
      <span className="min-w-0 py-1 wrap-anywhere">
        <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
      </span>
      {o.detail && (
        <span
          id={`${detailId}-${o.value}`}
          className="ms-auto text-meta font-medium whitespace-nowrap text-ink-muted"
        >
          {o.detail}
        </span>
      )}
      <RadixSelect.ItemIndicator className="absolute end-3 flex text-accent">
        <CheckIcon size={16} />
      </RadixSelect.ItemIndicator>
    </RadixSelect.Item>
  );
  const actions = options.filter((o) => o.action);
  const chosenIcon = options.find((o) => o.value === value)?.icon;
  return (
    <RadixSelect.Root
      onOpenChange={goToOpenAt}
      dir={isRtl(useLocale()) ? 'rtl' : 'ltr'}
      value={value}
      onValueChange={(v) => onValueChange(v as T)}
      disabled={disabled}
    >
      <RadixSelect.Trigger
        id={id}
        {...aria}
        autoFocus={autoFocus}
        onKeyDown={(e) => {
          if (acts && e.key.length === 1 && e.key !== ' ') e.preventDefault();
        }}
        className={`group flex items-center justify-between gap-2 rounded-control border border-border-input bg-surface pe-3 ps-3 text-start text-sm text-ink transition-colors hover:border-ink-muted data-[disabled]:cursor-not-allowed data-[disabled]:border-border data-[disabled]:bg-bg data-[disabled]:text-ink-secondary data-[placeholder]:text-ink-muted aria-[invalid=true]:border-negative data-[state=open]:border-accent ${
          size === 'md' ? 'h-11 w-full' : 'h-10 w-auto'
        } ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {chosenIcon}
          <span className="min-w-0 truncate">
            <RadixSelect.Value placeholder={placeholder ?? t.shell.select} />
          </span>
        </span>
        <RadixSelect.Icon className="flex shrink-0 text-ink-muted transition-transform group-data-[state=open]:rotate-180 group-data-[disabled]:opacity-50">
          <ChevronDownIcon size={16} />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>

      <RadixSelect.Portal container={container}>
        <RadixSelect.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          aria-label={aria['aria-label']}
          aria-labelledby={labelledBy}
          // Radix chooses on Enter's keydown but lets the key press go on, to whatever took focus
          // (a dialog an action opened: its Close button).
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
            // past the pinned choices to where the list stands, not to its first row (00:00)
            if (
              e.key === 'ArrowDown' &&
              openAtRef.current &&
              lastPinnedRef.current === document.activeElement
            ) {
              e.preventDefault();
              openAtRef.current.focus();
              openAtRef.current.scrollIntoView?.({ block: 'center' });
            }
          }}
          className="z-[60] max-h-[min(380px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[var(--radix-select-content-available-width)] flex flex-col overflow-hidden rounded-card border border-border bg-surface text-ink shadow-popover"
        >
          {/* Pinned choices and actions stay inside the Viewport, or Radix's arrow keys don't reach them. */}
          <RadixSelect.Viewport
            ref={pinned.length > 0 ? watchHeight : undefined}
            className={`min-h-0 p-1 ${actions.length > 0 ? 'scroll-pb-12 pb-0' : ''} ${
              pinned.length > 0 ? (sticks ? 'scroll-pt-44 pt-0' : 'pt-0') : ''
            }`}
          >
            {pinned.length > 0 && (
              <div
                ref={pinnedRef}
                className={`-mx-1 mb-1 border-b border-border bg-surface p-1 ${
                  sticks ? 'sticky top-0 z-10' : ''
                }`}
              >
                {pinned.map(item)}
              </div>
            )}
            {options.filter((o) => !o.action && !o.pinned).map(item)}
            {actions.length > 0 && (
              <div className="sticky bottom-0 -mx-1 mt-1 border-t border-border bg-surface p-1">
                {actions.map(item)}
              </div>
            )}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
