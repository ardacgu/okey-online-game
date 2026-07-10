#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

SUPABASE_URL="${NEXT_PUBLIC_SUPABASE_URL:-}"
if [ -z "$SUPABASE_URL" ] && [ -f .env.local ]; then
  SUPABASE_URL="$(awk -F= '$1=="NEXT_PUBLIC_SUPABASE_URL"{print substr($0,index($0,"=")+1)}' .env.local | tail -n 1)"
fi
SUPABASE_URL="${SUPABASE_URL:-http://127.0.0.1:54321}"
SUPABASE_URL="${SUPABASE_URL%/}"

section() {
  printf '\n==== %s ====\n' "$1"
}

wait_http() {
  local label="$1"
  local url="$2"
  local max_seconds="${3:-90}"
  local start
  start="$(date +%s)"

  printf 'Waiting for %s: %s\n' "$label" "$url"
  while true; do
    if curl -fsS --max-time 3 "$url" >/dev/null 2>&1; then
      printf '%s is reachable.\n' "$label"
      return 0
    fi

    if [ $(( "$(date +%s)" - start )) -ge "$max_seconds" ]; then
      printf 'ERROR: %s did not become reachable within %ss.\n' "$label" "$max_seconds" >&2
      return 1
    fi

    sleep 2
  done
}

wait_db_container() {
  local max_seconds="${1:-90}"
  local start
  start="$(date +%s)"

  printf 'Waiting for local Supabase DB container pg_isready...\n'
  while true; do
    local db_name
    db_name="$(docker ps --format '{{.Names}}' 2>/dev/null | grep -E '^supabase_db_|supabase.*db' | head -n 1 || true)"
    if [ -n "$db_name" ] && docker exec "$db_name" pg_isready -U postgres >/dev/null 2>&1; then
      printf 'Database is ready in container %s.\n' "$db_name"
      return 0
    fi

    if [ $(( "$(date +%s)" - start )) -ge "$max_seconds" ]; then
      printf 'WARNING: DB readiness was not confirmed within %ss. Continuing with REST/Auth checks.\n' "$max_seconds" >&2
      return 0
    fi

    sleep 2
  done
}

section "Preflight"
if ! command -v docker >/dev/null 2>&1; then
  echo "ERROR: docker command not found." >&2
  exit 1
fi
if ! npx --no-install supabase --version >/dev/null 2>&1; then
  echo "ERROR: Supabase CLI is not available via npx --no-install supabase." >&2
  exit 1
fi
if [ ! -f supabase/config.toml ]; then
  echo "WARNING: supabase/config.toml is missing. If 'supabase start' fails, run 'npx supabase init' or restore the project's config.toml first." >&2
fi

section "Stop local Supabase"
npx --no-install supabase stop

section "Start local Supabase"
npx --no-install supabase start

section "Readiness checks"
wait_db_container 90
wait_http "Supabase gateway" "$SUPABASE_URL" 90
wait_http "Supabase Auth" "$SUPABASE_URL/auth/v1/health" 90

section "Supabase status"
npx --no-install supabase status || true

section "Start Next.js dev server"
echo "Starting npm run dev in the foreground. This script does not stop existing Next.js processes automatically."
npm run dev
