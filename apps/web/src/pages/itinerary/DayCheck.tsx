import { Fragment } from 'react';
import { AlertIcon, BulbIcon, CheckIcon, ChevronRightIcon } from '../../components/Icons';
import { Skeleton } from '../../components/States';
import { useMessages } from '../../lib/language';
import { planSummary, planSummaryParts } from './planText';
import type { DayPlan } from './queries';

/**
 * The day's plan under the day header (rules §2 · 03 Day check): the first thing that doesn't
 * work, in its own words, over what the day holds. Opens the day plan.
 */
export function DayCheck({
  plan,
  loading,
  dayName,
  onOpen,
}: {
  plan: DayPlan | undefined;
  loading: boolean;
  dayName: string;
  onOpen: () => void;
}) {
  const it = useMessages().itinerary;
  if (!plan) return loading ? <Skeleton className="h-11 rounded-control" /> : null;
  if (plan.stops.length === 0) return null;
  const problems = plan.issues.filter((i) => i.blocking);
  // Problems first and named; advice only speaks when nothing is wrong, and quietly.
  const shown = problems.length ? problems : plan.issues;
  const first = shown[0]?.message;
  // "No room left for it" says which plan it is about.
  const about = plan.stops.find((s) => s.activity.id === shown[0]?.activityId)?.activity.title;
  const more = shown.length > 1 ? it.moreIssues(shown.length - 1) : '';
  const summary = planSummary(plan);
  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={it.plan.dayCheck(
        dayName,
        [about && `${about}:`, first, more].filter(Boolean).join(' '),
        summary,
      )}
      className={`flex min-h-11 w-full items-center gap-2 rounded-control border px-3 py-1.5 text-start text-meta ${
        problems.length
          ? 'border-attention bg-tint-orange text-attention-ink hover:bg-attention/60'
          : 'border-border bg-surface text-ink-secondary hover:border-border-input'
      }`}
    >
      {problems.length ? (
        <AlertIcon size={16} className="shrink-0" />
      ) : first ? (
        <BulbIcon size={16} className="shrink-0 text-ink-muted" />
      ) : (
        <CheckIcon size={16} className="shrink-0 text-accent-strong" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        {first && (
          <span className={problems.length ? 'font-bold' : 'font-medium'}>
            {about && (
              <>
                <bdi className="wrap-anywhere">{about}</bdi>:{' '}
              </>
            )}
            {first}
            {more && <span className="font-medium whitespace-nowrap"> {more}</span>}
          </span>
        )}
        {/* Each part stays whole ("09:30–17:10" never breaks); parts wrap between. */}
        <span className="figures">
          {planSummaryParts(plan).map((part, i) => (
            <Fragment key={i}>
              {i > 0 && ' · '}
              <span className="whitespace-nowrap">{part}</span>
            </Fragment>
          ))}
        </span>
      </span>
      <ChevronRightIcon size={16} className="shrink-0" />
    </button>
  );
}
