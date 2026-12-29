# 拾映 Latent — Chrome 扩展 Content UI

> 拾映 (Latent) 网页灵感与内容入库助手 Chrome MV3 扩展前端 Content UI 实现。
> 设计与交互完全对齐 Apple HIG / Apple.com 极简质感与拾映 Web 设计规范。

---

## 编辑 / Editing

扩展的协作编辑说明（GitHub 源码、构建加载 `dist/`、仓库地图、密钥边界、MV3 与外部 Agent）见 **[docs/EDITING.md](docs/EDITING.md)**（中文为主）。

---

## 🎨 设计与视觉规范

- **Design Tokens**:
  - `paper`: `#f8f7f4` (面板主背景 / 磨砂质感)
  - `sidebar`: `#f5f5f7` (头部与工具栏轻背景)
  - `accent`: `#1e3a5f` (品牌深海蓝主色 / CTA 按钮 / 强调状态)
  - `text-main`: `#1c1c1e` (主文字层级)
  - `text-secondary`: `#8e8e93` (次要说明与元信息)
- **Visual Details**:
  - `rounded-2xl` 圆角、细腻发丝边框 (`0.5px solid rgba(0,0,0,0.12)`)、多层柔和投影
  - `backdrop-filter: blur(28px) saturate(180%)` 苹果毛玻璃质感
  - 微动效遵循物理阻尼弹簧曲线 `cubic-bezier(0.16, 1, 0.3, 1)`
- **Shadow DOM 样式隔离**:
  - 所有 Content UI（悬浮球、面板、反馈条）均挂载在独立的 Open Shadow DOM 中
  - 根节点使用 `:host { all: initial }` 与通用属性重置，彻底阻隔宿主页面样式干扰或向外溢出

---

## 🚀 核心功能与交互体验

1. **悬浮采集球 (Floating Ball)**:
   - **流畅拖拽**: 纯 Pointer Events 驱动，支持触摸屏与鼠标平滑拖拽，自适应视口边界。
   - **边缘吸附与停靠**: 释放时自动吸附至左/右侧边缘；停靠状态下收缩为边缘精致胶囊，悬停或点击即可唤出。
   - **位置记忆**: 会话级自动持久化当前吸附边缘与 Y 轴坐标，刷新页面或跳转后保持原位。
   - **未读候选标记**: 发现可提取内容时球体呈现微型计数角标。

2. **候选灵感面板 (Candidate Panel)**:
   - **候选列表**: 每行包含高品质缩略图预览、标题两行裁切、来源平台徽标（小红书 / Bilibili / 少数派 / 网页等）及自定义复选框。
   - **多选交互**: 支持单项点击切换、一键「全选」与「清空」，实时统计「已选 X / Y 项」。
   - **主操作「确认入库」**: 聚焦核心链路，点击触发入库流水线。
   - **四态完备反馈**:
     - `idle`: 正常浏览与选择候选
     - `loading`: 优雅环形 Spinner，禁用操作防止重复提交
     - `success`: 短暂绿色成功反馈（如「已成功入库 3 项灵感」），随后自动复位
     - `error`: 明确的异常提示并提供「重试」按钮

---

## 🛠️ 构建与安装（加载已解压的扩展程序）

### 1. 安装依赖与构建

```bash
# 使用 bun (推荐)
bun install
bun run build

# 或使用 npm
npm install
npm run build
```

构建完成后，根目录下会生成可直接加载的 `dist/` 目录。

### 2. 在 Chrome 中加载

