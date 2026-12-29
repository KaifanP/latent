# 一键部署 / Download and run

Latent（拾映）在一个容器、一个端口上提供网页、`/api` 和 `/media`。默认使用内置 PGLite，无需安装 Postgres 或 Bun。

## 三步启动

1. **安装并启动 [Docker Desktop](https://www.docker.com/products/docker-desktop/)**。使用最新稳定版（Docker Compose 至少 2.24.0，支持可选 `.env`；构建还需要 BuildKit 和 additional contexts）。Linux 用户也可使用 Docker Engine + Compose 插件。
2. **下载本仓库并解压**：[latent](https://github.com/KaifanP/latent)。后端在 `api/`，前端在同级的 `web/`。目录布局如下：

   ```text
   Latent/
   ├── api/
   │   ├── 启动.sh
   │   ├── 启动.bat
   │   └── docker-compose.app.yml
   └── web/
       ├── package.json
       └── src/
   ```

   也可以克隆：

   ```bash
   git clone https://github.com/KaifanP/latent.git
   ```

3. **运行启动器，然后打开浏览器**：Windows 双击 `api/启动.bat`；macOS / Linux 在终端执行 `bash api/启动.sh`（也可在仓库中运行 `bash scripts/install-and-start.sh`）。首次启动会构建前端和后端，可能需要几分钟。看到启动成功后访问 **http://localhost:3000**，自定义端口时以启动器输出为准。

启动器自动创建 `.env` 和 `data/media`，并等待服务健康检查通过。再次运行同一启动器可以启动或更新安装。macOS / Linux 的 `.sh` 文件是否能双击运行取决于系统设置，终端命令最可靠。

## 数据和配置

数据库保存在 `api/data/dev.pglite/`，媒体在 `api/data/media/`；两者都通过 `./data:/app/data` 持久化。**请保留整个 `data` 文件夹**，停止或重建容器不会删除它。备份前先停止容器，再复制整个 `data` 文件夹。

初始 `.env` 来自 `.env.deploy.example`。端口被占用时，将 `.env` 中的 `PORT=3000` 改为例如 `PORT=3001`，再次运行启动器，然后访问 http://localhost:3001。容器内部端口固定为 3000。

不配置 Gemini 也可以启动；聊天和合并修订返回 `LLM_NOT_CONFIGURED`，自动主题分类不可用，其他非 AI 功能仍可使用。需要 AI 功能时，在本机 `.env` 或服务端环境中设置 `GEMINI_API_KEY` 后重新运行启动器；后端仅通过 `process.env` 读取。不要将密钥放进前端构建变量或提交到 Git。

新安装请使用启动器生成的 `.env`。如果已有开发用 `.env`，请检查 `DATABASE_URL`：容器中的持久化路径应为 `pglite:/app/data/dev.pglite`。开发配置中的 `WEB_BASE_URL` 应删除或改成实际部署的网页地址，以免扩展跳回 Vite 开发端口。

## 停止、查看日志和排错

在 `api` 目录运行：

```bash
# 停止服务，保留 data
docker compose -f docker-compose.app.yml down
# 查看状态和日志
docker compose -f docker-compose.app.yml ps
docker compose -f docker-compose.app.yml logs --tail=100 latent
# 不使用启动器时手动构建并启动
docker compose -f docker-compose.app.yml up -d --build --wait
```

- 找不到 Docker / Compose：安装或更新 Docker Desktop，并启动它。
- 提示缺少前端：检查两个目录是否同级，以及目录是否确实叫 `web`。
- 构建下载失败：检查网络连接，然后重新运行启动器。
- 端口已占用：按上面的说明修改 `.env` 中的 `PORT`。
- 健康检查失败：查看日志；确认 `data` 可写，数据库路径位于 `/app/data`。

## 高级用法与后续工作

本 PR 使用同级源码目录进行 `--build`，尚不提供 GHCR 预构建镜像；因此必须同时下载 `web`。Dockerfile 只复制构建所需的前端文件，不需要修改前端仓库。API 自动迁移数据库，无需另跑迁移命令。

已有的 `docker-compose.yml` 仍只负责可选 Postgres：`docker compose up -d`。高级用户可以用它配合本机 Bun API，并通过 `DATABASE_URL` 指向 Postgres。若 API 也运行在容器里，需要另外配置可达的 Postgres 主机或共享 Docker 网络；容器中的 `localhost` 不是宿主机。

Claire 后续可完善前端生产环境 base path（例如子路径部署）；本方案部署在网站根路径 `/`，使用现有同源 `/api`。本次没有 API 契约变更，不需要 Miles 同步契约。

## English quick start

Install and start Docker Desktop, then download or clone this repository. The backend is `api/` and the frontend is the sibling `web/`. On Windows, double-click `api/启动.bat`; on macOS/Linux, run `bash api/启动.sh`. Open the localhost URL printed by the launcher (default port 3000).

The launcher builds a single container serving the SPA, API, and media on the same origin. PGLite and media persist together under `api/data`; keep that directory when updating. No local Bun or Postgres installation is needed. Gemini is optional and configured only in the server environment. Prebuilt GHCR images are a future follow-up; the sibling web checkout is currently required for builds.
