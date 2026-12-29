@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0.."
docker --version >nul 2>&1
if errorlevel 1 goto missing_docker
docker compose version >nul 2>&1
if errorlevel 1 goto missing_docker
docker info >nul 2>&1
if errorlevel 1 (
  echo 请先启动 Docker Desktop，等待它准备就绪后再运行。
  exit /b 1
)
if not exist "..\web\package.json" (
  echo 缺少前端：请确认仓库里的 web 目录与 api 同级。
  echo 目录布局见 docs/DEPLOY.md。
  exit /b 1
)
echo 正在准备 Latent（拾映）安装目录……
if not exist "data\media" mkdir "data\media"
if errorlevel 1 exit /b 1
if not exist ".env" (
  copy /y ".env.deploy.example" ".env" >nul
  if errorlevel 1 exit /b 1
  echo 已创建 .env，默认配置即可启动。
)
echo 正在构建并启动，首次运行需要下载依赖，请耐心等待……
docker compose -f docker-compose.app.yml up -d --build --wait
if errorlevel 1 (
  echo 启动失败。请检查 Docker Desktop、网络及 docs/DEPLOY.md 中的排错说明。
  exit /b 1
)
set "LATENT_PORT="
for /f "tokens=2 delims=:" %%P in ('docker compose -f docker-compose.app.yml port latent 3000') do if not defined LATENT_PORT set "LATENT_PORT=%%P"
if not defined LATENT_PORT (
  echo 无法读取服务端口，请运行 docker compose -f docker-compose.app.yml ps 检查。
  exit /b 1
)
echo 启动成功！打开浏览器访问 http://localhost:%LATENT_PORT%
echo 数据和媒体保存在本目录的 data 文件夹中。
exit /b 0

:missing_docker
echo 请先安装 Docker Desktop：https://www.docker.com/products/docker-desktop/
exit /b 1
