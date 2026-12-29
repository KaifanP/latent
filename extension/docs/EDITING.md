# 编辑指南 / Editing Guide

> **读者**：仓库所有者，以及在 **Grok Bot VM 之外** 工作的协作者或 Agent（例如 Cursor Cloud Agent、本地 IDE、其他 CI/自动化）。
>
> **English summary**: GitHub is the source of truth for this extension. Build locally, load `dist/` as an unpacked MV3 extension. Secrets never go in git.

---

## 1. 源码与交付方式

| 项目 | 说明 |
|------|------|
| **唯一源码** | 本仓库 [latent-extension](https://github.com/KaifanP/latent-extension)（GitHub） |
| **本地构建** | `bun install` → `bun run build`（等价：`npm install` / `npm run build`） |
| **Chrome 加载** | 开发者模式 → **加载已解压的扩展程序** → 选择仓库根目录下的 **`dist/`**（不是项目根目录） |
| **构建产物** | `dist/` 已在 `.gitignore` 中，**不要提交**；每次改代码后重新 `bun run build` 并在 `chrome://extensions` 点「重新加载」 |

构建流水线概要：

- `vite build` → 弹出页（popup）与静态资源
- `vite build --config vite.content.config.ts` → 内容脚本 `dist/content/index.js`
- `vite build --config vite.background.config.ts` → 后台 service worker `dist/background/index.js`
- `public/manifest.json` 与图标会复制到 `dist/`

---

## 2. 拾映仓库地图（latent-api / latent-web）

本仓库只是 **Chrome 扩展前端（Content UI + Popup）**。完整产品通常由三个仓库协作：

| 仓库 | 职责 | 与本扩展的关系 |
|------|------|----------------|
| **latent-extension**（本仓） | MV3 扩展：页面悬浮球、候选面板、（未来）设置与入库调用 | 在浏览器内抓取/展示候选，调用后端 API |
| **latent-api** | 后端 HTTP API（如 `POST /items`、鉴权、持久化） | `candidate-service` 中的 `ingestSelected` 应对接此服务 |
| **latent-web** | 拾映 Web 应用（浏览、管理已入库内容等） | 与扩展共享同一套 API 与邀请码体系；UI 独立 |

跨仓改动时：先在对应 GitHub 仓库提 PR，扩展侧再在 `src/data/candidate-service.ts` 对齐请求路径、字段与错误处理。

---

## 3. 切勿写入 Git 的配置与密钥

以下内容 **只存在于运行环境**，仓库内不得出现真实值、示例密钥或 `.env` 提交：

| 配置项 | 扩展（用户侧） | 服务端 / Grok Bot 联调 |
|--------|----------------|-------------------------|
| **邀请码 (invite code)** | 计划存入 `chrome.storage.local`（如 `inviteCode`），由 Popup/设置页写入 | Grok Bot 或本地服务端可使用 **`.latent-trial.env`**（该文件 **不在本仓库**，且应被 gitignore） |
| **API 基址 (API base URL)** | 同上（如 `apiBaseUrl`），用户自行填写 staging/生产地址 | 服务端环境变量或 `.latent-trial.env` |

规范：

- 不要硬编码 Token、邀请码、内网 URL 到 TS/JSON/文档。
- 不要提交 `.env`、`.latent-trial.env` 或带真实 invite 的截图。
- 本地调试仅通过 Chrome 扩展存储或本机未跟踪的环境文件。

入库接口约定（实现时从 storage 读取配置，见 README「联调指南」）：

- `POST {apiBaseUrl}/items`
- Header：`X-Invite-Code`
- Body：`url` + `client_snapshot`（title、summary、text_snapshot 等）

---

## 4. 改哪里：UI 与数据层

### 4.1 悬浮球与页面 UI（`src/content/`）

| 文件 | 作用 |
|------|------|
| `index.tsx` | 注入宿主节点、Open Shadow DOM、挂载 React |
| `FloatingBall.tsx` | 悬浮球拖拽、边缘吸附、展开/收起面板 |
| `CandidatePanel.tsx` / `CandidateRow.tsx` | 候选列表、多选、入库四态（idle/loading/success/error） |
| `styles.css` | Content UI 样式（Shadow DOM 内，与宿主页面隔离） |

修改视觉或交互后：`bun run build`，在 Chrome 中重载扩展，刷新目标网页验证。

### 4.2 候选与入库（`src/data/candidate-service.ts`）

- **`getCandidates()`** — 调用 `src/extract` 对当前 `document` 做启发式抽取，返回 `CandidateItem[]`
- **`ingestSelected(ids)`** — `chrome.runtime.sendMessage({ type: "INGEST_ITEMS" })`，由 background `POST {apiBaseUrl}/items`
- **`rescanPage()`** — 重新扫描当前页

抽取实现见 `src/extract/`（可传入 Document 或 HTML 字符串，便于单测）。React 侧通过 `src/hooks/useCandidates.ts` 订阅列表与入库结果。

### 4.3 弹出页与设置（`src/popup/`）

| 文件 | 作用 |
|------|------|
| `Popup.tsx` | 工具栏弹窗：说明 + API 基址 / 邀请码表单，写入 `chrome.storage.local` |
| `main.tsx` / `index.html` / `popup.css` | 入口与样式 |

`ingestSelected` 不读仓库文件；邀请码只存在用户本机 storage。

### 4.4 共享组件与类型

- `src/components/SfIcon.tsx` — SF Symbol 风格图标
- `src/types/candidate.ts` — 候选与入库结果类型

---

## 5. Manifest MV3 与网络请求

- **Manifest V3**：见 `public/manifest.json`（构建后位于 `dist/manifest.json`）。
- **权限**：
  - `storage` — 用户设置与（可选）本地状态
  - `host_permissions`: `http://*/*`, `https://*/*` — 允许扩展上下文访问配置的 API 主机（具体主机可在联调时收窄）
- **Content scripts**：全站注入 `content/index.js`，`run_at: document_idle`。
- **Background**：`background/index.js` service worker，处理 `GET_SETTINGS` / `SAVE_SETTINGS` / `INGEST_ITEMS` / `PING`。

**CORS 与请求位置**：

- 内容脚本运行在 **页面 origin**，直接 `fetch` 第三方 API 容易触发 CORS 或与页面 CSP 冲突。
- 入库由 content script 经 `chrome.runtime.sendMessage` 委托 background 发起 `fetch`；background 在扩展 origin 下执行，配合已有 `host_permissions`。
- 若 API 域名固定，可在 manifest 中把 `host_permissions` 收窄为 latent-api 的实际域名，减少权限面。

---

## 6. 外部 Agent 的工作方式

适用于 **无法登录 Grok Bot VM** 的 Agent（例如仅拥有 GitHub 仓库访问权限的 Cloud Agent）：

| 能做 | 不能做 |
|------|--------|
| Clone / fork 本仓库，改代码，跑 `bun run build` 与测试 | 读取或修改 Grok Bot 上的 `.latent-trial.env`、VM 内 Chrome 配置、生产 invite |
| 开 PR，由人类 Review 后合并 | 代替用户在真实 Chrome 中加载带密钥的 profile（除非用户在本地自行配置 storage） |
| 在 PR 中更新 manifest、UI、candidate-service 逻辑 | 假设 latent-api / latent-web 与本分支同机部署；需分别到对应仓库改后端/Web |

推荐流程：

1. 从 `main` 拉分支 → 修改 → `bun run typecheck` / `bun run build`
2. 推送分支 → 创建 PR
3. 人类在本地 `dist/` 加载扩展，在 Popup/settings 或 DevTools → Application → Extension storage 填入 **非仓库** 的 API 与 invite 做联调

---

## 7. 快速命令

```bash
bun install
bun run typecheck
bun test
bun run build
# 可选：仅构建 content / popup / background
bun run build:content
bun run build:popup
bun run build:background
```

更多视觉规范与联调 JSON 示例见根目录 [README.md](../README.md)。
