import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import { AvatarStack } from '../../components/Bits';
import { CheckIcon } from '../../components/Icons';
import { messageFromError } from '../../lib/errors';
import { nameList, notAnswered, withAnswer } from '../../lib/joining';
import { useMessages } from '../../lib/language';
import { useMemberIndexOf, useTrip } from '../../lib/trip';
import { SetJoiningDocument, type ItineraryActivity } from './queries';

/** The viewer's own answer, in the sheet's footer. Pressing the chosen one again takes it back. */
export function AnswerButtons({ activity: a }: { activity: ItineraryActivity }) {
  const t = useMessages().itinerary.joining;
  const { trip, viewerId } = useTrip();
  const [failed, setFailed] = useState<string | null>(null);
  const [setJoining] = useMutation(SetJoiningDocument);
  const me = trip.members.find((m) => m.user.id === viewerId)?.user;

  const answer = async (choice: boolean) => {
    if (!me) return;
    const next = a.viewerJoining === choice ? null : choice;
    setFailed(null);
    try {
      await setJoining({
        variables: { activityId: a.id, joining: next },
        optimisticResponse: {
          __typename: 'Mutation',
          setJoining: {
            __typename: 'Activity',
            id: a.id,
            ...withAnswer(a, { __typename: 'User' as const, id: me.id, name: me.name }, next),
          },
        },
      });
    } catch (err) {
      setFailed(messageFromError(err, t.failed));
    }
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <div role="group" aria-labelledby="whos-joining" className="grid grid-cols-2 gap-2">
        {[true, false].map((choice) => {
          const on = a.viewerJoining === choice;
          return (
            <button
              key={String(choice)}
              type="button"
              aria-pressed={on}
              onClick={() => void answer(choice)}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-control border-[1.5px] px-3 text-body font-bold ${
                on
                  ? 'border-accent-strong bg-accent-tint text-accent-strong'
                  : 'border-border-input bg-surface text-ink hover:bg-surface-muted'
              }`}
            >
              {on && <CheckIcon size={16} />}
              {choice ? t.in : t.out}
            </button>
          );
        })}
      </div>
      {failed && (
        <p role="alert" className="text-sm text-negative-ink">
          {failed}
        </p>
      )}
    </div>
  );
}

/**
 * Everyone's answers on an opened activity (rules §2 · 03): faces and names by answer. Once it's
 * `over` this is a record of who joined, and says nothing when nobody answered.
 */
export function WhosJoining({
  activity: a,
  over = false,
}: {
  activity: ItineraryActivity;
  over?: boolean;
}) {
  const t = useMessages().itinerary.joining;
  const { trip, viewerId } = useTrip();
  const indexOf = useMemberIndexOf();
  if (over && a.joining.length + a.notJoining.length === 0) return null;
  const groups = [
    { label: over ? t.joined : t.joining, people: a.joining },
    { label: over ? t.didntJoin : t.notJoining, people: a.notJoining },
    { label: over ? t.neverSaid : t.noAnswer, people: notAnswered(a, trip.members) },
  ].filter((g) => g.people.length > 0);

  return (
    <section aria-labelledby="whos-joining" className="flex flex-col gap-3">
      <h3 id="whos-joining" className="text-meta text-ink-muted">
        {over ? t.titleOver : t.title}
      </h3>
      <ul aria-live="polite" className="flex flex-col gap-2">
        {groups.map((g) => (
          <li key={g.label} className="flex items-center gap-3">
            <span aria-hidden="true" className="shrink-0">
              <AvatarStack people={g.people.map((p) => ({ ...p, index: indexOf(p.id) }))} max={4} />
            </span>
            <span className="flex min-w-0 flex-col text-sm">
              <span className="text-meta text-ink-muted">
                {g.label} · <span className="figures">{g.people.length}</span>
              </span>
              <bdi className="font-semibold wrap-anywhere">
                {nameList(g.people, viewerId, t.you)}
              </bdi>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
