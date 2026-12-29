import { expect, test } from "bun:test";
import { resolveMediaUrl } from "./media-url";

test("keeps absolute and data URLs", () => {
  expect(resolveMediaUrl("https://cdn.example/a.jpg")).toBe("https://cdn.example/a.jpg");
  expect(resolveMediaUrl("data:image/png;base64,abc")).toContain("data:image");
});

test("rewrites /media against an absolute API origin", () => {
  expect(resolveMediaUrl("/media/seed.jpg", "http://localhost:3000/api")).toBe(
    "http://localhost:3000/media/seed.jpg",
  );
});

test("leaves /media as same-origin when API is proxied", () => {
  expect(resolveMediaUrl("/media/seed.jpg", "/api")).toBe("/media/seed.jpg");
});

test("isPlayableVideoUrl distinguishes playable video streams from image thumbnails", async () => {
  const { isPlayableVideoUrl } = await import("./media-url");
  expect(isPlayableVideoUrl("/media/seed-vlog-thumb.jpg")).toBe(false);
  expect(isPlayableVideoUrl("/media/seed-carousel-0.png")).toBe(false);
  expect(isPlayableVideoUrl("/media/seed-vlog.mp4")).toBe(true);
  expect(isPlayableVideoUrl("/media/seed-vlog.webm")).toBe(true);
  expect(isPlayableVideoUrl("/media/seed-vlog.mov")).toBe(true);
  expect(isPlayableVideoUrl("https://example.com/stream?id=123", "video/mp4")).toBe(true);
  expect(isPlayableVideoUrl("https://example.com/photo.jpg?video=1", "image/jpeg")).toBe(false);
});
