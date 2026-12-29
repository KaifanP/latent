import { expect, test } from "bun:test";
import { completeFields, missingSummary } from "./missing-tasks";

test("an image post names the missing picture", () => {
  expect(
    missingSummary({
      status: "partial",
      media_type: "image",
      title: "图片帖",
      missing: ["media_sequence"],
    }),
  ).toBe("还缺图片");
});

test("a saved article says it is complete, and a text gap names the body", () => {
  expect(missingSummary({ status: "ready", title: "文章", missing: [] })).toBe("已补全");
  expect(
    missingSummary({ status: "partial", media_type: "other", title: "文章", missing: ["body"] }),
  ).toBe("仍缺少正文");
});

test("the completion form only asks for the gap that is still open", () => {
  expect(
    completeFields({ status: "partial", title: "图片帖", missing: ["media_sequence"] }),
  ).toEqual({ title: false, summary: false, body: false, media: true });
  expect(
    completeFields({ status: "partial", title: "文章", missing: ["body"] }),
  ).toEqual({ title: false, summary: false, body: true, media: false });
});
