import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Avatar } from '../../../../src/components/Avatar';
import { Button } from '../../../../src/components/Button';
import { ChevronDownIcon, ShareIcon, TrashIcon } from '../../../../src/components/Icons';
import { PickerField } from '../../../../src/components/PickerField';
import { ConfirmSheet, OptionSheet } from '../../../../src/components/Sheet';
import { Text } from '../../../../src/components/Text';
import { useToast } from '../../../../src/components/Toast';
import { graphql } from '../../../../src/gql';
import type { TripRole } from '../../../../src/gql/graphql';
import { logRequestError, messageFromError } from '../../../../src/lib/errors';
import { toNumber } from '../../../../src/lib/format';
import { WEB_URL } from '../../../../src/lib/config';
import { memberAction, ROLE_LABEL, ROLE_OPTIONS } from '../../../../src/lib/members';
import { useTrip, type TripShell } from '../../../../src/lib/trip';
import { colors, font, radius, space, TOUCH } from '../../../../src/theme/tokens';

const CreateInviteDocument = graphql(`
  mutation CreateInvite($tripId: ID!, $role: TripRole!) {
    createInviteLink(tripId: $tripId, role: $role)
  }
`);

const UpdateRoleDocument = graphql(`
  mutation UpdateMemberRole($tripId: ID!, $userId: ID!, $role: TripRole!) {
    updateMemberRole(tripId: $tripId, userId: $userId, role: $role) {
      role
    }
  }
`);

const RemoveMemberDocument = graphql(`
  mutation RemoveMember($tripId: ID!, $userId: ID!) {
    removeMember(tripId: $tripId, userId: $userId)
  }
`);

const DeleteTripDocument = graphql(`
  mutation DeleteTrip($id: ID!) {
    deleteTrip(id: $id)
  }
`);

const MemberBalancesDocument = graphql(`
  query MemberBalances($id: ID!) {
    trip(id: $id) {
      id
      balances {
        user {
          id
        }
        amount
      }
    }
  }
`);

type Member = TripShell['members'][number];

/**
 * Members on the phone (rules §2 · 06 and M1–M4 · App Members): opened from the header's Members
 * button. Owners invite with a link and change roles; owners remove others and everyone else can
 * leave, unless their balance isn't settled; the owner can delete the trip.
 */
