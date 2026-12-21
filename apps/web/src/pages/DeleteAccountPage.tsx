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
import { useMessages } from '../lib/language';
import { clearSnapshots } from '../lib/overviewSnapshot';
import { MeDocument } from '../lib/session';

const DeleteAccountDocument = graphql(`
  mutation DeleteAccount($password: String, $google: GoogleCredentialInput) {
    deleteAccount(password: $password, google: $google)
  }
`);

/**
 * Delete account — rules §2 · 18. Public (it's the URL on the Google Play listing): signed out it
 * explains and offers sign in; signed in it asks for the password (or, for an account made with Google, a fresh Continue with
 * Google), confirms, then deletes.
 */
export function DeleteAccountPage() {
  const { account: t, auth, common } = useMessages();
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
        setGoogleError(err instanceof Error ? err.message : t.googleDidntFinish);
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

  const heading = <h1 className="text-headline-sm font-extrabold tracking-[-0.02em]">{t.title}</h1>;
  const list = (
    <ul className="flex list-disc flex-col gap-1.5 ps-5 text-[15px] leading-relaxed text-ink-secondary">
      {t.whatHappens.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );

  if (done) {
    return (
      <PlainLayout>
        <h1 className="text-headline-sm font-extrabold tracking-[-0.02em]">{t.deletedTitle}</h1>
        <p role="status" className="text-[15px] text-ink-secondary">
          {t.deletedBody}
        </p>
        <Link to="/sign-in" className="flex min-h-11 items-center self-start text-sm font-bold">
          {t.goToSignIn}
        </Link>
      </PlainLayout>
    );
  }

  if (meLoading && !data) {
    return (
      <PlainLayout>
        {heading}
        <div
          className="h-40 animate-pulse rounded-card bg-surface-muted"
          aria-label={common.loading}
        />
      </PlainLayout>
    );
  }

  if (!me) {
    return (
      <PlainLayout>
        {heading}
        <p className="text-[15px] text-ink-secondary">{t.signedOutBody}</p>
        {list}
        <Link
          to="/sign-in?next=%2Fdelete-account"
          className="inline-flex h-12 items-center justify-center self-start rounded-control bg-sign px-5 text-[15px] font-bold text-white no-underline hover:bg-sign-raised hover:text-white"
        >
          {t.signInToDelete}
        </Link>
        <Link to="/privacy" className="flex min-h-11 items-center self-start text-sm font-bold">
          {t.privacy}
        </Link>
      </PlainLayout>
    );
  }

  return (
    <PlainLayout>
      {heading}
      <p className="text-[15px] text-ink-secondary">
        {t.signedInBefore}
        <strong className="text-ink">{me.email}</strong>
        {t.signedInAfter}
      </p>
      {list}
      {withGoogle ? (
        <div className="flex max-w-[400px] flex-col gap-4">
          <p className="text-[15px] text-ink-secondary">{t.googleBody}</p>
          {(googleError || error) && (
            <p role="alert" className="text-sm text-negative-ink">
              {googleError ?? messageFromError(error)}
            </p>
          )}
          {google.clientId || google.loading ? (
            <GoogleButton
              busy={opening ? auth.openingGoogle : null}
              disabled={loading || !google.clientId}
              onClick={() => void confirmWithGoogle()}
              label={t.continueGoogle}
            />
          ) : (
            <p className="text-sm text-negative-ink">{t.googleUnavailable}</p>
          )}
          <Link to="/" className="flex min-h-11 items-center text-sm font-bold">
            {t.keep}
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex max-w-[400px] flex-col gap-4" noValidate>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {t.password}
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
            {t.deleteMine}
          </Button>
          <Link to="/" className="flex min-h-11 items-center text-sm font-bold">
            {t.keep}
          </Link>
        </form>
      )}
      {confirming && (
        <ConfirmDialog
          title={t.confirmTitle}
          body={t.confirmBody}
          confirmLabel={loading ? t.deleting : t.deleteAccount}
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
