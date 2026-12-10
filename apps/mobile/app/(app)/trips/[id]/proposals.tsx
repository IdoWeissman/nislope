import { useMutation, useQuery } from '@apollo/client/react';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Avatar } from '../../../../src/components/Avatar';
import { Button } from '../../../../src/components/Button';
import { CheckIcon, ChevronUpIcon } from '../../../../src/components/Icons';
import { Segmented } from '../../../../src/components/Segmented';
import { OptionSheet, Sheet } from '../../../../src/components/Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../src/components/States';
import { Text } from '../../../../src/components/Text';
import { TextField } from '../../../../src/components/TextField';
import { useToast } from '../../../../src/components/Toast';
import { graphql } from '../../../../src/gql';
import type { ActivityStatus, ProposalListQuery } from '../../../../src/gql/graphql';
import { messageFromError } from '../../../../src/lib/errors';
import { formatDay, formatMoney, formatRelative, toNumber } from '../../../../src/lib/format';
import { isLargeText } from '../../../../src/lib/textScale';
import { useTrip } from '../../../../src/lib/trip';
import { colors, font, radius, space } from '../../../../src/theme/tokens';

export const ProposalListDocument = graphql(`
  query ProposalList($id: ID!, $status: ActivityStatus!) {
    trip(id: $id) {
      id
      voteThreshold
      proposalCounts {
        proposed
        scheduled
        declined
      }
      days {
        id
        position
        date
      }
      proposals(status: $status) {
        id
        title
        description
        location
        costPerPerson
        status
        createdAt
        voteCount
        viewerHasVoted
        voters {
          id
          name
        }
        createdBy {
          id
          name
        }
      }
    }
  }
`);

const ToggleVoteDocument = graphql(`
  mutation ToggleVote($activityId: ID!) {
    toggleVote(activityId: $activityId) {
      id
      voteCount
      viewerHasVoted
      voters {
        id
        name
      }
      status
    }
  }
`);

const DeclineDocument = graphql(`
  mutation DeclineActivity($activityId: ID!) {
    declineActivity(activityId: $activityId) {
      id
      status
    }
  }
`);

const ProposeDocument = graphql(`
  mutation Propose($input: ProposeActivityInput!) {
    proposeActivity(input: $input) {
      id
    }
  }
`);

type Proposal = NonNullable<ProposalListQuery['trip']>['proposals'][number];
type Voter = Proposal['voters'][number];

const TABS: { value: ActivityStatus; label: string; key: 'proposed' | 'scheduled' | 'declined' }[] =
  [
    { value: 'PROPOSED', label: 'Open', key: 'proposed' },
    { value: 'SCHEDULED', label: 'Accepted', key: 'scheduled' },
    { value: 'DECLINED', label: 'Declined', key: 'declined' },
  ];

