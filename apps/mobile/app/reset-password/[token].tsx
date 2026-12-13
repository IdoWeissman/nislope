import { useMutation, useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';
import { AuthPage } from '../../src/components/AuthPage';
import { Button } from '../../src/components/Button';
import { ErrorBlock, Skeleton } from '../../src/components/States';
import { Text } from '../../src/components/Text';
import { TextField } from '../../src/components/TextField';
import { useToast } from '../../src/components/Toast';
import { graphql } from '../../src/gql';
import { useAuth } from '../../src/lib/auth';
import { codeFromError, logRequestError, messageFromError } from '../../src/lib/errors';
import { colors, radius, space, TOUCH } from '../../src/theme/tokens';

const AppPasswordResetPreviewDocument = graphql(`
  query AppPasswordResetPreview($token: String!) {
    passwordResetPreview(token: $token) {
      email
    }
  }
`);

const AppResetPasswordDocument = graphql(`
  mutation AppResetPassword($token: String!, $password: String!) {
    resetMobilePassword(token: $token, password: $password) {
      token
    }
  }
`);

/** Same rule as sign-up and the API. */
const MIN_PASSWORD = 8;

/**
 * Reset password (rules §2 · 16 on a phone; `app/reset-password/[token].tsx`): the emailed link
 * (https://…/reset-password/:token through Android App Links, or nislope://reset-password/:token)
 * opens here, signed in or not. Choose a new password, typed twice; saving signs this phone in
 * (every other session is signed out) and opens Your trips.
 */
export default function ResetPasswordScreen() {
  const { token = '', email: emailParam } = useLocalSearchParams<{
    token: string;
    email?: string;
  }>();
  const { status, signIn } = useAuth();
  const toast = useToast();
  const preview = useQuery(AppPasswordResetPreviewDocument, {
    variables: { token },
    fetchPolicy: 'network-only',
  });
  const [save, saving] = useMutation(AppResetPasswordDocument);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [tried, setTried] = useState(false);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  const email = preview.data?.passwordResetPreview?.email ?? emailParam ?? '';
  const spent =
    (preview.data && !preview.data.passwordResetPreview) ||
    codeFromError(saving.error) === 'INVALID_RESET_LINK';
  const signedIn = status === 'signedIn';

  /** Your trips (or sign-in), with nothing under it: Back mustn't lead to a spent link. */
  const leave = () => {
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  };
  const newLink = () => {
    if (router.canDismiss()) router.dismissAll();
    router.replace({ pathname: '/forgot-password', params: email ? { email } : {} });
  };

  if (preview.loading && !preview.data) {
    return (
      <AuthPage>
        <View aria-busy style={styles.skeletons}>
          <Skeleton style={{ height: 32, width: '75%' }} />
          <Skeleton style={{ height: 20 }} />
          <Skeleton style={{ height: 72 }} />
          <Skeleton style={{ height: 72 }} />
          <Skeleton style={{ height: 48, borderRadius: radius.control }} />
        </View>
      </AuthPage>
    );
  }
  if (preview.error && !preview.data) {
    return (
      <AuthPage title="Reset password">
        <ErrorBlock message="We couldn't check this link." onRetry={() => void preview.refetch()} />
      </AuthPage>
    );
  }
  if (spent) {
    return (
      <AuthPage
        title="This link has expired or was already used"
        intro={
          <Text color={colors.inkSecondary}>
            Reset links work once, for 30 minutes. Send yourself a new one.
          </Text>
        }
      >
        {/* Forgot password is a signed-out screen: signed in, the way on is your trips. */}
        {!signedIn && <Button label="Send a new link" onPress={newLink} />}
        <Pressable accessibilityRole="link" onPress={leave} style={styles.back}>
          <Text variant="strong" color={colors.accentStrong}>
            {signedIn ? 'Go to your trips' : 'Back to sign in'}
          </Text>
        </Pressable>
      </AuthPage>
    );
  }

  const tooShort = password.length < MIN_PASSWORD;
  const mismatch = confirm !== password;
  const passwordError =
    tried && tooShort ? `Password must be at least ${MIN_PASSWORD} characters` : null;
  // Live once the confirmation is typed and differs, like the web (rules §2 · 16).
  const confirmError = (tried || confirm.length > 0) && mismatch ? "Passwords don't match" : null;
  const serverError =
    saving.error && codeFromError(saving.error) !== 'INVALID_RESET_LINK'
      ? messageFromError(saving.error, "Couldn't save the new password. Please try again.")
      : null;

  const onSubmit = async () => {
    if (saving.loading) return;
    setTried(true);
    if (tooShort || mismatch) return;
    try {
      const res = await save({ variables: { token, password } });
      const session = res.data?.resetMobilePassword.token;
      if (!session) return;
      await signIn(session);
      toast("Password changed. You're signed in.");
      leave();
    } catch (err) {
      logRequestError('ResetMobilePassword', err);
    }
  };

  return (
    <AuthPage
      title="Choose a new password"
      intro={
        <Text color={colors.inkSecondary}>
          For <Text variant="strong">{email}</Text>. You&apos;ll be signed out on every other
          device.
        </Text>
      }
    >
      <TextField
        label="New password"
        password
        autoFocus
        placeholder={`At least ${MIN_PASSWORD} characters`}
        value={password}
        onChangeText={setPassword}
        error={passwordError}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <TextField
        ref={confirmRef}
        label="Confirm password"
        password
        placeholder="Type it again"
        value={confirm}
        onChangeText={setConfirm}
        error={confirmError}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={() => void onSubmit()}
      />
      {serverError && (
        <Text accessibilityRole="alert" color={colors.negativeInk}>
          {serverError}
        </Text>
      )}
      <Button
        label={saving.loading ? 'Saving…' : 'Save new password'}
        busy={saving.loading}
        disabled={saving.loading}
        onPress={() => void onSubmit()}
      />
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  skeletons: { gap: space.m + 4 },
  back: { minHeight: TOUCH, justifyContent: 'center', alignItems: 'center' },
});
