import {
  defaultPersistedState,
  type PersistedQueueState,
} from "./persistence";
import { ensureSchema, getDb } from "./db";

export interface GoogleConnection {
  userId: string;
  email: string | null;
  refreshToken: string;
  scopes: string[];
  updatedAt: string;
}

export async function getGoogleConnection(
  userId: string,
): Promise<GoogleConnection | null> {
  await ensureSchema();
  const result = await getDb().execute({
    sql: `SELECT user_id, email, refresh_token, scopes, updated_at
          FROM google_connections WHERE user_id = ?`,
    args: [userId],
  });
  const row = result.rows[0];
  if (!row) return null;
  return {
    userId: String(row.user_id),
    email: row.email == null ? null : String(row.email),
    refreshToken: String(row.refresh_token),
    scopes: String(row.scopes)
      .split(" ")
      .map((s) => s.trim())
      .filter(Boolean),
    updatedAt: String(row.updated_at),
  };
}

export async function upsertGoogleConnection(input: {
  userId: string;
  email?: string | null;
  refreshToken: string;
  scopes: string[];
}): Promise<void> {
  await ensureSchema();
  const updatedAt = new Date().toISOString();
  await getDb().execute({
    sql: `INSERT INTO google_connections (user_id, email, refresh_token, scopes, updated_at)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            email = excluded.email,
            refresh_token = excluded.refresh_token,
            scopes = excluded.scopes,
            updated_at = excluded.updated_at`,
    args: [
      input.userId,
      input.email ?? null,
      input.refreshToken,
      input.scopes.join(" "),
      updatedAt,
    ],
  });
}

export async function deleteGoogleConnection(userId: string): Promise<void> {
  await ensureSchema();
  await getDb().execute({
    sql: `DELETE FROM google_connections WHERE user_id = ?`,
    args: [userId],
  });
}

export async function loadQueueState(
  userId: string,
): Promise<PersistedQueueState | null> {
  await ensureSchema();
  const result = await getDb().execute({
    sql: `SELECT payload FROM queue_state WHERE user_id = ?`,
    args: [userId],
  });
  const row = result.rows[0];
  if (!row) return null;
  try {
    const parsed = JSON.parse(String(row.payload)) as PersistedQueueState;
    if (parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveQueueState(
  userId: string,
  state: PersistedQueueState,
): Promise<PersistedQueueState> {
  await ensureSchema();
  const next: PersistedQueueState = {
    ...defaultPersistedState(),
    ...state,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  await getDb().execute({
    sql: `INSERT INTO queue_state (user_id, payload, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            payload = excluded.payload,
            updated_at = excluded.updated_at`,
    args: [userId, JSON.stringify(next), next.updatedAt],
  });
  return next;
}

export async function clearQueueState(userId: string): Promise<void> {
  await ensureSchema();
  await getDb().execute({
    sql: `DELETE FROM queue_state WHERE user_id = ?`,
    args: [userId],
  });
}

export function connectionHasScope(
  connection: GoogleConnection | null,
  scope: string,
): boolean {
  if (!connection) return false;
  return connection.scopes.some(
    (s) => s === scope || s.endsWith(scope.replace(/^https:\/\/www.googleapis.com\/auth\//, "")),
  );
}
