import { expect, test } from "bun:test";
import { extractPage, looksLikeLoginWall } from "./html-extract";

test("extracts open graph title, description and image", () => {
  const page = extractPage(`
    <html><head>
      <meta property="og:title" content="Kyoto walk" />
      <meta property="og:description" content="Quiet temples" />
      <meta property="og:image" content="https://cdn.example/og.jpg" />
      <title>Fallback</title>
    </head>
    <body><p>${"A long enough paragraph that should be kept as body text for the snapshot. ".repeat(2)}</p></body>
    </html>
  `);
  expect(page.title).toBe("Kyoto walk");
  expect(page.description).toBe("Quiet temples");
  expect(page.imageUrls).toEqual(["https://cdn.example/og.jpg"]);
  expect(page.text).toContain("paragraph");
});

test("login walls are detected from status and copy", () => {
  expect(looksLikeLoginWall("<html>请登录后继续</html>", 200)).toBe(true);
  expect(looksLikeLoginWall("<html>ok</html>", 403)).toBe(true);
});
