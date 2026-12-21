import { useMutation } from '@apollo/client/react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../components/Button';
import { AuthLayout, authInputCls as inputCls } from '../components/AuthLayout';
import { GoogleButton } from '../components/GoogleButton';
import { PasswordInput } from '../components/PasswordInput';
import { graphql } from '../gql';
import { afterAuthPath, safeNext } from '../lib/authRedirect';
import { codeFromError, messageFromError } from '../lib/errors';
import { GoogleCancelled, useGoogleSignIn } from '../lib/google';
import { MeDocument } from '../lib/session';
import { useMessages } from '../lib/language';

const SignInMutation = graphql(`
  mutation SignIn($input: SignInInput!) {
    signIn(input: $input) {
      user {
        id
        name
        email
      }
    }
  }
`);

const SignUpMutation = graphql(`
  mutation SignUp($input: SignUpInput!) {
    signUp(input: $input) {
      user {
        id
        name
        email
      }
    }
  }
`);

const GoogleSignInMutation = graphql(`
  mutation SignInWithGoogle($input: GoogleCredentialInput!) {
    signInWithGoogle(input: $input) {
      user {
        id
        name
        email
      }
      link {
        email
        linkToken
      }
    }
  }
`);

const DEMO = { email: 'demo@nislope.app', password: 'nislope-demo' };

