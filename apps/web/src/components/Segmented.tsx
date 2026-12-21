import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

interface Option<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** "tabs" for view filters, "radio" for form choices. */
  kind?: 'tabs' | 'radio';
  /** Shows the choice but can't change it (say why next to it). */
  disabled?: boolean;
  className?: string;
}

/**
 * Muted track, selected segment white with a subtle shadow — design rules §1.5. One tab stop:
 * the selected segment; arrow keys (and Home / End) move the choice, as tabs and radio groups do.
 * The white highlight is one element that slides to the chosen segment (motion token `slide`).
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  kind = 'tabs',
  disabled = false,
  className = '',
}: SegmentedProps<T>) {
  const isTabs = kind === 'tabs';
  const track = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  const selectedIndex = options.findIndex((o) => o.value === value);
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => {
      const button = el.querySelectorAll<HTMLButtonElement>('button')[selectedIndex];
      const next =
        button && button.offsetWidth
          ? { left: button.offsetLeft, width: button.offsetWidth }
          : null;
      setBox((b) => (b?.left === next?.left && b?.width === next?.width ? b : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.querySelectorAll('button').forEach((b) => observer.observe(b));
    return () => observer.disconnect();
  }, [selectedIndex, options.length]);
  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const last = options.length - 1;
    // Right to left (Hebrew), the next option is the one on the left.
    const rtl = track.current ? getComputedStyle(track.current).direction === 'rtl' : false;
    const next =
      e.key === (rtl ? 'ArrowLeft' : 'ArrowRight') || e.key === 'ArrowDown'
        ? index === last
          ? 0
          : index + 1
        : e.key === (rtl ? 'ArrowRight' : 'ArrowLeft') || e.key === 'ArrowUp'
          ? index === 0
            ? last
            : index - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    onChange(options[next]!.value);
    track.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  };
  return (
    <div
      ref={track}
      role={isTabs ? 'tablist' : 'radiogroup'}
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={`relative isolate flex gap-1 rounded-card bg-surface-muted p-1 ${className}`}
    >
      {box && (
        <div
          data-testid="segmented-highlight"
          aria-hidden="true"
          className="absolute inset-y-1 left-0 -z-10 rounded-control bg-surface shadow-segment motion-safe:transition-[transform,width] motion-safe:duration-(--duration-slide) motion-safe:ease-slide"
          style={{ width: `${box.width}px`, transform: `translateX(${box.left}px)` }}
        />
      )}
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role={isTabs ? 'tab' : 'radio'}
            aria-selected={isTabs ? selected : undefined}
            aria-checked={isTabs ? undefined : selected}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            onKeyDown={(e) => onKeyDown(e, i)}
            onClick={() => onChange(o.value)}
            className={`min-h-11 flex-1 rounded-control px-3.5 text-sm whitespace-nowrap disabled:cursor-not-allowed ${
              selected
                ? `font-semibold text-ink ${box ? '' : 'bg-surface shadow-segment'}`
                : `font-medium ${disabled ? 'text-ink-muted' : 'text-ink-secondary'}`
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
