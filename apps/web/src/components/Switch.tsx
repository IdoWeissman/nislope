import type { ReactNode } from 'react';

const SLIDE = 'motion-safe:duration-(--duration-slide) motion-safe:ease-slide';

/**
 * An on/off switch (rules §2 · 12): a 44×26 track in a 44px-tall, 56px-wide hit area, `accent` when
 * on and `border-input` when off. The knob slides across and the track colour fades on the `slide`
 * motion token (instant under reduced motion). `children` before the track make the whole row the
 * switch; without them, name it with `aria-label`.
 */
export function Switch({
  checked,
  onChange,
  disabled = false,
  className = '',
  children,
  ...aria
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      {...aria}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex items-center disabled:opacity-50 ${className}`}
    >
      {children}
      <span className="flex h-11 w-14 shrink-0 items-center justify-center">
        <span
          data-testid="switch-track"
          className={`flex h-[26px] w-11 rounded-full p-[3px] motion-safe:transition-colors ${SLIDE} ${checked ? 'bg-accent' : 'bg-border-input'}`}
        >
          <span
            data-testid="switch-knob"
            className={`size-5 rounded-full bg-surface shadow-segment motion-safe:transition-transform ${SLIDE} ${checked ? 'translate-x-4.5 rtl:-translate-x-4.5' : ''}`}
          />
        </span>
      </span>
    </button>
  );
}
