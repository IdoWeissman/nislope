import { AuthScreen } from '../src/components/AuthScreen';

/** Create account (rules §2 · 01 on a phone). `?email=` fills in the email (from Sign in). */
export default function SignUpScreen() {
  return <AuthScreen mode="signUp" />;
}
