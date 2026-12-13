import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space } from '../theme/tokens';
import { Logo } from './Logo';
import { Text } from './Text';

/**
 * The signed-out pages beside sign-in (Forgot password, Reset password): the logo, a headline and
 * its line, then the page's own content, on white like the sign-in form.
 */
export function AuthPage({
  title,
  intro,
  children,
}: {
  title?: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[
          styles.page,
          { paddingTop: insets.top + space.l, paddingBottom: insets.bottom + space.xl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* The page is white, not the sign: a dark status bar, or the clock disappears. */}
        <StatusBar style="dark" />
        <Logo onSign={false} />
        {title && (
          <View style={styles.head}>
            <Text variant="headline" accessibilityRole="header">
              {title}
            </Text>
            {intro}
          </View>
        )}
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.surface },
  page: { flexGrow: 1, paddingHorizontal: space.l, gap: space.m + 4 },
  head: { gap: space.xs },
});
