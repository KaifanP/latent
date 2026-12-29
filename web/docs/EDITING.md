# 编辑指南 / Editing Guide

**读者**：仓库所有者（Claire）以及 **Grok Bot VM 以外** 的任何协作者或 Agent（外部 Cursor Agent、人工 PR 等）。

本文说明如何在 Git 中安全地改代码、各仓库如何分工，以及哪些内容**永远不应**进入版本库。

---

## 1. GitHub 是唯一真相源

| 做法 | 说明 |
|------|------|
| **克隆 → 分支 → PR** | 所有非琐碎改动都走 GitHub：从 `main` 拉分支，改完推远程，开 Pull Request，合并后再由托管环境更新（见第 6 节）。 |
| **GitHub 网页编辑器** | 仅适合 typo、单行注释等**极小**改动；功能、契约、依赖变更请本地开发并跑测试。 |
| **不要** | 只在 Grok Bot VM 上改文件却不提交 PR；长期 fork 不合并；在 issue/聊天里「口头约定」字段而不改 `latent-api` 契约。 |

推荐分支命名：团队习惯可用 `cursor/<描述>-<后缀>` 等；合并前确保 `bun run test`、`bun run typecheck`、`bun run build` 通过（见根目录 `README.md`）。

---

## 2. 仓库地图

| 仓库 | 角色 | 本指南中的称呼 |
|------|------|----------------|
| **latent-web**（本仓库） | React/Vite 前端：导入、主题、详情、聊天、整合等 UI | **this repo** |
| **[latent-api](https://github.com/KaifanP/latent-api)** | HTTP API、PGLite/数据库、**契约源文件** `contracts/`（OpenAPI + TypeScript 类型） | 后端 + 契约 |
| **latent-extension** | Chrome 扩展（采集「球」、与后端/试用环境配合） | Chrome ball |

前端**不**单独定义 API 形状：类型与 OpenAPI 从 `latent-api` 同步到 `packages/contracts`（见第 5 节）。扩展与 API 的接口变更应在对应仓库 PR 中完成，再按需同步本仓库。

---

## 3. 不在 Git 中 / 仅 Grok Bot VM 上存在

以下内容**不在**本仓库（通常也不在任何 Latent Git 仓库）里维护；外部 Agent **无法**直接访问或修改 Grok Bot 的磁盘状态。

| 路径或资源 | 说明 |
|------------|------|
| `/home/box/latent-runtime` | 托管试用环境的运行时目录（构建产物、进程、本地数据等） |
| `.latent-gemini.env` | Gemini 等模型相关**本地密钥**（示例文件名，勿提交） |
| `.latent-trial.env` | 试用部署**环境变量**（域名、密钥、特性开关等） |
| **cloudflared tunnel** | 将试用站点暴露到公网的隧道配置与凭证 |
| **Agent memory** | Grok Bot / 托管 Agent 的持久记忆，不属于 Git |

**硬性规则**

- **永远不要**把 API Key、隧道 token、数据库生产连接串、`.env` 里的真实值 commit 进 Git。
- 文档与 PR 里只用占位符（如 `YOUR_API_KEY`、`https://example.com`）。
- 若误提交密钥：立即轮换密钥，并用 `git filter-repo` 或 GitHub 秘密扫描流程清理历史（不在本文展开）。

外部协作者：需要试用环境行为变更时，应通过 **合并 PR + 通知所有者/Grok Bot 重建**（第 6 节），而不是假设能 SSH 到 `box`。

---

## 4. 本地开发（latent-web）

### 依赖

```bash
bun install
```

需要 [Bun](https://bun.sh)。后端默认期望同级目录下的 `latent-api`，或通过环境变量指定路径。

### 一键：真实 API + PGLite（推荐）

```bash
chmod +x scripts/dev-local.sh
./scripts/dev-local.sh
```

脚本会安装前后端依赖、迁移/seed PGLite、启动 API（`:3000`）与 Vite（`:5173`），并关闭 MSW，通过代理把 `/api`、`/media` 转到 API。

### 手动：仅前端 + 已有 API

```bash
bun install
# 确保 .env 中 VITE_USE_MSW=false，VITE_API_BASE_URL=/api
bun run dev
```

| 变量 | 建议值 | 含义 |
|------|--------|------|
| `VITE_API_BASE_URL` | `/api` | 与 Vite 代理一致，浏览器走同源前缀 |
| `VITE_USE_MSW` | `false` | **日常开发应对真实 API**；`true` 仅演示 fixture |

可选：设置 `LATENT_API_ROOT` 指向 `latent-api`  checkout 路径（`dev-local.sh` 使用）。

验证：

```bash
bun run test
bun run typecheck
bun run build
```

更多细节见根目录 [README.md](../README.md)。

---

## 5. 契约（contracts）

- **权威来源**：`latent-api` 仓库中的 `contracts/openapi.yaml` 与 `contracts/types.ts`。
- **本仓库副本**：`packages/contracts/`（npm 包名 `@latent/contracts`）。

同步命令（从 GitHub 拉指定 ref，默认 `main`）：

```bash
./scripts/sync-contracts-from-api.sh
```

可选环境变量：`LATENT_API_REPO`、`LATENT_API_REF`。

**不要自造字段**：UI、store、API client 只能使用契约里已有的类型与 OpenAPI 操作；新字段、新端点先在 **latent-api** 改契约并合并，再在本仓库执行 sync 并改前端。

---

## 6. 合并之后：试用环境（Grok Bot VM）

托管试用站点跑在 **Grok Bot VM**（`box`）上，不在外部 Agent 的控制范围内。

| 谁 | 能做什么 |
|----|----------|
| **外部 Agent / 普通协作者** | 合并 PR 到 GitHub；本地验证；在 PR 描述中说明是否需要部署。 |
| **Grok Bot / 所有者** | 在 VM 上 **pull、build、restart**（或等价流水线），使 `latent-runtime` 与隧道后的 URL 反映最新 `main`。 |

因此：**PR 合并 ≠ 线上试用立即更新**。若你改了前端或依赖 sync 后的契约，应预期需要 VM 侧重建；外部 Agent **不能**代替重启 cloudflared 或试用进程。

---

## 7. 组织内前端工具链（可选）

当使用 **组织内** Cursor Agent（例如 Claire 工作流中的 **agy** 等）时，可能另有 monorepo 工具、设计 token 或内部 lint 规则。那些约定**不强制**于本仓库的外部贡献者。

外部 Agent 只需遵循：

- 本仓库 `README.md` 与本文；
- `latent-api` 契约；
- 常规 PR + CI（如有）。

若组织内文档与本文冲突，以 **GitHub 上已合并的契约与本仓库脚本** 为准，除非所有者明确另有说明。

---

## 快速对照

```text
改 UI/前端逻辑     → latent-web 分支 + PR
改 API/字段/OpenAPI → latent-api 先 PR → sync-contracts → latent-web PR
改 Chrome 采集     → latent-extension PR（再视需要联动 API/web）
密钥/隧道/VM 路径  → 仅 Grok Bot VM，不进 Git
上线试用           → main 合并后，由 VM 重建（外部无法代劳）
```

有问题可在 PR 中 @ 所有者，或在对应该仓库的 issue 中讨论。
