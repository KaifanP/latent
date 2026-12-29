import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

let dbInstance: Db | null = null;
let pgliteClient: PGlite | null = null;
let postgresClient: ReturnType<typeof postgres> | null = null;

export function getDatabaseUrl(): string {
  return process.env.DATABASE_URL ?? "pglite:./data/dev.pglite";
}

export function isPgliteUrl(url: string): boolean {
  return url.startsWith("pglite:");
}

export async function initDb(): Promise<Db> {
  if (dbInstance) return dbInstance;

  const url = getDatabaseUrl();
  if (isPgliteUrl(url)) {
    const dataDir = url === "pglite:memory" ? undefined : url.replace(/^pglite:/, "");
    pgliteClient = dataDir ? new PGlite(dataDir) : new PGlite();
    dbInstance = drizzlePglite(pgliteClient, { schema }) as unknown as Db;
    return dbInstance;
  }

  postgresClient = postgres(url, { max: 10 });
  dbInstance = drizzlePostgres(postgresClient, { schema });
  return dbInstance;
}

export function getDb(): Db {
  if (!dbInstance) {
    throw new Error("Database not initialized; call initDb() first");
  }
  return dbInstance;
}

export async function closeDb(): Promise<void> {
  if (postgresClient) {
    await postgresClient.end();
    postgresClient = null;
  }
  if (pgliteClient) {
    await pgliteClient.close();
    pgliteClient = null;
  }
  dbInstance = null;
}
