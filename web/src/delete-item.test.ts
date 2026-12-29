import { expect, test } from "bun:test";

test("delete item is wired into import rows and item detail with confirmation", async () => {
  const [button, importPage, detailPage] = await Promise.all([
    Bun.file(new URL("./components/items/DeleteItemButton.tsx", import.meta.url)).text(),
    Bun.file(new URL("./pages/ImportPage.tsx", import.meta.url)).text(),
    Bun.file(new URL("./pages/ItemDetailPage.tsx", import.meta.url)).text(),
  ]);
  expect(button).toContain("window.confirm");
  expect(button).toContain("api.deleteItem(itemId)");
  expect(button).toContain("相关聊天和整合记录也会被删除");
  expect(importPage).toContain("<DeleteItemButton");
  expect(importPage).toContain('variant="corner"');
  expect(importPage).toContain("hover:-translate-y-0.5");
  expect(button).toContain('variant === "corner" ? "contents"');
  expect(button).toContain("rounded-lg bg-transparent");
  expect(button).not.toContain("shadow-sm backdrop-blur");
  expect(button).toContain("group-hover:opacity-100");
  expect(button).toContain("[@media(hover:none)]:opacity-100");
  expect(detailPage).toContain("<DeleteItemButton");
  expect(detailPage).toContain('navigate("/import", { replace: true })');
});
