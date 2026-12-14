#!/usr/bin/env bash
# Cloud container only (no Docker daemon): a local PostgreSQL 16 with pgvector, user and database
# "nislope". On a PC use `pnpm db:up` (docker-compose.yml) instead. Safe to run twice.
set -euo pipefail
if ! ls /usr/share/postgresql/16/extension/vector.control >/dev/null 2>&1; then
  apt-get install -y -q postgresql-16-pgvector >/dev/null 2>&1 ||
    { apt-get update -q >/dev/null && apt-get install -y -q postgresql-16-pgvector >/dev/null; }
fi
service postgresql start >/dev/null
su postgres -c "psql -tAc \"select 1 from pg_roles where rolname='nislope'\"" | grep -q 1 ||
  su postgres -c "psql -c \"create user nislope with password 'nislope' superuser\"" >/dev/null
su postgres -c "psql -tAc \"select 1 from pg_database where datname='nislope'\"" | grep -q 1 ||
  su postgres -c "createdb -O nislope nislope"
echo "postgres ready: postgresql://nislope:nislope@localhost:5432/nislope"
