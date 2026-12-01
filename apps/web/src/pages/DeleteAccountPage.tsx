import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { authInputCls } from '../components/AuthLayout';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PlainLayout } from '../components/PlainLayout';
import { graphql } from '../gql';
import { messageFromError } from '../lib/errors';
import { clearSnapshots } from '../lib/overviewSnapshot';
import { MeDocument } from '../lib/session';

const DeleteAccountDocument = graphql(`
  mutation DeleteAccount($password: String!) {
    deleteAccount(password: $password)
  }
`);

const WHAT_HAPPENS = [
  'Your name, email and password are erased, and you are signed out everywhere.',
  'Trips where you are the only member are deleted, with their files.',
  'In trips you share, you leave: ownership passes to the next member, and what you added stays for the group as “Deleted user”.',
  'Settle any open balance first.',
];

/**
 * Delete account — rules §2 · 18. Public (it's the URL on the Google Play listing): signed out it
 * explains and offers sign in; signed in it asks for the password, confirms, then deletes.
 */
export function DeleteAccountPage() {
  const client = useApolloClient();
  const { data, loading: meLoading } = useQuery(MeDocument);
  const [password, setPassword] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const [remove, { loading, error, reset }] = useMutation(DeleteAccountDocument);
  const me = data?.me;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (password) setConfirming(true);
  };

  const confirm = async () => {
    const res = await remove({ variables: { password } }).catch(() => null);
    setConfirming(false);
    if (!res?.data?.deleteAccount) return;
    clearSnapshots();
    await client.clearStore();
    setDone(true);
  };

  const heading = (
    <h1 className="text-headline-sm font-extrabold tracking-[-0.02em]">Delete your account</h1>
  );
  const list = (
    <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px] leading-relaxed text-ink-secondary">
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
      {confirming && (
        <ConfirmDialog
          title="Delete your account?"
          body="Your account is erased and you are signed out everywhere. This can't be undone."
          confirmLabel={loading ? 'Deleting…' : 'Delete account'}
          busy={loading}
          onClose={() => setConfirming(false)}
          onConfirm={() => void confirm()}
        />
      )}
    </PlainLayout>
  );
}
