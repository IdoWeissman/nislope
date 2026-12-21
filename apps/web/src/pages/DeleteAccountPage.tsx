import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { authInputCls } from '../components/AuthLayout';
import { Button } from '../components/Button';
import { GoogleButton } from '../components/GoogleButton';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PlainLayout } from '../components/PlainLayout';
import { graphql } from '../gql';
import { messageFromError } from '../lib/errors';
import { GoogleCancelled, useGoogleSignIn } from '../lib/google';
import { clearSnapshots } from '../lib/overviewSnapshot';
import { MeDocument } from '../lib/session';

const DeleteAccountDocument = graphql(`
  mutation DeleteAccount($password: String, $google: GoogleCredentialInput) {
    deleteAccount(password: $password, google: $google)
  }
`);

const WHAT_HAPPENS = [
  'Your name, email and password are erased, any linked Google account is unlinked, and you are signed out everywhere.',
  'Trips where you are the only member are deleted, with their files.',
  'In trips you share, you leave: ownership passes to the next member, your personal expenses are deleted, and what you shared stays for the group as “Deleted user”.',
  'Settle any open balance first.',
];

/**
 * Delete account — rules §2 · 18. Public (it's the URL on the Google Play listing): signed out it
 * explains and offers sign in; signed in it asks for the password (or, for an account made with Google, a fresh Continue with
 * Google), confirms, then deletes.
 */
export function DeleteAccountPage() {
  const client = useApolloClient();
  const { data, loading: meLoading } = useQuery(MeDocument);
  const [password, setPassword] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const [remove, { loading, error, reset }] = useMutation(DeleteAccountDocument);
  const me = data?.me;
  // Accounts made with Google have no password: they confirm with Google instead.
  const withGoogle = !!me && !me.signInMethods.includes('PASSWORD');
  const google = useGoogleSignIn();
  const [googleCode, setGoogleCode] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const { preload } = google;
  useEffect(() => {
    if (withGoogle) preload();
  }, [withGoogle, preload]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (password) setConfirming(true);
  };

  const confirmWithGoogle = async () => {
    reset();
    setGoogleError(null);
    setOpening(true);
    try {
      setGoogleCode(await google.requestCode());
      setConfirming(true);
    } catch (err) {
      if (!(err instanceof GoogleCancelled)) {
        setGoogleError(err instanceof Error ? err.message : 'Google sign-in did not finish.');
      }
    } finally {
      setOpening(false);
    }
  };

  const confirm = async () => {
    const variables = withGoogle ? { google: { code: googleCode } } : { password };
    const res = await remove({ variables }).catch(() => null);
    setConfirming(false);
    setGoogleCode(null); // one use: a retry asks Google again
    if (!res?.data?.deleteAccount) return;
    clearSnapshots();
    await client.clearStore();
    setDone(true);
  };

  const heading = (
    <h1 className="text-headline-sm font-extrabold tracking-[-0.02em]">Delete your account</h1>
  );
  const list = (
    <ul className="flex list-disc flex-col gap-1.5 ps-5 text-[15px] leading-relaxed text-ink-secondary">
      {WHAT_HAPPENS.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );

  if (done) {
    return (
      <PlainLayout>
        <h1 className="text-headline-sm font-extrabold tracking-[-0.02em]">
          Your account was deleted
        </h1>
        <p role="status" className="text-[15px] text-ink-secondary">
          Thanks for trying Nislope. You can create a new account any time.
        </p>
        <Link to="/sign-in" className="flex min-h-11 items-center self-start text-sm font-bold">
          Go to sign in
        </Link>
      </PlainLayout>
    );
  }

  if (meLoading && !data) {
    return (
      <PlainLayout>
        {heading}
        <div className="h-40 animate-pulse rounded-card bg-surface-muted" aria-label="Loading" />
      </PlainLayout>
    );
  }

  if (!me) {
    return (
      <PlainLayout>
        {heading}
        <p className="text-[15px] text-ink-secondary">
          Sign in to the account you want to delete. You can also delete it in the Nislope app: Your
          trips → Delete account.
        </p>
        {list}
        <Link
          to="/sign-in?next=%2Fdelete-account"
          className="inline-flex h-12 items-center justify-center self-start rounded-control bg-sign px-5 text-[15px] font-bold text-white no-underline hover:bg-sign-raised hover:text-white"
        >
          Sign in to delete your account
        </Link>
        <Link to="/privacy" className="flex min-h-11 items-center self-start text-sm font-bold">
          Privacy policy
        </Link>
      </PlainLayout>
    );
  }

  return (
    <PlainLayout>
      {heading}
      <p className="text-[15px] text-ink-secondary">
        You&apos;re signed in as <strong className="text-ink">{me.email}</strong>. This can&apos;t
        be undone.
      </p>
      {list}
      {withGoogle ? (
        <div className="flex max-w-[400px] flex-col gap-4">
          <p className="text-[15px] text-ink-secondary">
            Your account signs in with Google. Continue with Google to confirm it&apos;s you.
          </p>
          {(googleError || error) && (
            <p role="alert" className="text-sm text-negative-ink">
              {googleError ?? messageFromError(error)}
            </p>
          )}
          {google.clientId || google.loading ? (
            <GoogleButton
              busy={opening ? 'Opening Google…' : null}
              disabled={loading || !google.clientId}
              onClick={() => void confirmWithGoogle()}
              label="Continue with Google to delete"
            />
          ) : (
            <p className="text-sm text-negative-ink">
              Google sign-in isn&apos;t available right now, so the account can&apos;t be confirmed.
              Please try again later.
            </p>
          )}
          <Link to="/" className="flex min-h-11 items-center text-sm font-bold">
            Keep my account
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex max-w-[400px] flex-col gap-4" noValidate>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) reset();
              }}
              aria-invalid={error ? true : undefined}
              className={authInputCls}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-negative-ink">
              {messageFromError(error)}
            </p>
          )}
          <Button type="submit" disabled={!password || loading} variant="danger" className="h-12">
            Delete my account
          </Button>
          <Link to="/" className="flex min-h-11 items-center text-sm font-bold">
            Keep my account
          </Link>
        </form>
      )}
      {confirming && (
        <ConfirmDialog
          title="Delete your account?"
          body="Your account is erased and you are signed out everywhere. This can't be undone."
          confirmLabel={loading ? 'Deleting…' : 'Delete account'}
          busy={loading}
          onClose={() => {
            setConfirming(false);
            setGoogleCode(null);
          }}
          onConfirm={() => void confirm()}
        />
      )}
    </PlainLayout>
  );
}
