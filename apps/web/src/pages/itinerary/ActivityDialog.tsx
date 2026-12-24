import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { SelectField } from '../../components/Fields';
import { ExternalIcon, PencilIcon, TrashIcon } from '../../components/Icons';
import { PlaceSheet } from '../../components/PlaceSheet';
import { asksWho } from '../../lib/joining';
import { activityDirections, linkText } from '../../lib/activityForm';
import { BOOKING_TYPES } from '../../lib/bookings';
import { formatMoney, toNumber } from '../../lib/format';
import { useMessages } from '../../lib/language';
import { whenText } from '../../lib/partOfDay';
import { useTrip } from '../../lib/trip';
import type { Column } from './Board';
import { dayOptions, dayTitle, firstDayAhead } from './days';
import { IssueNotes } from './IssueNotes';
import { durationText } from './planText';
import type { ItineraryActivity, PlanIssue } from './queries';
import { useAnswer } from './useAnswer';
import { AnswerButtons, WhosJoining } from './WhosJoining';

interface Props {
  activity: ItineraryActivity;
  column: Column;
  columns: Column[];
  issues?: PlanIssue[];
  canEdit: boolean;
  /** A booked plan moves with its booking, and a finished one stays where it happened. */
  movable: boolean;
  /** Its day is over: who joined is a record now. */
  over: boolean;
  onEdit: () => void;
  onMove: (columnId: string) => void;
  onRemove: () => void;
  removing: boolean;
  /** Why Remove didn't work. */
  failed?: string | null;
  onClose: () => void;
  /** Where focus goes when the card it opened from is gone, or there was none (a link). */
  returnFocus: () => HTMLElement | null;
}

const LINK =
  // the 44px target reaches into the gaps around it, so the rows stay evenly spaced
  '-my-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-accent-strong underline-offset-2 hover:underline';

/** An opened activity — rules §2 · 03 Activity sheet: everything about it, and what to do with it. */
export function ActivityDialog({
  activity: a,
  column,
  columns,
  issues,
  canEdit,
  movable,
  over,
  onEdit,
  onMove,
  onRemove,
  removing,
  failed,
  onClose,
  returnFocus,
}: Props) {
  const msgs = useMessages();
  const m = msgs.itinerary;
  const t = m.sheet;
  const { trip } = useTrip();
  const [placeOpen, setPlaceOpen] = useState(false);
  const directions = activityDirections(a);
  const booked = a.booking ? BOOKING_TYPES[a.booking.type] : null;
  const group = asksWho(a, trip.members.length);
  const asks = group && !over;
  const answer = useAnswer(a);
  const manage = canEdit && (
    <>
      <Button
        variant="destructive"
        className="-ms-3 me-auto px-3"
        disabled={removing}
        onClick={onRemove}
      >
        <TrashIcon size={16} />
        {t.remove}
      </Button>
      <Button variant={asks ? 'secondary' : 'primary'} onClick={onEdit}>
        <PencilIcon size={16} />
        {t.edit}
      </Button>
    </>
  );
  return (
    <Dialog
      open
      onClose={onClose}
      title={a.title}
      // the common answer sits within thumb's reach; managing the activity comes after it
      footer={asks ? <AnswerButtons activity={a} answer={answer} /> : manage}
      returnFocus={returnFocus}
    >
      <div className="flex flex-col gap-4">
        <IssueNotes issues={issues} />
        {group && (
          <WhosJoining
            activity={a}
            over={over}
            onClear={asks ? () => answer.give(null) : undefined}
          />
        )}
        <dl className="flex flex-col gap-3">
          <Row label={t.when}>
            {dayTitle(column)}
            <span className="figures"> · {whenText(a) ?? m.anyTime}</span>
          </Row>
          {a.durationMinutes && <Row label={t.takes}>{durationText(a.durationMinutes)}</Row>}
          {(a.location || a.place) && (
            <Row label={t.where}>
              {a.location && (
                <bdi dir="auto" className="wrap-anywhere">
                  {a.location}
                </bdi>
              )}
              <span className="flex flex-wrap gap-x-5">
                {a.place && (
                  <button type="button" className={LINK} onClick={() => setPlaceOpen(true)}>
                    {m.placeDetails}
                  </button>
                )}
                {directions && (
                  <a className={LINK} href={directions} target="_blank" rel="noreferrer">
                    {msgs.overview.directions}
                    <ExternalIcon size={14} />
                    <span className="sr-only">
                      {t.directionsFor(a.title)}
                      {t.opensNewTab}
                    </span>
                  </a>
                )}
              </span>
            </Row>
          )}
          {a.costPerPerson && (
            <Row label={t.cost}>
              {toNumber(a.costPerPerson) === 0
                ? m.free
                : m.perPerson(formatMoney(toNumber(a.costPerPerson), trip.currency))}
            </Row>
          )}
          {a.description && (
            <Row label={t.notes}>
              <p dir="auto" className="font-normal wrap-anywhere whitespace-pre-wrap">
                {a.description}
              </p>
            </Row>
          )}
          {a.link && (
            <Row label={t.link}>
              <a className={`${LINK} max-w-full`} href={a.link} target="_blank" rel="noreferrer">
                <bdi dir="ltr" className="min-w-0 truncate">
                  {linkText(a.link)}
                </bdi>
                <ExternalIcon size={14} className="shrink-0" />
                <span className="sr-only">{t.opensNewTab}</span>
              </a>
            </Row>
          )}
          {a.booking && booked && (
            <Row label={t.booking}>
              <Link to={`../bookings/${a.booking.id}`} relative="path" className={LINK}>
                <span
                  className={`rounded-chip px-1.5 py-0.5 text-xs tracking-[0.04em] ${booked.chip}`}
                >
                  {booked.code}
                </span>
                {t.openBooking}
              </Link>
            </Row>
          )}
          <Row label={t.addedBy}>{a.createdBy.name}</Row>
        </dl>
        {movable && (
          <SelectField
            label={m.moveToAnother}
            placeholder={m.moveToPlaceholder}
            value={undefined}
            acts
            onValueChange={onMove}
            options={dayOptions(columns).filter((o) => o.value !== column.id)}
            openAt={firstDayAhead(columns, column.id)}
          />
        )}
        {asks && canEdit && (
          <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
            {manage}
          </div>
        )}
        {failed && (
          <p role="alert" className="text-sm text-negative-ink">
            {failed}
          </p>
        )}
      </div>
      {placeOpen && a.place && (
        <PlaceSheet
          tripId={trip.id}
          placeId={a.place.id}
          title={a.title}
          onClose={() => setPlaceOpen(false)}
        />
      )}
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-meta text-ink-muted">{label}</dt>
      <dd className="flex flex-col text-sm font-semibold">
        <div>{children}</div>
      </dd>
    </div>
  );
}
