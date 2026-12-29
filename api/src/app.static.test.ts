import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "./app";

describe("static web serving", () => {
  let directory: string;
  let app: ReturnType<typeof createApp>;
  const html = "<!doctype html><html><body>Latent SPA</body></html>";

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "latent-static-"));
    await mkdir(join(directory, "assets"));
    await writeFile(join(directory, "index.html"), html);
    await writeFile(join(directory, "assets", "app.js"), "console.log('Latent');");
    app = createApp({ WEB_DIST_DIR: directory });
  });

  afterAll(async () => { await rm(directory, { recursive: true, force: true }); });

  test("health stays JSON", async () => {
    const response = await app.request("/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  test("serves the SPA and client routes", async () => {
    for (const path of ["/", "/index.html", "/some/client/route", "/apiary"]) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/html");
      expect(await response.text()).toBe(html);
    }
  });

  test("serves real assets before the SPA fallback", async () => {
    const response = await app.request("/assets/app.js");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("javascript");
    expect(await response.text()).toBe("console.log('Latent');");
  });

  test("reserved paths and non-GET requests never return the SPA", async () => {
    for (const path of ["/api", "/api/not-a-route", "/media", "/media/not-a-file", "/health/not-a-route"]) {
      const response = await app.request(path);
      expect(response.status).toBe(404);
      expect(await response.text()).not.toBe(html);
    }
    const response = await app.request("/some/client/route", { method: "POST" });
    expect(response.status).toBe(404);
    expect(await response.text()).not.toBe(html);
  });
});
