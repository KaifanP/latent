import { Link } from "react-router";
import { LLM_UNAVAILABLE_COPY, useCapabilities } from "@/lib/use-capabilities";

const pathSteps = [
  {
    index: "05",
    title: "在网页上拾起",
    body: "安装并固定扩展后，在正在看的网页打开拾映悬浮球，确认想留下的内容并入库。成功后可以直接打开刚收下的那一条。",
  },
  {
    index: "06",
    title: "在收件箱看它落下",
    body: "也可以直接粘贴链接。不完整的内容会标出缺的是图片、正文还是别的，并能连续补全。",
  },
  {
    index: "07",
    title: "在书架看清",
    body: "点「选择」或长按，把已经可以阅读的内容放进工作台。还不完整的留在收件箱。",
  },
  {
    index: "08",
    title: "到工作台织在一起",
    body: "一条材料也会留在工作台里。两条之后可以生成带来源的材料摘要。初稿按规则整理；对话可用时再继续分析共同点和差异。",
  },
] as const;

const steps = [
  {
    index: "01",
    title: "安装扩展",
    body: "在 Chrome 地址栏输入 chrome://extensions/，打开开发者模式，选择「加载已解压的扩展程序」，选择 latent-extension/dist。若没有 dist，请先在扩展目录运行 bun run build，或向工作室提供者索取安装包。",
  },
  {
    index: "02",
    title: "固定到工具栏",
    body: "点拼图图标，把拾映固定在工具栏上。之后从弹窗就能打开连接设置。",
  },
  {
    index: "03",
    title: "连接到拾映",
    body: "点击工具栏拾映图标，确认服务连接地址（本地默认 http://127.0.0.1:3000/api）。工作室网页地址由服务提供，本地默认 5173；若网页运行在其他端口，请填写实际地址。按需填写邀请码，保存并检测，看到「已连接」后再继续；失败时在同一弹窗修正地址或邀请码并重试。",
  },
  {
    index: "04",
    title: "允许在网页上显示",
    body: "打开想收下内容的网页，再从工具栏弹窗允许当前站点显示拾映。每个站点单独授权，服务连接权限与网页读取分开。也可以暂停当前站点，或改成只在点击后读取。",
  },
] as const;

export function TrialPage() {
  const capabilities = useCapabilities();
  const studioReady = capabilities.isSuccess;
  const llmReady = capabilities.data?.llm === true;

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <header className="blur-nav sticky top-0 z-10">
        <div className="w-full max-w-3xl px-5 py-4 sm:px-8">
          <h2 className="title text-[34px] font-semibold text-text-main">试用说明</h2>
        </div>
      </header>
      <div className="w-full max-w-3xl px-5 py-8 sm:px-8 sm:py-10">
        <div className="widget widget-lg widget-enter mb-3">
          <p className="widget-kicker">拾映</p>
          <h1 className="title mt-2 text-[40px] font-semibold text-text-main">
            从拾起，到看清
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-text-secondary">
            把网上的东西，收成自己的东西。按下面的清单完成第一次连接。
          </p>
        </div>

        <ol className="grid gap-3 sm:grid-cols-2">
          {[...steps, ...pathSteps].map((step, index) => (
            <li
              key={step.title}
              className="widget widget-lg widget-enter"
              style={{ animationDelay: `${index * 40}ms` }}
            >
              <span className="widget-value text-accent/80">{step.index}</span>
              <h3 className="title mt-4 text-[20px] font-semibold text-text-main">{step.title}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-text-secondary">{step.body}</p>
            </li>
          ))}
        </ol>

        <div className="widget widget-md mt-3 space-y-2">
          <p className="widget-kicker">现在的状态</p>
          <p className="text-sm text-text-main">
            工作室：{capabilities.isLoading ? "正在确认…" : studioReady ? "已连通" : "暂时连不上"}
          </p>
          <p className="text-sm text-text-main">
            对话和继续修改：{capabilities.isLoading ? "正在确认…" : llmReady ? "可用" : "暂不可用"}
          </p>
          {!capabilities.isLoading && !llmReady && (
            <p className="text-[13px] leading-relaxed text-text-secondary">{LLM_UNAVAILABLE_COPY}</p>
          )}
          <p className="text-[13px] leading-relaxed text-text-secondary">
            页面打开后只在本机识别候选。只有你确认入库，才会送出链接、标题、摘要、正文片段和媒体证据。
          </p>
        </div>

        <div className="mt-5 flex items-center gap-4">
          <Link to="/import" className="primary-button px-5">
            去收件箱
          </Link>
          <Link
            to="/topics"
            className="text-button"
          >
            浏览书架
          </Link>
        </div>
      </div>
    </main>
  );
}
