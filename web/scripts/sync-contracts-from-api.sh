#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/packages/contracts"
API_ROOT="${LATENT_API_ROOT:-$ROOT/../api}"

if [[ ! -f "$API_ROOT/contracts/openapi.yaml" ]]; then
  echo "contracts not found at $API_ROOT/contracts"
  exit 1
fi

cp "$API_ROOT/contracts/openapi.yaml" "$DEST/openapi.yaml"
if [[ -f "$API_ROOT/contracts/types.ts" ]]; then
  cp "$API_ROOT/contracts/types.ts" "$DEST/src/types.ts"
fi
echo "Synced contracts from $API_ROOT/contracts into packages/contracts"
