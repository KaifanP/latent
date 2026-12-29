import { sql } from "drizzle-orm";
import { getDb, isPgliteUrl, getDatabaseUrl } from "./client";

const migrationStatements = [
  `CREATE TABLE IF NOT EXISTS topics (
  id text PRIMARY KEY,
  parent_id text,
  name text NOT NULL,
  sort integer NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS items (
  id text PRIMARY KEY,
  url text,
  title text,
  summary text,
  text_snapshot text,
  notes text,
  media_type text,
  media jsonb NOT NULL DEFAULT '[]'::jsonb,
  keyframes jsonb NOT NULL DEFAULT '[]'::jsonb,
  blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  missing jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  link_status text NOT NULL DEFAULT 'unknown',
  topic_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  thread_id text,
  pinned_topic_id text,
  ingest_error text,
  snapshot_completeness double precision,
  user_id text,
  ingest_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `ALTER TABLE items ADD COLUMN IF NOT EXISTS pinned_topic_id text`,
  `ALTER TABLE items ADD COLUMN IF NOT EXISTS topic_classification_status text`,
  `ALTER TABLE items ADD COLUMN IF NOT EXISTS topic_classification_confidence double precision`,
  `ALTER TABLE items ADD COLUMN IF NOT EXISTS topic_classification_error text`,
  `ALTER TABLE items ADD COLUMN IF NOT EXISTS topic_classification_version integer NOT NULL DEFAULT 0`,
  `CREATE TABLE IF NOT EXISTS threads (
  id text PRIMARY KEY,
  item_id text,
  merge_session_id text,
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE TABLE IF NOT EXISTS merge_sessions (
  id text PRIMARY KEY,
  item_ids jsonb NOT NULL,
  thread_id text,
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  `ALTER TABLE merge_sessions ADD COLUMN IF NOT EXISTS user_id text`,
  `ALTER TABLE merge_sessions ADD COLUMN IF NOT EXISTS draft jsonb`,
  `ALTER TABLE merge_sessions ADD COLUMN IF NOT EXISTS warnings jsonb`,
  `ALTER TABLE merge_sessions ADD COLUMN IF NOT EXISTS messages jsonb NOT NULL DEFAULT '[]'::jsonb`,
  `ALTER TABLE merge_sessions ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now()`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
  id text PRIMARY KEY,
  item_id text NOT NULL,
  user_id text,
  role text NOT NULL,
  content text NOT NULL,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE INDEX IF NOT EXISTS items_status_idx ON items (status)`,
  `CREATE INDEX IF NOT EXISTS items_user_id_idx ON items (user_id)`,
  `CREATE INDEX IF NOT EXISTS chat_messages_item_id_idx ON chat_messages (item_id)`,
];

export async function runMigrations(): Promise<void> {
  const db = getDb();
  for (const statement of migrationStatements) {
    await db.execute(sql.raw(statement));
  }
  if (isPgliteUrl(getDatabaseUrl())) {
    console.log("[migrate] applied schema (pglite)");
  } else {
    console.log("[migrate] applied schema (postgres)");
  }
}
