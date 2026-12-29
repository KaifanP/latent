import { expect, test } from "bun:test";
import type { Item } from "@latent/contracts";
import { buildMergeDraft } from "./merge-draft";

test("rule drafts keep bounded source summaries without inventing comparisons", () => {
  const items = [
    { id: "one", title: "文章一", summary: "甲".repeat(500) },
    { id: "two", title: "文章二", text_snapshot: "另一条正文" },
  ] as Item[];
  const draft = buildMergeDraft(items);
  expect(draft.sections?.some((s) => s.heading.includes("规则生成"))).toBe(true);
  expect(draft.sections?.some((s) => s.kind === "commonality" || s.kind === "difference")).toBe(false);
  const sources = draft.sections!.filter((s) => s.kind === "source");
  expect(sources.length).toBe(2);
  expect(sources[0].body.length).toBeLessThanOrEqual(181);
  expect(sources[0].item_ids).toEqual(["one"]);
  expect(sources[1].item_ids).toEqual(["two"]);
  expect(sources[1].body).toBe("另一条正文");
});
