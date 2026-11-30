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
import { Logo } from '../src/components/Logo';
import { Text } from '../src/components/Text';
import { TextField } from '../src/components/TextField';
import { graphql } from '../src/gql';
import { useAuth } from '../src/lib/auth';
import { API_URL } from '../src/lib/config';
import { debugDetail, messageFromError } from '../src/lib/errors';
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

const DEMO = { email: 'demo@nislope.app', password: 'nislope-demo' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Sign in (rules §2 · 01): form first on phones, the sign panel under it says what Nislope is. */
export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    form?: string;
    debug?: string | null;
  }>({});
  const [create, { loading }] = useMutation(CreateMobileSessionDocument);
  const [demoBusy, setDemoBusy] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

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
      const res = await create({ variables: { input } });
      const token = res.data?.createMobileSession.token;
      if (token) await signIn(token);
    } catch (err) {
      setErrors({ form: messageFromError(err), debug: debugDetail(err) });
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
              Sign in
            </Text>
            <Text color={colors.inkSecondary}>Welcome back. Your trips are waiting.</Text>
          </View>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            onBlur={() => email && validate('email')}
            error={errors.email}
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
              label="Password"
              password
              value={password}
              onChangeText={setPassword}
              error={errors.password}
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => void submit({ email, password })}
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
              {errors.debug ? (
                <Text variant="meta" color={colors.inkSecondary} selectable>
                  {errors.debug}
                </Text>
              ) : null}
            </View>
          )}
          <Button
            label={loading && !demoBusy ? 'Signing in…' : 'Sign in'}
            busy={loading && !demoBusy}
            disabled={loading}
            onPress={() => void submit({ email: email.trim(), password })}
          />
          <View style={styles.divider} accessibilityElementsHidden>
            <View style={styles.rule} />
            <Text variant="meta" color={colors.inkMuted}>
              or
            </Text>
            <View style={styles.rule} />
          </View>
          <Button
            variant="secondary"
            label={demoBusy ? 'Opening the demo…' : 'Explore with the demo account'}
            busy={demoBusy}
            disabled={loading}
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
