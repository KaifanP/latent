// @ts-nocheck
/*
 * Ported from the independently benchmarked algorithm-test reader.
 *
 * This file intentionally stays DOM-only and dependency-free. Its loose
 * typing mirrors browser page objects across real sites; the typed Latent
 * integration boundary lives in collect.ts and candidate.ts.
 */
/*
 * Platform-aware, DOM-only post extraction.
 *
 * This module deliberately has no Playwright/Node dependencies.  The exported
 * `extractPlatformPost(document, pageUrl)` function can be passed to
 * `page.evaluate` (or copied into another page-context bundle) and only uses
 * standard DOM APIs.  It is kept separate from reader.mjs so that the capture
 * loop can adopt it without changing the existing benchmark contract.
 *
 * The result has the following shape:
 * {
 *   platform, kind, title, author, publishedAt, publishedAtIso, body,
 *   targetUrl, isExternalLink, isSelfPost, blockedReason,
 *   confidence: { title, author, publishedAt, body }
 * }
 *
 * `body` is intentionally empty for a link post with no native body.  This is
 * preferable to treating a site header, link preview, or comments as content.
 */

const PLATFORM_NAMES = [
  "zhihu",
  "hacker-news",
  "lobsters",
  "reddit",
  "v2ex",
  "mastodon",
  "bluesky",
  "github",
  "discourse",
  "article"
];

const HOST_MATCHERS = Object.freeze({
  zhihu: /(^|\.)zhihu\.com$/i,
  "hacker-news": /(^|\.)news\.ycombinator\.com$/i,
  lobsters: /(^|\.)lobste\.rs$/i,
  reddit: /(^|\.)reddit\.com$|(^|\.)redd\.it$/i,
  v2ex: /(^|\.)v2ex\.com$/i,
  mastodon: /(^|\.)mastodon\.social$/i,
  bluesky: /(^|\.)bsky\.app$/i,
  github: /(^|\.)github\.com$/i,
  discourse: /(^|\.)discourse\.org$/i
});

