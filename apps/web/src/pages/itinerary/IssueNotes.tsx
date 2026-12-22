import { AlertIcon, BulbIcon } from '../../components/Icons';
import type { PlanIssue } from './queries';

/**
 * What the day plan noticed. A problem (closed, no time to get there) wears the attention colour;
 * advice (a full day, no lunch) is quiet, so it never reads as an error (rules §2 · 03).
 */
export function IssueNotes({ issues, size = 'md' }: { issues?: PlanIssue[]; size?: 'sm' | 'md' }) {
  if (!issues?.length) return null;
  return (
    <ul className="flex flex-col gap-1.5">
      {[...issues]
        .sort((x, y) => Number(y.blocking) - Number(x.blocking))
        .map((i, n) => (
          <li
            key={n}
            className={`flex items-start gap-1.5 ${size === 'sm' ? 'text-xs' : 'text-sm'} ${
              i.blocking ? 'font-semibold text-attention-ink' : 'text-ink-secondary'
            }`}
          >
            {i.blocking ? (
              <AlertIcon size={16} className="mt-px shrink-0" />
            ) : (
              <BulbIcon size={16} className="mt-px shrink-0 text-ink-muted" />
            )}
            {i.message}
          </li>
        ))}
    </ul>
  );
}
