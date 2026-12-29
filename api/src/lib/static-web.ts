import { statSync } from "node:fs";
import { resolve } from "node:path";
import type { Hono } from "hono";
import { serveStatic } from "hono/bun";

/** Register after API, health and media routes; omit entirely for API-only dev. */
export function registerStaticWeb(app: Hono, env: NodeJS.ProcessEnv): void {
  const root = [env.WEB_DIST_DIR, "./web-dist"].find((directory) => {
    if (!directory) return false;
    try {
      return statSync(directory).isDirectory();
    } catch {
      return false;
    }
  });
  if (!root) return;

  const directory = resolve(root);
  const staticFile = serveStatic({ root: directory });
  const index = serveStatic({ root: directory, path: "index.html" });
  app.get("*", async (c, next) => {
    // Even missing API/media paths must keep their existing response behavior.
    if (/^\/(api|media|health)(\/|$)/.test(c.req.path)) return next();
    const response = await staticFile(c, async () => {});
    if (response) return response;
    return index(c, next);
  });
}
