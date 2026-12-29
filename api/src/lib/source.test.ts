import { expect, test } from "bun:test";
import { inferSourceLabel, isRestrictedHost } from "./source";

test("infers well-known platforms from hostname", () => {
  expect(inferSourceLabel("https://www.xiaohongshu.com/explore/abc")).toBe("小红书");
  expect(inferSourceLabel("https://xhslink.com/abc")).toBe("小红书");
  expect(inferSourceLabel("https://v.douyin.com/xyz")).toBe("抖音");
  expect(inferSourceLabel("https://x.com/user/status/1")).toBe("X");
  expect(inferSourceLabel("https://www.bilibili.com/video/BV1")).toBe("Bilibili");
  expect(inferSourceLabel("https://example.com/post")).toBe("网页");
  expect(inferSourceLabel(undefined)).toBe("未知来源");
});

test("restricted hosts include xiaohongshu, douyin and X", () => {
  expect(isRestrictedHost("https://www.xiaohongshu.com/explore/1")).toBe(true);
  expect(isRestrictedHost("https://example.com/a")).toBe(false);
});
