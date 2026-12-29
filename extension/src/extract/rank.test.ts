import { describe, expect, it } from "bun:test";
import type { CandidateItem } from "@/types/candidate";
import { rankCandidates, scoreCandidate, type RankInput } from "./rank";

function item(partial: Partial<CandidateItem> & Pick<CandidateItem, "id" | "title" | "url">): CandidateItem {
  return partial;
}

function entry(
  overrides: Partial<RankInput> & { item: CandidateItem },
): RankInput {
  return {
    inViewport: false,
    inMain: false,
    inNav: false,
    isPage: false,
    ...overrides,
  };
}

describe("rankCandidates", () => {
  it("prefers the current page, then viewport + main content", () => {
    const nav: CandidateItem = item({
      id: "nav",
      title: "登录入口文案比较长",
      url: "https://example.com/login-help",
    });
    const card: CandidateItem = item({
      id: "card",
      title: "侧栏相关阅读标题",
      url: "https://example.com/related",
      snippet: "not in view",
    });
    const visible: CandidateItem = item({
      id: "visible",
      title: "视口内主栏文章标题",
      url: "https://example.com/main-piece",
      snippet: "hello",
      thumbnail: "https://example.com/a.jpg",
    });
    const page: CandidateItem = item({
      id: "page",
      title: "当前页文章",
      url: "https://example.com/current",
      snippet: "og desc",
    });

    const ranked = rankCandidates([
      entry({ item: nav, inNav: true }),
      entry({ item: card }),
      entry({ item: visible, inViewport: true, inMain: true }),
      entry({ item: page, isPage: true, inMain: true, inViewport: true }),
    ]);

    expect(ranked.map((row) => row.id)).toEqual(["page", "visible", "card"]);
    expect(ranked.some((row) => row.id === "nav")).toBe(false);
  });

  it("scores viewport higher than off-screen main", () => {
    const viewport = scoreCandidate(
      entry({
        item: item({ id: "v", title: "视口标题足够长了", url: "https://e.com/v" }),
        inViewport: true,
      }),
    );
    const main = scoreCandidate(
      entry({
        item: item({ id: "m", title: "主栏标题足够长了", url: "https://e.com/m" }),
        inMain: true,
      }),
    );
    expect(viewport).toBeGreaterThan(main);
  });
});
