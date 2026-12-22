import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../../gql';
import type { MobilePlanFragment } from '../../gql/graphql';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { nameList, notAnswered, withAnswer } from '../../lib/shared';
import { useTrip } from '../../lib/trip';
import { colors, font, radius, space } from '../../theme/tokens';
import { CheckIcon } from '../Icons';
import { Text } from '../Text';
import { Faces } from './Faces';

export const SetJoiningDocument = graphql(`
  mutation SetPlanJoining($activityId: ID!, $joining: Boolean) {
    setJoining(activityId: $activityId, joining: $joining) {
      id
      ...MobilePlanJoining
    }
  }

  fragment MobilePlanJoining on Activity {
    joining {
      id
      name
    }
    notJoining {
      id
      name
    }
    viewerJoining
  }
`);

/** The viewer's own answer, in the sheet's footer. Pressing the chosen one again takes it back. */
export function AnswerButtons({ plan: p }: { plan: MobilePlanFragment }) {
  const t = useMessages().itinerary.joining;
  const { trip, viewerId } = useTrip();
  const [failed, setFailed] = useState<string | null>(null);
  const [setJoining] = useMutation(SetJoiningDocument);
  const me = trip.members.find((m) => m.user.id === viewerId)?.user;

  const answer = async (choice: boolean) => {
    if (!me) return;
    const next = p.viewerJoining === choice ? null : choice;
    setFailed(null);
    try {
      await setJoining({
        variables: { activityId: p.id, joining: next },
        optimisticResponse: {
          __typename: 'Mutation',
          setJoining: {
            __typename: 'Activity',
            id: p.id,
            ...withAnswer(p, { __typename: 'User' as const, id: me.id, name: me.name }, next),
          },
        },
      });
    } catch (err) {
      setFailed(messageFromError(err, t.failed));
    }
  };

  return (
    <View style={{ gap: space.s }}>
      <View style={styles.choices}>
        {[true, false].map((choice) => {
          const on = p.viewerJoining === choice;
          return (
            <Pressable
              key={String(choice)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => void answer(choice)}
              style={({ pressed }) => [
                styles.choice,
                on && styles.chosen,
                pressed && { opacity: 0.7 },
              ]}
            >
              {on && <CheckIcon size={16} color={colors.accentStrong} />}
              <Text
                variant="ui"
                color={on ? colors.accentStrong : colors.ink}
                style={{ fontFamily: font.bold }}
              >
                {choice ? t.in : t.out}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {failed && (
        <Text variant="meta" color={colors.negativeInk} accessibilityRole="alert">
          {failed}
        </Text>
      )}
    </View>
  );
}

/**
 * Everyone's answers on an opened plan (rules M1–M4 · App Itinerary), in the web's words. Once
 * it's `over` this is a record of who joined, and says nothing when nobody answered.
 */
export function WhosJoining({
  plan: p,
  over = false,
}: {
  plan: MobilePlanFragment;
  over?: boolean;
}) {
  const t = useMessages().itinerary.joining;
  const { trip, viewerId } = useTrip();
  if (over && p.joining.length + p.notJoining.length === 0) return null;
  const groups = [
    { label: over ? t.joined : t.joining, people: p.joining },
    { label: over ? t.didntJoin : t.notJoining, people: p.notJoining },
    { label: over ? t.neverSaid : t.noAnswer, people: notAnswered(p, trip.members) },
  ].filter((g) => g.people.length > 0);
  return (
    <View style={{ gap: space.s }}>
      <Text variant="meta" color={colors.inkMuted} accessibilityRole="header">
        {over ? t.titleOver : t.title}
      </Text>
      {groups.map((g) => (
        <View key={g.label} accessible style={styles.group}>
          <Faces people={g.people} size={32} />
          <View style={{ flex: 1 }}>
            <Text variant="meta" color={colors.inkMuted}>
              {g.label} · {g.people.length}
            </Text>
            <Text variant="strong">{nameList(g.people, viewerId, t.you)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', gap: space.s },
  choice: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  chosen: { borderColor: colors.accentStrong, backgroundColor: colors.accentTint },
  group: { flexDirection: 'row', alignItems: 'center', gap: space.s },
});
