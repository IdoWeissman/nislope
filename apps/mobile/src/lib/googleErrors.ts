/**
 * What to show when Google's native sign-in fails on the phone (rules §2 · 01). `null` means say
 * nothing: the person closed the account chooser, or a second tap landed while one was open.
 * Kept apart from the native module so it can be tested in plain TypeScript.
 */
export function googleErrorMessage(err: unknown): string | null {
  const code =
    typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : undefined;
  switch (code) {
    case '12501': // SIGN_IN_CANCELLED
    case 'ASYNC_OP_IN_PROGRESS':
      return null;
    case 'PLAY_SERVICES_NOT_AVAILABLE':
      return 'Google sign-in needs up-to-date Google Play services. Update them, or sign in with your email instead.';
    case '7': // NETWORK_ERROR
      return 'Couldn’t reach Google. Check your connection and try again.';
    case '10': // DEVELOPER_ERROR: this build's package or signing key isn't registered with Google
      return 'Google sign-in isn’t set up for this version of the app. Sign in with your email instead.';
    default:
      return 'Google couldn’t confirm the sign-in. Please try again.';
  }
}
