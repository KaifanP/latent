# latent-api

Backend + shared contracts for **Latent** (拾映).

## Ownership

| Area | Owner |
|------|--------|
| Runtime / ingest / API implementation (`src/`) | **Leo** |
| Frozen contracts (`contracts/`) | **Miles** |
| Frontend consumption of OpenAPI + types | **Claire** (via [latent-web](https://github.com/KaifanP/latent-web)) |

Claire consumes the OpenAPI spec and TypeScript types from this repo’s `contracts/` package (`@latent/contracts`). Keep TypeScript types, OpenAPI, Zod, backend, tests, and `latent-web/packages/contracts` in sync.

## 编辑 / Editing

产品负责人与 **Grok Bot 以外** 的编码代理（Cursor、Codex、Claude 等）请先读 **[docs/EDITING.md](docs/EDITING.md)**：GitHub 为源码真相、三仓库地图、VM 上不在 Git 的运行时、本地 `bun` 流程、环境变量改试用门、PR 与 box 重启说明。

## 一键部署 / One-click deploy

安装 Docker Desktop，将 `latent-api` 与 `latent-web` 下载到同级目录，然后 Windows 双击 `启动.bat`，macOS / Linux 运行 `bash 启动.sh`。打开 http://localhost:3000 即可使用；默认内置 PGLite，数据库和媒体保存在 `./data`。

详细步骤、目录布局和排错见 **[部署指南 / Download and run](docs/DEPLOY.md)**。

## Local MVP (PGLite, no Docker)

```bash
bun install
mkdir -p data
export DATABASE_URL=pglite:./data/dev.pglite   # default if unset
bun run migrate && bun run seed && bun run dev
```

Or from the frontend repo: `./scripts/dev-local.sh` starts API + Vite together and cleans up children on exit.

Health: `GET /health`
API: `http://localhost:3000/api`
Media: `http://localhost:3000/media/<file>`

### 联调 / Vite

- Frontend defaults to `VITE_API_BASE_URL=/api` with Vite proxying `/api` and `/media` to port 3000.
- CORS still allows `localhost` / `127.0.0.1` on `5173` and `4173` if the frontend calls the API origin directly.
- Do not paste `/media` onto the Vite port by hand — use the proxy or `resolveMediaUrl`.

## 公网试用

通过 HTTPS 反向代理提供前端与 API；后端配置：

```bash
HOST=0.0.0.0 CORS_ORIGINS=https://trial.example.com TRIAL_CHAT_HOURLY_LIMIT=60 bun run start
```

- 在部署环境中注入 `INVITE_CODE`。未设置或为空时保持本地行为；启用后 `/api/*` 请求必须带匹配的 `X-Invite-Code` 请求头或 `latent_invite` cookie，否则返回 401 `INVITE_REQUIRED`。已有 `GET /health` 不受限制；浏览器 CORS OPTIONS 预检无需邀请码。已有 JWT 设置仍独立生效。
- Cookie 由前端或反向代理设置，后端只读取。跨源请求使用 `credentials: "include"`；跨站 cookie 需要 `SameSite=None; Secure`，并受浏览器第三方 cookie 策略影响。推荐 HTTPS 同源代理。
- `HOST` 为空或未设置时保留 Bun 默认绑定行为；公网部署可显式设为 `0.0.0.0`。HTTPS 由反向代理终止。
- `CORS_ORIGINS` 为逗号分隔的前端 origin 列表（例如 `https://trial.example.com`，不要带路径或使用 `*`），设置后替换默认列表；未设置时允许 localhost / 127.0.0.1 的 5173、4173 端口。允许的 Origin 会被回显，并允许 credentials 和 `X-Invite-Code`；空列表不允许跨源访问。
- `TRIAL_CHAT_HOURLY_LIMIT` 为正整数，未设置或 0 禁用。每个进程共用一个整点小时计数，仅计入通过邀请码和认证检查的 `POST /api/items/:id/chat` 与 `POST /api/merge-sessions/:id/revise` 尝试（包括后续失败），超额返回 429 `RATE_LIMITED`。读取历史、创建合并及其他路由不计数。内存计数在下一小时或进程重启后重置，多进程各自计数。
- 所有密钥（包括 `INVITE_CODE` 和现有服务端密钥）只通过环境变量注入，不提交到仓库，也不放入前端构建变量。修改配置后重启服务。此 gate 仅覆盖 API；`/media/*` 仍按现有方式公开提供资源。

## Tests

```bash
bun test
bun run typecheck
```

## Contracts (local MVP)

In addition to the original P0 surface, this repo now defines:

- `POST /items/{id}/complete` with `CompleteItemRequest` (title/summary/text/media/…)
- `GET /items/{id}/chat` history + persisted `POST /items/{id}/chat`
- `GET /merge-sessions/{id}` (draft, warnings, messages)
- `POST /merge-sessions/{id}/revise`

Image items are ready without keyframes/transcripts. Video items need `summary` plus at least one jumpable block **or** keyframe. `missing[]` must match that.

## Restricted platforms

Xiaohongshu / Douyin / X are fetched with a timeout. Login walls, anti-bot, and empty SPA shells become `failed`/`partial` — never a fake “ready” placeholder. Users complete those items in the UI.

Ingest downloads have a request timeout, a job timeout, and a media size cap. Failed downloads **do not** store the URL string as a fake image. Full video files are not stored.

## Environment

See `.env.example`. `DATABASE_URL` defaults to `pglite:./data/dev.pglite`.

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Postgres URL or `pglite:./data/dev.pglite` |
| `PORT` | HTTP port (default `3000`) |
| `JWT_SECRET` | When set, requires `Authorization: Bearer` |
| `MEDIA_STORAGE` | `local` (default) or `s3` |
| `MEDIA_LOCAL_DIR` | Local media directory |
| `INGEST_FETCH_TIMEOUT_MS` | Remote fetch timeout (default 8000) |
| `INGEST_JOB_TIMEOUT_MS` | Queue job timeout (default 20000) |
| `MEDIA_MAX_BYTES` | Download size cap (default 8 MiB) |
| `GEMINI_API_KEY` | Server-only Gemini credential; inject through the environment |
| `GEMINI_MODEL` | Defaults to `gemini-3.5-flash-lite`; optional environment override |

## In-scope product features

| Feature | Contract surface |
|---------|------------------|
| **Multi-select soft limit (20)** | `ITEM_SELECT_SOFT_LIMIT`; merge may exceed 20 — warning only |
| **今日新进** | `GET /items?new_today=true`; `Item.is_new_today` |
| **钉回主题** | `POST /items/{id}/pin`, `POST /items/{id}/unpin` |
| **手动补全** | `POST /items/{id}/complete` |
| **单聊历史** | `GET/POST /items/{id}/chat` |
| **行程整合** | `POST/GET /merge-sessions`, `POST /merge-sessions/{id}/revise` |

## Gemini

Chat and merge revision use Gemini REST `generateContent`, with JSON validation and a 30-second request timeout. Chat citations resolve only to existing item blocks; revised draft entries may only reference the session's items. Merge creation still builds its initial draft locally.

Missing `GEMINI_API_KEY` returns `LLM_NOT_CONFIGURED` (503) on chat/revise. Upstream failures, timeouts, and invalid responses return `LLM_UPSTREAM` (502), without persisting successful messages or drafts. Tests mock fetch and require no real key.

After ingest reaches `ready`, or completion yields usable `ready`/`partial` content, a separate in-process queue classifies topics. Poll item detail/list for `topic_classification_status`, `topic_classification_confidence`, and `topic_classification_error`. Classification failures never fail ingest/complete; a missing key records `failed` + `LLM_NOT_CONFIGURED` and creates no topics.

Classification can reuse or create topics across any domain. `PATCH /api/items/:id` with `{ "topic_ids": [...] }` overwrites assignments using existing topic IDs; an empty array clears them. Manual assignment marks auto-classification `skipped`, clears AI metadata, and invalidates outstanding classification results. Pinning remains independent. Apply `bun run migrate` to upgrade existing databases before starting the updated API.

Like ingest, the classification queue is in-process and does not survive a restart; completing an item again enqueues a new classification attempt. Orion can smoke-test chat, revision, and classification with an injected `GEMINI_API_KEY`; skip live smoke when unset.
