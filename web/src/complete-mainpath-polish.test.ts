import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

test("Main Path Polish: ImportPage empty state + focus paste CTA", () => {
  const source = readFileSync(
    path.join(import.meta.dir, "pages/ImportPage.tsx"),
    "utf8",
  );
  expect(source).toContain("还没有导入内容。粘贴一个链接开始。");
  expect(source).toContain("粘贴链接");
  expect(source).toContain("inputRef.current?.focus()");
  expect(source).toContain("加载中…");
  expect(source).toContain("无法加载导入列表。");
  expect(source).toContain("重试");
});

test("Main Path Polish: TopicsPage filter-empty and global-empty CTA to Import", () => {
  const source = readFileSync(
    path.join(import.meta.dir, "pages/TopicsPage.tsx"),
    "utf8",
  );
  expect(source).toContain("这个筛选下还没有内容。");
  expect(source).toContain("还没有导入任何内容。");
  expect(source).toContain('to="/import"');
  expect(source).toContain("去收件箱拾起内容");
  expect(source).toContain("isGloballyEmpty");
  expect(source).toContain("加载中…");
  expect(source).toContain("主题暂时未加载完整。");
  expect(source).toContain("重试");
});

test("Main Path Polish: ItemDetailPage keyframes empty state and error consistency", () => {
  const source = readFileSync(
    path.join(import.meta.dir, "pages/ItemDetailPage.tsx"),
    "utf8",
  );
  expect(source).toContain("关键画面");
  expect(source).toContain("加载中…");
  expect(source).toContain("无法加载这条内容。");
  expect(source).toContain("重试");
  expect(source).toContain("onRetryTopics");
  expect(source).toContain("hasPlayableFullVideo");

  const keyframeStripSource = readFileSync(
    path.join(import.meta.dir, "components/items/KeyframeStrip.tsx"),
    "utf8",
  );
  expect(keyframeStripSource).toContain("暂无关键帧");
});

test("Main Path Polish: ChatPage loading consistency and error retry", () => {
  const source = readFileSync(
    path.join(import.meta.dir, "pages/ChatPage.tsx"),
    "utf8",
  );
  expect(source).toContain("从这条内容开始聊聊");
  expect(source).toContain("加载中…");
  expect(source).not.toContain("加载对话…");
  expect(source).toContain("重试");
  expect(source).toContain("failedMessage");
  expect(source).toContain("pendingMessage");
});

test("Main Path Polish: MergePage empty guidance CTA and loading consistency", () => {
  const source = readFileSync(
    path.join(import.meta.dir, "pages/MergePage.tsx"),
    "utf8",
  );
  expect(source).toContain("先放两条内容到工作台");
  expect(source).toContain('to="/topics"');
  expect(source).toContain("去书架选择");
  expect(source).toContain("加载中…");
  expect(source).not.toContain("加载草案…");
  expect(source).toContain("暂时无法加载工作台里的内容。");
  expect(source).toContain("重试");
});
