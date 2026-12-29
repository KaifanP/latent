# Latent Design v5.1 - 视觉升档 SPEC

## 核心目标
将应用视觉全面升档至 Apple HIG (Human Interface Guidelines) 的高品质，摆脱“运营后台”和“贴纸 UI”的廉价感，营造精致、专业的桌面/Pad 一等应用体验。

## 视觉原则
- **材质与层次**：采用暖纸底色 (`#F8F7F4`) 烘托沉浸感。大面积去线，仅使用 hairline (`0.5px solid rgba(0,0,0,0.1)`) 和极其轻量的阴影。顶栏使用亚克力材质 (`backdrop-filter: blur`)。
- **色彩克制**：主强调色收敛为深沉稳重的墨蓝色 (`#1E3A5F`)。全面禁用大面积、高饱和度的实心红/橙色，移除任何“死黑”。
- **字体排印 (Typography)**：
  - 剔除全大写英文栏目名，避免粗糙感。
  - 大标题收紧字间距 (`letter-spacing: -0.02em`)，提升现代感。
  - 正文保证 `15-17px` 的舒适阅读性。
  - 标注/摘要 (caption) 弱化对比度，但确保可读性。
  - 行程草案等长文本依赖严谨的排版层级，严禁使用 Emoji 分段。

## 组件规范
### 1. 图标系统 (Iconography)
- **要求**：全站统一使用类似 **SF Symbols 风格** 的细线 SVG 图标。
- **参数**：Stroke width `1.5` - `1.75`，`round` 端点与折角。
- **严禁**：Emoji（如📍🤖）、粗填色插画图标。
- **Web 端实现**：手动使用内联 SVG（类 Lucide 的极简细线设计），通过 CSS `stroke: currentColor` 控制。仅在“已钉住”等特殊状态使用 `.fill` 变体。
- **核心图标列表**：
  - `chevron.left` (返回)
  - `pin` (钉住 - 线性)
  - `pin.fill` (已钉住 - 实心)
  - `arrow.up.right` (外链/跳转)
  - `arrow.up` / `paperplane` (发送/iMessage风格)
  - `exclamationmark.triangle` (警告)
  - `plus` (添加/新建)
  - `magnifyingglass` (搜索)

### 2. 标签与状态 (Badges & States)
- **来源角标**：摒弃大红大黑实心贴纸，改为 `<=`20px 小字加弱底/纯文字（如：`小红书 · 今日`）。
- **NEW 状态**：使用极克制的墨蓝点 (`pill-new` 6x6px) 或细边框药丸。
- **不完整 / 失败状态**：使用空心描边药丸 (`pill-outline`)，禁用大色块。

### 3. 控件 (Controls)
- **筛选器 (Filters)**：采用 iOS Segmented Control 样式，紧凑间距，非激活态低对比度，激活态白色底加微弱阴影。
- **输入区 (Composer)**：整合与单聊页面的输入框采用大圆角设计，右侧紧跟单图标发送按钮，整体类似 iMessage 或 Apple Notes 的底部交互。

## Orion v5.1 清单勾选
- [x] 侧栏精简：仅保留「导入」「主题」中文。
- [x] 导入页功能：URL (小红书/抖音/X)；pending/partial/failed 状态；重试/手动补全操作。
- [x] 主题页功能：筛选项 (全部/今日新进/不完整/失败)；无星标；钉住态不在列表展示。
- [x] 详情页功能：真实媒体 `media[]` 展示；完整度提示；仅在此处可进行钉住/取消钉住；回原帖 (arrow.up.right)。
- [x] 详情页视频态：摘要展示 + 抽取真实关键帧的 KeyframeStrip + 字幕展示；可读的引用芯片；去除 `.mp4` 扩展名。
- [x] 单聊场景：锚定当前 Item 快照（置于视图中）；可读引用芯片。
- [x] 整合场景：横向缩略条；超过软上限 20 的黄色警告文字提示；高品质排版的行程草案；续聊输入框。
- [x] 视觉全面改造：移除发现流、整片播放器；坚守已批产品模型。
