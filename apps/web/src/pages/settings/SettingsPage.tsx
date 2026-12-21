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
import { useMessages, applyLanguage, browserLocale } from '../../lib/language';
import { messagesFor } from '../../lib/i18n/messages';
import { LANGUAGE_NAMES } from '../../lib/i18n/languages';

type Me = NonNullable<SettingsData['me']>;

const NONE = 'NONE';

/**
 * What the form edits. A new setting is one more field here, one more field on
 * `UpdateProfileInput`, and one more control in a section below.
 */
interface Draft {
  name: string;
  homeCurrency: string;
  /** EN, HE or NONE to follow the device. */
  language: string;
}

const draftOf = (me: Me): Draft => ({
  name: me.name,
  homeCurrency: me.homeCurrency ?? NONE,
  language: me.language ?? NONE,
});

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
  const t = useMessages();
  const s = t.settings;
  const demo = isDemoAccount(me.email);
  const dirty =
    draft.name.trim() !== saved.name ||
    draft.homeCurrency !== saved.homeCurrency ||
    draft.language !== saved.language;
  const currencies = [
    { value: NONE, label: s.noCurrency },
    ...currencyOptions(me.homeCurrency ?? undefined),
  ];
  const languages = [
    { value: NONE, label: s.languageDevice(LANGUAGE_NAMES[browserLocale()]) },
    { value: 'EN', label: LANGUAGE_NAMES.en },
    { value: 'HE', label: LANGUAGE_NAMES.he },
  ];
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      setNameError(s.enterName);
      return;
    }
    setNameError(null);
    const homeCurrency = draft.homeCurrency === NONE ? null : draft.homeCurrency;
    const language = draft.language === 'EN' || draft.language === 'HE' ? draft.language : null;
    try {
      const res = await save({
        variables: { input: { ...(demo ? {} : { name }), homeCurrency, language } },
      });
      const user = res.data?.updateProfile;
      if (!user) return;
      if (homeCurrency !== (saved.homeCurrency === NONE ? null : saved.homeCurrency)) {
        // Trip screens already in the cache show amounts in the old currency: load them afresh.
        client.cache.evict({ id: 'ROOT_QUERY', fieldName: 'trip' });
        client.cache.gc();
      }
      const next = {
        name: user.name,
        homeCurrency: user.homeCurrency ?? NONE,
        language: user.language ?? NONE,
      };
      setSaved(next);
      setDraft(next);
      // The page switches language (and direction) right away; the toast is in the new one.
      applyLanguage(user.language ?? null);
      toast(messagesFor().settings.saved);
    } catch {
      /* shown above the Save button */
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-6" noValidate>
      <Section id="profile" title={s.profile} description={s.profileBody}>
        <TextField
          label={s.name}
          value={draft.name}
          maxLength={60}
          autoComplete="name"
          disabled={demo}
          className="disabled:bg-surface-muted disabled:text-ink-secondary"
          onChange={(e) => set('name', e.target.value)}
          error={nameError}
          hint={demo ? s.demoName : s.nameHint}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{s.email}</span>
          <span className="text-[15px] break-words text-ink">{me.email}</span>
          <span className="text-[13px] text-ink-muted">
            {s.signsInWith(t.common.either(me.signInMethods.map((m) => s.methods[m])))}
          </span>
        </div>
      </Section>

      <Section id="preferences" title={s.preferences} description={s.preferencesBody}>
        <SelectField
          label={s.yourCurrency}
          value={draft.homeCurrency}
          onValueChange={(v) => set('homeCurrency', v)}
          options={currencies}
          hint={s.currencyHint}
        />
        <SelectField
          label={s.language}
          value={draft.language}
          onValueChange={(v) => set('language', v)}
          options={languages}
          hint={s.languageHint}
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
          {s.undo}
        </Button>
        <Button type="submit" disabled={!dirty || loading}>
          {loading ? t.common.saving : s.saveChanges}
        </Button>
      </div>
    </form>
  );
}

/** §2 · 19 · Settings (`/settings`): your name, your currency and account links. */
export function SettingsPage() {
  const { data, loading, error, refetch } = useQuery(SettingsQuery);
  const me = data?.me;
  const s = useMessages().settings;

  return (
    <main className="mx-auto flex max-w-[720px] flex-col gap-8 px-4 pt-8 pb-16 sm:px-8 sm:pt-12">
      <Link
        to="/"
        className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-ink-secondary no-underline hover:text-ink"
      >
        <ChevronLeftIcon size={16} aria-hidden="true" />
        {s.yourTrips}
      </Link>

      <div className="flex flex-col gap-2">
        <h1 className="text-[26px] font-extrabold tracking-[-0.02em] md:text-[34px]">{s.title}</h1>
        <p className="text-[15px] text-ink-secondary">{s.subtitle}</p>
      </div>

      {loading && !data && (
        <div className="flex flex-col gap-6" aria-busy="true" aria-label={s.loading}>
          <Skeleton className="h-[220px]" />
          <Skeleton className="h-[140px]" />
        </div>
      )}
      {error && !me && (
        <ErrorState message={s.loadFailed} onRetry={() => void refetch().catch(() => undefined)} />
      )}
      {me && <SettingsForm key={me.id} me={me} />}

      {me && (
        <Section id="account" title={s.account} description={s.accountBody}>
          <ul className="flex flex-col divide-y divide-border rounded-control border border-border">
            <LinkRow to="/settings/ai" title={s.aiAssistants} detail={s.aiDetail} />
            <LinkRow to="/privacy" title={s.privacy} detail={s.privacyDetail} />
            <LinkRow to="/delete-account" title={s.deleteAccount} detail={s.deleteDetail} danger />
          </ul>
        </Section>
      )}
    </main>
  );
}
