import { closeDb, initDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";

await initDb();
await runMigrations();
await closeDb();
console.log("Migrations complete");
