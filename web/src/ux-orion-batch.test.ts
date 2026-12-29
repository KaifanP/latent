import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ITEM_SELECT_SOFT_LIMIT } from "@latent/contracts";

test("Orion Item 1: Chat failure UX preserves question and shows loading and retry", () => {
  const chatSource = readFileSync(
    path.join(import.meta.dir, "pages/ChatPage.tsx"),
    "utf8",
  );
  expect(chatSource).toContain("pendingMessage");
  expect(chatSource).toContain("failedMessage");
  expect(chatSource).toContain("正在思考并整理回复…");
  expect(chatSource).toContain("填入输入框");
  expect(chatSource).toContain("重试");
  expect(chatSource).toContain("getApiErrorMessage");

  const composerSource = readFileSync(
    path.join(import.meta.dir, "components/ui/Composer.tsx"),
    "utf8",
  );
  expect(composerSource).toContain("value?: string");
  expect(composerSource).toContain("onChange?: (value: string) => void");
});

test("Orion Item 2: Selection clear + soft limit copy", () => {
  const topicsSource = readFileSync(
    path.join(import.meta.dir, "pages/TopicsPage.tsx"),
    "utf8",
  );
  expect(topicsSource).toContain("mergeStore.clearSelection()");
  expect(topicsSource).toContain(`建议最多 {ITEM_SELECT_SOFT_LIMIT} 条`);
  expect(topicsSource).toContain("SOFT_LIMIT_USER_MESSAGE");

  const mergeSource = readFileSync(
    path.join(import.meta.dir, "pages/MergePage.tsx"),
    "utf8",
  );
  expect(mergeSource).toContain("clearSelection");
  expect(mergeSource).toContain("session?.item_ids");
});

test("Orion Item 3: Import #1 shows both 重新解析 and 手动补全 + CompleteForm required title", () => {
  const importSource = readFileSync(
    path.join(import.meta.dir, "pages/ImportPage.tsx"),
    "utf8",
  );
  expect(importSource).toContain("重新解析");
  expect(importSource).toContain("手动补全");
  expect(importSource).toContain("retry.isPending ? \"解析中…\" : \"重新解析\"");

  const completeFormSource = readFileSync(
    path.join(import.meta.dir, "components/items/CompleteForm.tsx"),
    "utf8",
  );
  expect(completeFormSource).toContain("带 * 为必填");
  expect(completeFormSource).toContain("请填写标题");
  expect(completeFormSource).toContain("*");
});

test("Orion Item 4: Video #6 notice and clean summary without generate CTA", () => {
  const detailSource = readFileSync(
    path.join(import.meta.dir, "pages/ItemDetailPage.tsx"),
    "utf8",
  );
  expect(detailSource).toContain("hasPlayableFullVideo");
  expect(detailSource).toContain("当前仅保存摘要与关键帧，未保存完整视频");
  expect(detailSource).toContain("回原帖");
  expect(detailSource).toContain("cleanSummaryText");
  expect(detailSource).not.toContain("生成视频");
});

test("Orion Item 4: isPlayableVideoUrl recognizes playable video files and rejects image thumbnails", async () => {
  const { isPlayableVideoUrl } = await import("./lib/media-url");
  expect(isPlayableVideoUrl("/media/seed-vlog-thumb.jpg")).toBe(false);
  expect(isPlayableVideoUrl("https://example.com/cover.png")).toBe(false);
  expect(isPlayableVideoUrl("https://example.com/thumb.webp")).toBe(false);
  expect(isPlayableVideoUrl("/media/seed-vlog.mp4")).toBe(true);
  expect(isPlayableVideoUrl("/media/seed-vlog.webm")).toBe(true);
  expect(isPlayableVideoUrl("/media/seed-vlog.mov")).toBe(true);
  expect(isPlayableVideoUrl("https://example.com/stream.m3u8")).toBe(true);
  expect(isPlayableVideoUrl("/media/stream?id=1", "video/mp4")).toBe(true);
  expect(isPlayableVideoUrl(undefined)).toBe(false);
});

test("Orion Item 4: cleanSummaryText strips English seed phrases properly", async () => {
  const { cleanSummaryText } = await import("./lib/clean-summary");
  expect(
    cleanSummaryText(
      "Morning market vlog — summary plus jumpable transcript blocks and keyframes (no full video stored).",
    ),
  ).toBe("Morning market vlog — summary plus jumpable transcript blocks and keyframes.");
  expect(cleanSummaryText("Morning market vlog (no full video stored)")).toBe("Morning market vlog");
  expect(cleanSummaryText("Morning market vlog no full video stored.")).toBe("Morning market vlog");
  expect(cleanSummaryText("Morning market vlog (no full video stored…)")).toBe("Morning market vlog");
  expect(cleanSummaryText("Morning market vlog (no full video stored...)")).toBe("Morning market vlog");
  expect(cleanSummaryText("Morning market vlog (no full video stored)...")).toBe("Morning market vlog");
  expect(cleanSummaryText("Morning market vlog (no full video stored)…")).toBe("Morning market vlog");
  expect(cleanSummaryText("Morning market vlog no full video stored…")).toBe("Morning market vlog");
  expect(cleanSummaryText("Morning market vlog — (no full video stored)")).toBe("Morning market vlog");
  expect(cleanSummaryText("")).toBe("");
  expect(cleanSummaryText(undefined)).toBe("");
});

test("Orion Item 5: MediaGallery distinguishes 加载中 / 暂无媒体 / 媒体不可用 with 1/N and caption bar", () => {
  const gallerySource = readFileSync(
    path.join(import.meta.dir, "components/items/MediaGallery.tsx"),
    "utf8",
  );
  expect(gallerySource).toContain("加载中");
  expect(gallerySource).toContain("暂无媒体");
  expect(gallerySource).toContain("媒体暂时不可用");
  expect(gallerySource).toContain("{index + 1}/{total}");
  expect(gallerySource).toContain("图片 {index + 1}/{total}");
  expect(gallerySource).toContain("text-text-secondary");
});
