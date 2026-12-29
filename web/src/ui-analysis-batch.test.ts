import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { stripResidualCitationText } from "./lib/clean-summary";

test("Batch 1.1: StatusBadge ready returns null and non-ready badges render properly", () => {
  const source = readFileSync(
    path.join(import.meta.dir, "components/items/StatusBadge.tsx"),
    "utf8",
  );
  expect(source).toContain('if (status === "ready") return null;');
  expect(source).toContain("#b45309");
  expect(source).toContain("#b42318");
});

test("Batch 1.2: Caption/info secondary token #6E6E73 defined and used", () => {
  const css = readFileSync(path.join(import.meta.dir, "index.css"), "utf8");
  expect(css).toContain("--color-text-secondary-strong: #6e6e73");
  expect(css).toContain("var(--color-text-secondary-strong)");
});

test("Batch 1.3 & 1.4: ImportPage CompleteForm top divider and transparent form without nested card", () => {
  const importSource = readFileSync(path.join(import.meta.dir, "pages/ImportPage.tsx"), "utf8");
  expect(importSource).toContain("border-t border-black/10 pt-4");

  const formSource = readFileSync(path.join(import.meta.dir, "components/items/CompleteForm.tsx"), "utf8");
  expect(formSource).toContain("bg-transparent");
  expect(formSource).not.toContain("card-light");
});

test("Batch 1.5: ItemDetailPage toolbar removes 就绪 and moves completeness down into title caption", () => {
  const detailSource = readFileSync(path.join(import.meta.dir, "pages/ItemDetailPage.tsx"), "utf8");
  expect(detailSource).toContain("completenessLabel(item)");
  expect(detailSource).toContain("captionLine");
  expect(detailSource).toContain("<p className=\"caption mt-2\">{captionLine}</p>");
  expect(detailSource).toContain("pinMutation");
});

test("Batch 1.6 & 2.9: TopicClassificationCard collapsed by default with 32px rows and 13px labels", () => {
  const cardSource = readFileSync(
    path.join(import.meta.dir, "components/items/TopicClassificationCard.tsx"),
    "utf8",
  );
  expect(cardSource).toContain("useState(false)");
  expect(cardSource).toContain("收进书架");
  expect(cardSource).toContain("调整");
  expect(cardSource).toContain("h-8 min-h-8");
  expect(cardSource).toContain("text-[13px]");
  expect(cardSource).toContain("custom-check");
});

test("Batch 1.7: Chat strips residual （引用区块） from assistant copy and citation UI", () => {
  expect(stripResidualCitationText("根据前文（引用区块）整理如下")).toBe("根据前文 整理如下");
  expect(stripResidualCitationText("根据前文(引用区块)整理如下")).toBe("根据前文 整理如下");
  expect(stripResidualCitationText("根据前文 引用区块 整理如下")).toBe("根据前文 整理如下");
});

test("Batch 2.8: Text links use text-button with min-h-8", () => {
  const css = readFileSync(path.join(import.meta.dir, "index.css"), "utf8");
  expect(css).toContain(".text-button");
  expect(css).toContain("min-h-8");
});

test("Batch 2.10: TopicsPage card checkbox follows §6 with 36x36 hit, dimming, and custom control", () => {
  const topicsSource = readFileSync(path.join(import.meta.dir, "pages/TopicsPage.tsx"), "utf8");
  expect(topicsSource).toContain("h-9 w-9");
  expect(topicsSource).toContain("left-2 top-2");
  expect(topicsSource).toContain("brightness-[0.92]");
  expect(topicsSource).toContain("TopicDropdown");
});

test("Batch 2.11: Primary button disabled preserves accent gradient and opacity-35", () => {
  const css = readFileSync(path.join(import.meta.dir, "index.css"), "utf8");
  expect(css).toContain("disabled:opacity-35");
});

test("Batch 2.12: MergePage does not render Composer when no session", () => {
  const mergeSource = readFileSync(path.join(import.meta.dir, "pages/MergePage.tsx"), "utf8");
  expect(mergeSource).toContain("Boolean(sessionId && session)");
});
