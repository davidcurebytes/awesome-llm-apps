import { createClient, type Client } from "@libsql/client";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

let client: Client | null = null;
let schemaReady: Promise<void> | null = null;

function resolveDbUrl(): string {
  if (process.env.TURSO_DATABASE_URL) {
    return process.env.TURSO_DATABASE_URL;
  }
  if (process.env.DECISION_QUEUE_DATABASE_URL) {
    return process.env.DECISION_QUEUE_DATABASE_URL;
  }
  const filePath = join(process.cwd(), "data", "decision-queue.db");
  mkdirSync(dirname(filePath), { recursive: true });
  return `file:${filePath}`;
}

/** Shared libSQL client — local SQLite file by default, Turso when configured. */
export function getDb(): Client {
  if (client) return client;
  const url = resolveDbUrl();
  const authToken = process.env.TURSO_AUTH_TOKEN;
  client = createClient(authToken ? { url, authToken } : { url });
  return client;
}

export async function ensureSchema(): Promise<void> {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    const db = getDb();
    await db.batch(
      [
        `CREATE TABLE IF NOT EXISTS google_connections (
          user_id TEXT PRIMARY KEY,
          email TEXT,
          refresh_token TEXT NOT NULL,
          scopes TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS queue_state (
          user_id TEXT PRIMARY KEY,
          payload TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
      ],
      "write",
    );
  })();
  return schemaReady;
}

/** Test helper — reset singleton between offline tests. */
export function resetDbForTests(): void {
  client = null;
  schemaReady = null;
}
