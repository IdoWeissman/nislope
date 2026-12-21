import { useMutation, useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/components/Button';
import { Logo } from '../../src/components/Logo';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../src/components/States';
import { Text } from '../../src/components/Text';
import { graphql } from '../../src/gql';
import { useAuth } from '../../src/lib/auth';
import { logRequestError, messageFromError } from '../../src/lib/errors';
import { holdInvite } from '../../src/lib/invite';
import { colors, radius, space } from '../../src/theme/tokens';
import { useMessages } from '../../src/lib/language';

const AppInvitePreviewDocument = graphql(`
  query AppInvitePreview($token: String!) {
    invitePreview(token: $token) {
      tripId
      tripName
      destination
      role
      invitedBy
      alreadyMember
    }
  }
`);

const AppJoinTripDocument = graphql(`
  mutation AppJoinTrip($token: String!) {
    joinTrip(token: $token) {
      id
    }
  }
`);

/**
 * Join trip (rules §2 · 07 on a phone): an invite link (https://…/join/:token, or nislope://join/:token)
 * opens here instead of the browser. Signed in → Join trip (or Open trip if you're already in);
 * signed out → sign in or create the account here, then come back to join.
 */
export default function JoinScreen() {
  const insets = useSafeAreaInsets();
  const { token = '' } = useLocalSearchParams<{ token: string }>();
  const { status } = useAuth();
  const signedIn = status === 'signedIn';
  const { data, loading, error, refetch } = useQuery(AppInvitePreviewDocument, {
    variables: { token },
    fetchPolicy: 'network-only',
  });
  const [join, joining] = useMutation(AppJoinTripDocument, {
    // The trips list is cached; the new trip must be on it when you go back.
    update: (cache) => {
      cache.evict({ fieldName: 'trips' });
      cache.gc();
    },
  });
  const invite = data?.invitePreview;

  // Your trips, then the trip, as if opened from the list: an invite opened while signed out
  // leaves this screen under sign-in and coming back adds another, so Back mustn't lead to an invite.
  const openTrip = (id: string) => {
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
    router.push(`/trips/${id}/overview`);
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const a = useMessages().auth;
  const onJoin = async () => {
    try {
      const res = await join({ variables: { token } });
      if (res.data) openTrip(res.data.joinTrip.id);
    } catch (err) {
      logRequestError('JoinTrip', err);
    }
  };
  // Signed out: the invite is held while you sign in or create the account, and the root layout
  // brings you back here once you're signed in.
  const signedOutTo = (pathname: '/sign-in' | '/sign-up') => {
    holdInvite(token);
    router.push(pathname);
  };

  return (
    <ScrollView
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + space.l, paddingBottom: insets.bottom + space.xl },
      ]}
    >
      {/* The only screen on the light page background without a sign header: dark status bar. */}
      <StatusBar style="dark" />
      <View style={styles.logo}>
        <Logo onSign={false} />
      </View>
      {loading && !data ? (
        <Skeleton style={{ height: 260, borderRadius: radius.card }} />
      ) : error && !data ? (
        <ErrorBlock message={a.openInviteFailed} onRetry={() => void refetch()} />
      ) : !invite ? (
        <EmptyBlock
          message={a.inviteBrokenPhone}
          action={{
            label: signedIn ? a.goToTrips : a.goToSignIn,
            onPress: () => router.replace('/'),
          }}
        />
      ) : (
        <View style={styles.card} accessibilityLabel={a.tripInvite}>
          <View style={styles.what}>
            <Text variant="meta" color={colors.inkMuted} style={styles.center}>
              {a.invitedYouTo(invite.invitedBy)}
            </Text>
            <Text variant="headline" accessibilityRole="header" style={styles.center}>
              {invite.tripName}
            </Text>
            <Text color={colors.inkSecondary} style={styles.center}>
              {[invite.destination, a.asRole(invite.role === 'EDITOR')].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {invite.alreadyMember ? (
            <Button label={a.openTrip} onPress={() => openTrip(invite.tripId)} />
          ) : signedIn ? (
            <Button
              label={joining.loading ? a.joining : a.joinTrip}
              busy={joining.loading}
              onPress={() => void onJoin()}
            />
          ) : (
            <View style={styles.actions}>
              <Button label={a.signInToJoin} onPress={() => signedOutTo('/sign-in')} />
              <Button
                variant="secondary"
                label={a.createAnAccount}
                onPress={() => signedOutTo('/sign-up')}
              />
            </View>
          )}
          {joining.error && (
            <Text accessibilityRole="alert" color={colors.negativeInk} style={styles.center}>
              {messageFromError(joining.error, a.joinFailed)}
            </Text>
          )}
          <Button variant="secondary" label={a.notNow} onPress={leave} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: space.m, gap: space.l, backgroundColor: colors.bg },
  logo: { alignItems: 'center' },
  card: {
    gap: space.l,
    padding: space.l,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  what: { gap: space.xs },
  actions: { gap: space.s },
  center: { textAlign: 'center' },
});
