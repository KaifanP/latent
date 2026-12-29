import { describe, expect, it } from "bun:test";
import { parseHTML } from "linkedom";
import { extractCandidates, extractFromHtml } from "./extract";
import { detectPlatform, inferMediaType, inferSourceLabel } from "./platforms";

function parseHtml(html: string): Document {
  return parseHTML(html).document as unknown as Document;
}

const GENERIC_ARTICLE = `<!doctype html>
<html>
  <head>
    <title>负空间与网格 · 排版笔记</title>
    <meta property="og:title" content="现代排版中的负空间艺术" />
    <meta property="og:description" content="探讨字体行距与页面留白如何引导视觉流向。" />
    <meta property="og:image" content="/cover.jpg" />
    <meta property="og:type" content="article" />
    <link rel="canonical" href="https://example.com/posts/negative-space" />
  </head>
  <body>
    <header><a href="/login">登录</a></header>
    <main>
      <article>
        <h1>现代排版中的负空间艺术</h1>
        <p>探讨字体行距与页面留白如何引导视觉流向，建立纯粹的秩序感。这是正文第一段，需要足够长以便抽取摘要。</p>
      </article>
    </main>
  </body>
</html>`;

const XHS_FEED = `<!doctype html>
<html>
  <head><title>小红书</title></head>
  <body>
    <section class="note-item">
      <a href="/explore/note_tokyo_rain">
        <img src="https://img.xiaohongshu.com/tokyo.jpg" alt="雨夜东京街头" />
        <div class="title">雨夜东京街头摄影志</div>
        <div class="author">Koma Vision</div>
      </a>
    </section>
    <section class="note-item" data-note-id="note_film_800t">
      <a href="/discovery/item/note_film_800t">
        <img src="https://img.xiaohongshu.com/film.jpg" alt="胶片色彩" />
        <div class="title">Cinestill 800T 高光晕染</div>
      </a>
    </section>
    <nav><a href="/explore/">发现</a></nav>
  </body>
</html>`;

const DOUYIN_FEED = `<!doctype html>
<html>
  <head><title>抖音</title></head>
  <body>
    <div data-e2e="feed-item">
      <a href="/video/7123456789">
        <img src="https://p3.douyincdn.com/thumb1.jpg" alt="" />
        <p data-e2e="video-desc">城市夜景延时摄影教程</p>
        <span data-e2e="video-author-name">Light Lab</span>
      </a>
    </div>
    <div data-e2e="user-post-item">
      <a href="https://www.douyin.com/video/7987654321">
        <p data-e2e="video-desc">ACES 调色节点拓扑入门</p>
      </a>
    </div>
  </body>
</html>`;

describe("extractCandidates", () => {
  it("builds a page candidate from OG / article heuristics", () => {
    const items = extractFromHtml(GENERIC_ARTICLE, "https://example.com/posts/negative-space", {
      parseHtml,
    });
    expect(items.length).toBeGreaterThan(0);
    const page = items.find((item) => item.url.includes("negative-space"));
    expect(page).toBeDefined();
    expect(page?.title).toContain("负空间");
    expect(page?.snippet).toBeDefined();
    expect(page?.thumbnail).toBe("https://example.com/cover.jpg");
    expect(page?.mediaType).toBe("article");
    expect(page?.id).toMatch(/^cand_/);
  });

  it("extracts 小红书 note cards", () => {
    const items = extractCandidates(XHS_FEED, {
      pageUrl: "https://www.xiaohongshu.com/explore",
      parseHtml,
    });
    const notes = items.filter(
      (item) =>
        item.source === "小红书" &&
        (item.url.includes("/explore/") || item.url.includes("/discovery/")),
    );
    expect(items.some((item) => item.title.includes("东京"))).toBe(true);
    expect(items.some((item) => item.title.includes("800T"))).toBe(true);
    expect(items.every((item) => item.id && item.url.startsWith("http"))).toBe(true);
    expect(notes.length).toBeGreaterThanOrEqual(2);
  });

  it("extracts 抖音 video cards as video mediaType", () => {
    const items = extractCandidates(DOUYIN_FEED, {
      pageUrl: "https://www.douyin.com/",
      parseHtml,
    });
    const videos = items.filter((item) => item.url.includes("/video/"));
    expect(videos.length).toBeGreaterThanOrEqual(2);
    expect(videos.every((item) => item.mediaType === "video")).toBe(true);
    expect(videos.every((item) => item.source === "抖音")).toBe(true);
    expect(videos.some((item) => item.title.includes("延时"))).toBe(true);
  });

  it("dedupes the same URL from page + card collectors", () => {
    const html = `<!doctype html><html><head>
      <meta property="og:title" content="同一篇文章" />
      <link rel="canonical" href="https://sspai.com/post/123" />
    </head><body><main>
      <article><h1>同一篇文章</h1><a href="https://sspai.com/post/123">阅读</a>
      <p>正文摘要需要超过十二个字才会被收录进 snippet 候选。</p>
      </article>
    </main></body></html>`;
    const items = extractFromHtml(html, "https://sspai.com/post/123", { parseHtml });
    const matches = items.filter((item) => item.url.replace(/\/$/, "").endsWith("/post/123"));
    expect(matches.length).toBe(1);
    expect(matches[0].source).toBe("少数派");
  });
});

describe("platform helpers", () => {
  it("labels hosts and media types", () => {
    expect(detectPlatform("https://www.xiaohongshu.com/explore/a")).toBe("xiaohongshu");
    expect(inferSourceLabel("https://xhslink.com/abc")).toBe("小红书");
    expect(inferMediaType("https://www.douyin.com/video/1", "douyin")).toBe("video");
    expect(inferMediaType("https://example.com/a", "generic", "article")).toBe("article");
  });
});
