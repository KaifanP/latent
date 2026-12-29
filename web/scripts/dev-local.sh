#!/usr/bin/env bash
# One-click local MVP: PGLite API + Vite frontend (MSW off, /api and /media proxied).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
API_ROOT="${LATENT_API_ROOT:-$ROOT/../api}"
export PATH="$HOME/.bun/bin:$PATH"

if [[ ! -d "$API_ROOT" ]]; then
  echo "api not found at $API_ROOT"
  echo "Set LATENT_API_ROOT to the backend checkout."
  exit 1
fi

if ! command -v bun >/dev/null 2>&1; then
  echo "bun is required. Install from https://bun.sh"
  exit 1
fi

pids=()
cleanup() {
  local pid
  for pid in "${pids[@]:-}"; do
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
    fi
  done
}
trap cleanup EXIT INT TERM

wait_for_url() {
  local pid="$1"
  local url="$2"
  local label="$3"
  local attempt
  for attempt in {1..50}; do
    if ! kill -0 "$pid" 2>/dev/null; then
      wait "$pid" || true
      echo "$label stopped before it became ready."
      exit 1
    fi
    if curl --fail --silent --show-error "$url" >/dev/null 2>&1; then
      return
    fi
    sleep 0.1
  done
  echo "$label did not become ready at $url"
  exit 1
}

echo "==> Installing API dependencies"
(cd "$API_ROOT" && bun install)

echo "==> Migrating + seeding PGLite"
mkdir -p "$API_ROOT/data"
export DATABASE_URL="${DATABASE_URL:-pglite:$API_ROOT/data/dev.pglite}"
(cd "$API_ROOT" && bun run migrate && bun run seed)

echo "==> Starting API on :3000"
(
  cd "$API_ROOT"
  DATABASE_URL="$DATABASE_URL" PORT="${PORT:-3000}" bun run dev
) &
pids+=("$!")
wait_for_url "${pids[0]}" "http://127.0.0.1:${PORT:-3000}/health" "API"

echo "==> Installing web dependencies"
(cd "$ROOT" && bun install)

echo "==> Starting frontend on :5173 (MSW off, proxy /api and /media)"
(
  cd "$ROOT"
  VITE_USE_MSW=false VITE_API_BASE_URL=/api bun run dev
) &
pids+=("$!")
wait_for_url "${pids[1]}" "http://127.0.0.1:5173" "Frontend"

echo
echo "Latent local MVP"
echo "  API:      http://127.0.0.1:3000/api"
echo "  media:    http://127.0.0.1:3000/media"
echo "  frontend: http://127.0.0.1:5173"
echo "Ctrl+C stops both processes."
echo

while true; do
  for pid in "${pids[@]}"; do
    if ! kill -0 "$pid" 2>/dev/null; then
      wait "$pid" || status=$?
      echo "A local service stopped unexpectedly."
      exit "${status:-1}"
    fi
  done
  sleep 1
done