/** "No votes yet", "You voted", "Maya and you voted", "Ido, Maya and Noa voted". */
function voterLine(voters: Voter[], viewerId: string) {
  if (voters.length === 0) return 'No votes yet';
  const names = [
    ...voters.filter((v) => v.id !== viewerId).map((v) => v.name.split(' ')[0]!),
    ...(voters.some((v) => v.id === viewerId) ? ['you'] : []),
  ];
  const list =
    names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${list.charAt(0).toUpperCase()}${list.slice(1)} voted`;
}

/**
 * Proposals on the phone (rules §2 · 04, M1–M4): compact cards, the vote as faces taking seats
 * (dashed seats still open), and a full-width Vote / Voted button in Vote violet.
 */
export default function ProposalsScreen() {
  const { trip, canEdit, isOwner, viewerId } = useTrip();
  const stacked = isLargeText(useWindowDimensions().fontScale);
  const toast = useToast();
  const me = trip.members.find((m) => m.user.id === viewerId)?.user;
  const memberIndex = (id: string) =>
    Math.max(
      0,
      trip.members.findIndex((m) => m.user.id === id),
    );
  const [status, setStatus] = useState<ActivityStatus>('PROPOSED');
  const [proposing, setProposing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { data, loading, error, refetch } = useQuery(ProposalListDocument, {
    variables: { id: trip.id, status },
  });
  const [toggleVote] = useMutation(ToggleVoteDocument, {
    refetchQueries: ['TripShell'],
    onCompleted: (res) => {
      if (res.toggleVote.status === 'SCHEDULED') {
        toast('Accepted — it’s on the itinerary now.');
        void refetch();
      }
    },
    onError: (err) => toast(messageFromError(err, "Couldn't save your vote."), 'error'),
  });
  const [decline] = useMutation(DeclineDocument, {
    refetchQueries: ['TripShell', 'ProposalList'],
    onError: (err) => toast(messageFromError(err, "Couldn't decline it."), 'error'),
  });

  const counts = data?.trip?.proposalCounts;
  // Votes and declines change status optimistically, so a card leaves its tab at once.
  const proposals = (data?.trip?.proposals ?? []).filter((p) => p.status === status);
  const threshold = data?.trip?.voteThreshold ?? 2;

  const vote = (p: Proposal) => {
    const voted = !p.viewerHasVoted;
    const voteCount = p.voteCount + (voted ? 1 : -1);
    void toggleVote({
      variables: { activityId: p.id },
      optimisticResponse: {
        __typename: 'Mutation',
        toggleVote: {
          __typename: 'Activity',
          id: p.id,
          voteCount,
          viewerHasVoted: voted,
          voters: voted
            ? [...p.voters, { __typename: 'User' as const, id: viewerId, name: me?.name ?? 'You' }]
            : p.voters.filter((v) => v.id !== viewerId),
          status: voteCount >= threshold ? 'SCHEDULED' : 'PROPOSED',
        },
      },
    });
  };

  const refresh = async () => {
    setRefreshing(true);
    await refetch().catch(() => undefined);
    setRefreshing(false);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={stacked ? styles.headStack : styles.headRow}>
          <View style={[stacked ? styles.headTextStacked : styles.headText, { gap: space.xs }]}>
            <Text variant="headline" accessibilityRole="header">
              Proposals
            </Text>
            <Text variant="ui" color={colors.inkMuted}>
              Ideas need {threshold} votes to land on the itinerary.
            </Text>
          </View>
          {canEdit && <Button label="Propose" onPress={() => setProposing(true)} />}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Segmented
            label="Status"
            value={status}
            onChange={setStatus}
            options={TABS.map((t) => ({
              value: t.value,
              label: counts ? `${t.label} · ${counts[t.key]}` : t.label,
            }))}
          />
        </ScrollView>

        {error && !data ? (
          <ErrorBlock message="We couldn't load proposals." onRetry={() => void refetch()} />
        ) : loading && !data ? (
          [0, 1, 2].map((i) => (
            <Skeleton key={i} style={{ height: 168, borderRadius: radius.card }} />
          ))
        ) : proposals.length === 0 ? (
          <EmptyBlock
            message={
              status === 'PROPOSED'
                ? 'No open proposals. Propose an idea and let the group vote.'
                : status === 'SCHEDULED'
                  ? 'Nothing accepted yet. Check back after the group votes.'
                  : 'Nothing declined.'
            }
            action={
              status === 'PROPOSED' && canEdit
                ? { label: 'Propose an idea', onPress: () => setProposing(true) }
                : undefined
            }
          />
        ) : (
          proposals.map((p) => {
            const remaining = Math.max(0, threshold - p.voteCount);
            const open = p.status === 'PROPOSED';
            const meta = [
              p.location,
              p.costPerPerson && `${formatMoney(toNumber(p.costPerPerson), trip.currency)} pp`,
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <View key={p.id} style={styles.card}>
                <View style={{ gap: 2 }}>
                  <Text variant="title">{p.title}</Text>
                  {meta ? (
                    <Text variant="meta" color={colors.inkMuted}>
                      {meta}
                    </Text>
                  ) : null}
                </View>
                {p.description ? (
                  <Text variant="ui" color={colors.inkSecondary} style={{ lineHeight: 21 }}>
                    {p.description}
                  </Text>
                ) : null}
                <View style={styles.voteRow}>
                  <VoteSeats
                    voters={p.voters}
                    seats={Math.max(threshold, p.voters.length)}
                    memberIndex={memberIndex}
                  />
                  <View style={{ flex: 1, minWidth: 150 }}>
                    <Text variant="ui" style={{ fontFamily: font.semibold }}>
                      {voterLine(p.voters, viewerId)}
                    </Text>
                    <Text variant="meta" color={colors.inkMuted}>
                      {open
                        ? remaining === 1
                          ? '1 more vote puts it on the plan'
                          : `${remaining} more votes put it on the plan`
                        : p.status === 'SCHEDULED'
                          ? 'On the itinerary'
                          : 'Declined'}
                    </Text>
                  </View>
                </View>
                {open && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: p.viewerHasVoted, disabled: !canEdit }}
                    accessibilityLabel={`${p.viewerHasVoted ? 'Voted' : 'Vote'} for ${p.title}`}
                    disabled={!canEdit}
                    onPress={() => vote(p)}
                    style={[
                      styles.voteBtn,
                      !canEdit ? styles.voteOff : p.viewerHasVoted ? styles.voted : styles.unvoted,
                    ]}
                  >
                    {p.viewerHasVoted ? (
                      <CheckIcon size={18} color={colors.surface} />
                    ) : (
                      <ChevronUpIcon size={18} color={canEdit ? colors.vote : colors.inkMuted} />
                    )}
                    <Text
                      variant="strong"
                      color={
                        !canEdit ? colors.inkMuted : p.viewerHasVoted ? colors.surface : colors.vote
                      }
                      style={{ fontFamily: font.semibold }}
                    >
                      {p.viewerHasVoted ? 'Voted' : 'Vote'}
                    </Text>
                  </Pressable>
                )}
                <View style={styles.footer}>
                  <View style={styles.by}>
                    <Avatar name={p.createdBy.name} index={memberIndex(p.createdBy.id)} size={24} />
                    <Text variant="meta" color={colors.inkMuted} style={{ flexShrink: 1 }}>
                      Proposed by {p.createdBy.id === viewerId ? 'you' : p.createdBy.name} ·{' '}
                      {formatRelative(p.createdAt)}
                    </Text>
                  </View>
                  {isOwner && open && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Decline ${p.title}`}
                      onPress={() =>
                        void decline({
                          variables: { activityId: p.id },
                          optimisticResponse: {
                            __typename: 'Mutation',
                            declineActivity: {
                              __typename: 'Activity',
                              id: p.id,
                              status: 'DECLINED',
                            },
                          },
                        })
                      }
                      style={styles.decline}
                    >
                      <Text
                        variant="ui"
                        color={colors.inkSecondary}
                        style={{ fontFamily: font.semibold }}
                      >
                        Decline
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
      {proposing && (
        <ProposeSheet
          tripId={trip.id}
          currency={trip.currency}
          days={data?.trip?.days ?? []}
          onDone={() => {
            setProposing(false);
            setStatus('PROPOSED');
            void refetch();
          }}
          onClose={() => setProposing(false)}
        />
      )}
    </View>
  );
}

