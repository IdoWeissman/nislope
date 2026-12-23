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
import type { Messages } from '../../../../../web/src/lib/i18n/messages';
import { useMessages } from '../../../../src/lib/language';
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

const TABS: { value: ActivityStatus; key: 'proposed' | 'scheduled' | 'declined' }[] = [
  { value: 'PROPOSED', key: 'proposed' },
  { value: 'SCHEDULED', key: 'scheduled' },
  { value: 'DECLINED', key: 'declined' },
];

/** "No votes yet", "You voted", "Maya and you voted", "Ido, Maya and Noa voted". */
function voterLine(voters: Voter[], viewerId: string, t: Messages['proposals']) {
  if (voters.length === 0) return t.noVotes;
  const names = [
    ...voters.filter((v) => v.id !== viewerId).map((v) => v.name.split(' ')[0]!),
    ...(voters.some((v) => v.id === viewerId) ? [t.you] : []),
  ];
  return t.votedBy(names);
}

/**
 * Proposals on the phone (rules §2 · 04, M1–M4): compact cards, the vote as faces taking seats
 * (dashed seats still open), and a full-width Vote / Voted button in Vote violet.
 */
export default function ProposalsScreen() {
  const { trip, canEdit, isOwner, viewerId } = useTrip();
  const stacked = isLargeText(useWindowDimensions().fontScale);
  const t = useMessages().proposals;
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
        toast(t.accepted);
        void refetch();
      }
    },
    onError: (err) => toast(messageFromError(err, t.app.voteFailed), 'error'),
  });
  const [decline] = useMutation(DeclineDocument, {
    refetchQueries: ['TripShell', 'ProposalList'],
    onError: (err) => toast(messageFromError(err, t.app.declineFailed), 'error'),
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
              {t.title}
            </Text>
            <Text variant="ui" color={colors.inkMuted}>
              {t.subtitle(threshold)}
            </Text>
          </View>
          {canEdit && <Button label={t.propose} onPress={() => setProposing(true)} />}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Segmented
            label={t.status}
            value={status}
            onChange={setStatus}
            options={TABS.map((tab) => ({
              value: tab.value,
              label: counts ? `${t.tabs[tab.key]} · ${counts[tab.key]}` : t.tabs[tab.key],
            }))}
          />
        </ScrollView>

        {error && !data ? (
          <ErrorBlock message={t.loadFailed} onRetry={() => void refetch()} />
        ) : loading && !data ? (
          [0, 1, 2].map((i) => (
            <Skeleton key={i} style={{ height: 168, borderRadius: radius.card }} />
          ))
        ) : proposals.length === 0 ? (
          <EmptyBlock
            message={
              status === 'PROPOSED'
                ? t.app.emptyOpen
                : status === 'SCHEDULED'
                  ? t.app.emptyAccepted
                  : t.app.emptyDeclined
            }
            action={
              status === 'PROPOSED' && canEdit
                ? { label: t.app.proposeIdea, onPress: () => setProposing(true) }
                : undefined
            }
          />
        ) : (
          proposals.map((p) => {
            const remaining = Math.max(0, threshold - p.voteCount);
            const open = p.status === 'PROPOSED';
            const meta = [
              p.location,
              p.costPerPerson && t.perPerson(formatMoney(toNumber(p.costPerPerson), trip.currency)),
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
                      {voterLine(p.voters, viewerId, t)}
                    </Text>
                    <Text variant="meta" color={colors.inkMuted}>
                      {open
                        ? t.moreVotes(remaining)
                        : p.status === 'SCHEDULED'
                          ? t.onItinerary
                          : t.declined}
                    </Text>
                  </View>
                </View>
                {open && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: p.viewerHasVoted, disabled: !canEdit }}
                    accessibilityLabel={`${p.viewerHasVoted ? t.voted : t.vote}${t.forTitle(p.title)}`}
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
                      {p.viewerHasVoted ? t.voted : t.vote}
                    </Text>
                  </Pressable>
                )}
                <View style={styles.footer}>
                  <View style={styles.by}>
                    <Avatar name={p.createdBy.name} index={memberIndex(p.createdBy.id)} size={24} />
                    <Text variant="meta" color={colors.inkMuted} style={{ flexShrink: 1 }}>
                      {t.proposedBy(p.createdBy.id === viewerId ? null : p.createdBy.name)}
                      {formatRelative(p.createdAt)}
                    </Text>
                  </View>
                  {isOwner && open && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t.declineTitle(p.title)}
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
                        {t.decline}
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
  const t = useMessages().proposals;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t.seats(voters.length, seats)}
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
  const t = useMessages().proposals;
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [cost, setCost] = useState('');
  const [description, setDescription] = useState('');
  const [dayId, setDayId] = useState(ANY_DAY);
  const [pickingDay, setPickingDay] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; cost?: string }>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [propose, { loading }] = useMutation(ProposeDocument, { refetchQueries: ['TripShell'] });
  const day = days.find((d) => d.id === dayId);
  const dirty = !!(title || location || cost || description) || dayId !== ANY_DAY;

  const submit = async () => {
    const next = {
      title: title.trim() ? undefined : t.app.sayWhat,
      cost: !cost || /^\d{1,10}(\.\d{1,2})?$/.test(cost.trim()) ? undefined : t.app.amountHint,
    };
    setErrors(next);
    if (next.title || next.cost) return;
    setFailed(null);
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
      toast(t.app.proposed);
      onDone();
    } catch (err) {
      setFailed(messageFromError(err, t.app.proposeFailed));
    }
  };

  return (
    <>
      <Sheet
        title={t.app.proposeIdea}
        onClose={onClose}
        dirty={dirty && !loading}
        footer={
          <View style={{ gap: space.s }}>
            {failed && (
              <Text accessibilityRole="alert" color={colors.negativeInk}>
                {failed}
              </Text>
            )}
            <Button
              label={loading ? t.submitting : t.submit}
              busy={loading}
              onPress={() => void submit()}
              style={{ backgroundColor: colors.vote }}
            />
          </View>
        }
      >
        <TextField
          label={t.what}
          value={title}
          onChangeText={setTitle}
          error={errors.title}
          placeholder={t.app.whatPlaceholder}
        />
        <TextField label={t.app.whereOptional} value={location} onChangeText={setLocation} />
        <TextField
          label={t.app.costOptional(currency)}
          value={cost}
          onChangeText={setCost}
          error={errors.cost}
          keyboardType="decimal-pad"
          placeholder="0.00"
        />
        <View style={{ gap: 6 }}>
          <Text variant="strong">{t.day}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.app.dayA11y(day ? t.app.dayN(day.position + 1) : t.anyDay)}
            onPress={() => setPickingDay(true)}
            style={styles.field}
          >
            <Text>{day ? t.dayLabel(day.position + 1, formatDay(day.date)) : t.anyDay}</Text>
            <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
              {t.app.change}
            </Text>
          </Pressable>
        </View>
        <TextField
          label={t.app.whyOptional}
          value={description}
          onChangeText={setDescription}
          multiline
          style={{ height: 96, paddingTop: 12, textAlignVertical: 'top' }}
        />
      </Sheet>
      {pickingDay && (
        <OptionSheet
          title={t.day}
          value={dayId}
          options={[
            { value: ANY_DAY, label: t.anyDay },
            ...days.map((d) => ({
              value: d.id,
              label: t.dayLabel(d.position + 1, formatDay(d.date)),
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
