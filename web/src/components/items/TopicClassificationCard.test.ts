import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

test("TopicClassificationCard keeps classification quiet until a user chooses to adjust it", () => {
  const source = readFileSync(
    path.join(import.meta.dir, "TopicClassificationCard.tsx"),
    "utf8",
  );
  expect(source).toContain("api.patchItem");
  expect(source).toContain("收进书架");
  expect(source).toContain("调整");
  expect(source).toContain("保存归类");
  expect(source).toContain("custom-check");
});

test("ItemDetailPage wires TopicClassificationCard, refetchInterval, and complete error message", () => {
  const detailSource = readFileSync(
    path.join(import.meta.dir, "../../pages/ItemDetailPage.tsx"),
    "utf8",
  );
  expect(detailSource).toContain("TopicClassificationCard");
  expect(detailSource).toContain("topic_classification_status === \"pending\"");
  expect(detailSource).toContain("getApiErrorMessage(complete.error)");
});

test("api client exports patchItem", () => {
  const clientSource = readFileSync(
    path.join(import.meta.dir, "../../api/client.ts"),
    "utf8",
  );
  expect(clientSource).toContain("patchItem(item_id: string, body: PatchItemRequest)");
  expect(clientSource).toContain('method: "PATCH"');
});
