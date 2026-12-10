import { AuthScreen } from '../src/components/AuthScreen';

/** Sign in (rules §2 · 01 on a phone). `?email=` fills in the email (from Create account). */
export default function SignInScreen() {
  return <AuthScreen mode="signIn" />;
}
