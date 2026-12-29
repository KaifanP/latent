#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
  echo "请先安装 Docker Desktop：https://www.docker.com/products/docker-desktop/"
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "请先启动 Docker Desktop，等待它准备就绪后再运行。"
  exit 1
fi
if [[ ! -f ../web/package.json ]]; then
  echo "缺少前端：请确认仓库里的 web 目录与 api 同级。"
  echo "目录布局见 docs/DEPLOY.md。"
  exit 1
fi

echo "正在准备 Latent（拾映）安装目录……"
mkdir -p data/media
if [[ ! -f .env ]]; then
  cp .env.deploy.example .env
  echo "已创建 .env，默认配置即可启动。"
fi
echo "正在构建并启动，首次运行需要下载依赖，请耐心等待……"
if ! docker compose -f docker-compose.app.yml up -d --build --wait; then
  echo "启动失败。请检查 Docker Desktop、网络及 docs/DEPLOY.md 中的排错说明。"
  exit 1
fi
# Ask Compose for the effective port so .env and shell overrides both work.
address=$(docker compose -f docker-compose.app.yml port latent 3000)
port=${address##*:}
echo "启动成功！打开浏览器访问 http://localhost:${port}"
echo "数据和媒体保存在本目录的 data 文件夹中。"
