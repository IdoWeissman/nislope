# Ogdan

> **Your trip binder.** Ogdan (אוגדן, Hebrew for _binder_) was called Nislope until December 2026. The repository, the package names (`@nislope/*`), the Android app id (`app.nislope`), the `nislope://` links and the storage keys keep the old name: changing them would break installed apps and saved data.

**Plan group trips together — a shared itinerary, voting on ideas and fair expense splitting, all updating live.**

**[Live demo →](https://tripwise-v289.onrender.com/)** · click _Explore with the demo account_. The free host sleeps when idle, so the first load can take ~30–60 s.

![CI](https://github.com/IdoWeissman/nislope/actions/workflows/ci.yml/badge.svg)

<!-- TODO: add a GIF of live voting here, plus a link to the live demo -->

## Features

- **Itinerary board**: activities grouped by day, drag to reorder
- **Proposals & voting**: ideas with enough votes are scheduled automatically
- **Shared expenses**: equal / percent / exact splits and a minimal "settle up" plan
- **Live updates** over GraphQL subscriptions
- **Roles**: owner, editor, viewer
- **Trip assistant**: ask about the trip in the app; answers cite bookings, plans and uploaded documents (RAG with pgvector), and can suggest additions you confirm
- **MCP server**: ask Claude, Cursor or any MCP client about your trips, and let it add bookings, ideas and expenses

## Tech stack

| Layer    | Tech                                                                              |
| -------- | --------------------------------------------------------------------------------- |
| Frontend | React 19, TypeScript, Vite, Apollo Client 4, React Router, Tailwind CSS 4         |
| Mobile   | Expo SDK 58, React Native 0.88, Expo Router, Apollo Client 4, EAS Build           |
| API      | Node.js 26, Express 5, Apollo Server 5, graphql-ws, DataLoader, Zod               |
| Database | PostgreSQL 17, Prisma 7                                                           |
| Tooling  | pnpm workspaces, GraphQL Code Generator, Vitest, ESLint, Prettier, GitHub Actions |

## Project structure

```
apps/
  api/            Express + Apollo GraphQL server
    schema.graphql   ← API contract (source of truth)
    prisma/          data model, migrations, seed
    src/graphql/     resolvers, DataLoaders, PubSub, auth guards
  web/            React SPA
    src/styles.css   ← design tokens
  mobile/         Expo (React Native) app for Android, iOS later
    src/theme/tokens.ts ← the same tokens, checked against styles.css
docs/
  design-rules.md  UI rules every screen must follow
  decisions.md     architecture decision records
```

## Getting started

**Prerequisites:** Node.js 26+, pnpm 12 (`npm install -g pnpm@12`; Node 25+ no longer ships Corepack), Docker.

```bash
pnpm install                      # installs deps, generates Prisma client + GraphQL types
cp .env.example apps/api/.env     # then set JWT_SECRET
pnpm db:up                        # start PostgreSQL in Docker
pnpm db:migrate --name init       # create the database schema
pnpm db:seed                      # demo data
pnpm dev                          # api → :4000, web → :5173
```

Open http://localhost:5173 and choose **Explore with the demo account**
(`demo@nislope.app` / `nislope-demo`). The GraphQL sandbox is at http://localhost:4000/graphql.

### Running against Neon

The app can use [Neon](https://neon.com) Postgres and Neon object storage instead of Docker.
`neon.ts` declares the services (a private `documents` bucket for booking files).

```bash
npm i -g neon@latest
neon deploy                       # provisions the services and writes .env.local in the repo root
pnpm --filter @nislope/api exec prisma migrate deploy   # uses DATABASE_URL_UNPOOLED
pnpm db:seed
pnpm --filter @nislope/api verify:neon                  # proves Postgres + storage work
pnpm dev
```

`apps/api` reads the repo-root `.env.local`, then `apps/api/.env`; real environment variables always win and missing files are skipped. Neon's `AWS_*` variables are
mapped to the app's `S3_*` settings automatically; `S3_BUCKET` defaults to `documents`. The app
uses the pooled `DATABASE_URL`, and migrations use `DATABASE_URL_UNPOOLED`.

### Smart booking import

Uploaded confirmations are read **AI first**, checked, and reviewed by you before anything is saved:

1. **Claude reads the original file** — the PDF itself (page images + text, so layout survives), the
   email with its attached PDFs and calendar files, or the photo — with **structured outputs**
   (`output_config.format`, a JSON schema, through the official `@anthropic-ai/sdk`), so the answer
   always has the right shape on every model.
2. **Every key value comes with evidence**: the model quotes the text it read the code, dates and
   price from. The server checks each quote is really in the document and states that value, and
   runs consistency checks (check-out after check-in, legs in order, flight numbers present).
3. **Escalation**: when something fails verification, the same file goes to a stronger model
   (`ANTHROPIC_MODEL`, default Haiku → `ANTHROPIC_ESCALATION_MODEL`, default Sonnet; `none` turns it
   off) and the better-verified answer is kept.
4. **Exact data wins**: schema.org blocks and calendar attachments override the model where they
   apply. Heuristic text rules never overwrite or fill the model's answer — a guessed "price" (say, a
   pet fee on a voucher that states no price) is worse than an empty field — except for a labelled
   confirmation code and a manage-booking link.
5. **Review**: fields that couldn't be verified are tagged **Check this**; the rest **Read from file**.

Without `ANTHROPIC_API_KEY` (or if the API is down) the rule-based readers — schema.org, calendar
files and text rules — produce the drafts on their own. Uploaded content is sent to the Anthropic API
only when a key is set.

**Destination search** — the trip form suggests real places as you type. The API asks the free [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) on the user's behalf (no key; the browser never calls it, so the visitor's IP isn't shared). Only the typed place name is sent. A picked place sets the trip's time zone and currency; free text still works if the service is down.

### Importer evals

The importer is measured, not just unit-tested: `apps/api/evals/importer/` holds invented confirmations (JSON-LD,
calendar attachments, Hebrew, PDFs, pasted text) with their correct answers, split into **seen** formats and
**unseen** ones it wasn't built for. Every field is scored — type, title, code, start/end, flight legs, people,
price, place, link.

```bash
pnpm --filter @nislope/api eval:import            # rules only: per-case and per-field accuracy
pnpm --filter @nislope/api eval:import --ai       # rules + Claude: accuracy, latency and tokens per file
pnpm --filter @nislope/api eval:import --update   # accept improved scores as the new baseline
```

CI runs `eval:import --check` and fails if any case scores below `evals/importer/baseline.json`, so a parser or
prompt change can't make extraction worse unnoticed. Current rules-only score: seen formats 100%, unseen 81%.

### Real places and the trip map

Ideas and activities can be **real places**: the "What" field searches Google Places near the trip's
destination, and the itinerary has a **Board · Map** switch with numbered stops per day, ideas and the stay.
Opening a place shows live details — photo, rating, price level, opening hours, website and a Google Maps link.

- **Within Google's terms**: only the place ID and coordinates are stored (coordinates refreshed after 30
  days); names, ratings, hours and photos are fetched live when a place is opened, with the photo credit and
  Google Maps link shown.
- **Cheapest fields per call**: search uses Text Search Pro fields only; coordinates use Place Details
  Essentials; the full card (Enterprise fields) runs only when someone opens a place.
- **Two keys**: `GOOGLE_PLACES_API_KEY` (server only, Places API) and `GOOGLE_MAPS_BROWSER_KEY` (Maps
  JavaScript API, restrict it to your domains). `GOOGLE_MAPS_MAP_ID` defaults to `DEMO_MAP_ID`. Without keys
  the app works as before: free-text activities and no map.
- **Stays** are matched to a place from their address once (failed lookups retry after a week).
- **Demo places**: `PLACES_DRIVER=demo` serves a few fixed Lisbon places instead of Google (no key, no
  calls) and makes the demo seed put them on the Lisbon trip, so CI's screenshots show the map and place
  details. The API refuses it in production.

### Day planner

Every day on the board gets a **day check**: stops, travel and the day's span, or what needs a look. The
**day plan** lays the day out in time with travel between stops and flags what doesn't work: a place
closed when you planned it, not enough time to get between stops, overlaps, a long trip across town, plans
before your flight lands or after you must leave for the airport, clashes with booked events, a day too full
for the trip's pace, no time for lunch. **Arrange this day** re-orders stops by route from where you stay
and gives each a time — shown as a preview first, and only offered when it's better.

- **Plain rules, not AI** (`apps/api/src/planning/plan.ts`): deterministic and unit-tested. Arranging tries
  every order up to 7 stops (2-opt beyond), keeps booked plans and stops without a place in their slots,
  and never returns a day with more travel, a later end or more problems.
- **Trip settings**: pace (relaxed / balanced / packed) and getting around (walk & transit / drive).
- **Travel times** from Google Routes (Compute Route Matrix, durations only) on the same server key —
  allow "Routes API" on it. Walking for short hops, transit otherwise. Without Routes the planner estimates
  from distance and says so. Opening hours come from Places with a hours-only field mask.
- **Costs**: nothing is called for days without places; travel times and hours are kept in memory for an
  hour so a day isn't billed twice; never stored.

### Trip assistant (RAG)

An **Ask** panel on every trip screen answers questions like "what's the key box code?" or "who owes whom?",
with numbered citations that link to the booking, plan or expense they came from. It can also suggest an
expense, an activity idea or a booking as a card — nothing is saved until you press **Confirm**.

```
question ─► index sync (only changed chunks are re-embedded)
         ─► Claude agent loop (streamed over SSE)
              ├─ search_trip: pgvector (Voyage embeddings) + Postgres full-text, fused with RRF
              ├─ get_trip / get_itinerary / list_bookings / get_expenses …  (the MCP tools, as you)
              └─ suggest_expense / suggest_activity / suggest_booking → confirm cards
```

- **What's indexed**: bookings (with legs, codes, notes), activities and proposals, expenses, and the text
  of uploaded confirmation emails and PDFs, split into overlapping chunks (`TripChunk`, `vector(1024)`).
- **Hybrid search**: semantic search finds meaning ("where do we sleep?", Hebrew questions over English
  documents); keyword search finds exact codes and names ("TP 1357"). Without `VOYAGE_API_KEY` it runs on
  keyword search alone.
- **Safe by design**: the same tools and role checks as the app; writes only through a confirm by the
  user; daily caps per user and per site (`ASSISTANT_DAILY_QUESTIONS`, `ASSISTANT_SITE_DAILY_QUESTIONS`)
  for the public demo.
- **Measured**: `pnpm --filter @nislope/api eval:assistant` builds an invented trip and reports
  hit@1 / hit@5 / MRR per search mode and question type (exact, paraphrase, document, Hebrew).
  Keyword-only today: 67% hit@5, 100% on exact codes and names. Add `VOYAGE_API_KEY` to compare
  semantic and hybrid.
- **Tested**: `test/assistant.integration.test.ts` runs the full flow against Postgres + pgvector with
  scripted Claude and Voyage responses in their real wire formats.

Local Postgres needs pgvector: `docker-compose.yml` uses the `pgvector/pgvector:pg17` image (Neon has it built in).

### Connect an AI assistant (MCP)

Ogdan is an [MCP](https://modelcontextprotocol.io) server at `/mcp` (Streamable HTTP, stateless). Sign in, open
**AI assistants** in the header, create a token, and copy the setup for Claude Code, Claude Desktop or Cursor:

```bash
claude mcp add --transport http ogdan https://<your-host>/mcp --header "Authorization: Bearer tw_pat_…"
claude "What's next on my Lisbon trip, and who owes whom?"
```

| Tools |                                                                                                                                                                   |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read  | `list_trips`, `get_trip`, `get_itinerary`, `list_bookings`, `get_booking`, `list_proposals`, `get_expenses`                                                       |
| Add   | `add_booking`, `import_booking_text` (preview first, `save: true` to save), `propose_activity`, `vote` (idempotent), `add_expense` (equal split, members by name) |

How it's built:

- **Same rules as the app.** Every tool runs a GraphQL operation through Apollo as the token's user, so
  `requireTripRole`, validation and live updates are shared: an assistant can do exactly what its user can, and
  changes appear instantly for everyone who has the trip open.
- **Personal access tokens** (`tw_pat_…`): stored only as a SHA-256 hash, shown once, revocable, per-assistant
  names and "last used". Tokens can't create or list tokens; that needs a browser session.
- **Safe by design**: no delete tools; read tools are annotated `readOnlyHint`, writes `destructiveHint: false`.
  Member emails are never returned.
- **Tested with a real MCP client**: `test/mcp.integration.test.ts` drives `/mcp` with the official SDK client
  (auth, tool list, reads, writes, viewer role, revocation).

## Mobile app

`apps/mobile` is the phone app (Expo + React Native), built against the same GraphQL API. It signs in with `createMobileSession`, keeps the session token in the phone's secure storage (Android Keystore) and sends it as `Authorization: Bearer` (in `connectionParams` for live updates). Screens follow the same design rules; its tokens are tested against `apps/web/src/styles.css`.

```bash
pnpm --filter @nislope/mobile start          # Expo dev server: scan the QR code with Expo Go
EXPO_PUBLIC_API_URL=http://10.0.2.2:4000 pnpm --filter @nislope/mobile android   # emulator → local API
```

Without `EXPO_PUBLIC_API_URL` the app uses the production API. Store builds go through EAS (`apps/mobile/eas.json`): `preview` makes an installable APK, `production` an Android App Bundle for Google Play. See [`apps/mobile/README.md`](apps/mobile/README.md) for building and publishing.

## Deploy (Render + Neon, free tiers)

The API serves the built web app, so the whole thing is **one Render web service** (same origin: cookies and WebSockets just work). Config lives in [`render.yaml`](render.yaml).

1. **Neon:** run `neon deploy` (see above) to provision Postgres and the `documents` bucket; the values land in `.env.local`.
2. **Render:** _New → Blueprint_, pick this repo, fill in `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and the `AWS_*` storage variables from `.env.local`, then **Apply**.
3. Wait for the first deploy, then open the `*.onrender.com` URL and use **Explore with the demo account**.
4. **Email (optional, needed for password reset):** create a free [Brevo](https://www.brevo.com/) account, verify a sender address, then set `SMTP_URL` (`smtp://LOGIN:SMTP_KEY@smtp-relay.brevo.com:587`) and `MAIL_FROM` (`Ogdan <that-address>`) on Render. Moving to another provider (e.g. Resend with your own domain) only changes these two values. Locally, without `SMTP_URL`, the API writes reset links to its log.

On every start the service runs migrations and (with `SEED_DEMO=true`) resets the demo account's sample trip. The free instance sleeps after ~15 minutes idle; the first request then takes ~30–60 s.

## Scripts

| Command                                       | What it does                              |
| --------------------------------------------- | ----------------------------------------- |
| `pnpm dev`                                    | Run API and web in watch mode             |
| `pnpm mobile`                                 | Expo dev server for the phone app         |
| `pnpm codegen`                                | Regenerate types after editing the schema |
| `pnpm lint`                                   | ESLint across the monorepo                |
| `pnpm typecheck`                              | TypeScript in every package               |
| `pnpm test`                                   | Vitest in every package                   |
| `pnpm --filter @nislope/api test:integration` | API flows against the seeded database     |
| `pnpm build`                                  | Production builds                         |
| `pnpm db:studio`                              | Browse the database in Prisma Studio      |

## AI coding agents

Ogdan ships a [graphify](https://github.com/Graphify-Labs/graphify) setup for Claude Code so the agent asks a
knowledge graph of the code ("what calls `reconcile`?") instead of grepping and reading whole files — far fewer
tokens per question. The graph is built locally from the source (tree-sitter, no API key, nothing leaves your machine)
and is gitignored, so each machine builds its own.

```bash
uv tool install graphifyy          # or: pipx install graphifyy  (Windows: winget install astral-sh.uv first)
graphify update .                  # build graphify-out/ (a few seconds)
graphify hook install              # optional: rebuild after every commit, checkout and merge
```

What's in the repo: the skill (`.claude/skills/graphify/`), Claude Code hooks that nudge the agent to query the graph
before raw reads (`.claude/settings.json`), and the rules in `CLAUDE.md`. Useful commands: `graphify query "…"`,
`graphify explain "BookingsPage"`, `graphify path "parseFile" "createBooking"`, and `graphify-out/graph.html` to browse.
The hooks only add a hint and never block a read. Without graphify installed, Claude Code shows a non-blocking "command not found" hook notice and works as before.

### Skills and sub-agents

Development workflows are packaged for Claude Code, so an agent can take a task from report to reviewed commit:

| Command / agent             | What it does                                                                                                                            |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `/fix-bug <description>`    | Reproduce → failing test → fix the root cause → `pnpm verify` + browser QA → review → commit                                            |
| `/fix-ci [PR or error]`     | Run the CI steps locally in order (`.claude/skills/fix-ci/ci-local.sh`), fix the first failure, prove it green                          |
| `/new-screen <purpose>`     | API, route, data and every state for a new screen, its design-rules section, QA and review                                              |
| `/add-import-format <file>` | Compare what the importer reads with the file, add an invented fixture + failing test, fix the parser generally, keep personal data out |
| `reviewer` (sub-agent)      | Read-only review of the branch against `CLAUDE.md`, the design rules and known pitfalls                                                 |
| `qa` (sub-agent)            | Drives the running app at 390px and 1440px, tests the changed flows, looks at screenshots                                               |

Shared tooling the agents (and people) use: `pnpm verify` (format, lint, typecheck, tests), `pnpm qa:smoke` (browser
check of every main screen; first run `pnpm exec playwright install chromium`), and
`pnpm --filter @nislope/api import:inspect <file> --text` (what the importer reads from an email, PDF or photo).
`.claude/settings.json` pre-approves these safe commands and blocks force-pushes and reading `.env` files; accept
Claude Code's workspace-trust prompt once for it to apply.

### Autonomous agent on GitHub

Two workflows run the same skills in GitHub Actions, so work happens without a laptop:

- **Issue → PR** (`agent-issue.yml`): add the label **`agent`** to an issue. Claude Code works on branch
  `agent/issue-<n>-<run>` with the project skills (`/fix-bug`, `/new-screen`, …) against a seeded Postgres, runs the
  checks and browser QA, and commits. The workflow then opens a PR that says `Fixes #<n>`, starts CI on it and comments
  on the issue. If the agent can't do it, it explains why on the issue instead. The agent reads only the issue's
  title and description, not its comments, so put decisions in the description. To collect several issues on an
  integration branch, create the branch on GitHub and add a line `Base branch: <branch>` to each issue: the agent
  starts from that branch and opens its PR against it (issues then close only when the branch reaches `main`).
- **Self-fixing CI** (`agent-ci-fix.yml`): when CI fails on an `agent/*` branch, Claude Code runs `/fix-ci` with the
  failed log and pushes a fix — at most 2 attempts, then the PR gets the `needs-human` label.

Guard rails: only people who can add labels can start it; the issue text reaches the agent as a file, never as shell
input; the agent can't push, can't use `gh` and must not touch `.github/` (the workflow publishes its work); a human
reviews and merges every PR.

**Setup (once):**

1. In Claude Code on your machine, run `claude setup-token` (uses your Claude Pro/Max subscription) and copy the token.
2. GitHub → repo **Settings → Secrets and variables → Actions → New repository secret**: `CLAUDE_CODE_OAUTH_TOKEN`.
3. GitHub → **Settings → Actions → General → Workflow permissions**: "Read and write permissions" and
   "Allow GitHub Actions to create and approve pull requests".
4. Create the label: `gh label create agent --color 5319E7 --description "Let the Claude agent work on this"`.

## Design

All UI follows [`docs/design-rules.md`](docs/design-rules.md). Architecture choices are explained in [`docs/decisions.md`](docs/decisions.md).

## License

MIT
