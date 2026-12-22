import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import { messageFromError } from '../../lib/errors';
import { withAnswer } from '../../lib/joining';
import { useMessages } from '../../lib/language';
import { useTrip } from '../../lib/trip';
import { SetJoiningDocument, type ItineraryActivity } from './queries';

export interface Answer {
  /** In, out, or null to take the answer back. */
  give: (next: boolean | null) => void;
  failed: string | null;
}

/** Saves the viewer's own answer: it shows at once, and goes back when saving fails. */
export function useAnswer(a: ItineraryActivity): Answer {
  const t = useMessages().itinerary.joining;
  const { trip, viewerId } = useTrip();
  const [failed, setFailed] = useState<string | null>(null);
  const [setJoining] = useMutation(SetJoiningDocument);
  const me = trip.members.find((m) => m.user.id === viewerId)?.user;
  const save = async (next: boolean | null) => {
    if (!me || next === a.viewerJoining) return;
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
  return { give: (next) => void save(next), failed };
}
