# Latent 编辑手册 / Editing Handbook

**读者 / Audience：** 产品负责人手工改代码；以及 **Grok Bot 以外** 的任何编码代理（Cursor Cloud、Codex、Claude 等）。

**本仓库 / This repo：** [latent-api](https://github.com/KaifanP/latent-api) — Latent（拾映）后端 + 共享契约。

---

## 1. 唯一源码真相 / Source of truth

| 中文 | English |
|------|---------|
| 产品代码与契约以 **GitHub 仓库** 为准。克隆 → 开分支 → 改代码 → 开 PR 合并到 `main`。 | Product code and contracts live in **GitHub**. Clone → branch → edit → open a PR to `main`. |
| GitHub 网页「单文件小编辑」只适合 typo 或一行注释；功能改动请本地或 Cloud Agent 完整跑测试后再 PR。 | GitHub web UI one-file edits are OK for tiny fixes only; feature work should run tests locally or in a cloud agent before merging. |

```bash
git clone https://github.com/KaifanP/latent-api.git
cd latent-api
git checkout -b cursor/your-change-cb8d   # 或任意描述性分支名 / or your naming convention
# … edit …
bun run typecheck && bun test
git push -u origin HEAD
# 在 GitHub 开 PR → main
```

**只有 GitHub 权限时：** 你可以 **完整编辑** 三个产品仓库里的代码与契约；**不能** 直接改 Grok Bot 共享 VM 上的运行时目录（见第 3 节）。合并后若要让 **Grok Bot 托管的公网试用** 生效，需要 **有 box 访问权的人** 在 VM 上重启 `latent-runtime`（见第 7 节）。

**GitHub access only:** You can fully edit product repos; you cannot edit the Grok Bot VM runtime unless documented paths are exposed. After merge, someone with **box access** must restart **`latent-runtime`** for the hosted trial to pick up changes.

---

## 2. 产品仓库地图 / Repo map

| 仓库 / Repo | 作用 / Role |
|-------------|-------------|
| **latent-api**（本仓库） | Bun + Hono 后端；OpenAPI + TS 类型 + Zod 在 `contracts/`（npm 包 `@latent/contracts`） |
| **[latent-web](https://github.com/KaifanP/latent-web)** | 前端（Vite）；契约副本在 `packages/contracts`，须与 api 同步 |
| **[latent-extension](https://github.com/KaifanP/latent-extension)** | Chrome MV3 悬浮球扩展 |

**契约单一来源 / Contract SSOT**

- 权威定义：`latent-api/contracts/`（`openapi.yaml`、`types.ts` 等）
- 前端同步：把相同内容更新到 `latent-web/packages/contracts`
- 后端实现：`src/` 须对齐 `@latent/contracts`，勿私自发明字段

改 API 形状时：**先改 `contracts/`，再改 `src/` 与 web 副本，最后跑测试。**

---

## 3. 不在 GitHub 上 / Grok Bot 共享 VM 专属

以下路径与进程 **不在任何 GitHub 仓库**；外部代理 **默认看不见、也改不了**，除非有人把内容抄进文档或 PR。

| 路径 / 资源 | 说明（勿提交密钥） |
|-------------|-------------------|
| `/home/box/latent-runtime/` | 试用运行时：`start.sh`、`stop.sh`、PGLite 数据、媒体、日志、pid 文件 |
| `/home/box/.latent-gemini.env` | `GEMINI_API_KEY` — **仅环境注入，禁止 commit** |
| `/home/box/.latent-trial.env` | `INVITE_CODE`、`HOST`、`TRIAL_CHAT_HOURLY_LIMIT` 等 — **禁止 commit** |
| Cloudflare **Quick Tunnel** | 临时公网 URL；非持久域名，进程挂了 URL 就变 |
| Agent 聊天记忆 / 例行脚本 | Grok Bot 运维与对话上下文，**不是产品代码** |

本地开发请用各仓库根目录的 **`.env.example`** 复制为 `.env`，不要复制 VM 上的真实 env 文件进 Git。

---

## 4. 本地编辑流程 / Local edit workflow

**工具链 / Toolchain：** [Bun](https://bun.sh) 1.1+（本仓库 `package.json` 脚本均以 bun 为准）。

### latent-api（本仓库）

```bash
bun install
cp .env.example .env    # 按需改；勿把真实密钥写进 .env 再 commit
mkdir -p data
export DATABASE_URL=pglite:./data/dev.pglite   # 与 .env.example 默认一致时可省略
bun run migrate && bun run seed && bun run dev
```

- 健康检查：`GET http://localhost:3000/health`
- API 前缀：`http://localhost:3000/api`（见 `contracts/openapi.yaml`）

### latent-web

克隆后 `bun install`（或项目 README 指定方式）。常用：仓库内 `./scripts/dev-local.sh` 同时起 API + Vite。

### latent-extension

按该仓库 README 加载未打包扩展或构建 MV3 包。

**安全 / Secrets**

- 勿 commit：`.env`、真实 `INVITE_CODE`、`GEMINI_API_KEY`、JWT、S3 密钥等
- 文档与 PR 里只用占位符（如 `https://trial.example.com`、空 `INVITE_CODE=`）

---

## 5. 邀请码 / CORS / 绑定地址 — 用环境变量

**不要** 在源码里写死试用域名或邀请码。后端读取环境变量（详见根目录 `README.md`「公网试用」与 `.env.example`）。

| 变量 | 用途 |
|------|------|
| `INVITE_CODE` | 非空时启用邀请门：`X-Invite-Code` 或 cookie `latent_invite`；空则本地无门 |
| `CORS_ORIGINS` | 逗号分隔的前端 origin（无路径、不用 `*`）；未设置则允许 localhost/127.0.0.1:5173/4173 |
| `HOST` | 空则 Bun 默认；公网部署常用 `0.0.0.0` |
| `TRIAL_CHAT_HOURLY_LIMIT` | 正整数启用按小时限流；`0` 或未设置则关闭 |
| `GEMINI_API_KEY` | 仅服务端；缺失时 chat/revise 返回 `LLM_NOT_CONFIGURED` |

改 VM 上试用行为：编辑 **`/home/box/.latent-trial.env`** / **`.latent-gemini.env`**（有 box 权限时），然后重启 runtime — **不要** 把这些文件内容贴进 GitHub。

---

## 6. PR 期望 / PR expectations

合并前在本仓库（及你改动的其他仓库）至少：

```bash
bun run typecheck
bun test
```

**契约**

- API 变更：更新 `latent-api/contracts/`，并同步 `latent-web/packages/contracts`
- 保持 OpenAPI、TS 类型、Zod（`src/schemas/contracts.ts`）、路由与测试一致

**分工（可选参考 / Optional org note）**

- 运行时实现 `src/`：Leo
- 冻结契约 `contracts/`：Miles
- 前端消费契约：Claire（latent-web）

与组织内 Leo/Codex 联调后端时沿用上述分工；**外部代理** 仍须遵守契约 SSOT 与上述测试命令。

**PR 描述建议：** 改了哪个仓库、是否动契约、如何本地验证（命令即可）。

---

## 7. 权限对照 / Access matrix

| 你能做什么 | 条件 |
|------------|------|
| 改产品代码、契约、扩展、开 PR | 只需 GitHub 仓库权限 |
| 本地跑全套 MVP | 本机 Bun + 克隆 api/web |
| 让 **Grok Bot 公网试用** 加载新后端/配置 | 需要 **box VM** 上执行 `latent-runtime` 的 stop/start（或维护者等价操作）；**合并 PR 不会自动重启 VM** |
| 改临时公网 URL | Quick Tunnel 由 VM 侧进程管理，非 Git 内容 |

---

## 快速链接 / Quick links

- 本仓库 README：本地 MVP、环境变量表、试用说明
- 运行时细节：`src/README.md`
- 契约包：`contracts/openapi.yaml`、`contracts/types.ts`
