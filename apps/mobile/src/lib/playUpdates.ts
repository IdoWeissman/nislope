import { makeVar } from '@apollo/client';
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Google Play's own answer to "is there a newer Nislope for this phone?" (modules/play-updates,
 * Android only). Play knows only the newer build's number, not its version name. Builds that Play
 * didn't install (Nislope Dev, a sideloaded APK) get no answer.
 */
interface PlayUpdatesModule {
  availableBuild(): Promise<number | null>;
}

const native = requireOptionalNativeModule<PlayUpdatesModule>('PlayUpdates');

/** The newer build waiting on Google Play, or null when there is none or Play hasn't said. */
export const playBuildVar = makeVar<number | null>(null);

/** Asks Play again. When Play can't answer, its last answer stands. */
export async function checkPlay(): Promise<void> {
  if (Platform.OS !== 'android') return;
  // The CI smoke-test build has no Google Play, so it pretends one is waiting (app.config.ts).
  const simulated: unknown = Constants.expoConfig?.extra?.simulatedPlayBuild;
  if (typeof simulated === 'number') {
    playBuildVar(simulated);
    return;
  }
  if (!native) return;
  try {
    playBuildVar(await native.availableBuild());
  } catch {
    // No Play Store, no connection, or not installed from Play: say nothing.
  }
}
