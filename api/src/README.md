# Latent API runtime (`latent-api` / 拾映 backend MVP)

Bun + Hono service implementing the frozen contracts in `../contracts/` (`@latent/contracts`).

## Prerequisites

- [Bun](https://bun.sh) 1.1+
- PostgreSQL 14+ **or** embedded Postgres via [PGLite](#dev-without-docker) (`DATABASE_URL=pglite:./data/dev.pglite`)

Wire handlers to the paths defined in `../contracts/openapi.yaml`. Do not invent fields outside `@latent/contracts`.

## Install

```bash
bun install
```

## Environment

Copy `.env.example` to `.env` and adjust:

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Postgres URL, or `pglite:./data/dev.pglite` for local dev without Docker |
| `PORT` | HTTP port (default `3000`) |
| `API_BASE` | Public base URL for clients (default `http://localhost:3000/api`) |
| `JWT_SECRET` | When set, requires `Authorization: Bearer <token>` (single-user MVP) |
| `MEDIA_STORAGE` | `local` (default) or `s3` |
| `MEDIA_LOCAL_DIR` | Directory for local media files (default `./data/media`) |

## Database

```bash
# Apply schema (idempotent SQL)
bun run migrate

# Seed 联调 data: one multi-image carousel + one vlog item
bun run seed
```

Generate Drizzle migrations (optional, when using real Postgres + drizzle-kit):

```bash
bun run db:generate
bun run db:push
```

### Dev without Docker

```bash
mkdir -p data
export DATABASE_URL=pglite:./data/dev.pglite
bun run migrate && bun run seed && bun run dev
```

## Run

```bash
bun run dev      # watch mode
bun run start    # production-style
bun run typecheck
```

API routes are mounted under **`/api`** per `contracts/openapi.yaml` (e.g. `GET /api/items`).

Health: `GET /health`

## Implemented (P0 PR scope)

1. **Ingest state machine** — `POST /api/items` → `pending`, async in-process queue → `ready` \| `partial` \| `failed`; `POST .../retry`, `POST .../complete`
2. **Topics + item list filters** — `GET /api/topics`, `GET /api/items?status=&topic_id=&new_today=`
3. **Item detail** — `GET /api/items/:id`
4. **Merge sessions** — `POST /api/merge-sessions` (`item_ids` min 2; soft limit 20 → `warnings[]` with `ITEM_LIMIT`, never sole 4xx)
5. **Pin / unpin** — `POST /api/items/:id/pin`, `POST /api/items/:id/unpin` (`pinned_topic_id`)
6. **今日新进** — `Item.is_new_today` + list filter `new_today`

Validation uses Zod schemas aligned with `@latent/contracts` (no drifting DTOs).

## Ingest behaviour

- Prefers `client_snapshot` when provided; otherwise HTTP-fetches the URL (timeout) and extracts title, description, body, OG images.
- Xiaohongshu / Douyin / X login or anti-bot responses become `failed`/`partial` — never a fake ready placeholder.
- Test URL substrings: `anti-bot`, `timeout`, `login-required`, `expired-link`.
- Media downloads time out, cap size, keep real MIME/extension, and never write the URL string as a fake image. Full video files are not stored.

## Scripts summary

| Script | Command |
|--------|---------|
| Typecheck | `bun run typecheck` |
| Migrate | `bun run migrate` |
| Seed | `bun run seed` |
| Dev | `bun run dev` |
