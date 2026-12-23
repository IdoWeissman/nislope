import { useMutation } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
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
import { graphql } from '../gql';
import { useAuth } from '../lib/auth';
import { codeFromError, logRequestError, messageFromError } from '../lib/errors';
import { useGoogleSignIn } from '../lib/google';
import { googleErrorMessage } from '../lib/googleErrors';
import { colors, space, TOUCH } from '../theme/tokens';
import { Button } from './Button';
import { GoogleButton } from './GoogleButton';
import { Logo } from './Logo';
import { Text } from './Text';
import { TextField } from './TextField';
import { useMessages } from '../lib/language';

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

const CreateMobileAccountDocument = graphql(`
  mutation CreateMobileAccount($input: SignUpInput!) {
    createMobileAccount(input: $input) {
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
/** The API's rule for new passwords (SignUp in apps/api/src/graphql/resolvers/auth.ts). */
const MIN_PASSWORD = 8;

type Field = 'name' | 'email' | 'password';

/**
 * Sign in and Create account (rules §2 · 01 on a phone), one screen like the web's: the form first
 * on phones, the sign panel under it says what Ogdan is. Create account adds Name first and
 * creates the account here (createMobileAccount); each mode links to the other, keeping the email.
 * Continue with Google (Android builds, when the API has Google on) signs in or creates the
 * account; when an account with that email has a password, the screen asks for it once to link.
 */
export function AuthScreen({ mode }: { mode: 'signIn' | 'signUp' }) {
  const insets = useSafeAreaInsets();
  const t = useMessages();
  const a = t.auth;
  const { signIn } = useAuth();
  const google = useGoogleSignIn();
  const params = useLocalSearchParams<{ email?: string }>();
  const [name, setName] = useState('');
  const [email, setEmail] = useState(params.email ?? '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field | 'form', string>>>({});
  const [accountExists, setAccountExists] = useState(false);
  const [create, { loading: signingIn }] = useMutation(CreateMobileSessionDocument);
  const [createAccount, { loading: creating }] = useMutation(CreateMobileAccountDocument);
  const [createWithGoogle] = useMutation(CreateMobileSessionWithGoogleDocument);
  const [demoBusy, setDemoBusy] = useState(false);
  const [googleStep, setGoogleStep] = useState<'chooser' | 'signing' | null>(null);
  const [linking, setLinking] = useState<{ email: string; linkToken: string } | null>(null);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  // While linking, the screen is a sign-in form for that account (also when reached from sign-up).
  const isSignUp = mode === 'signUp' && !linking;
  const loading = signingIn || creating;
  const busy = loading || !!googleStep;

  const showError = (message: string, exists = false) => {
    setErrors({ form: message });
    setAccountExists(exists);
  };

  /** The other mode, keeping the typed email so nothing is retyped. */
  const switchMode = () => {
    const typed = email.trim();
    router.replace({
      pathname: isSignUp ? '/sign-in' : '/sign-up',
      params: typed ? { email: typed } : {},
    });
  };
  /** Forgot password (app/forgot-password.tsx), keeping the typed email. */
  const forgotPassword = () => {
    const typed = email.trim();
    router.push({ pathname: '/forgot-password', params: typed ? { email: typed } : {} });
  };

  const continueWithGoogle = async () => {
    setErrors({});
    setAccountExists(false);
    setGoogleStep('chooser');
    try {
      let idToken: string | null;
      try {
        idToken = await google.requestIdToken();
      } catch (err) {
        logRequestError('Google sign-in', err);
        const message = googleErrorMessage(err);
        if (message) showError(message);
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
      showError(messageFromError(err));
    } finally {
      setGoogleStep(null);
    }
  };

  const cancelLinking = () => {
    setLinking(null);
    setPassword('');
    setErrors({});
  };

  const validate = (field?: Field) => {
    const next = { ...errors, form: undefined };
    if (isSignUp && (!field || field === 'name')) next.name = name.trim() ? undefined : a.enterName;
    if (!field || field === 'email')
      next.email = EMAIL_RE.test(email.trim()) ? undefined : a.enterEmail;
    if (!field || field === 'password')
      next.password = !password
        ? isSignUp
          ? a.choosePassword
          : a.enterPassword
        : isSignUp && password.length < MIN_PASSWORD
          ? a.useAtLeast(MIN_PASSWORD)
          : undefined;
    setErrors(next);
    setAccountExists(false);
    return !next.name && !next.email && !next.password;
  };

  const submit = async (input: { email: string; password: string }, demo = false) => {
    if (!demo && !validate()) return;
    setErrors({});
    setAccountExists(false);
    if (demo) setDemoBusy(true);
    try {
      if (isSignUp && !demo) {
        const res = await createAccount({ variables: { input: { ...input, name: name.trim() } } });
        const token = res.data?.createMobileAccount.token;
        if (token) await signIn(token);
        return;
      }
      const res = await create({
        variables: {
          input: linking && !demo ? { ...input, googleLinkToken: linking.linkToken } : input,
        },
      });
      const token = res.data?.createMobileSession.token;
      if (token) await signIn(token);
    } catch (err) {
      logRequestError(isSignUp && !demo ? 'CreateMobileAccount' : 'CreateMobileSession', err);
      const message = messageFromError(err);
      // The link token lasted 10 minutes ("Linking Google took too long. Continue with Google
      // again."): back to the normal form, where the Google button is, keeping the message.
      if (linking && !demo && /Continue with Google again/.test(message)) setLinking(null);
      showError(message, codeFromError(err) === 'ACCOUNT_EXISTS');
    } finally {
      setDemoBusy(false);
    }
  };
  const onSubmit = () => !busy && void submit({ email: email.trim(), password });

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
        {/* The form sits on white, not the sign: a dark status bar, or the clock disappears. */}
        <StatusBar style="dark" />
        <View style={[styles.form, { paddingTop: insets.top + space.l }]}>
          <View style={{ gap: space.xs }}>
            <Logo onSign={false} />
            <Text variant="strong" color={colors.inkSecondary}>
              {t.common.tagline}
            </Text>
          </View>
          <View style={{ gap: space.xs }}>
            <Text variant="headline" accessibilityRole="header">
              {linking ? a.linkGoogleTitle : isSignUp ? a.createTitle : a.signIn}
            </Text>
            <Text color={colors.inkSecondary}>
              {linking
                ? a.linkGoogleBody(linking.email)
                : isSignUp
                  ? a.createBody
                  : a.welcomeBackPhone}
            </Text>
          </View>
          {isSignUp && (
            <TextField
              label={a.name}
              value={name}
              onChangeText={setName}
              onBlur={() => name && validate('name')}
              error={errors.name}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
              onSubmitEditing={() => emailRef.current?.focus()}
            />
          )}
          <TextField
            ref={emailRef}
            label={a.email}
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
              key={linking ? 'link' : mode}
              autoFocus={!!linking}
              label={a.password}
              password
              placeholder={isSignUp ? a.atLeast(MIN_PASSWORD) : undefined}
              value={password}
              onChangeText={setPassword}
              error={errors.password}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              textContentType={isSignUp ? 'newPassword' : 'password'}
              returnKeyType="go"
              onSubmitEditing={onSubmit}
            />
            {!isSignUp && (
              <Pressable accessibilityRole="link" onPress={forgotPassword} style={styles.forgot}>
                <Text variant="ui" color={colors.accentStrong} style={styles.linkText}>
                  {a.forgotPassword}
                </Text>
              </Pressable>
            )}
          </View>
          {errors.form && (
            <View style={styles.formError} accessibilityRole="alert">
              <Text color={colors.attentionInk} variant="strong">
                {errors.form}
              </Text>
              {/* The dead end offers the way out (rules §2 · 01). */}
              {accountExists && (
                <View style={styles.ways}>
                  <Pressable accessibilityRole="link" onPress={switchMode} style={styles.way}>
                    <Text variant="strong" color={colors.accentStrong} style={styles.linkText}>
                      {a.signIn}
                    </Text>
                  </Pressable>
                  <Text color={colors.attentionInk} aria-hidden>
                    ·
                  </Text>
                  <Pressable accessibilityRole="link" onPress={forgotPassword} style={styles.way}>
                    <Text variant="strong" color={colors.accentStrong} style={styles.linkText}>
                      {a.resetYourPassword}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}
          <Button
            label={
              loading && !demoBusy
                ? isSignUp
                  ? a.creatingAccount
                  : a.signingIn
                : linking
                  ? a.signInAndLink
                  : isSignUp
                    ? a.createAccount
                    : a.signIn
            }
            busy={loading && !demoBusy}
            disabled={busy}
            onPress={onSubmit}
          />
          {linking ? (
            <Pressable
              accessibilityRole="button"
              onPress={cancelLinking}
              disabled={loading}
              style={styles.create}
            >
              <Text variant="strong" color={colors.accentStrong}>
                {t.common.cancel}
              </Text>
            </Pressable>
          ) : (
            <>
              <View style={styles.divider} aria-hidden>
                <View style={styles.rule} />
                <Text variant="meta" color={colors.inkMuted}>
                  {t.common.or}
                </Text>
                <View style={styles.rule} />
              </View>
              {google.enabled && (
                <GoogleButton
                  busy={!!googleStep}
                  busyLabel={googleStep === 'signing' ? a.signingIn : a.openingGoogle}
                  disabled={busy}
                  onPress={() => void continueWithGoogle()}
                />
              )}
              <Button
                variant="secondary"
                label={demoBusy ? a.openingDemo : a.demo}
                busy={demoBusy}
                disabled={busy}
                onPress={() => void submit(DEMO, true)}
              />
              <Pressable accessibilityRole="link" onPress={switchMode} style={styles.create}>
                <Text color={colors.inkSecondary}>
                  {isSignUp ? a.haveAccount : a.newHere}
                  <Text color={colors.accentStrong} style={styles.linkText}>
                    {isSignUp ? a.signIn : a.createAnAccount}
                  </Text>
                </Text>
              </Pressable>
            </>
          )}
        </View>

        <View
          style={[styles.sign, { paddingBottom: insets.bottom + space.xl }]}
          accessibilityLabel={a.aboutLabel}
        >
          <Text variant="count" color={colors.surface} style={{ lineHeight: 40 }}>
            {a.pitch}
          </Text>
          {a.pointsShort.map((p) => (
            <View key={p.t} style={{ gap: 2 }}>
              <Text variant="strong" color={colors.surface}>
                {p.t}
              </Text>
              <Text color={colors.signInkSoft}>{p.d}</Text>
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
  ways: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s },
  way: { minHeight: TOUCH, justifyContent: 'center' },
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