// These selectors are intentionally mostly semantic/stable selectors.  CSS
// module hashes are included only as a last-resort fallback for pages that have
// no semantic marker in the rendered HTML.
export const PLATFORM_ADAPTERS = Object.freeze({
  zhihu: Object.freeze({
    platform: "zhihu",
    root: [
      ".AnswerItem[data-zop]",
      ".ContentItem.AnswerItem",
      '[itemtype="http://schema.org/Answer"]',
      '[itemtype$="/Answer"]'
    ],
    title: [
      ".QuestionHeader-title",
      '[data-zop-question] h1',
      'h1[itemprop="name"]',
      "h1"
    ],
    author: [
      '[itemprop="author"] meta[itemprop="name"]',
      '.AnswerItem-authorInfo meta[itemprop="name"]',
      ".AnswerItem-authorInfo .AuthorInfo-name a",
      ".AuthorInfo-name a",
      '[itemprop="author"] [itemprop="name"]',
      '.AnswerItem meta[itemprop="name"]'
    ],
    publishedAt: [
      '[itemprop="dateCreated"][content]',
      '[itemprop="datePublished"][content]',
      ".AnswerItem time[datetime]",
      ".AnswerItem time"
    ],
    body: [
      ".AnswerItem .RichContent-inner",
      '.AnswerItem [itemprop="text"]',
      ".AnswerItem .CopyrightRichText-richText",
      '[itemtype$="/Answer"] [itemprop="text"]'
    ],
    // Never use these nodes as answer body.  They may be descendants of an
    // AnswerItem after a comment drawer is opened.
    comments: [
      ".Comments-container",
      ".CommentItem",
      '[data-za-detail-view-path-module*="Comment"]',
      '[class*="CommentItem"]',
      '[class*="Comments"]'
    ],
    expand: [
      ".AnswerItem .ContentItem-expandButton",
      ".AnswerItem button.ContentItem-rightButton",
      ".RichContent-more",
      'button[aria-label*="全文"]'
    ]
  }),

  "hacker-news": Object.freeze({
    platform: "hacker-news",
    root: ["tr.athing.submission", "tr.athing[id]:not(.comtr)"],
    title: [".titleline > a", ".title > a.title", ".title a"],
    author: [".subtext .hnuser", ".subline .hnuser"],
    publishedAt: [".subtext .age", ".subline .age"],
    body: [".toptext"],
    comments: [".comment-tree", ".comtr", ".comment", ".commtext"],
    // HN's title link is the outbound URL for a link post and an item URL for
    // Ask/Show/self posts.
    target: [".titleline > a", ".title > a.title", ".title a"]
  }),

  lobsters: Object.freeze({
    platform: "lobsters",
    root: ["li.story[data-shortid]", "li.story", "#inside .story"],
    title: [
      ".details .link a.u-url",
      ".details .link a",
      '[role="heading"] a[href]'
    ],
    author: [
      ".byline a.user_is_author",
      ".byline a.u-author",
      '.byline a[href^="/~"]'
    ],
    publishedAt: [".byline time[datetime]", ".byline time"],
    // story_content is deliberately selected outside the comments list.  It
    // is empty for external links and contains the body for self-posts.
    body: ["main#inside > .story_content", ".story_content", ".story_text"],
    comments: [".comments", ".comment", ".comment_text"],
    target: [".details .link a.u-url", ".details .link a"]
  }),

  reddit: Object.freeze({
    platform: "reddit",
    root: [
      "shreddit-post[post-title]",
      "shreddit-post",
      '[data-testid="post-container"]',
      ".thing.link:not(.comment)",
      "article[data-testid=post-container]"
    ],
    title: [
      "[post-title]",
      '[data-testid="post-title"]',
      ".title > a.title",
      "h1"
    ],
    author: [
      "[author]",
      '[data-testid="post_author_link"]',
      ".tagline .author",
      ".author",
      '[rel="author"]'
    ],
    publishedAt: [
      "faceplate-timeago",
      '[data-testid="post_timestamp"]',
      "time[datetime]",
      "time"
    ],
    body: [
      '[slot="text-body"]',
      '[data-testid="post-container"] [data-click-id="text"]',
      ".usertext-body .md",
      ".thing.link .md",
      '[data-click-id="text"]'
    ],
    comments: [
      "shreddit-comment",
      ".commentarea",
      ".thing.comment",
      '[data-testid="comment"]',
      '[slot="comment"]'
    ],
    target: [
      "[content-href]",
      ".title > a.title",
      'a[data-click-id="title"]'
    ]
  }),

  v2ex: Object.freeze({
    platform: "v2ex",
    root: ["#Main > .box", "#Main .box", ".topic_content"],
    title: ["#Main .header h1", "#Main h1", "h1"],
    author: [
      "#Main .header small.gray a[href^=\"/member/\"]",
      ".topic_info a[href^=\"/member/\"]"
    ],
    publishedAt: [
      "#Main .header small.gray span[title]",
      "#Main .header small.gray span",
      ".topic_info span[title]"
    ],
    body: ["#Main .topic_content", ".topic_content"],
    comments: [".reply_content", "#Main .box:not(:first-child)"],
    mode: "v2ex"
  }),

  mastodon: Object.freeze({
    platform: "mastodon",
    root: [
      ".detailed-status__wrapper",
      ".detailed-status",
      "article.status",
      ".status__wrapper"
    ],
    author: [
      ".detailed-status__display-name .display-name__html",
      ".display-name__html",
      ".display-name strong"
    ],
    publishedAt: [
      ".detailed-status__datetime time[datetime]",
      ".detailed-status__datetime time",
      "time[datetime]",
      "time"
    ],
    body: [
      ".detailed-status .status__content__text",
      ".detailed-status .status__content",
      ".status__content__text",
      ".status__content"
    ],
    metadataAuthor: ['meta[property="og:title"]'],
    metadataPublishedAt: [
      'meta[property="og:published_time"]',
      'meta[property="article:published_time"]'
    ],
    metadataBody: ['meta[property="og:description"]'],
    comments: [
      ".status__prepend",
      ".status__action-bar",
      ".detailed-status__action-bar",
      ".status-card",
      ".media-gallery"
    ]
  }),

  bluesky: Object.freeze({
    platform: "bluesky",
    metadataAuthor: ['meta[property="og:title"]'],
    metadataPublishedAt: [
      'meta[name="twitter:value1"]',
      'meta[property="article:published_time"]'
    ],
    metadataBody: [
      'meta[property="og:description"]',
      'meta[name="description"]'
    ]
  }),

  github: Object.freeze({
    platform: "github",
    root: [
      '[data-testid="issue-viewer-issue-container"]',
      '[data-testid="issue-body"]',
      "#issue-body-viewer",
      ".js-command-palette-pull-body",
      ".js-issue-title"
    ],
    title: [
      '[data-testid="issue-title"]',
      '[data-testid="issue-title-sticky"]',
      ".js-issue-title",
      "h1"
    ],
    author: [
      '[data-testid="issue-body-header-author"]',
      ".js-command-palette-pull-body .author",
      '[itemprop="author"]',
      ".gh-header-meta .author"
    ],
    publishedAt: [
      '[data-testid="issue-body-header-link"]',
      ".js-command-palette-pull-body relative-time[datetime]",
      "relative-time[datetime]",
      "time[datetime]"
    ],
    body: [
      '[data-testid="issue-body-viewer"] .markdown-body',
      '[data-testid="issue-body"] .markdown-body',
      "#issue-body-viewer .markdown-body",
      ".js-command-palette-pull-body .js-comment-body",
      ".js-command-palette-pull-body .markdown-body",
      '[data-testid="issue-body-viewer"]',
      '[data-testid="issue-body"]'
    ],
    comments: [
      '[data-testid="issue-viewer-comments-container"]',
      '[data-testid="issue-timeline-container"]',
      '[data-testid*="comment"]',
      '[data-testid*="timeline"]',
      ".react-comments-container",
      ".js-comment-body"
    ],
    mode: "github"
  }),

  discourse: Object.freeze({
    platform: "discourse",
    root: ["article[data-post-id]", "article.topic-post", ".topic-post"],
    title: ["#topic-title h1 a.fancy-title", "#topic-title h1", ".topic-title h1", '[data-topic-title]', "h1"],
    author: [
      ".topic-meta-data .names .username a",
      ".topic-meta-data [data-user-card]",
      ".post-info .username a"
    ],
    publishedAt: [
      ".post-date .relative-date",
      ".relative-date",
      ".post-date",
      "time[datetime]"
    ],
    body: [".post__contents .cooked", ".cooked", ".post-content"],
    comments: [
      "article[data-post-id]:not(:first-of-type)",
      ".topic-post:not(:first-of-type)",
      ".discourse-automation"
    ],
    mode: "discourse"
  }),

  article: Object.freeze({
    platform: "article",
    root: [
      '[itemprop="articleBody"]',
      "[data-post]",
      "article",
      "main",
      '[role="main"]',
      ".article-body",
      ".article-content",
      ".entry-content",
      ".post-content",
      "body"
    ],
    title: [
      "h1",
      '[itemprop="headline"]',
      'meta[property="og:title"]',
      'meta[name="twitter:title"]'
    ],
    author: [
      '[itemprop="author"] meta[itemprop="name"]',
      '[itemprop="author"] [itemprop="name"]',
      '[rel="author"]',
      'meta[name="author"]',
      'meta[property="article:author"]'
    ],
    publishedAt: [
      'time[datetime]',
      '[itemprop="datePublished"][content]',
      '[itemprop="dateCreated"][content]',
      'meta[property="article:published_time"]'
    ],
    body: [
      '[itemprop="articleBody"]',
      "[data-post-body]",
      ".post-body",
      "article .article-body",
      "article .article-content",
      "article .entry-content",
      "article .post-content",
      ".article-body",
      ".article-content",
      ".entry-content",
      ".post-content"
    ],
    comments: [
      "#comments",
      ".comments",
      ".comment-list",
      '[class*="comment"]',
      '[id*="comment"]'
    ]
  })
});

