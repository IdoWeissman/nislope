import { useMutation, useQuery } from '@apollo/client/react';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Dialog } from '../components/Dialog';
import { TextField } from '../components/Fields';
import { AlertIcon, CheckIcon, ChevronLeftIcon, CopyIcon, PlusIcon } from '../components/Icons';
import { Segmented } from '../components/Segmented';
import { EmptyState, ErrorState, Skeleton } from '../components/States';
import { useToast } from '../components/Toast';
import { graphql } from '../gql';
import { messageFromError } from '../lib/errors';
import { formatRelative } from '../lib/format';
import { useMessages } from '../lib/language';
import { setupSnippet, TOKEN_PLACEHOLDER, type McpClient as Client } from '../lib/mcp';

const ApiTokensQuery = graphql(`
  query ApiTokens {
    myApiTokens {
      id
      name
      prefix
      createdAt
      lastUsedAt
    }
  }
`);

const CreateApiTokenDocument = graphql(`
  mutation CreateApiToken($name: String!) {
    createApiToken(name: $name) {
      token
      apiToken {
        id
      }
    }
  }
`);

const RevokeApiTokenDocument = graphql(`
  mutation RevokeApiToken($id: ID!) {
    revokeApiToken(id: $id)
  }
`);

/** "Just now" / "Yesterday" read mid-sentence. */
const sentenceCase = (s: string) =>
  /^(Just|Yesterday)/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s;

