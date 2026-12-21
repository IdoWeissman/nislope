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
import { useMessages } from '../src/lib/language';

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
  const a = useMessages().auth;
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
        {a.backToSignIn}
      </Text>
    </Pressable>
  );

  if (sentTo) {
    return (
      <AuthPage
        title={a.checkEmail}
        intro={
          <Text color={colors.inkSecondary} accessibilityLiveRegion="polite" role="status">
            {a.sentLinkBefore}
            <Text variant="strong">{sentTo}</Text>
            {a.sentLinkAfter}
          </Text>
        }
      >
        <Text color={colors.inkSecondary}>{a.didntGetIt}</Text>
        {serverError && (
          <Text accessibilityRole="alert" color={colors.negativeInk}>
            {serverError}
          </Text>
        )}
        <Button
          variant="secondary"
          label={loading ? a.sending : a.sendAgain}
          busy={loading}
          onPress={() => void send(sentTo)}
        />
        {backLink}
      </AuthPage>
    );
  }

  return (
    <AuthPage title={a.forgotTitle} intro={<Text color={colors.inkSecondary}>{a.forgotBody}</Text>}>
      <View style={styles.field}>
        <TextField
          testID="forgot-email"
          label={a.email}
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            setInvalid(false);
            if (error) reset();
          }}
          error={invalid ? a.enterEmail : serverError}
          placeholder={a.emailPlaceholder}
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
              {a.createAnAccount}
            </Text>
          </Pressable>
        )}
      </View>
      <Button
        label={loading ? a.sending : a.sendResetLink}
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