export default function MembersScreen() {
  const { trip, viewerId, isOwner } = useTrip();
  const toast = useToast();
  const client = useApolloClient();
  const [removing, setRemoving] = useState<Member | null>(null);
  const [roleFor, setRoleFor] = useState<Member | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { data: balanceData, refetch } = useQuery(MemberBalancesDocument, {
    variables: { id: trip.id },
  });
  const [updateRole] = useMutation(UpdateRoleDocument, { refetchQueries: ['TripShell'] });
  const [removeMember, { loading: removingBusy }] = useMutation(RemoveMemberDocument);

  const balanceCents = (userId: string) =>
    Math.round(
      toNumber(balanceData?.trip?.balances.find((b) => b.user.id === userId)?.amount ?? '0') * 100,
    );

  /** Out of the trip: back to My trips, the trip dropped from the cache, the list refreshed. */
  const leaveTrip = () => {
    router.replace('/');
    client.cache.evict({ id: client.cache.identify({ __typename: 'Trip', id: trip.id }) });
    client.cache.gc();
    void client.refetchQueries({ include: ['Trips'] }).catch(() => undefined);
  };

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refetch().catch(() => undefined),
      client.refetchQueries({ include: ['TripShell'] }).catch(() => undefined),
    ]);
    setRefreshing(false);
  };

  const changeRole = async (m: Member, role: TripRole) => {
    if (role === m.role) return;
    try {
      await updateRole({ variables: { tripId: trip.id, userId: m.user.id, role } });
      toast(`${m.user.name} is now ${ROLE_LABEL[role].toLowerCase()}.`);
    } catch (err) {
      logRequestError('UpdateMemberRole', err);
      toast(messageFromError(err), 'error');
    }
  };

  const confirmRemove = async () => {
    if (!removing) return;
    const self = removing.user.id === viewerId;
    try {
      await removeMember({ variables: { tripId: trip.id, userId: removing.user.id } });
    } catch (err) {
      logRequestError('RemoveMember', err);
      toast(messageFromError(err), 'error');
      return;
    }
    setRemoving(null);
    if (self) {
      toast(`You left ${trip.name}.`);
      leaveTrip();
    } else {
      toast(`${removing.user.name} was removed from the trip.`);
      void client.refetchQueries({ include: ['TripShell'] }).catch(() => undefined);
    }
  };

  const removingSelf = removing?.user.id === viewerId;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={{ gap: 2 }}>
          <Text variant="headline" accessibilityRole="header">
            Members
          </Text>
          <Text variant="meta" color={colors.inkMuted}>
            Owners manage the trip. Editors add and vote. Viewers can only look.
          </Text>
        </View>

        {isOwner && <InviteCard tripId={trip.id} tripName={trip.name} />}

        <View style={styles.list}>
          <Text variant="title" accessibilityRole="header" style={styles.listHead}>
            On this trip · {trip.members.length}
          </Text>
          {trip.members.map((m, index) => {
            const isSelf = m.user.id === viewerId;
            const canChange = isOwner && m.role !== 'OWNER';
            const action = memberAction({
              role: m.role,
              isSelf,
              viewerIsOwner: isOwner,
              balanceCents: balanceCents(m.user.id),
              currency: trip.currency,
            });
            return (
              <View key={m.user.id} style={styles.row}>
                <View style={styles.who}>
                  <Avatar name={m.user.name} index={index} size={40} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="strong" numberOfLines={1}>
                      {m.user.name}
                      {isSelf && ' (you)'}
                    </Text>
                    <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
                      {m.user.email}
                    </Text>
                  </View>
                  {canChange ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Role for ${m.user.name}: ${ROLE_LABEL[m.role]}. Change`}
                      onPress={() => setRoleFor(m)}
                      style={({ pressed }) => [
                        styles.role,
                        pressed && { borderColor: colors.accent },
                      ]}
                    >
                      <Text variant="ui" style={styles.semibold}>
                        {ROLE_LABEL[m.role]}
                      </Text>
                      <ChevronDownIcon size={16} color={colors.inkSecondary} />
                    </Pressable>
                  ) : (
                    <View style={styles.roleText}>
                      <Text variant="ui" color={colors.inkSecondary} style={styles.semibold}>
                        {ROLE_LABEL[m.role]}
                      </Text>
                    </View>
                  )}
                </View>
                {action.kind === 'settleFirst' && (
                  <Text variant="meta" color={colors.inkMuted} style={styles.aside}>
                    {action.note}
                  </Text>
                )}
                {(action.kind === 'remove' || action.kind === 'leave') && (
                  <Button
                    variant="destructive"
                    label={action.kind === 'leave' ? 'Leave trip' : 'Remove'}
                    accessibilityLabel={
                      action.kind === 'leave' ? 'Leave this trip' : `Remove ${m.user.name}`
                    }
                    onPress={() => setRemoving(m)}
                    style={styles.aside}
                  />
                )}
              </View>
            );
          })}
        </View>

        {isOwner && <DeleteTripCard tripId={trip.id} tripName={trip.name} onDeleted={leaveTrip} />}
      </ScrollView>

      {roleFor && (
        <OptionSheet
          title={`Role for ${roleFor.user.name}`}
          value={roleFor.role}
          options={ROLE_OPTIONS}
          onPick={(role) => void changeRole(roleFor, role as TripRole)}
          onClose={() => setRoleFor(null)}
        />
      )}
      {removing && (
        <ConfirmSheet
          title={removingSelf ? 'Leave this trip?' : `Remove ${removing.user.name}?`}
          body={
            removingSelf
              ? 'You will lose access until someone invites you again. Your personal expenses on this trip will be deleted.'
              : `${removing.user.name} will lose access to this trip, and their personal expenses on it will be deleted.`
          }
          confirmLabel={removingSelf ? 'Leave trip' : 'Remove'}
          busyLabel={removingSelf ? 'Leaving…' : 'Removing…'}
          busy={removingBusy}
          onConfirm={() => void confirmRemove()}
          onClose={() => setRemoving(null)}
        />
      )}
    </View>
  );
}

/** Owners only: a role, a link that works for 7 days, and the phone's share sheet to send it. */
function InviteCard({ tripId, tripName }: { tripId: string; tripName: string }) {
  const toast = useToast();
  const [role, setRole] = useState<TripRole>('EDITOR');
  const [link, setLink] = useState<string | null>(null);
  const [create, { loading }] = useMutation(CreateInviteDocument);

  const generate = async () => {
    try {
      const res = await create({ variables: { tripId, role } });
      const token = res.data?.createInviteLink;
      if (token) setLink(`${WEB_URL}/join/${token}`);
    } catch (err) {
      logRequestError('CreateInvite', err);
      toast(messageFromError(err, "Couldn't create the link. Please try again."), 'error');
    }
  };

  const share = async () => {
    if (!link) return;
    try {
      await Share.share({ message: `Join ${tripName} on Nislope: ${link}`, url: link });
    } catch {
      // No share sheet here (the web preview): the web's Members page has Copy link.
      toast("Sharing isn't available here.", 'error');
    }
  };

  return (
    <View style={styles.card} accessibilityLabel="Invite people">
      <View style={{ gap: 2 }}>
        <Text variant="title" accessibilityRole="header">
          Invite people
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          Anyone with the link can join for 7 days.
        </Text>
      </View>
      <PickerField
        label="Role"
        value={role}
        options={ROLE_OPTIONS}
        onChange={(r) => {
          setRole(r as TripRole);
          setLink(null);
        }}
      />
      {link ? (
        <>
          <View style={styles.linkBox}>
            <Text variant="meta" color={colors.inkMuted}>
              Invite link · ready to share
            </Text>
            <Text variant="ui" color={colors.inkSecondary} numberOfLines={2}>
              {link}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share invite link"
            onPress={() => void share()}
            style={({ pressed }) => [styles.shareButton, pressed && { opacity: 0.85 }]}
          >
            <ShareIcon size={18} color={colors.surface} />
            <Text variant="strong" color={colors.surface}>
              Share link
            </Text>
          </Pressable>
          <Button
            variant="secondary"
            label="New link"
            busy={loading}
            onPress={() => void generate()}
          />
        </>
      ) : (
        <Button label="Create invite link" busy={loading} onPress={() => void generate()} />
      )}
    </View>
  );
}

/** Danger zone (owners only, rules §2 · 06): asks first, then back to My trips with a toast. */
function DeleteTripCard({
  tripId,
  tripName,
  onDeleted,
}: {
  tripId: string;
  tripName: string;
  onDeleted: () => void;
}) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [deleteTrip, { loading }] = useMutation(DeleteTripDocument);

  const confirm = async () => {
    try {
      await deleteTrip({ variables: { id: tripId } });
    } catch (err) {
      logRequestError('DeleteTrip', err);
      toast(messageFromError(err), 'error');
      return;
    }
    setConfirming(false);
    toast(`${tripName} was deleted.`);
    onDeleted();
  };

  return (
    <View style={[styles.card, styles.danger]}>
      <View style={{ gap: 4 }}>
        <Text variant="title" accessibilityRole="header">
          Delete this trip
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          Removes the itinerary, ideas, expenses, bookings and uploaded documents for everyone. This
          can&apos;t be undone.
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => setConfirming(true)}
        style={({ pressed }) => [
          styles.deleteButton,
          pressed && { backgroundColor: colors.tintOrange },
        ]}
      >
        <TrashIcon size={16} color={colors.negativeInk} />
        <Text variant="strong" color={colors.negativeInk}>
          Delete trip
        </Text>
      </Pressable>
      {confirming && (
        <ConfirmSheet
          title={`Delete ${tripName}?`}
          body="Everything in this trip — plans, ideas and votes, expenses, bookings and their documents — is permanently deleted for every member."
          confirmLabel="Delete trip"
          busy={loading}
          onConfirm={() => void confirm()}
          onClose={() => setConfirming(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingTop: space.l, paddingBottom: space.xl, gap: space.m },
  semibold: { fontFamily: font.semibold },
  card: {
    gap: space.m,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  danger: { borderColor: colors.attention },
  list: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingTop: space.m,
  },
  listHead: { paddingHorizontal: space.m, paddingBottom: space.s },
  row: {
    gap: space.xs,
    paddingHorizontal: space.m,
    paddingVertical: space.s + 4,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.s + 4 },
  role: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: space.s + 2,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
  },
  roleText: { minHeight: TOUCH, justifyContent: 'center' },
  aside: { marginLeft: 40 + space.s + 4, alignSelf: 'flex-start' },
  linkBox: {
    gap: 4,
    padding: space.s + 4,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.bg,
  },
  shareButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    borderRadius: radius.control,
    backgroundColor: colors.sign,
  },
  deleteButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.negativeInk,
    backgroundColor: colors.surface,
  },
});
