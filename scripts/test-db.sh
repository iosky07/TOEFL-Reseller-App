#!/usr/bin/env bash
# Runs the database access tests against a throwaway Postgres database.
# Usage: DATABASE_URL=postgres://user:pass@localhost:5432/postgres scripts/test-db.sh
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL to a Postgres server you can create databases on}"

db="reseller_test_$$"
psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 -c "create database $db"
trap 'psql "$DATABASE_URL" -q -c "drop database if exists $db with (force)"' EXIT

base="${DATABASE_URL%%\?*}"
query="${DATABASE_URL#"$base"}"
url="${base%/*}/$db$query"
args=(-q -v ON_ERROR_STOP=1 -f supabase/tests/auth_stub.sql)
for f in supabase/migrations/*.sql; do args+=(-f "$f"); done
args+=(-f supabase/tests/access_rules.sql)
psql "$url" "${args[@]}"
