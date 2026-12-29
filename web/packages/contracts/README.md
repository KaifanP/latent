# @latent/contracts

Frozen API contracts for Latent (拾映). **Source of truth:** [latent-api `main/contracts`](https://github.com/KaifanP/latent-api/tree/main/contracts).

## Sync from latent-api

```bash
# from repo root
./scripts/sync-contracts-from-api.sh
bun run generate:contracts
```

## Generate OpenAPI types

```bash
cd packages/contracts && bun run generate
```
