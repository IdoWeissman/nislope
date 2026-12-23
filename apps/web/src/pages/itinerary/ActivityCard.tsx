import { forwardRef, useId, useState, type HTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Avatar } from '../../components/Avatar';
import { AvatarStack } from '../../components/Bits';
import { PlaceSheet } from '../../components/PlaceSheet';
import { ClockIcon, PinIcon } from '../../components/Icons';
import { activityDirections } from '../../lib/activityForm';
import { BOOKING_TYPES, type LiveState } from '../../lib/bookings';
import { useMessages } from '../../lib/language';
import { formatMoney, toNumber } from '../../lib/format';
import { whenText } from '../../lib/partOfDay';
import { asksWho, nameList } from '../../lib/joining';
import { useMemberIndexOf, useTrip } from '../../lib/trip';
import { DirectionsLink } from './DirectionsLink';
import { IssueNotes } from './IssueNotes';
import { StatePill } from './StatePill';
import type { ItineraryActivity, PlanIssue } from './queries';

interface ActivityCardProps extends HTMLAttributes<HTMLElement> {
  activity: ItineraryActivity;
  currency: string;
  avatarIndex: number;
  /** Drag handle. */
  control?: ReactNode;
  lifted?: boolean;
  /** What the day plan noticed about this stop ("Closed on Mondays …"). */
  issues?: PlanIssue[];
  /** Already over (the timeline decides: entryStates). */
  done?: boolean;
  /** Opens the activity: details, Edit, Remove. */
  onOpen?: () => void;
  /** Today: the stop in progress, or the next one ahead. */
  state?: LiveState;
}

/**
 * Activity card — design rules §2 · Itinerary board. Same density as the day's booking cards;
 * a plan that stands for a booking carries that booking instead of appearing twice.
 */