const BODY_EXCLUSIONS = [
  "script",
  "style",
  "noscript",
  "template",
  "nav",
  "header",
  "footer",
  "aside",
  "form",
  "button",
  "[role=button]",
  "[aria-hidden=true]",
  "[hidden]",
  ".comments",
  ".comment",
  ".comment-list",
  ".commentarea",
  ".comment-tree",
  ".comtr",
  ".commtext",
  "shreddit-comment",
  '[class*="CommentItem"]',
  '[class*="Comments"]',
  '[id*="comment"]',
  '[id^="comments"]',
  '[data-testid="comments"]',
  '[data-testid="comment"]',
  '[data-testid="post-actions"]',
  '[data-testid="post-share"]',
  '[data-testid="post-comments"]',
  '[data-click-id="comments"]',
  '[slot="comment"]',
  ".reply",
  ".share",
  ".recommend",
  ".related",
  ".recommendations"
];

const BLOCKED_PATTERN = /(prove your humanity|complete the challenge|let us know you(?:'re| are) a real person|verify (?:that )?you(?:'re| are) human|checking your browser|just a moment|you(?:'ve| have) been blocked|cloudflare ray id|captcha|access denied|enable javascript to continue|log in to continue|sign in to continue|you must be logged in|请登录后继续|需要登录|请先登录|安全验证|人机验证)/i;

function asString(value) {
  return value == null ? "" : String(value);
}

function compactText(value) {
  return asString(value)
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function multilineText(value) {
  return asString(value)
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

function isElement(value) {
  return Boolean(value && typeof value.querySelector === "function");
}

function firstMatch(root, selectors) {
  if (!isElement(root)) return null;
  for (const selector of selectors || []) {
    try {
      // querySelector searches descendants only.  Several modern custom
      // elements (for example Reddit's <shreddit-post>) carry the field on
      // the root itself, so include an exact-root match first.
      if (root.matches?.(selector)) return root;
      const found = root.querySelector(selector);
      if (found) return found;
    } catch {
      // A host page can contain an invalid selector in a customization.  The
      // remaining fallbacks should still be useful.
    }
  }
  return null;
}

function allMatches(root, selectors) {
  if (!isElement(root)) return [];
  const out = [];
  for (const selector of selectors || []) {
    try {
      out.push(...root.querySelectorAll(selector));
    } catch {
      // Ignore one bad optional selector.
    }
  }
  return [...new Set(out)];
}

function readNodeValue(node, { preferAttribute = false, attribute = "" } = {}) {
  if (!node) return "";
  if (attribute) {
    const exact = node.getAttribute?.(attribute);
    if (exact) return compactText(exact);
  }
  const attrNames = [
    "content",
    "datetime",
    "dateTime",
    "title",
    "created-timestamp",
    "author",
    "post-title"
  ];
  const attrs = attrNames.map((name) => node.getAttribute?.(name)).filter(Boolean);
  const text = compactText(node.innerText || node.textContent);
  if (preferAttribute) return compactText(attrs[0] || text);
  return text || compactText(attrs[0]);
}

function readField(root, selectors, options = {}) {
  const node = firstMatch(root, selectors);
  return {
    node,
    value: readNodeValue(node, options),
    attrValue: compactText(
      node?.getAttribute?.("datetime") ||
      node?.getAttribute?.("content") ||
      node?.getAttribute?.("title") ||
      node?.getAttribute?.("created-timestamp") ||
      ""
    )
  };
}

function cloneWithoutExcludedNodes(element, extraExclusions = []) {
  if (!element || typeof element.cloneNode !== "function") return null;
  const clone = element.cloneNode(true);
  // Detached clones often lose the browser's layout-aware innerText rules.
  // Materialize <br> as newline text before reading so simple forum markup
  // (notably V2EX) keeps its paragraph boundaries.
  try {
    for (const br of clone.querySelectorAll("br")) {
      br.replaceWith(br.ownerDocument?.createTextNode?.("\n") || "\n");
    }
  } catch {
    // If a minimal DOM does not implement replaceWith, the plain text fallback
    // below still provides the content.
  }
  const selectors = [...BODY_EXCLUSIONS, ...extraExclusions];
  for (const node of allMatches(clone, selectors)) {
    try {
      node.remove();
    } catch {
      node.parentNode?.removeChild?.(node);
    }
  }
  return clone;
}

function textFromBody(element, extraExclusions = []) {
  const clone = cloneWithoutExcludedNodes(element, extraExclusions);
  if (!clone) return "";
  const blockTags = new Set(["ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "DIV", "DL", "FIELDSET", "FIGCAPTION", "FIGURE", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "MAIN", "OL", "P", "PRE", "SECTION", "TABLE", "UL"]);
  const segments = [];
  const walk = (container) => {
    let inline = "";
    const flush = () => {
      const text = compactText(inline);
      if (text) segments.push(text);
      inline = "";
    };
    for (const child of container.childNodes || []) {
      if (child.nodeType === 3) {
        const pieces = String(child.nodeValue || "").split(/\n+/);
        pieces.forEach((piece, index) => {
          inline += ` ${piece}`;
          if (index < pieces.length - 1) flush();
        });
        continue;
      }
      if (child.nodeType !== 1) continue;
      if (blockTags.has(child.tagName)) {
        flush();
        const hasNestedBlock = [...(child.children || [])].some((item) => blockTags.has(item.tagName));
        if (hasNestedBlock) walk(child);
        else {
          const text = compactText(child.textContent);
          if (text) segments.push(text);
        }
      } else {
        inline += ` ${child.textContent || ""}`;
      }
    }
    flush();
  };
  walk(clone);
  const ordered = segments.filter((text, index) => index === 0 || text !== segments[index - 1]);
  return ordered.length ? ordered.join("\n") : multilineText(clone.innerText || clone.textContent || "");
}

function currentPageUrl(doc, explicitUrl) {
  if (explicitUrl) return asString(explicitUrl);
  try {
    return asString(doc?.location?.href || doc?.baseURI || globalThis?.location?.href);
  } catch {
    return "";
  }
}

function parseUrl(value, base) {
  const raw = asString(value).trim();
  if (!raw) return null;
  try {
    return new URL(raw, base || undefined);
  } catch {
    return null;
  }
}

function normalizedHost(value, base) {
  const parsed = parseUrl(value, base);
  return parsed ? parsed.hostname.replace(/^www\./i, "").toLowerCase() : "";
}

function hostnameOf(value) {
  return normalizedHost(value, "https://example.invalid");
}

export function detectPlatform(value) {
  const host = normalizedHost(value);
  if (HOST_MATCHERS.zhihu.test(host)) return "zhihu";
  if (HOST_MATCHERS["hacker-news"].test(host)) return "hacker-news";
  if (HOST_MATCHERS.lobsters.test(host)) return "lobsters";
  if (HOST_MATCHERS.reddit.test(host)) return "reddit";
  if (HOST_MATCHERS.v2ex.test(host)) return "v2ex";
  if (HOST_MATCHERS.mastodon.test(host)) return "mastodon";
  if (HOST_MATCHERS.bluesky.test(host)) return "bluesky";
  if (HOST_MATCHERS.github.test(host)) return "github";
  if (HOST_MATCHERS.discourse.test(host)) return "discourse";
  return "article";
}

export function getPlatformAdapter(value) {
  return PLATFORM_ADAPTERS[detectPlatform(value)] || PLATFORM_ADAPTERS.article;
}

function isSameHost(value, expected, base) {
  const host = normalizedHost(value, base);
  return Boolean(host && host === normalizedHost(expected, base));
}

function urlString(node, base) {
  if (!node) return "";
  const raw =
    node.getAttribute?.("content-href") ||
    node.getAttribute?.("href") ||
    node.getAttribute?.("permalink") ||
    "";
  const parsed = parseUrl(raw, base);
  return parsed ? parsed.href : raw;
}

function findRoot(doc, selectors, predicate) {
  const candidates = allMatches(doc, selectors);
  if (typeof predicate === "function") {
    const preferred = candidates.find(predicate);
    if (preferred) return preferred;
  }
  return candidates[0] || null;
}

function itemIdFromUrl(url, pattern) {
  const match = asString(url).match(pattern);
  return match ? match[1] : "";
}

function stripPageSuffix(value, suffix) {
  const text = compactText(value);
  if (!text) return "";
  return suffix && text.endsWith(suffix)
    ? text.slice(0, -suffix.length).trim()
    : text;
}

function baseResult(platform, pageUrl) {
  return {
    platform,
    kind: "unknown",
    title: "",
    author: "",
    publishedAt: "",
    publishedAtIso: "",
    body: "",
    targetUrl: "",
    isExternalLink: false,
    isSelfPost: false,
    blockedReason: null,
    evidenceSource: "visible-dom",
    sourceUrl: pageUrl,
    confidence: { title: 0, author: 0, publishedAt: 0, body: 0 }
  };
}

function finalize(result, { doc, bodyNode, titleNode, authorNode, timeNode } = {}) {
  result.title = compactText(result.title);
  result.author = compactText(result.author);
  result.publishedAt = compactText(result.publishedAt);
  result.publishedAtIso = compactText(result.publishedAtIso);
  result.body = multilineText(result.body);
  result.targetUrl = compactText(result.targetUrl);

  const pageText = compactText(doc?.body?.innerText || doc?.body?.textContent);
  const blockedCandidate = pageText.match(BLOCKED_PATTERN)?.[0] || null;
  // Login/captcha strings can be present in hidden dialogs even on a fully
  // readable page (notably Zhihu and Discourse).  Treat them as a block only
  // when no post body/root was found and the result is not an intentional
  // external-link-without-body case.
  result.blockedReason ||= blockedCandidate && !result.body && !result.isSelfPost && !result.isExternalLink
    ? blockedCandidate
    : null;
  if (result.blockedReason) {
    // Challenge text is not a post body.  Keep a visible title only when it is
    // useful for diagnostics, but do not claim a successful reading.
    result.body = "";
    result.kind = "blocked";
    result.isExternalLink = false;
    result.isSelfPost = false;
  }

  result.confidence = {
    title: result.title ? (titleNode ? 1 : 0.65) : 0,
    author: result.author ? (authorNode ? 1 : 0.6) : 0,
    publishedAt: result.publishedAt ? (timeNode ? 1 : 0.6) : 0,
    body: result.body ? (bodyNode ? 1 : 0.55) : result.isExternalLink ? 0.9 : 0
  };
  return result;
}

function extractZhihu(doc, pageUrl) {
  const adapter = PLATFORM_ADAPTERS.zhihu;
  const answerId = itemIdFromUrl(pageUrl, /\/answer\/(\d+)/i);
  const root = findRoot(doc, adapter.root, (node) => {
    if (!answerId) return false;
    if (node.getAttribute?.("name") === answerId) return true;
    return asString(node.getAttribute?.("data-zop")).includes(answerId);
  });
  const out = baseResult("zhihu", pageUrl);
  const titleField = readField(doc, adapter.title);
  const bodyField = root ? readField(root, adapter.body) : { node: null, value: "", attrValue: "" };
  const authorField = root
    ? readField(root, adapter.author, { preferAttribute: true })
    : { node: null, value: "", attrValue: "" };
  const timeField = root
    ? readField(root, adapter.publishedAt, { preferAttribute: true })
    : { node: null, value: "", attrValue: "" };

  out.kind = root ? "answer" : "question";
  out.title = titleField.value || stripPageSuffix(doc?.title, "- 知乎");
  out.author = authorField.value;
  out.publishedAt = timeField.value;
  out.publishedAtIso = timeField.attrValue;
  out.body = bodyField.node ? textFromBody(bodyField.node, adapter.comments) : "";
  out.isSelfPost = Boolean(root || out.body);
  return finalize(out, {
    doc,
    bodyNode: bodyField.node,
    titleNode: titleField.node,
    authorNode: authorField.node,
    timeNode: timeField.node
  });
}

function extractHackerNews(doc, pageUrl) {
  const adapter = PLATFORM_ADAPTERS["hacker-news"];
  const storyId = itemIdFromUrl(pageUrl, /[?&]id=(\d+)/i);
  const root = findRoot(doc, adapter.root, (node) => !storyId || node.id === storyId);
  const out = baseResult("hacker-news", pageUrl);
  const scope = root?.closest?.("table.fatitem") || root?.parentElement || root;
  const titleField = root ? readField(root, adapter.title) : { node: null, value: "", attrValue: "" };
  const authorField = scope
    ? readField(scope, adapter.author)
    : { node: null, value: "", attrValue: "" };
  const timeField = scope
    ? readField(scope, adapter.publishedAt)
    : { node: null, value: "", attrValue: "" };
  const bodyField = scope
    ? readField(scope, adapter.body)
    : { node: null, value: "", attrValue: "" };
  const targetNode = root ? firstMatch(root, adapter.target) : null;
  const targetUrl = urlString(targetNode, pageUrl);
  const external = Boolean(targetUrl && !isSameHost(targetUrl, "news.ycombinator.com", pageUrl));

  out.kind = external ? (bodyField.node && bodyField.value ? "self-post-with-link" : "external-link") : "self-post";
  out.title = titleField.value || stripPageSuffix(doc?.title, "| Hacker News");
  out.author = authorField.value;
  out.publishedAt = timeField.value;
  out.publishedAtIso = timeField.attrValue;
  out.body = bodyField.node ? textFromBody(bodyField.node, adapter.comments) : "";
  out.targetUrl = targetUrl;
  out.isExternalLink = external;
  out.isSelfPost = !external && Boolean(root);
  return finalize(out, {
    doc,
    bodyNode: bodyField.node,
    titleNode: titleField.node,
    authorNode: authorField.node,
    timeNode: timeField.node
  });
}

function extractLobsters(doc, pageUrl) {
  const adapter = PLATFORM_ADAPTERS.lobsters;
  const storyId = itemIdFromUrl(pageUrl, /\/s\/([a-z0-9]+)/i);
  const root = findRoot(doc, adapter.root, (node) => !storyId || node.getAttribute?.("data-shortid") === storyId || node.id === `story_${storyId}`);
  const out = baseResult("lobsters", pageUrl);
  const titleField = root ? readField(root, adapter.title) : { node: null, value: "", attrValue: "" };
  const authorField = root ? readField(root, adapter.author) : { node: null, value: "", attrValue: "" };
  const timeField = root ? readField(root, adapter.publishedAt) : { node: null, value: "", attrValue: "" };
  const bodyField = readField(doc, adapter.body);
  const targetNode = root ? firstMatch(root, adapter.target) : null;
  const targetUrl = urlString(targetNode, pageUrl);
  const external = Boolean(targetUrl && !isSameHost(targetUrl, "lobste.rs", pageUrl));

  out.kind = external && !bodyField.value ? "external-link" : "self-post";
  out.title = titleField.value || stripPageSuffix(doc?.title, "| Lobsters");
  out.author = authorField.value;
  out.publishedAt = timeField.value;
  out.publishedAtIso = timeField.attrValue;
  out.body = bodyField.node ? textFromBody(bodyField.node, adapter.comments) : "";
  out.targetUrl = targetUrl;
  out.isExternalLink = external && !out.body;
  out.isSelfPost = !out.isExternalLink && Boolean(root);
  return finalize(out, {
    doc,
    bodyNode: bodyField.node,
    titleNode: titleField.node,
    authorNode: authorField.node,
    timeNode: timeField.node
  });
}

function extractReddit(doc, pageUrl) {
  const adapter = PLATFORM_ADAPTERS.reddit;
  const root = findRoot(doc, adapter.root, (node) => {
    const title = node.getAttribute?.("post-title");
    return Boolean(title || node.matches?.(".thing.link:not(.comment)"));
  });
  const out = baseResult("reddit", pageUrl);
  const titleField = root
    ? readField(root, adapter.title, { preferAttribute: true, attribute: "post-title" })
    : readField(doc, adapter.title, { preferAttribute: true, attribute: "post-title" });
  const authorField = root
    ? readField(root, adapter.author, { preferAttribute: true, attribute: "author" })
    : { node: null, value: "", attrValue: "" };
  const timeField = root
    ? readField(root, adapter.publishedAt)
    : readField(doc, adapter.publishedAt);
  const bodyField = root
    ? readField(root, adapter.body)
    : { node: null, value: "", attrValue: "" };
  const targetNode = root ? firstMatch(root, adapter.target) : null;
  const targetUrl = urlString(targetNode, pageUrl);
  const external = Boolean(targetUrl && !isSameHost(targetUrl, "reddit.com", pageUrl) && !isSameHost(targetUrl, "redd.it", pageUrl));

  out.title = titleField.value || stripPageSuffix(doc?.title, " | Reddit");
  out.author = authorField.value;
  out.publishedAt = timeField.value;
  out.publishedAtIso = timeField.attrValue;
  out.body = bodyField.node ? textFromBody(bodyField.node, adapter.comments) : "";
  out.targetUrl = targetUrl;
  out.isExternalLink = external && !out.body;
  out.isSelfPost = !out.isExternalLink && Boolean(root || out.body);
  out.kind = out.isExternalLink ? "external-link" : "self-post";
  return finalize(out, {
    doc,
    bodyNode: bodyField.node,
    titleNode: titleField.node,
    authorNode: authorField.node,
    timeNode: timeField.node
  });
}

function extractV2ex(doc, pageUrl) {
  const adapter = PLATFORM_ADAPTERS.v2ex;
  const root = firstMatch(doc, adapter.root);
  const out = baseResult("v2ex", pageUrl);
  const titleField = readField(root || doc, adapter.title);
  const authorField = readField(root || doc, adapter.author);
  const timeField = readField(root || doc, adapter.publishedAt);
  const bodyField = readField(root || doc, adapter.body);

  out.kind = "topic";
  out.title = titleField.value;
  out.author = authorField.value;
  out.publishedAt = timeField.value;
  out.publishedAtIso = timeField.attrValue;
  out.body = bodyField.node ? textFromBody(bodyField.node, adapter.comments) : "";
  out.targetUrl = pageUrl;
  out.isSelfPost = Boolean(out.body || root);
  return finalize(out, {
    doc,
    bodyNode: bodyField.node,
    titleNode: titleField.node,
    authorNode: authorField.node,
    timeNode: timeField.node
  });
}

function extractMastodon(doc, pageUrl) {
  const adapter = PLATFORM_ADAPTERS.mastodon;
  const root = firstMatch(doc, adapter.root);
  const out = baseResult("mastodon", pageUrl);
  const visibleAuthor = root ? readField(root, adapter.author) : { node: null, value: "", attrValue: "" };
  const visibleTime = root ? readField(root, adapter.publishedAt) : { node: null, value: "", attrValue: "" };
  const visibleBody = root ? readField(root, adapter.body) : { node: null, value: "", attrValue: "" };
  const metadataAuthor = readField(doc, adapter.metadataAuthor, { preferAttribute: true });
  const metadataTime = readField(doc, adapter.metadataPublishedAt, { preferAttribute: true });
  const metadataBody = readField(doc, adapter.metadataBody, { preferAttribute: true });
  const authorField = visibleAuthor.value ? visibleAuthor : metadataAuthor;
  const timeField = visibleTime.value ? visibleTime : metadataTime;
  const bodyField = visibleBody.value ? visibleBody : metadataBody;
  const bodyFromVisibleDom = bodyField.node === visibleBody.node && Boolean(visibleBody.node);

  out.kind = "status";
  // Microblog statuses do not have a separate title.  Keeping this empty is
  // more truthful than copying the first sentence or the browser-tab label.
  out.title = "";
  out.author = authorField === metadataAuthor
    ? authorField.value.replace(/\s*\([^)]*\)\s*$/, "")
    : authorField.value;
  out.publishedAt = timeField.value;
  out.publishedAtIso = timeField.attrValue;
  out.body = bodyFromVisibleDom
    ? textFromBody(bodyField.node, adapter.comments)
    : bodyField.value;
  out.evidenceSource = bodyFromVisibleDom ? "visible-dom" : "page-metadata";
  out.targetUrl = pageUrl;
  out.isSelfPost = Boolean(out.body);
  return finalize(out, {
    doc,
    bodyNode: bodyField.node,
    titleNode: null,
    authorNode: authorField.node,
    timeNode: timeField.node
  });
}

function extractBluesky(doc, pageUrl) {
  const adapter = PLATFORM_ADAPTERS.bluesky;
  const out = baseResult("bluesky", pageUrl);
  const authorField = readField(doc, adapter.metadataAuthor, { preferAttribute: true });
  const timeField = readField(doc, adapter.metadataPublishedAt, { preferAttribute: true });
  const bodyField = readField(doc, adapter.metadataBody, { preferAttribute: true });

  out.kind = "status";
  out.title = "";
  out.author = authorField.value.replace(/\s*\([^)]*\)\s*$/, "");
  out.publishedAt = timeField.value;
  out.publishedAtIso = timeField.attrValue;
  out.body = bodyField.value.replace(
    /\s+https?:\/\/\S+\.(?:gif|jpe?g|png|webp|avif|mp4|webm)(?:\?\S*)?$/i,
    ""
  );
  out.targetUrl = pageUrl;
  out.isSelfPost = Boolean(out.body);
  out.evidenceSource = "page-metadata";
  return finalize(out, {
    doc,
    bodyNode: bodyField.node,
    titleNode: null,
    authorNode: authorField.node,
    timeNode: timeField.node
  });
}

function extractGithub(doc, pageUrl) {
  const adapter = PLATFORM_ADAPTERS.github;
  const root = firstMatch(doc, adapter.root);
  const out = baseResult("github", pageUrl);
  const titleField = readField(doc, adapter.title);
  const authorField = readField(root || doc, adapter.author);
  const timeField = readField(root || doc, adapter.publishedAt);
  const bodyField = readField(root || doc, adapter.body);

  out.kind = /\/pull\/\d+(?:[/?#]|$)/i.test(pageUrl) ? "pull-request" : "issue";
  out.title = titleField.value || stripPageSuffix(doc?.title, "");
  out.author = authorField.node?.getAttribute?.("href")?.match(/^\/([^/]+)\/?$/)?.[1] || authorField.value;
  out.publishedAt = timeField.value.replace(/^on\s+/i, "");
  out.publishedAtIso = timeField.attrValue;
  out.body = bodyField.node ? textFromBody(bodyField.node, adapter.comments) : "";
  out.targetUrl = pageUrl;
  out.isSelfPost = Boolean(out.body || root);
  return finalize(out, {
    doc,
    bodyNode: bodyField.node,
    titleNode: titleField.node,
    authorNode: authorField.node,
    timeNode: timeField.node
  });
}

function extractDiscourse(doc, pageUrl) {
  const adapter = PLATFORM_ADAPTERS.discourse;
  const postId = itemIdFromUrl(pageUrl, /\/t\/(?:[^/]+\/)?(\d+)(?:[/?#]|$)/i);
  const root = findRoot(doc, adapter.root, (node) => !postId || node.getAttribute?.("data-post-id") === postId || node.id === `post_${postId}`);
  const out = baseResult("discourse", pageUrl);
  // The topic title is outside the article; querying the article first would
  // incorrectly return an h1 that is merely a heading inside the post body.
  let titleNode = firstMatch(doc, ["#topic-title h1 a.fancy-title", "#topic-title h1", ".topic-title h1", '[data-topic-title]']);
  if (!titleNode) {
    const headings = allMatches(doc, ["h1"]);
    titleNode = headings.find((node) => !node.closest?.("article")) || headings[0] || null;
  }
  const titleField = {
    node: titleNode,
    value: readNodeValue(titleNode),
    attrValue: ""
  };
  const authorField = root ? readField(root, adapter.author) : { node: null, value: "", attrValue: "" };
  const timeField = root ? readField(root, adapter.publishedAt) : { node: null, value: "", attrValue: "" };
  const bodyField = root ? readField(root, adapter.body) : { node: null, value: "", attrValue: "" };

  out.kind = "topic";
  out.title = titleField.value;
  out.author = authorField.value;
  out.publishedAt = timeField.value;
  out.publishedAtIso = timeField.attrValue;
  out.body = bodyField.node ? textFromBody(bodyField.node, adapter.comments) : "";
  out.targetUrl = pageUrl;
  out.isSelfPost = Boolean(out.body || root);
  return finalize(out, {
    doc,
    bodyNode: bodyField.node,
    titleNode: titleField.node,
    authorNode: authorField.node,
    timeNode: timeField.node
  });
}

function extractArticle(doc, pageUrl) {
  const adapter = PLATFORM_ADAPTERS.article;
  const bodyNode = firstMatch(doc, adapter.body);
  const root = bodyNode?.closest?.("article,main,[role=main]") || bodyNode || firstMatch(doc, adapter.root) || doc?.body;
  const titleField = readField(root || doc, adapter.title);
  const authorField = readField(root || doc, adapter.author, { preferAttribute: true });
  const timeField = readField(root || doc, adapter.publishedAt, { preferAttribute: true });
  const out = baseResult("article", pageUrl);
  out.kind = "article";
  out.title = titleField.value || stripPageSuffix(doc?.title, "");
  out.author = authorField.value;
  out.publishedAt = timeField.value;
  out.publishedAtIso = timeField.attrValue;
  out.body = bodyNode ? textFromBody(bodyNode, adapter.comments) : "";

  // Generic pages do not have a reliable post-link convention.  Only expose a
  // target URL when the page explicitly declares one; never turn the first nav
  // link into an article target.
  const canonical = doc?.querySelector?.('link[rel="canonical"]')?.getAttribute?.("href") || "";
  out.targetUrl = parseUrl(canonical, pageUrl)?.href || "";
  out.isExternalLink = Boolean(!out.body && out.targetUrl && !isSameHost(out.targetUrl, pageUrl, pageUrl));
  out.isSelfPost = Boolean(out.body);
  return finalize(out, {
    doc,
    bodyNode,
    titleNode: titleField.node,
    authorNode: authorField.node,
    timeNode: timeField.node
  });
}

export function extractPlatformPost(doc, pageUrl) {
  if (!doc || typeof doc.querySelector !== "function") {
    throw new TypeError("extractPlatformPost expects a Document-like page-context object.");
  }
  const resolvedUrl = currentPageUrl(doc, pageUrl);
  let platform = detectPlatform(resolvedUrl);
  // A Discourse instance can live on any custom host.  Its post semantics are
  // distinctive enough to detect from the rendered DOM without weakening the
  // generic article fallback for ordinary pages.
  if (
    platform === "article" &&
    doc.querySelector?.('article[data-post-id], article.topic-post, .topic-post')
  ) {
    platform = "discourse";
  }
  if (
    platform === "article" &&
    doc.querySelector?.([
      ".detailed-status__wrapper",
      ".detailed-status",
      'meta[property="og:site_name"][content="Mastodon" i]',
      'meta[name="application-name"][content*="Mastodon" i]'
    ].join(","))
  ) {
    platform = "mastodon";
  }
  if (platform === "zhihu") return extractZhihu(doc, resolvedUrl);
  if (platform === "hacker-news") return extractHackerNews(doc, resolvedUrl);
  if (platform === "lobsters") return extractLobsters(doc, resolvedUrl);
  if (platform === "reddit") return extractReddit(doc, resolvedUrl);
  if (platform === "v2ex") return extractV2ex(doc, resolvedUrl);
  if (platform === "mastodon") return extractMastodon(doc, resolvedUrl);
  if (platform === "bluesky") return extractBluesky(doc, resolvedUrl);
  if (platform === "github") return extractGithub(doc, resolvedUrl);
  if (platform === "discourse") return extractDiscourse(doc, resolvedUrl);
  return extractArticle(doc, resolvedUrl);
}

// Short aliases make the adapter convenient to call from an existing
// `page.evaluate` wrapper without coupling the reader to one function name.
export const extractPost = extractPlatformPost;
export const extractReadablePost = extractPlatformPost;
