import { AvatarStack } from '../../components/Bits';
import { CheckIcon } from '../../components/Icons';
import { nameList, notAnswered } from '../../lib/joining';
import { useMessages } from '../../lib/language';
import { useMemberIndexOf, useTrip } from '../../lib/trip';
import type { ItineraryActivity } from './queries';
import type { Answer } from './useAnswer';

/** The viewer's own answer, in the sheet's footer. Pressing the chosen one again changes nothing. */
export function AnswerButtons({
  activity: a,
  answer,
}: {
  activity: ItineraryActivity;
  answer: Answer;
}) {
  const t = useMessages().itinerary.joining;
  return (
    <div className="flex w-full flex-col gap-2">
      <div
        id="my-answer"
        role="group"
        aria-labelledby="whos-joining"
        className="grid grid-cols-2 gap-2"
      >
        {[true, false].map((choice) => {
          const on = a.viewerJoining === choice;
          return (
            <button
              key={String(choice)}
              type="button"
              aria-pressed={on}
              onClick={() => answer.give(choice)}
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
      {answer.failed && (
        <p role="alert" className="text-sm text-negative-ink">
          {answer.failed}
        </p>
      )}
    </div>
  );
}

/**
 * Everyone's answers on an opened activity (rules §2 · 03): faces and names by answer. Once it's
 * `over` this is a record of who joined, and says nothing when nobody answered. `onClear` takes
 * the viewer's own answer back.
 */
export function WhosJoining({
  activity: a,
  over = false,
  onClear,
}: {
  activity: ItineraryActivity;
  over?: boolean;
  onClear?: () => void;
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
      <div className="flex items-center justify-between gap-3">
        <h3 id="whos-joining" className="text-meta text-ink-muted">
          {over ? t.titleOver : t.title}
        </h3>
        {onClear && a.viewerJoining !== null && (
          <button
            type="button"
            onClick={() => {
              onClear();
              // the button leaves with the answer
              document.querySelector<HTMLElement>('#my-answer button')?.focus();
            }}
            className="-my-3 min-h-11 text-sm font-bold text-accent-strong underline-offset-2 hover:underline"
          >
            {t.clear}
          </button>
        )}
      </div>
      {/* room for all three answers in the centred dialog, so the buttons below never move */}
      <ul aria-live="polite" className={`flex flex-col gap-2 ${onClear ? 'md:min-h-34' : ''}`}>
        {groups.map((g) => (
          <li key={g.label} className="flex items-center gap-3">
            <span aria-hidden="true" className="shrink-0">
              <AvatarStack people={g.people.map((p) => ({ ...p, index: indexOf(p.id) }))} max={4} />
            </span>
            <span className="flex min-w-0 flex-col text-sm">
              <span className="text-meta text-ink-muted">
                {g.label} · <span className="figures">{g.people.length}</span>
              </span>
              <span className="font-semibold wrap-anywhere">
                {/* inline in its line, so Latin names keep to the reading edge in Hebrew */}
                <bdi>{nameList(g.people, viewerId, t.you)}</bdi>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