export function SignInPage({ mode = 'signIn' }: { mode?: 'signIn' | 'signUp' }) {
  const navigate = useNavigate();
  const t = useMessages();
  const a = t.auth;
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  /** Google found an account with this email that has a password: it must be entered once. */
  const [linking, setLinking] = useState<{ email: string; linkToken: string } | null>(null);
  // While linking, the page is a sign-in form for that account (also when reached from sign-up).
  const isSignUp = mode === 'signUp' && !linking;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const options = {
    refetchQueries: [{ query: MeDocument }],
    awaitRefetchQueries: true,
    onCompleted: () => navigate(afterAuthPath(mode, params.get('next'))),
  };
  const [signIn, signInState] = useMutation(SignInMutation, options);
  const [signUp, signUpState] = useMutation(SignUpMutation, options);
  const [signInWithGoogle, googleState] = useMutation(GoogleSignInMutation, {
    ...options,
    onCompleted: (d) => {
      const link = d.signInWithGoogle.link;
      if (!link) return options.onCompleted();
      setLinking(link);
      setEmail(link.email);
      setPassword('');
    },
  });
  const google = useGoogleSignIn();
  const { preload } = google;
  useEffect(preload, [preload]);
  const [opening, setOpening] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const googleBusy = opening ? a.openingGoogle : googleState.loading ? a.signingIn : null;
  const loading = signInState.loading || signUpState.loading || googleBusy !== null;
  // The last thing tried owns the error line.
  const [lastTried, setLastTried] = useState<'form' | 'google'>('form');
  const formError = isSignUp ? signUpState.error : signInState.error;
  const error = lastTried === 'google' ? googleState.error : formError;

  const continueWithGoogle = async () => {
    setLastTried('google');
    setGoogleError(null);
    setOpening(true);
    try {
      const code = await google.requestCode();
      setOpening(false);
      await signInWithGoogle({ variables: { input: { code } } }).catch(() => {});
    } catch (err) {
      setOpening(false);
      if (!(err instanceof GoogleCancelled)) {
        setGoogleError(err instanceof Error ? err.message : a.googleDidNotFinish);
      }
    }
  };

  const submit = (input: { email: string; password: string }) => {
    setLastTried('form');
    setGoogleError(null);
    void signIn({
      variables: { input: linking ? { ...input, googleLinkToken: linking.linkToken } : input },
    }).catch(() => {});
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLastTried('form');
    setGoogleError(null);
    if (isSignUp) void signUp({ variables: { input: { name, email, password } } }).catch(() => {});
    else submit({ email: linking?.email ?? email, password });
  };
  const switchHref = `${isSignUp ? '/sign-in' : '/sign-up'}${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`;
  // The reset screens carry the typed email (and where to go after) so nothing is retyped.
  const forgotHref = `/forgot-password?${new URLSearchParams({
    ...(email.trim() ? { email: email.trim() } : {}),
    ...(params.get('next') ? { next } : {}),
  })}`;
  const accountExists = isSignUp && codeFromError(error) === 'ACCOUNT_EXISTS';
  // Only a wrong email/password points at a reset — not a network error.
  const wrongCredentials =
    lastTried === 'form' && !isSignUp && codeFromError(error) === 'BAD_USER_INPUT';

  return (
    <AuthLayout label={isSignUp ? a.createAccount : a.signIn}>
      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        <div className="flex flex-col gap-2">
          <h1 className="text-headline-sm font-extrabold tracking-[-0.02em]">
            {linking ? a.linkGoogleTitle : isSignUp ? a.createTitle : a.welcomeBack}
          </h1>
          <p className="text-[15px] text-ink-muted">
            {linking ? a.linkGoogleBody(linking.email) : isSignUp ? a.createBody : a.signInBody}
          </p>
        </div>
        {isSignUp && (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {a.name}
            <input
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={a.namePlaceholder}
              className={inputCls}
            />
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {a.email}
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            readOnly={!!linking}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={a.emailPlaceholder}
            className={inputCls}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {a.password}
          <PasswordInput
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            required
            autoFocus={!!linking}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={a.passwordPlaceholder}
            className={inputCls}
          />
        </label>
        {/* after a failed sign-in the error carries this link instead */}
        {!isSignUp && !error && !googleError && (
          <Link
            to={forgotHref}
            className="-mt-3 flex min-h-11 items-center self-end text-[13px] font-bold"
          >
            {a.forgotPassword}
          </Link>
        )}
        {googleError && (
          <p role="alert" className="text-sm text-negative-ink">
            {googleError}
          </p>
        )}
        {error && !googleError && (
          <p role="alert" className="text-sm text-negative-ink">
            {messageFromError(error)} {/* the two dead ends offer the way out (rules §2 · 01) */}
            {accountExists ? (
              <>
                <Link to={switchHref} className="font-bold">
                  {a.signIn}
                </Link>{' '}
                ·{' '}
                <Link to={forgotHref} className="font-bold">
                  {a.resetYourPassword}
                </Link>
              </>
            ) : (
              wrongCredentials && (
                <Link to={forgotHref} className="font-bold">
                  {a.forgotPassword}
                </Link>
              )
            )}
          </p>
        )}
        <Button type="submit" disabled={loading} className="h-12">
          {loading
            ? a.pleaseWait
            : linking
              ? a.signInAndLink
              : isSignUp
                ? a.createAccount
                : a.signIn}
        </Button>
        {linking ? (
          <Button
            variant="ghost"
            className="h-12"
            disabled={loading}
            onClick={() => {
              setLinking(null);
              setPassword('');
              signInState.reset();
            }}
          >
            {t.common.cancel}
          </Button>
        ) : (
          <>
            <div className="flex items-center gap-3 text-[13px] text-ink-muted">
              <span className="h-px flex-1 bg-border" />
              {t.common.or}
              <span className="h-px flex-1 bg-border" />
            </div>
            {google.clientId && (
              <GoogleButton
                busy={googleBusy}
                disabled={loading}
                onClick={() => void continueWithGoogle()}
              />
            )}
            <Button
              variant="secondary"
              className="h-12"
              disabled={loading}
              onClick={() => submit(DEMO)}
            >
              {a.demo}
            </Button>
            <p className="text-center text-sm text-ink-muted">
              {isSignUp ? a.haveAccount : a.newHere}
              <Link to={switchHref} className="font-semibold text-accent">
                {isSignUp ? a.signIn : a.createAnAccount}
              </Link>
            </p>
          </>
        )}
        <Link
          to="/privacy"
          className="flex min-h-11 items-center justify-center text-sm font-semibold text-ink-muted"
        >
          {a.privacy}
        </Link>
      </form>
    </AuthLayout>
  );
}
