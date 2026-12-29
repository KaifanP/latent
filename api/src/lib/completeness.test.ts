import { expect, test } from "bun:test";
import { computeMissing, deriveStatus, evaluateCompleteness, isJumpableBlock } from "./completeness";

test("image items are ready without keyframes or transcript blocks", () => {
  const missing = computeMissing({
    mediaType: "image",
    media: [{ url: "/media/a.jpg", index: 0, type: "image" }],
    summary: "A walk through town.",
    keyframes: [],
    blocks: [],
  });
  expect(missing).toEqual([]);
  expect(deriveStatus(missing)).toBe("ready");
});

test("image items report only summary and media gaps", () => {
  expect(
    computeMissing({
      mediaType: "image",
      media: [],
      summary: undefined,
      keyframes: [],
      blocks: [],
    }),
  ).toEqual(["summary", "media_sequence"]);
});

test("video items require summary plus a jumpable block or keyframe", () => {
  const noPlayback = computeMissing({
    mediaType: "video",
    media: [{ url: "/media/thumb.jpg", index: 0, type: "video" }],
    summary: "Market vlog",
    keyframes: [],
    blocks: [{ block_id: "plain", text: "no timestamp" }],
  });
  expect(noPlayback).toContain("keyframes");
  expect(noPlayback).toContain("transcript_blocks");

  const withKeyframe = computeMissing({
    mediaType: "video",
    media: [{ url: "/media/thumb.jpg", index: 0, type: "video" }],
    summary: "Market vlog",
    keyframes: [{ url: "/media/kf.jpg", timestamp_ms: 12000 }],
    blocks: [],
  });
  expect(withKeyframe).toEqual([]);

  const withBlock = computeMissing({
    mediaType: "video",
    media: [{ url: "/media/thumb.jpg", index: 0, type: "video" }],
    summary: "Market vlog",
    keyframes: [],
    blocks: [{ block_id: "intro", text: "Sunrise", timestamp_ms: 0 }],
  });
  expect(withBlock).toEqual([]);
});

test("ordinary articles are ready with a title and body and no hero image", () => {
  const result = evaluateCompleteness({
    mediaType: "other",
    title: "把网页阅读当成证据链",
    textSnapshot: "正文已经读全，这篇文章没有主图。",
    summary: "正文已经读全。",
    media: [],
    keyframes: [],
    blocks: [],
  });
  expect(result.missing).toEqual([]);
  expect(result.status).toBe("ready");
  expect(result.mediaType).toBe("other");
});

test("image posts stay partial until pictures exist", () => {
  expect(
    computeMissing({
      mediaType: "image",
      title: "图片帖",
      textSnapshot: "只有配文",
      summary: "只有配文",
      media: [],
      keyframes: [],
      blocks: [],
    }),
  ).toEqual(["media_sequence"]);
});

test("an article without a body stays partial even when a summary exists", () => {
  expect(
    computeMissing({
      mediaType: "other",
      title: "只有标题",
      summary: "摘要不能代替正文",
      media: [],
      keyframes: [],
      blocks: [],
    }),
  ).toEqual(["body"]);
});

test("failed ingest stays failed even when fields look complete", () => {
  const result = evaluateCompleteness({
    mediaType: "image",
    media: [{ url: "/media/a.jpg", index: 0, type: "image" }],
    summary: "ok",
    keyframes: [],
    blocks: [],
    failedError: "timeout",
  });
  expect(result.status).toBe("failed");
});

test("jumpable blocks need text and a timestamp", () => {
  expect(isJumpableBlock({ block_id: "a", text: "hi" })).toBe(false);
  expect(isJumpableBlock({ block_id: "a", text: "hi", timestamp_ms: 0 })).toBe(true);
});
