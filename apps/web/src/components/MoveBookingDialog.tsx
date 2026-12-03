import { useMutation, useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { graphql } from '../gql';
import { formatDateRange } from '../lib/format';
import { messageFromError } from '../lib/errors';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { ErrorState, EmptyState, Skeleton } from './States';
import { useToast } from './Toast';

const MoveTargetsDocument = graphql(`
  query MoveTargets($tripId: ID!, $bookingId: ID!) {
    trip(id: $tripId) {
      id
      booking(id: $bookingId) {
        id
        moveTargets {
          containsBooking
          trip {
            id
            name
            destination
            startDate
            endDate
          }
        }
      }
    }
  }
`);

const MoveBookingDocument = graphql(`
  mutation MoveBooking($id: ID!, $toTripId: ID!) {
    moveBooking(id: $id, toTripId: $toTripId) {
      id
    }
  }
`);

/**
 * Moves a booking to another trip the person can edit (rules §2 · 03 Move to another trip).
 * Trips whose dates contain the booking's day come first and are marked.
 */
export function MoveBookingDialog({
  tripId,
  bookingId,
  title,
  onClose,
  onMoved,
}: {
  tripId: string;
  bookingId: string;
  title: string;
  onClose: () => void;
  /** Called after the move, with the trip it went to. */
  onMoved?: (toTripId: string) => void | Promise<void>;
}) {
  const toast = useToast();
  const { data, loading, error, refetch } = useQuery(MoveTargetsDocument, {
    variables: { tripId, bookingId },
    fetchPolicy: 'network-only',
  });
  const [move, { loading: moving }] = useMutation(MoveBookingDocument);
  const [chosen, setChosen] = useState<string | null>(null);
  const targets = data?.trip?.booking?.moveTargets ?? [];
  const target = targets.find((x) => x.trip.id === chosen)?.trip;

  async function submit() {
    if (!target) return;
    try {
      await move({ variables: { id: bookingId, toTripId: target.id } });
      toast(`Moved ${title} to ${target.name}.`);
      onClose();
      await onMoved?.(target.id);
    } catch (err) {
      toast(messageFromError(err, "Couldn't move the booking."), 'error');
    }
  }

  return (
    <Dialog open onClose={onClose} title="Move to another trip">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-secondary">
          <bdi dir="auto" className="font-bold">
            {title}
          </bdi>{' '}
          moves with its legs and documents. A plan that stands for it stays on this trip.
        </p>
        {loading ? (
          <div role="status" aria-label="Loading trips" className="flex flex-col gap-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : error ? (
          <ErrorState message="We couldn’t load your trips." onRetry={() => void refetch()} />
        ) : targets.length === 0 ? (
          <EmptyState
            title="No other trip to move it to"
            body="You need to be an editor or owner of another trip. Create one, then come back."
          />
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Trip to move the booking to</legend>
            {targets.map(({ trip: t, containsBooking }) => (
              <label
                key={t.id}
                className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-card border px-4 py-2.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-strong ${
                  chosen === t.id ? 'border-accent-strong bg-accent-tint' : 'border-border-input'
                }`}
              >
                <input
                  type="radio"
                  name="move-target"
                  className="size-5 shrink-0 accent-[var(--color-accent-strong)]"
                  checked={chosen === t.id}
                  onChange={() => setChosen(t.id)}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <bdi dir="auto" className="truncate text-sm font-bold">
                    {t.name}
                  </bdi>
                  <span className="text-meta text-ink-muted figures">
                    {t.destination} · {formatDateRange(t.startDate, t.endDate)}
                  </span>
                </span>
                {containsBooking && (
                  <span className="shrink-0 rounded-chip bg-accent-tint px-2 py-0.5 text-xs font-bold text-accent-strong">
                    Dates fit
                  </span>
                )}
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!target || moving} onClick={() => void submit()}>
            {moving ? 'Moving…' : target ? `Move to ${target.name}` : 'Move booking'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
