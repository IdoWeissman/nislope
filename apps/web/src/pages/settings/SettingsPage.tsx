import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/Button';
import { SelectField, TextField } from '../../components/Fields';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/Icons';
import { ErrorState, Skeleton } from '../../components/States';
import { useToast } from '../../components/Toast';
import type { SettingsQuery as SettingsData } from '../../gql/graphql';
import { currencyOptions } from '../../lib/currencies';
import { isDemoAccount } from '../../lib/demo';
import { messageFromError } from '../../lib/errors';
import { SettingsQuery, UpdateProfileDocument } from './queries';

type Me = NonNullable<SettingsData['me']>;

const NONE = 'NONE';
const METHOD_LABEL = { PASSWORD: 'password', GOOGLE: 'Google' } as const;

/**
 * What the form edits. A new setting (app language) is one more field here, one more field on
 * `UpdateProfileInput`, and one more control in a section below.
 */
interface Draft {
  name: string;
  homeCurrency: string;
}

const draftOf = (me: Me): Draft => ({ name: me.name, homeCurrency: me.homeCurrency ?? NONE });

/** One card on the page: a heading, a line on what it covers, then its rows or fields. */
function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="flex min-w-0 flex-col gap-5 rounded-card border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-heading`} className="text-[17px] font-bold">
          {title}
        </h2>
        <p className="text-[13px] text-ink-muted">{description}</p>
      </div>
      {children}
    </section>
  );
}

/** A whole-row link in the Account card (56px, chevron at the end). */
function LinkRow({
  to,
  title,
  detail,
  danger,
}: {
  to: string;
  title: string;
  detail: string;
  danger?: boolean;
}) {
  return (
    <li>
      <Link
        to={to}
        className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 no-underline hover:bg-surface-muted"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span
            className={`text-[15px] font-semibold ${danger ? 'text-negative-ink' : 'text-ink'}`}
          >
            {title}
          </span>
          <span className="text-[13px] text-ink-muted">{detail}</span>
        </span>
        <ChevronRightIcon size={18} className="shrink-0 text-ink-muted" />
      </Link>
    </li>
  );
}

function SettingsForm({ me }: { me: Me }) {
  const client = useApolloClient();
  const toast = useToast();
  const [saved, setSaved] = useState<Draft>(() => draftOf(me));
  const [draft, setDraft] = useState<Draft>(saved);
  const [nameError, setNameError] = useState<string | null>(null);
  const [save, { loading, error }] = useMutation(UpdateProfileDocument);
  const demo = isDemoAccount(me.email);
  const dirty = draft.name.trim() !== saved.name || draft.homeCurrency !== saved.homeCurrency;
  const currencies = [
    { value: NONE, label: 'Don’t show another currency' },
    ...currencyOptions(me.homeCurrency ?? undefined),
  ];
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      setNameError('Enter your name.');
      return;
    }
    setNameError(null);
    const homeCurrency = draft.homeCurrency === NONE ? null : draft.homeCurrency;
    try {
      const res = await save({
        variables: { input: { ...(demo ? {} : { name }), homeCurrency } },
      });
      const user = res.data?.updateProfile;
      if (!user) return;
      if (homeCurrency !== (saved.homeCurrency === NONE ? null : saved.homeCurrency)) {
        // Trip screens already in the cache show amounts in the old currency: load them afresh.
        client.cache.evict({ id: 'ROOT_QUERY', fieldName: 'trip' });
        client.cache.gc();
      }
      const next = { name: user.name, homeCurrency: user.homeCurrency ?? NONE };
      setSaved(next);
      setDraft(next);
      toast('Settings saved.');
    } catch {
      /* shown above the Save button */
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-6" noValidate>
      <Section id="profile" title="Profile" description="How you appear to everyone on your trips.">
        <TextField
          label="Name"
          value={draft.name}
          maxLength={60}
          autoComplete="name"
          disabled={demo}
          className="disabled:bg-surface-muted disabled:text-ink-secondary"
          onChange={(e) => set('name', e.target.value)}
          error={nameError}
          hint={
            demo
              ? 'The Demo account is shared, so its name can’t be changed.'
              : 'Shown on avatars, expenses and votes.'
          }
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Email</span>
          <span className="text-[15px] break-words text-ink">{me.email}</span>
          <span className="text-[13px] text-ink-muted">
            Signs in with {me.signInMethods.map((m) => METHOD_LABEL[m]).join(' or ')}.
          </span>
        </div>
      </Section>

      <Section
        id="preferences"
        title="Preferences"
        description="Only you see these, on every trip and on the app."
      >
        <SelectField
          label="Your currency"
          value={draft.homeCurrency}
          onValueChange={(v) => set('homeCurrency', v)}
          options={currencies}
          hint="Expenses also shows its amounts in it: each expense at the rate of the day it was spent, totals at today’s rate."
        />
      </Section>

      {error && (
        <p role="alert" className="text-sm text-negative-ink">
          {messageFromError(error)}
        </p>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          variant="secondary"
          disabled={!dirty || loading}
          onClick={() => {
            setDraft(saved);
            setNameError(null);
          }}
        >
          Undo changes
        </Button>
        <Button type="submit" disabled={!dirty || loading}>
          {loading ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}

/** §2 · 19 · Settings (`/settings`): your name, your currency and account links. */
export function SettingsPage() {
  const { data, loading, error, refetch } = useQuery(SettingsQuery);
  const me = data?.me;

  return (
    <main className="mx-auto flex max-w-[720px] flex-col gap-8 px-4 pt-8 pb-16 sm:px-8 sm:pt-12">
      <Link
        to="/"
        className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-ink-secondary no-underline hover:text-ink"
      >
        <ChevronLeftIcon size={16} aria-hidden="true" />
        Your trips
      </Link>

      <div className="flex flex-col gap-2">
        <h1 className="text-[26px] font-extrabold tracking-[-0.02em] md:text-[34px]">Settings</h1>
        <p className="text-[15px] text-ink-secondary">Your name, your currency and your account.</p>
      </div>

      {loading && !data && (
        <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading your settings">
          <Skeleton className="h-[220px]" />
          <Skeleton className="h-[140px]" />
        </div>
      )}
      {error && !me && (
        <ErrorState
          message="We couldn't load your settings."
          onRetry={() => void refetch().catch(() => undefined)}
        />
      )}
      {me && <SettingsForm key={me.id} me={me} />}

      {me && (
        <Section id="account" title="Account" description="Connected assistants and your data.">
          <ul className="flex flex-col divide-y divide-border rounded-control border border-border">
            <LinkRow
              to="/settings/ai"
              title="AI assistants"
              detail="Connect Claude, Cursor or another MCP client to your trips."
            />
            <LinkRow
              to="/privacy"
              title="Privacy policy"
              detail="What Nislope keeps and who can see it."
            />
            <LinkRow
              to="/delete-account"
              title="Delete account"
              detail="Erase your name, email and solo trips. Settle up first."
              danger
            />
          </ul>
        </Section>
      )}
    </main>
  );
}
