import { describe, expect, it } from "bun:test";
import { parseHTML } from "linkedom";
import { extractCandidates } from "./extract";
import { extractPlatformPost } from "./physical-reader";

function documentFor(html: string): Document {
  return parseHTML(html).document as unknown as Document;
}

describe("physical rendered-post reader", () => {
  it("reads the requested Zhihu answer and excludes comments", () => {
    const doc = documentFor(`<!doctype html><html><body>
      <h1 class="QuestionHeader-title">怎样设计可靠的网页读取器？</h1>
      <div class="AnswerItem ContentItem" name="123" data-zop='{"itemId":"123"}'>
        <div class="AnswerItem-authorInfo"><meta itemprop="name" content="测试作者"></div>
        <meta itemprop="dateCreated" content="2026-09-22">
        <div class="RichContent-inner"><p>正文第一段，应该被完整读取。</p><p>正文第二段，顺序也必须保留。</p>
          <div class="Comments-container"><p>评论污染不能进入正文。</p></div>
        </div>
      </div>
      <div class="AnswerItem ContentItem" name="999"><div class="RichContent-inner">另一个回答</div></div>
    </body></html>`);
    const result = extractPlatformPost(doc, "https://www.zhihu.com/question/1/answer/123");
    expect(result.platform).toBe("zhihu");
    expect(result.kind).toBe("answer");
    expect(result.title).toContain("可靠");
    expect(result.author).toBe("测试作者");
    expect(result.body).toContain("正文第一段");
    expect(result.body).toContain("正文第二段");
    expect(result.body).not.toContain("评论污染");
    expect(result.body).not.toContain("另一个回答");
  });

  it("keeps an external Hacker News link distinct from the discussion", () => {
    const doc = documentFor(`<!doctype html><html><head><title>Example | Hacker News</title></head><body>
      <img src="https://news.ycombinator.com/y18.svg" alt="site logo">
      <table class="fatitem"><tbody>
        <tr class="athing submission" id="42"><td class="title"><span class="titleline"><a href="https://example.com/story">A careful external story</a></span></td></tr>
        <tr><td class="subtext"><a class="hnuser">pg</a><span class="age">2 hours ago</span></td></tr>
      </tbody></table>
      <table class="comment-tree"><tr class="comtr"><td class="commtext">A long comment that is not the post.</td></tr></table>
    </body></html>`);
    const result = extractPlatformPost(doc, "https://news.ycombinator.com/item?id=42");
    expect(result.kind).toBe("external-link");
    expect(result.targetUrl).toBe("https://example.com/story");
    expect(result.body).toBe("");
    expect(result.isExternalLink).toBe(true);
    const candidates = extractCandidates(doc, { pageUrl: "https://news.ycombinator.com/item?id=42" });
    expect(candidates[0]?.thumbnail).toBeUndefined();
  });

  it("uses metadata only when a rendered microblog DOM is unavailable", () => {
    const doc = documentFor(`<!doctype html><html><head>
      <meta property="og:title" content="Alice (@alice.example)" />
      <meta property="og:description" content="This is the exact public status body." />
      <meta property="article:published_time" content="2026-09-22T10:00:00Z" />
    </head><body><div id="root"></div></body></html>`);
    const result = extractPlatformPost(doc, "https://mastodon.social/@alice/123");
    expect(result.kind).toBe("status");
    expect(result.author).toBe("Alice");
    expect(result.body).toBe("This is the exact public status body.");
    expect(result.evidenceSource).toBe("page-metadata");
  });

  it("extracts only the first Discourse topic post", () => {
    const doc = documentFor(`<!doctype html><html><body>
      <div id="topic-title"><h1><a class="fancy-title">A long guide</a></h1></div>
      <article class="topic-post" data-post-id="77">
        <div class="topic-meta-data"><div class="names"><span class="username"><a>author</a></span></div></div>
        <div class="post__contents"><div class="cooked"><p>Root post paragraph one.</p><p>Root post paragraph two.</p></div></div>
      </article>
      <article class="topic-post" data-post-id="78"><div class="cooked">Reply contamination.</div></article>
    </body></html>`);
    const result = extractPlatformPost(doc, "https://meta.discourse.org/t/a-long-guide/77");
    expect(result.platform).toBe("discourse");
    expect(result.body).toContain("Root post paragraph one");
    expect(result.body).not.toContain("Reply contamination");
  });

  it("refuses to turn a challenge page into post content", () => {
    const doc = documentFor(`<!doctype html><html><head><title>Access denied</title></head>
      <body><article><h1>Access denied</h1><p>Please complete the challenge to continue.</p></article></body></html>`);
    const result = extractPlatformPost(doc, "https://www.reddit.com/r/test/comments/1/x/");
    expect(result.kind).toBe("blocked");
    expect(result.blockedReason).toBeTruthy();
    expect(result.body).toBe("");
    const candidates = extractCandidates(doc, { pageUrl: "https://www.reddit.com/r/test/comments/1/x/" });
    expect(candidates).toHaveLength(0);
  });

  it("moves the full rendered body into the Latent page candidate", () => {
    const doc = documentFor(`<!doctype html><html><head>
      <meta property="og:title" content="Physical reader integration" />
      <meta property="og:description" content="Short summary" />
      <link rel="canonical" href="https://example.com/posts/physical" />
    </head><body><article><h1>Physical reader integration</h1>
      <div itemprop="articleBody"><p>First complete paragraph with enough detail for extraction.</p>
      <p>Second complete paragraph must survive beyond the short card summary.</p></div>
      <section id="comments"><p>This comment must be removed.</p></section>
    </article></body></html>`);
    const items = extractCandidates(doc, { pageUrl: "https://example.com/posts/physical" });
    const page = items.find((item) => item.url.includes("/posts/physical"));
    expect(page?.extractionMethod).toBe("physical-dom");
    expect(page?.textSnapshot).toContain("First complete paragraph");
    expect(page?.textSnapshot).toContain("Second complete paragraph");
    expect(page?.textSnapshot).not.toContain("comment must be removed");
    expect(page?.snippet?.length).toBeLessThanOrEqual(280);
  });

  it("recognizes data-post-body and does not leak an adjacent comment section", () => {
    const doc = documentFor(`<!doctype html><html><body>
      <article data-post><h1>Semantic post</h1><span data-author>Author</span>
        <div class="post-body" data-post-body><p>Visible body paragraph one.</p><p>Visible body paragraph two.</p></div>
        <section class="comments"><p>Adjacent comment must stay out.</p></section>
      </article>
    </body></html>`);
    const items = extractCandidates(doc, { pageUrl: "https://example.com/semantic-post" });
    expect(items[0]?.extractionMethod).toBe("physical-dom");
    expect(items[0]?.textSnapshot).toContain("Visible body paragraph two");
    expect(items[0]?.textSnapshot).not.toContain("Adjacent comment");

    const rollbackItems = extractCandidates(doc, {
      pageUrl: "https://example.com/semantic-post",
      usePhysicalReader: false,
    });
    expect(rollbackItems[0]?.extractionMethod).toBe("heuristic");
    expect(rollbackItems[0]?.textSnapshot).toBeUndefined();
  });

  it("remains bounded on comment-heavy pages", () => {
    const comments = Array.from({ length: 1_000 }, (_, index) =>
      `<div class="CommentItem"><p>Comment ${index} should not be read.</p></div>`).join("");
    const doc = documentFor(`<!doctype html><html><body><h1 class="QuestionHeader-title">Scale test</h1>
      <div class="AnswerItem ContentItem" name="123" data-zop='{"itemId":"123"}'><div class="RichContent-inner"><p>Only this body is relevant.</p>${comments}</div></div>
    </body></html>`);
    const started = performance.now();
    const result = extractPlatformPost(doc, "https://www.zhihu.com/question/1/answer/123");
    const durationMs = performance.now() - started;
    expect(result.body).toBe("Only this body is relevant.");
    expect(durationMs).toBeLessThan(1_000);
  });
});
