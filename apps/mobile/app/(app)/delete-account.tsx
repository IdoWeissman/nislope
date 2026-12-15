import { useApolloClient, useMutation } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/components/Button';
import { GoogleButton } from '../../src/components/GoogleButton';
import { ChevronLeftIcon } from '../../src/components/Icons';
import { ConfirmSheet } from '../../src/components/Sheet';
import { Text } from '../../src/components/Text';
import { TextField } from '../../src/components/TextField';
import { useToast } from '../../src/components/Toast';
import { graphql } from '../../src/gql';
import { useAuth } from '../../src/lib/auth';
import { API_URL } from '../../src/lib/config';
import { logRequestError, messageFromError } from '../../src/lib/errors';
import { useGoogleSignIn } from '../../src/lib/google';
import { googleErrorMessage } from '../../src/lib/googleErrors';
import { useMe } from '../../src/lib/useMe';
import { colors, radius, space, TOUCH } from '../../src/theme/tokens';

const DeleteAccountDocument = graphql(`
  mutation DeleteAccount($password: String, $google: GoogleCredentialInput) {
    deleteAccount(password: $password, google: $google)
  }
`);

const WHAT_HAPPENS = [
  'Your name, email and password are erased, and you are signed out everywhere.',
  'Trips where you are the only member are deleted, with their files.',
  'In trips you share, you leave: ownership passes to the next member, your personal expenses are deleted, and what you shared stays for the group as “Deleted user”.',
  'Settle any open balance first.',
];

/**
 * Delete account on the phone (rules M1–M4 · App delete account; Google Play asks for it in the
 * app): what happens, the password, a confirm sheet, then signed out with a toast. An account made
 * with Google (no password) confirms with Google instead of the password field.
 */
export default function DeleteAccountScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const client = useApolloClient();
  const { signOut } = useAuth();
  const me = useMe().data?.me;
  const google = useGoogleSignIn();
  const googleOnly = !!me && !me.signInMethods.includes('PASSWORD');
  const [password, setPassword] = useState('');
  const [idToken, setIdToken] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [remove, { loading }] = useMutation(DeleteAccountDocument);

  const confirmWithGoogle = async () => {
    setFieldError(null);
    setGoogleBusy(true);
    try {
      const token = await google.requestIdToken();
      if (!token) return; // closed the chooser
      setIdToken(token);
      setConfirming(true);
    } catch (err) {
      logRequestError('Google sign-in', err);
      setFieldError(googleErrorMessage(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const closeSheet = () => {
    setConfirming(false);
    setIdToken(null);
  };

  const confirm = async () => {
    try {
      await remove({
        variables: googleOnly ? { google: { idToken } } : { password },
      });
    } catch (err) {
      logRequestError('DeleteAccount', err);
      closeSheet();
      setFieldError(messageFromError(err));
      return;
    }
    setConfirming(false);
    toast('Your account was deleted.');
    await client.clearStore().catch(() => undefined);
    await signOut();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.head, { paddingTop: insets.top + space.xs }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to your trips"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.back}
        >
          <ChevronLeftIcon size={22} color={colors.surface} />
          <Text variant="strong" color={colors.surface}>
            Your trips
          </Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: 4 }}>
          <Text variant="headline" accessibilityRole="header">
            Delete your account
          </Text>
          {me && (
            <Text color={colors.inkSecondary}>
              Signed in as {me.email}. This can&apos;t be undone.
            </Text>
          )}
        </View>
        <View style={styles.card}>
          {WHAT_HAPPENS.map((line) => (
            <View key={line} style={styles.point}>
              <Text color={colors.inkSecondary}>•</Text>
              <Text color={colors.inkSecondary} style={{ flex: 1 }}>
                {line}
              </Text>
            </View>
          ))}
        </View>
        {googleOnly ? (
          <View style={{ gap: space.s }}>
            <Text color={colors.inkSecondary}>
              Your account signs in with Google. Continue with Google to confirm it&apos;s you.
            </Text>
            {fieldError && (
              <Text color={colors.negativeInk} accessibilityRole="alert">
                {fieldError}
              </Text>
            )}
            {google.enabled ? (
              <GoogleButton
                label="Continue with Google to delete"
                busyLabel="Opening Google…"
                busy={googleBusy}
                disabled={loading}
                onPress={() => void confirmWithGoogle()}
              />
            ) : google.failed ? (
              <>
                <Text color={colors.negativeInk}>
                  Couldn&apos;t reach Nislope. Check your connection and try again.
                </Text>
                <Button
                  variant="secondary"
                  label="Try again"
                  onPress={() => void google.refetch().catch(() => undefined)}
                />
              </>
            ) : (
              !google.loading && (
                <>
                  <Text color={colors.negativeInk}>
                    {google.native
                      ? 'Google sign-in isn’t available right now, so your account can’t be confirmed here.'
                      : 'Google sign-in isn’t available in this version of the app, so your account can’t be confirmed here.'}
                  </Text>
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => void Linking.openURL(`${API_URL}/delete-account`)}
                    style={styles.webLink}
                  >
                    <Text variant="strong" color={colors.accentStrong} style={styles.underline}>
                      Delete it on the web instead
                    </Text>
                  </Pressable>
                </>
              )
            )}
          </View>
        ) : (
          <>
            <TextField
              label="Password"
              password
              autoComplete="current-password"
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                setFieldError(null);
              }}
              error={fieldError}
            />
            <Button
              variant="confirmDelete"
              label="Delete my account"
              disabled={!password}
              onPress={() => setConfirming(true)}
            />
          </>
        )}
        <Button
          variant="secondary"
          label="Keep my account"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </ScrollView>
      {confirming && (
        <ConfirmSheet
          title="Delete your account?"
          body="Your account is erased and you are signed out everywhere. This can't be undone."
          confirmLabel="Delete account"
          busy={loading}
          onConfirm={() => void confirm()}
          onClose={closeSheet}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { backgroundColor: colors.sign, paddingHorizontal: space.s, paddingBottom: space.xs },
  back: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  content: { padding: space.m, paddingTop: space.l, gap: space.m },
  card: {
    gap: space.s,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  point: { flexDirection: 'row', gap: space.s },
  webLink: { minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
  underline: { textDecorationLine: 'underline' },
});