function CopyButton({ text, label }: { text: string; label: string }) {
  const msg = useMessages().assistant.page;
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      aria-label={copied ? msg.copiedA11y(label) : msg.copyA11y(label)}
      onClick={async () => {
        await navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
      {copied ? msg.copied : msg.copy}
    </Button>
  );
}

/** Read-only value + Copy. The label names only the input (the button has its own name). */
function CopyField({ label, value }: { label: string; value: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          readOnly
          value={value}
          onFocus={(e) => e.target.select()}
          className="h-11 min-w-0 flex-[1_1_260px] rounded-control border border-border-input bg-bg px-3 font-mono text-[13px] text-ink"
        />
        <CopyButton text={value} label={label.toLowerCase()} />
      </div>
    </div>
  );
}

function CreateTokenDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (token: string) => void;
}) {
  const { assistant, common } = useMessages();
  const msg = assistant.page;
  const formId = useId();
  const [name, setName] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [create, { loading, error }] = useMutation(CreateApiTokenDocument, {
    refetchQueries: ['ApiTokens'],
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const res = await create({ variables: { name: name.trim() } }).catch(() => null);
    const created = res?.data?.createApiToken.token;
    if (created) {
      setToken(created);
      onCreated(created);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={token ? msg.copyToken : msg.createToken}
      footer={
        token ? (
          <Button onClick={onClose}>{msg.done}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              {common.cancel}
            </Button>
            <Button type="submit" form={formId} disabled={loading || !name.trim()}>
              {msg.createButton}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-5">
        {token ? (
          <>
            <p className="flex items-start gap-2 rounded-control border border-attention bg-attention/40 px-4 py-3 text-sm text-attention-ink">
              <AlertIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              {msg.copyNow}
            </p>
            <CopyField label={msg.token} value={token} />
            <p className="text-sm text-ink-muted">{msg.filledIn}</p>
          </>
        ) : (
          <form id={formId} onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
            <TextField
              label={msg.name}
              hint={msg.nameHint}
              placeholder={msg.namePlaceholder}
              value={name}
              maxLength={60}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              error={error ? messageFromError(error) : null}
            />
          </form>
        )}
      </div>
    </Dialog>
  );
}

export function AiAssistantsPage() {
  const { data, loading, error, refetch } = useQuery(ApiTokensQuery);
  const [revoke, { loading: revoking }] = useMutation(RevokeApiTokenDocument, {
    refetchQueries: ['ApiTokens'],
  });
  const msg = useMessages().assistant.page;
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [toRevoke, setToRevoke] = useState<{ id: string; name: string } | null>(null);
  const [client, setClient] = useState<Client>('claude-code');
  const url = `${window.location.origin}/mcp`;
  const tokens = data?.myApiTokens ?? [];
  const snippet = setupSnippet(client, url, newToken ?? undefined);

  return (
    <main className="mx-auto flex max-w-[880px] flex-col gap-8 px-4 pt-8 pb-16 sm:px-8 sm:pt-12">
      <Link
        to="/"
        className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-ink-secondary no-underline hover:text-ink"
      >
        <ChevronLeftIcon size={16} aria-hidden="true" />
        {msg.yourTrips}
      </Link>

      <div className="flex flex-col gap-2">
        <h1 className="text-[26px] font-extrabold tracking-[-0.02em] md:text-[34px]">
          {msg.title}
        </h1>
        <p className="text-[15px] text-ink-secondary">{msg.intro}</p>
      </div>

      {/* 1. Tokens */}
      <section
        aria-labelledby="tokens-heading"
        className="flex min-w-0 flex-col gap-5 rounded-card border border-border bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="tokens-heading" className="text-[17px] font-bold">
              {msg.step1}
            </h2>
            <p className="text-[13px] text-ink-muted">{msg.step1Body}</p>
          </div>
          {tokens.length > 0 && (
            <Button onClick={() => setCreating(true)}>
              <PlusIcon />
              {msg.createButton}
            </Button>
          )}
        </div>

        {loading && !data && <Skeleton className="h-[72px]" />}
        {error && (
          <ErrorState
            message={msg.loadFailed}
            onRetry={() => void refetch().catch(() => undefined)}
          />
        )}
        {data && tokens.length === 0 && (
          <EmptyState
            title={msg.noTokens}
            body={msg.noTokensBody}
            action={
              <Button className="mt-2" onClick={() => setCreating(true)}>
                <PlusIcon />
                {msg.createButton}
              </Button>
            }
          />
        )}
        {tokens.length > 0 && (
          <ul className="flex flex-col divide-y divide-border rounded-control border border-border">
            {tokens.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-semibold break-words">{t.name}</span>
                    <span className="rounded-chip bg-surface-muted px-2 py-0.5 font-mono text-xs font-bold text-ink-secondary">
                      {t.prefix}…
                    </span>
                  </span>
                  <span className="text-[13px] text-ink-muted">
                    {msg.created(sentenceCase(formatRelative(t.createdAt)))} ·{' '}
                    {t.lastUsedAt
                      ? msg.lastUsed(sentenceCase(formatRelative(t.lastUsedAt)))
                      : msg.neverUsed}
                  </span>
                </div>
                <Button
                  variant="destructive"
                  onClick={() => setToRevoke({ id: t.id, name: t.name })}
                  aria-label={msg.revokeA11y(t.name)}
                >
                  {msg.revoke}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 2. Setup */}
      <section
        aria-labelledby="setup-heading"
        className="flex min-w-0 flex-col gap-5 rounded-card border border-border bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-col gap-1">
          <h2 id="setup-heading" className="text-[17px] font-bold">
            {msg.step2}
          </h2>
          <p className="text-[13px] text-ink-muted">
            {newToken ? msg.newTokenBelow : msg.replace(TOKEN_PLACEHOLDER)}
          </p>
        </div>

        <CopyField label={msg.serverUrl} value={url} />

        <Segmented<Client>
          label={msg.assistant}
          value={client}
          onChange={setClient}
          className="self-start max-sm:self-stretch max-sm:[&>button]:px-2"
          options={[
            { value: 'claude-code', label: 'Claude Code' },
            { value: 'claude-desktop', label: 'Claude Desktop' },
            { value: 'cursor', label: 'Cursor' },
          ]}
        />

        <div role="tabpanel" aria-label={msg.setupA11y(client)} className="flex flex-col gap-2">
          <p className="text-sm text-ink-secondary">{msg.where[client]}</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <pre className="min-w-0 flex-1 overflow-x-auto rounded-control border border-border bg-bg p-4 font-mono text-[13px] leading-relaxed text-ink">
              <code>{snippet}</code>
            </pre>
            <CopyButton text={snippet} label={msg.setup} />
          </div>
        </div>
      </section>

      {/* 3. Capabilities */}
      <section
        aria-labelledby="can-heading"
        className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 sm:p-6"
      >
        <h2 id="can-heading" className="text-[17px] font-bold">
          {msg.canDo}
        </h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{msg.read}</h3>
            <ul className="flex list-disc flex-col gap-1 ps-5 text-sm text-ink-secondary">
              {msg.readList.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{msg.add}</h3>
            <ul className="flex list-disc flex-col gap-1 ps-5 text-sm text-ink-secondary">
              {msg.addList.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
        <p className="text-[13px] text-ink-muted">{msg.cantDelete}</p>
      </section>

      {creating && <CreateTokenDialog onClose={() => setCreating(false)} onCreated={setNewToken} />}
      {toRevoke && (
        <ConfirmDialog
          title={msg.revokeTitle(toRevoke.name)}
          body={msg.revokeBody}
          confirmLabel={msg.revokeToken}
          busy={revoking}
          onClose={() => setToRevoke(null)}
          onConfirm={async () => {
            try {
              await revoke({ variables: { id: toRevoke.id } });
              toast(msg.revoked(toRevoke.name));
              setNewToken(null);
            } catch (err) {
              toast(messageFromError(err), 'error');
            }
            setToRevoke(null);
          }}
        />
      )}
    </main>
  );
}
