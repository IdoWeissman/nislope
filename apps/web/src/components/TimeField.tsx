import { Select } from './Select';
import { useMessages } from '../lib/language';

const NONE = 'none';
const TIMES = Array.from({ length: 96 }, (_, i) => {
  const h = String(Math.floor(i / 4)).padStart(2, '0');
  const m = String((i % 4) * 15).padStart(2, '0');
  return `${h}:${m}`;
});
const TIME_OPTIONS = TIMES.map((t) => ({ value: t, label: t }));

export interface TimeFieldProps {
  /** "HH:mm" (24h) or "" for any time. */
  value: string;
  onChange: (value: string) => void;
  id?: string;
  'aria-describedby'?: string;
  /** With no time set yet, the list opens around here ("HH:mm") instead of at midnight. */
  near?: string;
}

/** 24h time in 15-minute steps (rules §1.7). Opens scrolled to the current value. */
export function TimeField({ value, onChange, id, near, ...aria }: TimeFieldProps) {
  const t = useMessages();
  const all = [{ value: NONE, label: t.shell.anyTime }, ...TIME_OPTIONS];
  const options = value && !TIMES.includes(value) ? [...all, { value, label: value }] : all;
  return (
    <Select
      id={id}
      {...aria}
      options={options}
      value={value || NONE}
      openAt={value ? undefined : near}
      onValueChange={(v) => onChange(v === NONE ? '' : v)}
    />
  );
}
