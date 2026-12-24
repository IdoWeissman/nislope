import { useApolloClient, useMutation } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/components/Button';
import { GoogleButton } from '../../src/components/GoogleButton';
import { ChevronLeftIcon } from '../../src/components/Icons';
import { KeyboardScreen } from '../../src/components/KeyboardScreen';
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
import { useMessages } from '../../src/lib/language';
import { useMe } from '../../src/lib/useMe';
import { colors, radius, space, TOUCH } from '../../src/theme/tokens';

const DeleteAccountDocument = graphql(`
  mutation DeleteAccount($password: String, $google: GoogleCredentialInput) {
    deleteAccount(password: $password, google: $google)
  }
`);

/**
 * Delete account on the phone (rules M1–M4 · App delete account; Google Play asks for it in the
 * app): what happens, the password, a confirm sheet, then signed out with a toast. An account made
 * with Google (no password) confirms with Google instead of the password field.
 */
export default function DeleteAccountScreen() {
  const { account: t, auth, common } = useMessages();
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
    toast(t.app.deleted);
    await client.clearStore().catch(() => undefined);
    await signOut();
  };

  return (
    <KeyboardScreen style={{ backgroundColor: colors.bg }}>
      <View style={[styles.head, { paddingTop: insets.top + space.xs }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.app.back}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.back}
        >
          <ChevronLeftIcon size={22} color={colors.surface} />
          <Text variant="strong" color={colors.surface}>
            {t.app.yourTrips}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: 4 }}>
          <Text variant="headline" accessibilityRole="header">
            {t.title}
          </Text>
          {me && (
            <Text color={colors.inkSecondary}>
              {t.signedInBefore}
              {me.email}
              {t.signedInAfter}
            </Text>
          )}
        </View>
        <View style={styles.card}>
          {t.app.whatHappens.map((line) => (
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
            <Text color={colors.inkSecondary}>{t.googleBody}</Text>
            {fieldError && (
              <Text color={colors.negativeInk} accessibilityRole="alert">
                {fieldError}
              </Text>
            )}
            {google.enabled ? (
              <GoogleButton
                label={t.continueGoogle}
                busyLabel={auth.openingGoogle}
                busy={googleBusy}
                disabled={loading}
                onPress={() => void confirmWithGoogle()}
              />
            ) : google.failed ? (
              <>
                <Text color={colors.negativeInk}>{common.unreachable}</Text>
                <Button
                  variant="secondary"
                  label={common.tryAgain}
                  onPress={() => void google.refetch().catch(() => undefined)}
                />
              </>
            ) : (
              !google.loading && (
                <>
                  <Text color={colors.negativeInk}>
                    {google.native ? t.app.googleNow : t.app.googleVersion}
                  </Text>
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => void Linking.openURL(`${API_URL}/delete-account`)}
                    style={styles.webLink}
                  >
                    <Text variant="strong" color={colors.accentStrong} style={styles.underline}>
                      {t.app.onWeb}
                    </Text>
                  </Pressable>
                </>
              )
            )}
          </View>
        ) : (
          <>
            <TextField
              label={t.password}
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
              label={t.deleteMine}
              disabled={!password}
              onPress={() => setConfirming(true)}
            />
          </>
        )}
        <Button
          variant="secondary"
          label={t.keep}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </ScrollView>
      {confirming && (
        <ConfirmSheet
          title={t.confirmTitle}
          body={t.confirmBody}
          confirmLabel={t.deleteAccount}
          busy={loading}
          onConfirm={() => void confirm()}
          onClose={closeSheet}
        />
      )}
    </KeyboardScreen>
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
