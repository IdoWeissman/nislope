import { useMutation, useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { graphql } from '../gql';
import { formatDateRange } from '../lib/format';
import { messageFromError } from '../lib/errors';
import { useMessages } from '../lib/language';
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
  const msgs = useMessages();
  const t = msgs.bookings.move;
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
      toast(t.moved(title, target.name));
      onClose();
      await onMoved?.(target.id);
    } catch (err) {
      toast(messageFromError(err, t.failed), 'error');
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t.title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {msgs.common.cancel}
          </Button>
          <Button disabled={!target || moving} onClick={() => void submit()}>
            {moving ? t.moving : target ? t.moveTo(target.name) : t.moveBooking}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-secondary">
          <bdi dir="auto" className="font-bold">
            {title}
          </bdi>{' '}
          {t.body}
        </p>
        {loading ? (
          <div role="status" aria-label={t.loading} className="flex flex-col gap-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : error ? (
          <ErrorState message={t.loadFailed} onRetry={() => void refetch()} />
        ) : targets.length === 0 ? (
          <EmptyState title={t.noTarget} body={t.noTargetBody} />
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">{t.legend}</legend>
            {targets.map(({ trip: option, containsBooking }) => (
              <label
                key={option.id}
                className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-card border px-4 py-2.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-strong ${
                  chosen === option.id
                    ? 'border-accent-strong bg-accent-tint'
                    : 'border-border-input'
                }`}
              >
                <input
                  type="radio"
                  name="move-target"
                  className="size-5 shrink-0 accent-[var(--color-accent-strong)]"
                  checked={chosen === option.id}
                  onChange={() => setChosen(option.id)}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <bdi dir="auto" className="truncate text-sm font-bold">
                    {option.name}
                  </bdi>
                  <span className="text-meta text-ink-muted figures">
                    {option.destination} · {formatDateRange(option.startDate, option.endDate)}
                  </span>
                </span>
                {containsBooking && (
                  <span className="shrink-0 rounded-chip bg-accent-tint px-2 py-0.5 text-xs font-bold text-accent-strong">
                    {t.datesFit}
                  </span>
                )}
              </label>
            ))}
          </fieldset>
        )}
      </div>
    </Dialog>
  );
}
