# Latent (拾映)

![Topic shelf](web/latent-design-v5.1/shots/v51-3.png)

![Item detail](web/latent-design-v5.1/shots/v51-4.png)

![Chat about a saved item](web/latent-design-v5.1/shots/v51-6.png)


Latent is a private library for things you actually saw on the web. It freezes a page, post, or video moment into a snapshot you can trust, keeps that snapshot in a personal collection, and lets you talk about one item or combine several items into a structured result.

The product is built around a simple promise: what you save should still be recognizable later. Titles, text, images, and video keyframes are stored as evidence from the page, not as a guess made from a URL alone. When a capture is incomplete, Latent says so and asks you to fill in what is missing, instead of pretending the item is complete.

## What it does

- **Capture.** Paste a URL in the web app, or use the Chrome extension to pick content from the page you are looking at. The extension reads the page itself, ranks likely posts, and sends the selected snapshot to the API.
- **Keep.** Saved items land in an inbox and a shelf. Each item has a status: ready, partial, or failed. An ordinary article can be ready when it has a title and body, even if it has no hero image. An image post stays partial until its images are present. A video item needs a summary plus either keyframes or timestamped transcript blocks. Latent does not store full long videos.
- **Read.** Open an item to see its text, media, source, and completeness. You can pin an item, adjust its topics, complete missing fields by hand, or delete it.
- **Chat.** Ask about one saved item. Answers can cite blocks that actually exist on that item. If the model is not configured, chat says it is unavailable rather than inventing a reply.
- **Organize.** Select items and open the workspace. One selected item is shown, with a note that another item is needed before a draft can be generated. Two or more items produce a general organizer: theme, common points, differences, and next steps. It does not invent travel days or clock times unless that is what the material supports.
- **Invite-only trial.** A deployment can require an invite code. Without a valid code, API requests return `INVITE_REQUIRED`. The web app shows an invite gate instead of an empty library.

Xiaohongshu, Douyin, and X are the platforms the capture flow cares about most. Other sites can still be saved when the page exposes readable content. Login walls on those platforms limit what an unauthenticated browser can see; that is a platform limit, not a silent success.

## Repository layout

This repository combines the three Latent projects that used to live separately.

| Directory | Role |
| --- | --- |
| [`api/`](api/) | Backend, persistence, ingest, chat, merge, and the shared API contracts |
| [`web/`](web/) | Web app: invite gate, import, inbox, shelf, item detail, chat, and workspace |
| [`extension/`](extension/) | Chrome Manifest V3 extension with the floating capture ball |

Contracts live in `api/contracts`. The web app keeps a copy under `web/packages/contracts`. `web/scripts/sync-contracts-from-api.sh` copies the contract files from the sibling `api/` directory.

## Stack

- **API:** Bun, Hono, Drizzle, and PGLite by default. PostgreSQL can be used through `DATABASE_URL`.
- **Web:** Bun, Vite, React, TypeScript, React Router, TanStack Query, Zustand, and Tailwind CSS.
- **Extension:** Chrome Manifest V3, with the floating ball and candidate panel isolated in Shadow DOM.
- **Model:** Google Gemini, read only on the server. The model name used by the contracts is `gemini-3.5-flash-lite`. If `GEMINI_API_KEY` is unset, non-AI features still work and chat or revise returns `LLM_NOT_CONFIGURED`.

## Run locally

Install [Bun](https://bun.sh), then start the API and the web app together:

```bash
cd web
bun run dev:local
```

That script installs dependencies, migrates and seeds the local PGLite database, starts the API on port 3000, and starts Vite on port 5173. Vite proxies `/api` and `/media` to the API.

- Web: http://127.0.0.1:5173
- API: http://127.0.0.1:3000/api
- Health: http://127.0.0.1:3000/health

To run the two processes yourself:

```bash
cd api
bun install
bun run migrate
bun run seed
bun run dev

cd ../web
bun install
VITE_USE_MSW=false VITE_API_BASE_URL=/api bun run dev
```

Build and load the extension:

```bash
cd extension
bun install
bun run build
```

Open `chrome://extensions`, enable Developer mode, and load `extension/dist` as an unpacked extension. In the extension popup, set the API address to `http://127.0.0.1:3000/api`. The workspace address is separate, so “open in Latent” goes to the web app rather than the API port. If the API returns `web_base_url`, the extension can use that.

## Configuration and secrets

This repository does not contain API keys, invite codes, or other credentials. Example files leave those values empty:

- `api/.env.example`
- `api/.env.deploy.example`

Set secrets only in the environment or in a local `.env` file, which Git ignores.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Server-only Gemini credential. Optional for browsing and saving. Required for chat, revise, and automatic topic classification. |
| `GEMINI_MODEL` | Model override. Defaults to `gemini-3.5-flash-lite`. |
| `INVITE_CODE` | When non-empty, `/api/*` requires a matching `X-Invite-Code` header or `latent_invite` cookie. |
| `WEB_BASE_URL` | Web address returned to the extension so it can open the right workspace. |
| `DATABASE_URL` | `pglite:./data/dev.pglite` by default. |
| `HOST` | Bind address. Use `0.0.0.0` when the service must accept non-local connections. |
| `CORS_ORIGINS` | Comma-separated browser origins allowed to call the API. |
| `TRIAL_CHAT_HOURLY_LIMIT` | Shared hourly limit for chat and merge-revise attempts. `0` or unset disables it. |

Do not put `GEMINI_API_KEY` in frontend build variables.

## Deploy

[`api/docs/DEPLOY.md`](api/docs/DEPLOY.md) describes a single-container deploy. Docker builds the web app and the API together, serves the site, `/api`, and `/media` on one port, and stores PGLite plus media under `api/data`.

On macOS or Linux:

```bash
bash api/启动.sh
```

On Windows, run `api/启动.bat`. The default address is http://localhost:3000.

## Tests

```bash
cd api && bun test
cd ../web && bun test
cd ../extension && bun test
```

## Scope

Latent is a personal capture and organization tool. Account sync across devices, storing full long videos, and productizing copyright or platform terms are outside the current scope. The Chrome extension is the capture surface; a separate desktop app is not part of this repository.
