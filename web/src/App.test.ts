import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

test("app routes cover import, topics, detail, chat, merge and trial", () => {
  const source = readFileSync(path.join(import.meta.dir, "App.tsx"), "utf8");
  expect(source).toContain('path="import"');
  expect(source).toContain('path="topics"');
  expect(source).toContain('path="items/:itemId"');
  expect(source).toContain('path="items/:itemId/chat"');
  expect(source).toContain('path="merge"');
  expect(source).toContain('path="trial"');
  expect(source).toContain("InviteGate");
});
