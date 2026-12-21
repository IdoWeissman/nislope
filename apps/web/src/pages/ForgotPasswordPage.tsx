import { useMutation } from '@apollo/client/react';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AuthLayout, authInputCls } from '../components/AuthLayout';
import { Button } from '../components/Button';
import { graphql } from '../gql';
import { codeFromError, messageFromError } from '../lib/errors';
import { useMessages } from '../lib/language';

const RequestPasswordResetDocument = graphql(`
  mutation RequestPasswordReset($email: String!, $next: String) {
    requestPasswordReset(email: $email, next: $next)
  }
`);

/**
 * Forgot password — rules §2 · 16. Asks for the account's email and sends a reset link. Errors
 * name the problem: no account, too many emails this hour, or email not available.
 */
export function ForgotPasswordPage() {
  const a = useMessages().auth;
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [request, { loading, error }] = useMutation(RequestPasswordResetDocument);
  const back = `/sign-in${params.get('next') ? `?${new URLSearchParams({ next: params.get('next')! })}` : ''}`;

  const send = async (address: string) => {
    // `next` rides through the emailed link, so an invited friend still lands on their trip.
    const res = await request({
      variables: { email: address.trim(), next: params.get('next') },
    }).catch(() => null);
    if (res?.data?.requestPasswordReset) setSentTo(address.trim());
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(email);
  };

  if (sentTo) {
    return (
      <AuthLayout label={a.checkEmail}>
        <div className="flex flex-col gap-2">
          <h1 className="text-headline-sm font-extrabold tracking-[-0.02em]">{a.checkEmail}</h1>
          <p className="text-[15px] text-ink-muted" role="status">
            {a.sentLinkBefore}
            <strong className="text-ink">{sentTo}</strong>
            {a.sentLinkAfter}
          </p>
        </div>
        <p className="text-sm text-ink-muted">{a.didntGetIt}</p>
        {error && (
          <p role="alert" className="text-sm text-negative-ink">
            {messageFromError(error)}
          </p>
        )}
        <Button
          variant="secondary"
          className="h-12"
          disabled={loading}
          onClick={() => void send(sentTo)}
        >
          {loading ? a.sending : a.sendAgain}
        </Button>
        <Link to={back} className="flex min-h-11 items-center justify-center text-sm font-bold">
          {a.backToSignIn}
        </Link>
      </AuthLayout>
    );
  }

  const code = codeFromError(error);
  return (
    <AuthLayout label={a.forgotLabel}>
      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        <div className="flex flex-col gap-2">
          <h1 className="text-headline-sm font-extrabold tracking-[-0.02em]">{a.forgotTitle}</h1>
          <p className="text-[15px] text-ink-muted">{a.forgotBody}</p>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {a.email}
          <input
            type="email"
            autoComplete="email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={a.emailPlaceholder}
            aria-invalid={code === 'ACCOUNT_NOT_FOUND' ? true : undefined}
            className={authInputCls}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-negative-ink">
            {messageFromError(error)}{' '}
            {code === 'ACCOUNT_NOT_FOUND' && (
              <Link
                to={`/sign-up?${new URLSearchParams({ ...(params.get('next') ? { next: params.get('next')! } : {}) })}`}
                className="font-bold"
              >
                {a.createAnAccount}
              </Link>
            )}
          </p>
        )}
        <Button type="submit" disabled={loading || !email.trim()} className="h-12">
          {loading ? a.sending : a.sendResetLink}
        </Button>
        <Link to={back} className="flex min-h-11 items-center justify-center text-sm font-bold">
          {a.backToSignIn}
        </Link>
      </form>
    </AuthLayout>
  );
}
