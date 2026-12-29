import { expect, test } from "bun:test";
import type { Item } from "@latent/contracts";
import { completenessLabel } from "./completeness";

const base: Item = {
  id: "x",
  media: [],
  keyframes: [],
  blocks: [],
  missing: [],
  status: "ready",
  link_status: "ok",
  topic_ids: [],
  tags: [],
};

test("partial items show low completeness", () => {
  expect(completenessLabel({ ...base, status: "partial", missing: ["summary"] })).toBe(
    "完整度：低",
  );
});

test("ready video with high snapshot completeness", () => {
  expect(
    completenessLabel({ ...base, media_type: "video", snapshot_completeness: 1, summary: "ok" }),
  ).toBe("完整度：高");
});
