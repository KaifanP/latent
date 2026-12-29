# latent-web (拾映 Latent)

Latent (拾映) frontend — local personal content inbox.

## 编辑 / Editing

协作者与外部 Agent 请先阅读 **[docs/EDITING.md](docs/EDITING.md)**（中文为主）：GitHub 工作流、三仓库分工、Grok Bot VM 上不进 Git 的内容、本地 `bun` 开发、契约同步与合并后试用环境重建说明。

## Ownership

**Claire** owns this repo.

Consumes contracts from [latent-api `contracts/`](https://github.com/KaifanP/latent-api/tree/main/contracts):

- Package name: **`@latent/contracts`** (workspace: `packages/contracts/`)
- Types + OpenAPI: synced via `./scripts/sync-contracts-from-api.sh`

**Do not invent fields.** Only use shapes defined in `contracts/types.ts` and `contracts/openapi.yaml`.

## Stack

- Bun + Vite + React 19 + TypeScript
- React Router 7, TanStack Query, Zustand
- Tailwind CSS 4
- Optional MSW fixtures (demo only — **not** the default path)

## One-click local MVP (real API, PGLite, no Docker)

Requires a sibling checkout of `latent-api` (or set `LATENT_API_ROOT`).

```bash
chmod +x scripts/dev-local.sh
./scripts/dev-local.sh
```

This will:

1. `bun install` both repos
2. Migrate + seed PGLite at `latent-api/data/dev.pglite`
3. Start the API on `http://127.0.0.1:3000`
4. Start Vite on `http://127.0.0.1:5173` with **MSW off**
5. Proxy `/api` and `/media` to the API so the browser never has to stitch hosts
6. Kill both processes on Ctrl+C

Open **http://127.0.0.1:5173**. Seed data includes a carousel, a vlog, a partial item, and a failed item.

## Manual start

```bash
# API (from ../latent-api)
cd ../latent-api
bun install
mkdir -p data
export DATABASE_URL=pglite:./data/dev.pglite
bun run migrate && bun run seed && bun run dev

# frontend
cd ../latent-web
bun install
cp .env.example .env   # VITE_USE_MSW=false, VITE_API_BASE_URL=/api
bun run dev
```

```bash
bun run test
bun run build
bun run typecheck
```

### MSW demo mode (optional)

```bash
VITE_USE_MSW=true bun run dev
```

MSW is **off by default**. Do not rely on it for daily use.

## Environment

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_USE_MSW` | `false` | Set to `true` only for fixture demo |
| `VITE_API_BASE_URL` | `/api` | Same-origin API prefix (Vite proxies to `:3000`) |

Media URLs from the API are `/media/...`. With the Vite proxy they load from the frontend origin; `resolveMediaUrl` also rewrites them if you point `VITE_API_BASE_URL` at `http://localhost:3000/api`.

## Restricted platforms

Xiaohongshu, Douyin, and X often require login or block scrapers. The API **will not fake a successful parse**. Those items stay `partial` / `failed` with an accurate `ingest_error` (`login_required`, `anti_bot`, `timeout`, …). Use **手动补全** on the import or detail page to supply title, summary, body, and optional image URL.

Ordinary public web pages are fetched with a timeout; title, description, body candidates, and Open Graph images are extracted.

## Pages

| Route | Page |
|-------|------|
| `/import` | URL ingest, polling, retry, 手动补全 |
| `/topics` | Real `/topics`, status + topic filters, multi-select, 整合 |
| `/items/:id` | Detail, media, pin to a real topic, complete/retry |
| `/items/:id/chat` | Persisted history + citations that jump to blocks |
| `/merge` | Real merge session draft + revise |

Visual baseline: `latent-design-v5.1/`.

## Frozen contract rules (P0)

- No cover-only media; render `media[]` as an ordered album.
- No full video storage; open original via `link_status` / URL.
- Video minimum: `summary` + ≥1 jumpable block **or** keyframe.
- Image items are **not** kept partial for missing keyframes/transcripts.
- `missing[]` drives partial UI.
- Multi-select / merge over **`ITEM_SELECT_SOFT_LIMIT` (20)**: yellow warning, no hard block.
- **今日新进** — list filter / badge on existing lists only.
- **钉回主题** — pin / unpin on item detail against `GET /topics`.
