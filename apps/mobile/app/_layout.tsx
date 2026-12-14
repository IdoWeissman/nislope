import {
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
  Archivo_700Bold,
  Archivo_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/archivo';
import { router, Stack } from 'expo-router';
import { ShareIntentProvider, useShareIntentContext } from 'expo-share-intent';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '../src/components/Toast';
import { UpdateRequired } from '../src/components/UpdateRequired';
import { useAppUpdate, useRefreshOnForeground } from '../src/lib/appUpdate';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { takeInvite } from '../src/lib/invite';
import { colors } from '../src/theme/tokens';

void SplashScreen.preventAutoHideAsync();

/** Signed out: only sign-in, create account and forgot password exist. Signed in: the trips and everything under them. */
function Routes() {
  const { status } = useAuth();
  const [fontsLoaded] = useFonts({
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
  });
  const ready = fontsLoaded && status !== 'loading';
  // Below the server's minimum version the update comes first, signed in or not.
  const update = useAppUpdate();
  useRefreshOnForeground(update.recheck);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  // Something shared to Nislope from another app: choose a trip for it (after signing in).
  const { hasShareIntent } = useShareIntentContext();
  useEffect(() => {
    if (ready && status === 'signedIn' && hasShareIntent) router.push('/share');
  }, [ready, status, hasShareIntent]);
  // An invite link opened while signed out: back to its join screen once you've signed in.
  useEffect(() => {
    if (!ready || status !== 'signedIn') return;
    const invite = takeInvite();
    if (invite) router.replace({ pathname: '/join/[token]', params: { token: invite } });
  }, [ready, status]);
  if (!ready) return null;
  if (update.state === 'required' && update.minimum)
    return (
      <UpdateRequired
        minimum={update.minimum}
        onRecheck={update.recheck}
        checking={update.checking}
      />
    );

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={status === 'signedIn'}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" />
        <Stack.Screen name="forgot-password" />
      </Stack.Protected>
      {/* Invite links (/join/:token) open in either state: the screen asks you to sign in. */}
      <Stack.Screen name="join/[token]" />
      {/* So do reset links (/reset-password/:token): saving the new password signs you in. */}
      <Stack.Screen name="reset-password/[token]" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ShareIntentProvider>
      <SafeAreaProvider>
        <AuthProvider>
          <ToastProvider>
            <StatusBar style="light" />
            <Routes />
          </ToastProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </ShareIntentProvider>
  );
}
