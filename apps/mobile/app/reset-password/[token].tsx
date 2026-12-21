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
import { useMessages } from '../../src/lib/language';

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
  const t = useMessages();
  const a = t.auth;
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
      <AuthPage title={a.resetLabel}>
        <ErrorBlock message={a.checkLinkFailed} onRetry={() => void preview.refetch()} />
      </AuthPage>
    );
  }
  if (spent) {
    return (
      <AuthPage
        title={a.linkSpentTitle}
        intro={<Text color={colors.inkSecondary}>{a.linkSpentBody}</Text>}
      >
        {/* Forgot password is a signed-out screen: signed in, the way on is your trips. */}
        {!signedIn && <Button label={a.sendNewLink} onPress={newLink} />}
        <Pressable accessibilityRole="link" onPress={leave} style={styles.back}>
          <Text variant="strong" color={colors.accentStrong}>
            {signedIn ? a.goToTrips : a.backToSignIn}
          </Text>
        </Pressable>
      </AuthPage>
    );
  }

  const tooShort = password.length < MIN_PASSWORD;
  const mismatch = confirm !== password;
  const passwordError = tried && tooShort ? a.passwordTooShort(MIN_PASSWORD) : null;
  // Live once the confirmation is typed and differs, like the web (rules §2 · 16).
  const confirmError = (tried || confirm.length > 0) && mismatch ? a.passwordsDontMatch : null;
  const serverError =
    saving.error && codeFromError(saving.error) !== 'INVALID_RESET_LINK'
      ? messageFromError(saving.error, a.saveFailed)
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
      toast(a.passwordChanged);
      leave();
    } catch (err) {
      logRequestError('ResetMobilePassword', err);
    }
  };

  return (
    <AuthPage
      title={a.chooseNewPassword}
      intro={
        <Text color={colors.inkSecondary}>
          {a.forEmailBefore}
          <Text variant="strong">{email}</Text>
          {a.forEmailAfter}
        </Text>
      }
    >
      <TextField
        label={a.newPassword}
        password
        autoFocus
        placeholder={a.atLeast(MIN_PASSWORD)}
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
        label={a.confirmPassword}
        password
        placeholder={a.typeItAgain}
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
        label={saving.loading ? t.common.saving : a.saveNewPassword}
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
