import { useMutation } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../src/components/Button';
import { GoogleButton } from '../src/components/GoogleButton';
import { Logo } from '../src/components/Logo';
import { Text } from '../src/components/Text';
import { TextField } from '../src/components/TextField';
import { graphql } from '../src/gql';
import { useAuth } from '../src/lib/auth';
import { API_URL } from '../src/lib/config';
import { logRequestError, messageFromError } from '../src/lib/errors';
import { useGoogleSignIn } from '../src/lib/google';
import { googleErrorMessage } from '../src/lib/googleErrors';
import { colors, space, TOUCH } from '../src/theme/tokens';

const CreateMobileSessionDocument = graphql(`
  mutation CreateMobileSession($input: SignInInput!) {
    createMobileSession(input: $input) {
      token
      user {
        id
      }
    }
  }
`);

const CreateMobileSessionWithGoogleDocument = graphql(`
  mutation CreateMobileSessionWithGoogle($input: GoogleCredentialInput!) {
    createMobileSessionWithGoogle(input: $input) {
      token
      link {
        email
        linkToken
      }
    }
  }
`);

const DEMO = { email: 'demo@nislope.app', password: 'nislope-demo' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Sign in (rules §2 · 01): form first on phones, the sign panel under it says what Nislope is.
 * Continue with Google (Android builds, when the API has Google on) signs in or creates the
 * account; when an account with that email has a password, the screen asks for it once to link.
 */
export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const google = useGoogleSignIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [create, { loading }] = useMutation(CreateMobileSessionDocument);
  const [createWithGoogle] = useMutation(CreateMobileSessionWithGoogleDocument);
  const [demoBusy, setDemoBusy] = useState(false);
  const [googleStep, setGoogleStep] = useState<'chooser' | 'signing' | null>(null);
  const [linking, setLinking] = useState<{ email: string; linkToken: string } | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const busy = loading || !!googleStep;

  const continueWithGoogle = async () => {
    setErrors({});
    setGoogleStep('chooser');
    try {
      let idToken: string | null;
      try {
        idToken = await google.requestIdToken();
      } catch (err) {
        logRequestError('Google sign-in', err);
        const message = googleErrorMessage(err);
        if (message) setErrors({ form: message });
        return;
      }
      if (!idToken) return; // closed the chooser
      setGoogleStep('signing');
      const res = await createWithGoogle({ variables: { input: { idToken } } });
      const answer = res.data?.createMobileSessionWithGoogle;
      if (answer?.token) await signIn(answer.token);
      else if (answer?.link) {
        setLinking(answer.link);
        setEmail(answer.link.email);
        setPassword('');
      }
    } catch (err) {
      logRequestError('CreateMobileSessionWithGoogle', err);
      setErrors({ form: messageFromError(err) });
    } finally {
      setGoogleStep(null);
    }
  };

  const cancelLinking = () => {
    setLinking(null);
    setPassword('');
    setErrors({});
  };

  const validate = (field?: 'email' | 'password') => {
    const next = { ...errors, form: undefined };
    if (!field || field === 'email')
      next.email = EMAIL_RE.test(email.trim()) ? undefined : 'Enter your email address.';
    if (!field || field === 'password')
      next.password = password ? undefined : 'Enter your password.';
    setErrors(next);
    return !next.email && !next.password;
  };

  const submit = async (input: { email: string; password: string }, demo = false) => {
    if (!demo && !validate()) return;
    setErrors({});
    if (demo) setDemoBusy(true);
    try {
      const res = await create({
        variables: {
          input: linking && !demo ? { ...input, googleLinkToken: linking.linkToken } : input,
        },
      });
      const token = res.data?.createMobileSession.token;
      if (token) await signIn(token);
    } catch (err) {
      const message = messageFromError(err);
      // The link token lasted 10 minutes ("Linking Google took too long. Continue with Google
      // again."): back to the normal form, where the Google button is, keeping the message.
      if (linking && !demo && /Continue with Google again/.test(message)) setLinking(null);
      setErrors({ form: message });
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.fill}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.form, { paddingTop: insets.top + space.l }]}>
          <Logo onSign={false} />
          <View style={{ gap: space.xs }}>
            <Text variant="headline" accessibilityRole="header">
              {linking ? 'Link your Google account' : 'Sign in'}
            </Text>
            <Text color={colors.inkSecondary}>
              {linking
                ? `An account with ${linking.email} already exists. Enter its password once, and Continue with Google signs you in from then on.`
                : 'Welcome back. Your trips are waiting.'}
            </Text>
          </View>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            onBlur={() => email && validate('email')}
            error={errors.email}
            editable={!linking}
            style={linking ? styles.readOnly : undefined}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <View style={{ gap: 0 }}>
            <TextField
              ref={passwordRef}
              key={linking ? 'link' : 'sign-in'}
              autoFocus={!!linking}
              label="Password"
              password
              value={password}
              onChangeText={setPassword}
              error={errors.password}
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => !busy && void submit({ email: email.trim(), password })}
            />
            <Pressable
              accessibilityRole="link"
              onPress={() => void Linking.openURL(`${API_URL}/forgot-password`)}
              style={styles.forgot}
            >
              <Text variant="ui" color={colors.accentStrong} style={styles.linkText}>
                Forgot password?
              </Text>
            </Pressable>
          </View>
          {errors.form && (
            <View style={styles.formError} accessibilityRole="alert">
              <Text color={colors.attentionInk} variant="strong">
                {errors.form}
              </Text>
            </View>
          )}
          <Button
            label={
              loading && !demoBusy ? 'Signing in…' : linking ? 'Sign in and link Google' : 'Sign in'
            }
            busy={loading && !demoBusy}
            disabled={busy}
            onPress={() => void submit({ email: email.trim(), password })}
          />
          {linking ? (
            <Pressable
              accessibilityRole="button"
              onPress={cancelLinking}
              disabled={loading}
              style={styles.create}
            >
              <Text variant="strong" color={colors.accentStrong}>
                Cancel
              </Text>
            </Pressable>
          ) : (
            <>
              <View style={styles.divider} aria-hidden>
                <View style={styles.rule} />
                <Text variant="meta" color={colors.inkMuted}>
                  or
                </Text>
                <View style={styles.rule} />
              </View>
              {google.enabled && (
                <GoogleButton
                  busy={!!googleStep}
                  busyLabel={googleStep === 'signing' ? 'Signing in…' : 'Opening Google…'}
                  disabled={busy}
                  onPress={() => void continueWithGoogle()}
                />
              )}
              <Button
                variant="secondary"
                label={demoBusy ? 'Opening the demo…' : 'Explore with the demo account'}
                busy={demoBusy}
                disabled={busy}
                onPress={() => void submit(DEMO, true)}
              />
              <Pressable
                accessibilityRole="link"
                onPress={() => void Linking.openURL(`${API_URL}/sign-up`)}
                style={styles.create}
              >
                <Text color={colors.inkSecondary}>
                  New to Nislope?{' '}
                  <Text color={colors.accentStrong} style={styles.linkText}>
                    Create an account
                  </Text>
                </Text>
              </Pressable>
            </>
          )}
        </View>

        <View
          style={[styles.sign, { paddingBottom: insets.bottom + space.xl }]}
          accessibilityLabel="About Nislope"
        >
          <Text variant="count" color={colors.surface} style={{ lineHeight: 40 }}>
            Plan the trip together. Skip the group-chat chaos.
          </Text>
          {[
            ['One shared itinerary', 'Everyone sees changes live.'],
            ['Vote on ideas', 'Proposals with enough votes land on the plan.'],
            ['Split costs fairly', 'Log expenses and settle up in as few payments as possible.'],
          ].map(([t, d]) => (
            <View key={t} style={{ gap: 2 }}>
              <Text variant="strong" color={colors.surface}>
                {t}
              </Text>
              <Text color={colors.signInkSoft}>{d}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.surface },
  form: { paddingHorizontal: space.l, paddingBottom: space.xl, gap: space.m + 4 },
  forgot: { alignSelf: 'flex-end', minHeight: TOUCH, justifyContent: 'center' },
  linkText: { textDecorationLine: 'underline' },
  readOnly: { backgroundColor: colors.surfaceMuted, color: colors.inkSecondary },
  formError: { backgroundColor: colors.attention, borderRadius: 8, padding: space.m - 4 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.m - 4 },
  rule: { flex: 1, height: 1, backgroundColor: colors.border },
  create: { minHeight: TOUCH, justifyContent: 'center', alignItems: 'center' },
  sign: {
    flexGrow: 1,
    backgroundColor: colors.sign,
    paddingHorizontal: space.l,
    paddingTop: space.xl,
    gap: space.l,
  },
});
