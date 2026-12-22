import * as RadixSelect from '@radix-ui/react-select';
import { useRef } from 'react';
import { CheckIcon, ChevronDownIcon } from './Icons';
import { usePortalContainer } from './PortalContainer';
import { useMessages, useLocale } from '../lib/language';
import { isRtl } from '../lib/i18n/locale';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string> {
  options: SelectOption<T>[];
  /** Controlled value. `undefined` shows the placeholder. */
  value: T | undefined;
  onValueChange: (value: T) => void;
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  /** `md` = form field (44px), `sm` = inline control in rows/cards (40px tall, 44px touch area). */
  size?: 'md' | 'sm';
  className?: string;
  /** Opens the list at this option (highlighted, not chosen) instead of the chosen one. */
  openAt?: T;
  /**
   * Choosing acts at once (a move, not a form field): typing a letter on the closed select must
   * not choose, as it otherwise does.
   */
  acts?: boolean;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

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
  disabled,
  size = 'md',
  className = '',
  openAt,
  acts = false,
  ...aria
}: SelectProps<T>) {
  const container = usePortalContainer();
  const t = useMessages();
  const openAtRef = useRef<HTMLDivElement>(null);
  /** After Radix has placed the list and focused the chosen option. */
  const goToOpenAt = (open: boolean) => {
    if (!open || !openAt) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        openAtRef.current?.focus();
        openAtRef.current?.scrollIntoView?.({ block: 'center' });
      }),
    );
  };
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
        onKeyDown={(e) => {
          if (acts && e.key.length === 1 && e.key !== ' ') e.preventDefault();
        }}
        className={`group flex items-center justify-between gap-2 rounded-control border border-border-input bg-surface pe-3 ps-3 text-start text-sm text-ink transition-colors hover:border-ink-muted data-[disabled]:cursor-not-allowed data-[disabled]:border-border data-[disabled]:bg-bg data-[disabled]:text-ink-secondary data-[placeholder]:text-ink-muted aria-[invalid=true]:border-negative data-[state=open]:border-accent ${
          size === 'md' ? 'h-11 w-full' : 'h-10 w-auto'
        } ${className}`}
      >
        <span className="min-w-0 truncate">
          <RadixSelect.Value placeholder={placeholder ?? t.shell.select} />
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
          className="z-[60] max-h-[min(320px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] flex flex-col overflow-hidden rounded-card border border-border bg-surface text-ink shadow-popover"
        >
          <RadixSelect.Viewport className="max-h-[inherit] overflow-y-auto p-1">
            {options.map((o) => (
              <RadixSelect.Item
                key={o.value}
                ref={o.value === openAt ? openAtRef : undefined}
                value={o.value}
                disabled={o.disabled}
                className="relative flex min-h-10 cursor-pointer items-center rounded-control pe-9 ps-3 text-sm outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:text-ink-muted data-[highlighted]:bg-surface-muted data-[state=checked]:font-semibold data-[state=checked]:text-accent-strong"
              >
                <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
                <RadixSelect.ItemIndicator className="absolute end-3 flex text-accent">
                  <CheckIcon size={16} />
                </RadixSelect.ItemIndicator>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
