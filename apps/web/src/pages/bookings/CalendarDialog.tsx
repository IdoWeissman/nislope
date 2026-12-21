import { useMutation, useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { CopyIcon, DownloadIcon } from '../../components/Icons';
import { ErrorState, Skeleton } from '../../components/States';
import { Switch } from '../../components/Switch';
import { useToast } from '../../components/Toast';
import { graphql } from '../../gql';
import type { ReminderPreferencesInput } from '../../gql/graphql';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { useTrip } from '../../lib/trip';

const CalendarSettingsDocument = graphql(`
  query CalendarSettings($id: ID!) {
    trip(id: $id) {
      id
      calendarUrl
      myReminderPreferences {
        checkIn
        leaveForAirport
        checkOut
        startingSoon
        email
      }
    }
  }
`);

const UpdateRemindersDocument = graphql(`
  mutation UpdateReminderPreferences($tripId: ID!, $input: ReminderPreferencesInput!) {
    updateReminderPreferences(tripId: $tripId, input: $input) {
      checkIn
      leaveForAirport
      checkOut
      startingSoon
      email
    }
  }
`);

const ResetCalendarDocument = graphql(`
  mutation ResetCalendarLink($tripId: ID!) {
    resetCalendarLink(tripId: $tripId)
  }
`);

type PrefKey = keyof Required<ReminderPreferencesInput>;

const REMINDER_KEYS: PrefKey[] = [
  'checkIn',
  'leaveForAirport',
  'checkOut',
  'startingSoon',
  'email',
];

/** Calendar & reminders — design canvas "Calendar and reminders" / rules §2 · 11. */
export function CalendarDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { trip, isOwner } = useTrip();
  const msgs = useMessages();
  const t = msgs.bookings.calendar;
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const { data, loading, error, refetch } = useQuery(CalendarSettingsDocument, {
    variables: { id: trip.id },
    skip: !open,
  });
  const [update] = useMutation(UpdateRemindersDocument);
  const [reset, { loading: resetting }] = useMutation(ResetCalendarDocument);

  const url = data?.trip?.calendarUrl ?? '';
  const webcal = url.replace(/^https?:/, 'webcal:');
  const prefs = data?.trip?.myReminderPreferences;
  const apps = [
    {
      label: 'Google Calendar',
      href: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    },
    { label: 'Apple Calendar', href: webcal },
    {
      label: 'Outlook',
      href: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent(trip.name)}`,
    },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(webcal);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(t.copyFailed, 'error');
    }
  }

  function toggle(key: PrefKey) {
    if (!prefs) return;
    const next = { ...prefs, [key]: !prefs[key] };
    void update({
      variables: { tripId: trip.id, input: { [key]: next[key] } },
      optimisticResponse: {
        __typename: 'Mutation',
        updateReminderPreferences: { ...next, __typename: 'ReminderPreferences' },
      },
      update: (cache, { data: d }) => {
        if (!d) return;
        cache.modify({
          id: cache.identify({ __typename: 'Trip', id: trip.id }),
          fields: { myReminderPreferences: () => d.updateReminderPreferences },
        });
      },
    }).catch((err: unknown) => toast(messageFromError(err), 'error'));
  }

  return (
    <Dialog open={open} onClose={onClose} title={t.title} wide>
      {loading && !data ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-24" />
          <Skeleton className="h-64" />
        </div>
      ) : error || !data?.trip || !prefs ? (
        <ErrorState message={t.loadFailed} onRetry={() => void refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          <section aria-labelledby="cal-sub" className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h3 id="cal-sub" className="text-[15px] font-bold">
                {t.subscribe}
              </h3>
              <p className="text-[13px] text-ink-muted">{t.subscribeBody}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {apps.map((a) => (
                <a
                  key={a.label}
                  href={a.href}
                  target={a.href.startsWith('http') ? '_blank' : undefined}
                  rel="noreferrer"
                  className="flex min-h-11 items-center rounded-control border border-border-input px-3.5 text-sm font-semibold text-ink no-underline hover:bg-surface-muted"
                >
                  {a.label}
                </a>
              ))}
            </div>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {t.privateLink}
              <span className="flex flex-wrap gap-2">
                <input
                  readOnly
                  value={webcal}
                  onFocus={(e) => e.target.select()}
                  className="h-11 min-w-0 flex-[1_1_240px] rounded-control border border-border-input bg-bg px-3 text-sm font-normal text-ink-secondary"
                />
                <Button variant="secondary" onClick={() => void copy()}>
                  <CopyIcon size={16} />
                  <span aria-live="polite">{copied ? t.copied : t.copy}</span>
                </Button>
              </span>
            </label>
            <p className="text-[13px] text-ink-muted">
              {t.anyoneWithLink}{' '}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-6 font-semibold text-negative-ink"
                >
                  {t.resetLink}
                </button>
              )}
            </p>
          </section>

          <section aria-labelledby="cal-rem" className="flex flex-col">
            <div className="mb-1.5 flex flex-col gap-1">
              <h3 id="cal-rem" className="text-[15px] font-bold">
                {t.remindersForYou}
              </h3>
              <p className="text-[13px] text-ink-muted">{t.remindersBody}</p>
            </div>
            {REMINDER_KEYS.map((key) => {
              const r = { key, ...t.reminders[key] };
              const on = prefs[r.key];
              const disabled =
                r.key === 'email' && !REMINDER_KEYS.slice(0, 4).some((x) => prefs[x]);
              return (
                <div
                  key={r.key}
                  className="flex min-h-14 items-center gap-3 border-t border-surface-muted"
                >
                  <span className="flex flex-1 flex-col">
                    <span className="text-sm font-semibold">{r.title}</span>
                    <span className="text-xs text-ink-muted">{r.when}</span>
                  </span>
                  <Switch
                    checked={on}
                    onChange={() => toggle(r.key)}
                    aria-label={r.title}
                    disabled={disabled}
                    className="shrink-0"
                  />
                </div>
              );
            })}
          </section>

          <div className="sticky -bottom-5 -mx-5 -mb-5 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface px-5 py-4">
            <a
              href={url}
              download={`${trip.name}.ics`}
              className="flex min-h-11 items-center gap-2 rounded-control px-3.5 text-sm font-semibold no-underline"
            >
              <DownloadIcon size={16} />
              {t.download}
            </a>
            <Button onClick={onClose}>{t.done}</Button>
          </div>

          {confirmReset && (
            <ConfirmDialog
              title={t.resetTitle}
              body={t.resetBody}
              confirmLabel={t.resetLink}
              busy={resetting}
              onClose={() => setConfirmReset(false)}
              onConfirm={() =>
                void reset({ variables: { tripId: trip.id } })
                  .then(async () => {
                    await refetch();
                    setConfirmReset(false);
                    toast(t.resetDone);
                  })
                  .catch((err: unknown) => toast(messageFromError(err), 'error'))
              }
            />
          )}
        </div>
      )}
    </Dialog>
  );
}
