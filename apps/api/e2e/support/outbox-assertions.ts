import type { WireEventType } from "@wire/types";
import { getTestEnvironment } from "./environment.js";

/** @public Return type of findLatestOutboxEvent(), inferred at call sites rather than named. */
export interface OutboxEventRow {
  channelId: string | null;
  createdAt: string;
  data: Record<string, unknown>;
  id: string;
  seq: number;
  type: WireEventType;
  workspaceId: string;
}

/**
 * Finds the most recent `events` row of the given type for a workspace. Used
 * to assert the outbox-row axis of the rubric: the write path under test
 * must leave a same-transaction event behind, not just a 2xx response.
 */
export async function findLatestOutboxEvent(
  workspaceId: string,
  type: WireEventType
): Promise<OutboxEventRow | null> {
  const env = await getTestEnvironment();
  const { rows } = await env.db.query<{
    channel_id: string | null;
    created_at: Date;
    data: Record<string, unknown>;
    id: string;
    seq: string;
    type: WireEventType;
    workspace_id: string;
  }>(
    `select * from events where workspace_id = $1 and type = $2
     order by seq desc limit 1`,
    [workspaceId, type]
  );
  const [row] = rows;
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    channelId: row.channel_id,
    type: row.type,
    data: row.data,
    seq: Number(row.seq),
    createdAt: row.created_at.toISOString(),
  };
}