1. 打开 Chrome 浏览器，访问 `chrome://extensions/`。
2. 打开右上角的 **「开发者模式」 (Developer mode)** 开关。
3. 点击左上角的 **「加载已解压的扩展程序」 (Load unpacked)**。
4. 选择本项目中的 `dist` 目录。
5. 点击工具栏图标打开弹窗，填写 **服务连接地址（API）**（如 `http://127.0.0.1:3000/api`）与可选 **邀请码**，保存并检测，只申请服务所在主机的访问权限。
6. **工作室网页地址**可单独填写（例如 `http://127.0.0.1:5174`）。留空时优先采用 API capabilities 返回的 `web_base_url`（API 通过 `WEB_BASE_URL` 配置）；本地 API 3000 的兼容默认是 Web 5173，同源部署保留路径前缀。
7. 打开要读取的网页，在弹窗点「允许在当前站点显示拾映」。每个站点单独授权，悬浮球仅注入明确选择的站点。旧版本授予的广泛权限不会自动成为内容脚本匹配范围；可在 Chrome 扩展管理页撤销旧授权。

---

## 🔌 设置与入库

弹窗设置项：

| 字段 | Storage key | 说明 |
|------|-------------|------|
| API 地址 | `apiBaseUrl` | `POST {apiBaseUrl}/items` 的基址，需包含 `/api` 前缀（若服务端挂在该路径下） |
| 工作室网页地址 | `webBaseUrl` | 可选，独立于 API，用于打开工作室与条目深链 |
| 已授权读取站点 | `pageOrigins` | 只为用户主动选择的站点注册内容脚本；API 主机授权不会自动触发网页读取 |
| 邀请码 | `inviteCode` | 有值时由 **background service worker** 附加请求头 `X-Invite-Code` |
| 渲染页精准读取 | `physicalReaderEnabled` | 默认开启；关闭后立即回退原候选启发式 |

候选由内容脚本在页面 DOM 上启发式抽取（小红书 / 抖音 / 通用 article、卡片；优先视口与主栏）。「确认入库」经 `chrome.runtime.sendMessage` 交给 background，**不在页面 origin 上 fetch API**，以避免 CORS。请求体仅为已有契约字段：

```json
{
  "url": "https://...",
  "client_snapshot": {
    "title": "...",
    "summary": "...",
    "text_snapshot": "...",
    "media": [{ "url": "https://...", "index": 0, "type": "image" }]
  }
}
```

When the rendered page exposes a thumbnail/poster, the extension includes it as
`client_snapshot.media[]`. The API may still fetch the public page to fill fields
the browser snapshot did not contain.

### 渲染页精准读取（Physical Reader）

扩展默认从用户当前已经打开、完成登录并渲染后的页面读取帖子，而不是让服务端重新抓取同一 URL。当前适配知乎回答、Hacker News、Lobsters、Reddit、V2EX、Mastodon、Bluesky、GitHub Issue/PR、Discourse 和语义化文章；不认识的页面仍回退到原候选启发式。

- 正文按 DOM 顺序保留，并排除评论、回复、推荐、导航和扩展自身 UI。
- 完整正文写入 `client_snapshot.text_snapshot`，并拆成最多 80 个、每个不超过 4,000 字符的 `blocks[]`；面板摘要仍保持短文本。
- 外链帖不会把评论当正文，也不会把站点 Logo 当帖子媒体。
- 登录墙、验证码和反机器人页面不会伪装成可入库帖子。
- 弹窗「连接设置 → 渲染页精准读取」可立即关闭新链路并回退旧启发式，便于灰度和故障回滚。

本地迁移验收（2026-09-22）：扩展 36 项测试、API 40 项测试、两仓类型检查与扩展生产构建全部通过。构建后的 content script 在真实 HN 长文本帖上读取 2,465 字符，首/中/尾锚点全部命中且无评论污染；从注入到候选就绪为 53.1 ms。对本地语义文章重复 12 次的端到端候选就绪耗时为平均 25.4 ms、中位数 23.4 ms、最大 47.9 ms（不含页面网络加载）。

---

## 🔒 安全规范

- 严禁在仓库中硬编码任何邀请码 (invite codes)、Token 或生产环境 Secrets。
- 本地调试配置请使用 Chrome Storage，不入 Git。
