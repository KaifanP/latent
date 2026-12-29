import { createApp } from "./app";
import { closeDb, initDb } from "./db/client";
import { runMigrations } from "./db/migrate";

const port = Number(process.env.PORT ?? 3000);

await initDb();
await runMigrations();

const app = createApp();

const server = Bun.serve({
  port,
  hostname: process.env.HOST || undefined,
  fetch: app.fetch,
});

console.log(`Collect API listening on http://${server.hostname}:${port}/api (API_BASE=${process.env.API_BASE ?? `/api`})`);

process.on("SIGINT", async () => {
  await closeDb();
  server.stop();
  process.exit(0);
});
