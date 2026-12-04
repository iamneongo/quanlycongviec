import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

export async function ensureTrash(client: PoolClient) {
  await client.query(`CREATE TABLE IF NOT EXISTS trash_items (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, entity_id TEXT NOT NULL,
    title TEXT NOT NULL, parent_id TEXT, parent_title TEXT,
    owner_id TEXT, deleted_by TEXT NOT NULL, deleted_by_name TEXT NOT NULL,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
    payload JSONB NOT NULL
  ); CREATE INDEX IF NOT EXISTS trash_items_expiry_idx ON trash_items(expires_at);`);
}

export async function archiveItem(
  client: PoolClient,
  item: {
    kind: "task" | "board" | "quick";
    entityId: string;
    title: string;
    parentId?: string;
    parentTitle?: string;
    ownerId?: string;
    actorId: string;
    actorName: string;
    payload: unknown;
  },
) {
  await client.query(
    `INSERT INTO trash_items(id,kind,entity_id,title,parent_id,parent_title,owner_id,deleted_by,deleted_by_name,payload)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)`,
    [
      randomUUID(),
      item.kind,
      item.entityId,
      item.title,
      item.parentId ?? null,
      item.parentTitle ?? null,
      item.ownerId ?? null,
      item.actorId,
      item.actorName,
      JSON.stringify(item.payload),
    ],
  );
}