export const ActivityCard = forwardRef<HTMLElement, ActivityCardProps>(function ActivityCard(
  {
    activity: a,
    currency,
    avatarIndex,
    control,
    lifted = false,
    issues,
    done = false,
    onOpen,
    state,
    className = '',
    ...rest
  },
  ref,
) {
  const t = useMessages().itinerary;
  const when = whenText(a);
  const booked = a.booking ? BOOKING_TYPES[a.booking.type] : null;
  const { trip, viewerId } = useTrip();
  const indexOf = useMemberIndexOf();
  const [placeOpen, setPlaceOpen] = useState(false);
  const stateId = useId();
  const isGroup = trip.members.length > 1;
  const asks = asksWho(a, trip.members.length);
  const out = asks && a.viewerJoining === false;
  const unanswered = asks && a.viewerJoining === null && !done;
  const directions = state && !lifted && !out ? activityDirections(a) : null;
  const cost = a.costPerPerson
    ? toNumber(a.costPerPerson) === 0
      ? t.free
      : t.perPerson(formatMoney(toNumber(a.costPerPerson), currency))
    : null;
  return (
    <article
      ref={ref}
      className={`relative flex flex-col gap-1 rounded-card border bg-surface px-3 py-2.5 ${
        lifted
          ? '-rotate-[1.5deg] border-accent shadow-lifted'
          : issues?.some((i) => i.blocking)
            ? 'border-attention'
            : onOpen
              ? 'border-border hover:border-border-input'
              : 'border-border'
      } ${done ? 'bg-surface/60' : ''} ${className}`}
      {...rest}
    >
      <div className="flex min-h-7 items-center justify-between gap-2">
        <span id={stateId} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {/* the time, or the part of the day, leads the card, a step above its title (rules §1.2 figures);
              it stays on one line, and the pills move below when a long one ("אחר הצהריים") fills the row */}
          {when ? (
            <span
              className={`flex items-center gap-1.5 text-base font-extrabold whitespace-nowrap figures ${done ? 'text-ink-muted' : 'text-accent-strong'}`}
            >
              <ClockIcon size={14} />
              {when}
            </span>
          ) : (
            <span className="text-xs text-ink-muted">{t.anyTime}</span>
          )}
          {state && !done && <StatePill state={state} part={a.partOfDay} away={out} />}
          {out && (
            <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-bold text-ink-secondary">
              {t.joining.youreOut}
            </span>
          )}
          {unanswered && (
            <span className="shrink-0 rounded-full bg-accent-tint px-2 py-0.5 text-xs font-bold text-accent-strong">
              {t.joining.askYou}
            </span>
          )}
        </span>
        {control && <span className="relative z-10 -my-2 flex">{control}</span>}
      </div>
      <h3
        className={`text-sm leading-snug font-semibold text-balance wrap-anywhere ${done ? 'text-ink-muted' : ''}`}
      >
        {done && <span className="sr-only">{t.doneSr}</span>}
        {state === 'now' && <span className="sr-only">{t.nowSr}</span>}
        {state === 'next' && <span className="sr-only">{t.nextSr}</span>}
        {/* its own direction run, so a Hebrew title reads right to left */}
        {onOpen ? (
          // The whole card opens it; the controls above sit on their own layer.
          <button
            type="button"
            onClick={onOpen}
            // tabbing hears the time, Next and "You in?" too, not only the title
            aria-describedby={stateId}
            className="text-start after:absolute after:inset-0 after:rounded-card focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent"
          >
            <bdi dir="auto">{a.title}</bdi>
          </button>
        ) : (
          <bdi dir="auto">{a.title}</bdi>
        )}
      </h3>
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
          {a.place ? (
            <>
              {/* A real place: opens its live details (rules §2 Place sheet). */}
              <button
                type="button"
                onClick={() => setPlaceOpen(true)}
                onPointerDown={(e) => e.stopPropagation()}
                className="relative z-10 -my-3 flex min-h-11 min-w-0 items-center gap-1.5 font-semibold text-accent-strong"
              >
                <PinIcon size={14} className="shrink-0" />
                {/* its own direction, so a long name is cut at its end */}
                <span dir="auto" className="truncate">
                  {a.location ?? t.placeDetails}
                </span>
                <span className="sr-only">{t.placeDetailsFor(a.title)}</span>
              </button>
              {cost && <span aria-hidden="true">·</span>}
            </>
          ) : (
            a.location && (
              <>
                <PinIcon size={14} className="shrink-0" />
                <span dir="auto" className="truncate">
                  {a.location}
                </span>
                {cost && <span aria-hidden="true">·</span>}
              </>
            )
          )}
          {cost && <span className="shrink-0 figures">{cost}</span>}
        </span>
        {!isGroup ? (
          <span title={t.addedBy(a.createdBy.name)} className="shrink-0">
            <span className="sr-only">{t.addedBy(a.createdBy.name)}</span>
            <span aria-hidden="true">
              <Avatar name={a.createdBy.name} index={avatarIndex} size="sm" />
            </span>
          </span>
        ) : a.joining.length > 0 ? (
          // the faces of who's joining; who added it is on the opened activity
          <span className="shrink-0">
            <span className="sr-only">
              {t.joining.joiningSr(nameList(a.joining, viewerId, t.joining.you))}
            </span>
            <span aria-hidden="true">
              <AvatarStack
                size="sm"
                // "+1" would take the room of the fourth face
                max={a.joining.length === 4 ? 4 : 3}
                people={a.joining.map((p) => ({ ...p, index: indexOf(p.id) }))}
              />
            </span>
          </span>
        ) : (
          // "You in?" beside the time already asks
          asks &&
          !done &&
          !unanswered && (
            <span className="flex h-6 shrink-0 items-center text-xs font-semibold text-ink-muted">
              {t.joining.ask}
            </span>
          )
        )}
      </div>
      {a.description && (
        <p dir="auto" className="truncate text-xs text-ink-secondary">
          {a.description}
        </p>
      )}
      {!lifted && <IssueNotes issues={issues} size="sm" />}
      {directions && <DirectionsLink href={directions} title={a.title} />}
      {a.booking && booked && (
        <Link
          to={`../bookings/${a.booking.id}`}
          relative="path"
          className="relative z-10 mt-1 flex min-h-11 items-center gap-2 rounded-control border border-border bg-surface px-2.5 text-xs font-semibold text-ink-secondary no-underline hover:bg-surface-muted hover:text-ink"
        >
          <span className={`rounded-chip px-1.5 py-0.5 tracking-[0.04em] ${booked.chip}`}>
            <span className="sr-only">{booked.label} </span>
            {booked.code}
          </span>
          <span className="min-w-0 truncate">
            {t.booked}
            {a.booking.confirmationCode && (
              <>
                {' · '}
                <span className="font-mono tracking-[0.06em]">{a.booking.confirmationCode}</span>
              </>
            )}
          </span>
        </Link>
      )}
      {placeOpen && a.place && (
        // The sheet renders inside the card's React tree: keep its clicks away from drag handling.
        <div onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <PlaceSheet
            tripId={trip.id}
            placeId={a.place.id}
            title={a.title}
            onClose={() => setPlaceOpen(false)}
          />
        </div>
      )}
    </article>
  );
});
