import { useMutation } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AuthPage } from '../src/components/AuthPage';
import { Button } from '../src/components/Button';
import { Text } from '../src/components/Text';
import { TextField } from '../src/components/TextField';
import { graphql } from '../src/gql';
import { codeFromError, logRequestError, messageFromError } from '../src/lib/errors';
import { colors, space, TOUCH } from '../src/theme/tokens';

const AppRequestPasswordResetDocument = graphql(`
  mutation AppRequestPasswordReset($email: String!) {
    requestPasswordReset(email: $email)
  }
`);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Forgot password (rules §2 · 16 on a phone; `?email=` from sign-in fills the field). Sends the
 * reset link, then says where it went with Send it again. The emailed link opens App reset
 * password (app/reset-password/[token].tsx) on Android when the app is installed.
 */
export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [invalid, setInvalid] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [request, { loading, error, reset }] = useMutation(AppRequestPasswordResetDocument);
  const code = codeFromError(error);
  const serverError = error ? messageFromError(error) : null;

  const send = async (address: string) => {
    try {
      const res = await request({ variables: { email: address } });
      if (res.data?.requestPasswordReset) setSentTo(address);
    } catch (err) {
      logRequestError('RequestPasswordReset', err);
    }
  };
  const onSubmit = () => {
    if (loading) return;
    const typed = email.trim();
    if (!EMAIL_RE.test(typed)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    void send(typed);
  };
  const backToSignIn = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: '/sign-in', params: sentTo ? { email: sentTo } : {} });
  const backLink = (
    <Pressable accessibilityRole="link" onPress={backToSignIn} style={styles.back}>
      <Text variant="strong" color={colors.accentStrong}>
        Back to sign in
      </Text>
    </Pressable>
  );

  if (sentTo) {
    return (
      <AuthPage
        title="Check your email"
        intro={
          <Text color={colors.inkSecondary} accessibilityLiveRegion="polite" role="status">
            We&apos;ve sent a reset link to <Text variant="strong">{sentTo}</Text>. It works for 30
            minutes.
          </Text>
        }
      >
        <Text color={colors.inkSecondary}>
          Didn&apos;t get it? Check your spam folder, or send it again.
        </Text>
        {serverError && (
          <Text accessibilityRole="alert" color={colors.negativeInk}>
            {serverError}
          </Text>
        )}
        <Button
          variant="secondary"
          label={loading ? 'Sending…' : 'Send it again'}
          busy={loading}
          onPress={() => void send(sentTo)}
        />
        {backLink}
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title="Forgot your password?"
      intro={
        <Text color={colors.inkSecondary}>
          Enter your account&apos;s email and we&apos;ll send you a link to choose a new one.
        </Text>
      }
    >
      <View style={styles.field}>
        <TextField
          testID="forgot-email"
          label="Email"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            setInvalid(false);
            if (error) reset();
          }}
          error={invalid ? 'Enter your email address.' : serverError}
          placeholder="you@example.com"
          autoFocus={!params.email}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={onSubmit}
        />
        {/* No account: the way out is to create one, with the email kept (rules §2 · 16). */}
        {code === 'ACCOUNT_NOT_FOUND' && (
          <Pressable
            accessibilityRole="link"
            onPress={() =>
              router.replace({ pathname: '/sign-up', params: { email: email.trim() } })
            }
            style={styles.create}
          >
            <Text variant="strong" color={colors.accentStrong} style={styles.linkText}>
              Create an account
            </Text>
          </Pressable>
        )}
      </View>
      <Button
        label={loading ? 'Sending…' : 'Send reset link'}
        busy={loading}
        disabled={loading}
        onPress={onSubmit}
      />
      {backLink}
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  create: { alignSelf: 'flex-start', minHeight: TOUCH, justifyContent: 'center' },
  linkText: { textDecorationLine: 'underline' },
  back: { minHeight: TOUCH, justifyContent: 'center', alignItems: 'center' },
});
