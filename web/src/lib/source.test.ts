import { expect, test } from "bun:test";
import { inferSourceLabel } from "./source";

test("infers platforms from URL hostname", () => {
  expect(inferSourceLabel("https://www.xiaohongshu.com/explore/abc")).toBe("小红书");
  expect(inferSourceLabel("https://v.douyin.com/xyz")).toBe("抖音");
  expect(inferSourceLabel("https://x.com/user/status/1")).toBe("X");
  expect(inferSourceLabel("https://www.bilibili.com/video/BV1")).toBe("Bilibili");
  expect(inferSourceLabel("https://example.com/post")).toBe("网页");
  expect(inferSourceLabel(undefined)).toBe("未知来源");
});
