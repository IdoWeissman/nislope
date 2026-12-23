# Ogdan — instructions for AI coding agents

The app is **Ogdan** (אוגדן in Hebrew), called Nislope until December 2026. Use the new name in everything people read. Some internal names keep the old one because installed apps and saved data depend on them: the Android id `app.nislope` and its native modules, the Expo project, storage keys, calendar event ids and the demo account (`demo@nislope.app`). The GitHub repository keeps it until it is renamed there.

Read this before making any change.

## Design rules are mandatory

- **Every** UI change, new screen or new feature must follow [`docs/design-rules.md`](docs/design-rules.md). Read it before touching anything in `apps/web`.
- Use only the design tokens defined in `apps/web/src/styles.css` (they mirror §1.1 of the rules). Never introduce stray hex values, font sizes or radii. If a new token is truly needed, add it to **both** the rules file and `styles.css` first.
- New screen? Add a section for it under "2. Screen rules" in `docs/design-rules.md` in the same change.
- **Every language, every change**: each new feature, fix or change ships in all the languages the app has (today English and Hebrew; the list is `LANGUAGE_NAMES` in `apps/web/src/lib/i18n/languages.ts`). Every user-facing string goes in `apps/web/src/lib/i18n/areas/` with all its translations (web and app), and text the API writes goes in `apps/api/src/i18n/` (`errors.ts` for a new error message, `text.ts` for the rest). Check the screen right to left with `?lang=he` (§1.9).
- Every screen ships with loading, empty and error states, works at 390px width, keeps touch targets ≥ 44px and text contrast ≥ 4.5:1.
- A PR that adds or changes a screen or feature carries screenshots of it in its description — **web (desktop and 390px) and the phone app**. The PR screenshots workflow and the Mobile smoke test take them for the changed screens and fill the table; the **PR screenshots / check** job fails the PR when a changed platform has neither screenshots nor "Web: no change" / "App: no change". Name screens they can't infer in `Screens:` / `App screens:` lines (see `docs/design-rules.md` §3). The screenshots must actually show the new feature: when it needs data or a setting to appear (a budget, a home currency), add that to the demo seed (`apps/api/prisma/seed.ts`) in the same PR, then look at each screenshot before asking for review.
- The visual reference is the **Platform** world in `docs/design-rules.md` §1 and `DESIGN.md` (the older teal design canvas is retired). Match it.

## Architecture

- pnpm monorepo: `apps/api` (Express 5 + Apollo Server 5 + graphql-ws + Prisma 7/PostgreSQL), `apps/web` (React 19 + Vite + Apollo Client 4 + Tailwind CSS 4) and `apps/mobile` (Expo SDK 58 + React Native + Expo Router + Apollo Client 4).
- The phone app uses the same tokens through `apps/mobile/src/theme/tokens.ts` (a test fails when it drifts from `styles.css`) and the same design rules; never hard-code colours or sizes there either.
- `apps/api/schema.graphql` is the single source of truth for the API. After editing it run `pnpm codegen`; server resolver types and client types are generated (never edit generated files).
- Money is stored as `NUMERIC(12,2)` (Prisma `Decimal`) and sent over GraphQL as decimal strings — never floats.
- Authorization goes through `requireTripRole()` in `apps/api/src/graphql/errors.ts`.
- Batch per-request lookups with the DataLoaders in `apps/api/src/graphql/loaders.ts` (no N+1 queries).

## Before you finish

Run `pnpm lint && pnpm typecheck && pnpm test` (or `pnpm verify`). For a UI change, the PR also changes the demo seed (`apps/api/prisma/seed.ts`) or a Maestro flow so its screenshots show the feature, or says what already shows it in a `Demo data:` line; the **PR screenshots / check** job fails otherwise (`docs/design-rules.md` §3). If you touched the booking importer (`apps/api/src/bookings/parse/`), also run `pnpm --filter @ogdan/api eval:import --check`, and `--update` the baseline when scores improved. Keep commits small and conventional (`feat:`, `fix:`, `docs:`, `chore:`).

Before finishing a change to a web screen, or to API behaviour a screen shows, run the `verify-ogdan` skill: launch the app, drive the changed feature (a journey in `.claude/skills/verify-ogdan/journeys/` or a new one), look at its screenshots, and attach them to your reply or PR. Add or update the feature's file in `.claude/skills/verify-ogdan/features/` when the journey changes.

## Plugins: Matt Pocock skills and pstack

`.claude/settings.json` enables two third-party plugins for this repo, with auto-update on: `mattpocock-skills@mattpocock` (github.com/mattpocock/skills) and `pstack@cursor-plugins` (github.com/cursor/plugins). Cloud sessions don't read repo marketplaces; they get the plugins from the owner's claude.ai account (**Customize > Plugins**).

Use them where they add rigour, not ceremony:

- **Planning and design**: `/mattpocock-skills:grill-me` or `grilling` to stress-test a plan, `to-spec` for a spec, `codebase-design` / `improve-codebase-architecture` for module shape, `/pstack:architect` to sketch types before code, `/pstack:how` and `/pstack:why` to explain code.
- **Bugs and tests**: `/mattpocock-skills:diagnosing-bugs` for a hard bug, `tdd` (either plugin) for test-first work, `/pstack:blast-radius` before a risky change.
- **Review and writing**: `/mattpocock-skills:code-review`, `/pstack:interrogate`, `/pstack:no-comments`, `/pstack:unslop`; `/pstack:typescript-best-practices` when editing `.ts`/`.tsx`.

Repo skills and rules win on conflicts. Use `fix-bug`, `fix-ci`, `new-screen`, `add-import-format` and `impeccable` for their tasks, `verify-ogdan` to prove a web change in the running app (a plugin skill can help inside them), the `reviewer` and `qa` agents before a PR, `docs/design-rules.md` for all UI, and the PR template and screenshot rules above, not `/mattpocock-skills:pr`. Don't run skills that publish outside the repo or change its setup (`setup-matt-pocock-skills`, `to-tickets`, `triage`, `wayfinder`, `/pstack:setup-pstack`) unless Ido asks. Skills that fan out subagents (`/pstack:poteto-mode`, `swarm`, `arena`) only when asked.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:

- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- graphify-out/ is gitignored: each machine builds its own graph. If it's missing, run `graphify update .` (code only, a few seconds, no API calls). Setup: see "AI coding agents" in README.md.

## Agent skills

### Issue tracker

GitHub Issues on IdoWeissman/nislope. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default roles, each label named after its role. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
