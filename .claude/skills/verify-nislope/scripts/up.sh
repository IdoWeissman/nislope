#!/usr/bin/env bash
# Starts the API (:4000) and the website (:5173) for verification, migrated and seeded with the
# demo account. Refuses to start if either port is already taken by something it didn't start.
# Writes PIDs to qa-output/verify/run/ and logs next to them. Ready = sign-in page served and the
# GraphQL endpoint answers through the website's proxy.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
RUN=qa-output/verify/run
mkdir -p "$RUN"
export DATABASE_URL="${DATABASE_URL:-postgresql://nislope:nislope@localhost:5432/nislope}"
export JWT_SECRET="${JWT_SECRET:-verify-only-secret-0123456789abcdef0123456789}"
export STORAGE_DRIVER="${STORAGE_DRIVER:-memory}"
export PLACES_DRIVER="${PLACES_DRIVER:-demo}"

for port in 4000 5173; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
    echo "Port $port is already in use and was not started by this skill. Not driving a shared instance." >&2
    echo "Stop your own server first, or run .claude/skills/verify-nislope/scripts/doctor.sh to see what is there." >&2
    exit 1
  fi
done

[ -d node_modules ] || pnpm install --frozen-lockfile
pnpm generate >"$RUN/generate.log" 2>&1
pnpm --filter @nislope/api db:deploy >"$RUN/migrate.log" 2>&1
pnpm db:seed >"$RUN/seed.log" 2>&1

ROOT=$PWD
# Each server writes its own PID, which is also its process group (setsid), before exec'ing.
setsid bash -c "cd apps/api && echo \$\$ >'$ROOT/$RUN/api.pid' && exec node --import tsx src/index.ts" \
  >"$RUN/api.log" 2>&1 </dev/null &
setsid bash -c "cd apps/web && echo \$\$ >'$ROOT/$RUN/web.pid' && exec node_modules/.bin/vite --port 5173 --strictPort" \
  >"$RUN/web.log" 2>&1 </dev/null &

for _ in $(seq 1 60); do
  if curl -sf -X POST -H 'content-type: application/json' --data '{"query":"{ __typename }"}' \
    http://localhost:5173/graphql >/dev/null && curl -sf http://localhost:5173/sign-in >/dev/null; then
    echo "Nislope is up: http://localhost:5173 (API http://localhost:4000). Logs in $RUN/"
    exit 0
  fi
  sleep 2
done
echo "Not ready after 120s. Last API and web log lines:" >&2
tail -20 "$RUN/api.log" "$RUN/web.log" >&2
exit 1