/** One seat per vote needed: faces settle into seats in voting order; open seats are dashed. */
function VoteSeats({
  voters,
  seats,
  memberIndex,
}: {
  voters: Voter[];
  seats: number;
  memberIndex: (id: string) => number;
}) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${voters.length} of ${seats} votes`}
      style={styles.seats}
    >
      {Array.from({ length: seats }, (_, i) => {
        const v = voters[i];
        return v ? (
          <SeatIn key={v.id}>
            <Avatar name={v.name} index={memberIndex(v.id)} />
          </SeatIn>
        ) : (
          <View key={`seat-${i}`} style={styles.seat} />
        );
      })}
    </View>
  );
}

/** animate-seat-in (rules §1.8): 200ms, scale 0.6 → 1 with a fade. */
function SeatIn({ children }: { children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // Motion stays off when the phone asks for reduced motion.
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) =>
      reduce
        ? v.setValue(1)
        : Animated.timing(v, { toValue: 1, duration: 200, useNativeDriver: true }).start(),
    );
  }, [v]);
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

const ANY_DAY = 'any';

/** Propose an idea: what, where, a cost per person and a day, if known. */
function ProposeSheet({
  tripId,
  currency,
  days,
  onDone,
  onClose,
}: {
  tripId: string;
  currency: string;
  days: { id: string; position: number; date: string }[];
  onDone: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [cost, setCost] = useState('');
  const [description, setDescription] = useState('');
  const [dayId, setDayId] = useState(ANY_DAY);
  const [pickingDay, setPickingDay] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; cost?: string }>({});
  const [propose, { loading }] = useMutation(ProposeDocument, { refetchQueries: ['TripShell'] });
  const day = days.find((d) => d.id === dayId);

  const submit = async () => {
    const next = {
      title: title.trim() ? undefined : 'Say what the idea is.',
      cost:
        !cost || /^\d{1,10}(\.\d{1,2})?$/.test(cost.trim())
          ? undefined
          : 'Use an amount like 25 or 12.50.',
    };
    setErrors(next);
    if (next.title || next.cost) return;
    try {
      await propose({
        variables: {
          input: {
            tripId,
            title: title.trim(),
            location: location.trim() || null,
            description: description.trim() || null,
            costPerPerson: cost.trim() || null,
            dayId: day?.id ?? null,
          },
        },
      });
      toast('Proposed — the group can vote now.');
      onDone();
    } catch (err) {
      toast(messageFromError(err, "Couldn't propose it. Please try again."), 'error');
    }
  };

  return (
    <>
      <Sheet
        title="Propose an idea"
        onClose={onClose}
        footer={
          <Button
            label={loading ? 'Submitting…' : 'Submit for a vote'}
            busy={loading}
            onPress={() => void submit()}
            style={{ backgroundColor: colors.vote }}
          />
        }
      >
        <TextField
          label="What"
          value={title}
          onChangeText={setTitle}
          error={errors.title}
          placeholder="Sunset at Miradouro da Graça"
        />
        <TextField label="Where (optional)" value={location} onChangeText={setLocation} />
        <TextField
          label={`Cost per person (optional, ${currency})`}
          value={cost}
          onChangeText={setCost}
          error={errors.cost}
          keyboardType="decimal-pad"
          placeholder="0.00"
        />
        <View style={{ gap: 6 }}>
          <Text variant="strong">Day</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Day: ${day ? `Day ${day.position + 1}` : 'Any day'}. Change`}
            onPress={() => setPickingDay(true)}
            style={styles.field}
          >
            <Text>{day ? `Day ${day.position + 1} · ${formatDay(day.date)}` : 'Any day'}</Text>
            <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
              Change
            </Text>
          </Pressable>
        </View>
        <TextField
          label="Why (optional)"
          value={description}
          onChangeText={setDescription}
          multiline
          style={{ height: 96, paddingTop: 12, textAlignVertical: 'top' }}
        />
      </Sheet>
      {pickingDay && (
        <OptionSheet
          title="Day"
          value={dayId}
          options={[
            { value: ANY_DAY, label: 'Any day' },
            ...days.map((d) => ({
              value: d.id,
              label: `Day ${d.position + 1} · ${formatDay(d.date)}`,
            })),
          ]}
          onPick={setDayId}
          onClose={() => setPickingDay(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingTop: space.l, paddingBottom: space.xl, gap: space.m + 4 },
  headRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.m },
  headText: { flex: 1 },
  // large text (§1.6): the text gets the full width and the button drops under it
  headStack: { alignItems: 'flex-start', gap: space.s + 4 },
  headTextStacked: { alignSelf: 'stretch' },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    padding: space.m,
    gap: space.m - 4,
  },
  voteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    paddingTop: space.m - 4,
  },
  seats: { flexDirection: 'row', gap: 6 },
  seat: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderInput,
  },
  voteBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  unvoted: { borderColor: colors.vote, backgroundColor: colors.surface },
  voted: { borderColor: colors.vote, backgroundColor: colors.vote },
  voteOff: { borderColor: colors.border, backgroundColor: colors.surfaceMuted },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s,
  },
  by: { flexDirection: 'row', alignItems: 'center', gap: space.s, flexShrink: 1 },
  decline: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.m - 4 },
  field: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
