import type { Channel } from "@wire/types";
import {
  addChannelMembers,
  insertChannel,
} from "../../../../packages/db/src/repositories/channels.js";
import { getTestEnvironment } from "../support/environment.js";
import { type TenancyContext } from "./tenancy.fixture.js";

/** @public Return type of withChannel(); callers mostly use ReturnType<typeof withChannel> instead of importing this by name. */
export interface ChannelContext extends TenancyContext {
  channel: Channel;
}

/** @public */
export interface WithChannelOptions {
  memberIds?: string[] | undefined;
  name?: string | undefined;
  type?: Channel["type"] | undefined;
}

/**
 * Builds on withWorkspace(): creates a channel directly (not via HTTP, same
 * precondition-vs-behavior-under-test split as the rest of this fixture
 * layer) and joins the tenancy context's own member to it. Defaults to
 * `public`, the common case; pass `type: "private"` for visibility
 * scenarios.
 */
export async function withChannel(
  base: TenancyContext,
  options: WithChannelOptions = {}
): Promise<ChannelContext> {
  const env = await getTestEnvironment();
  const type = options.type ?? "public";
  const name = options.name ?? `e2e-${type}-${Date.now()}`;

  const { id } = await env.db.tx((tx) =>
    insertChannel(tx, {
      workspaceId: base.workspace.id,
      name,
      type,
      topic: null,
      purpose: null,
      createdBy: base.member.id,
      memberIds: options.memberIds ?? [],
    })
  );

  const { rows } = await env.db.query<{
    archived_at: Date | null;
    created_at: Date;
    created_by: string | null;
    id: string;
    member_count: number;
    name: string;
    purpose: string | null;
    topic: string | null;
    type: Channel["type"];
    updated_at: Date;
    workspace_id: string;
  }>("select * from channels where id = $1", [id]);
  const [row] = rows;
  if (!row) {
    throw new Error(`Channel ${id} not found right after insertChannel.`);
  }

  const channel: Channel = {
    id: row.id as Channel["id"],
    workspaceId: row.workspace_id,
    name: row.name,
    type: row.type,
    topic: row.topic,
    purpose: row.purpose,
    createdBy: row.created_by,
    memberCount: row.member_count,
    archivedAt: row.archived_at ? row.archived_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    isMember: true,
    lastMessageAt: null,
    lastMessageSeq: 0,
    lastReadSeq: 0,
    unreadCount: 0,
  };

  return { ...base, channel };
}

/** Joins an existing member (by their TenancyContext) to a channel created by someone else. */
export async function joinChannel(
  ctx: TenancyContext,
  channel: Channel
): Promise<void> {
  const env = await getTestEnvironment();
  await env.db.tx((tx) =>
    addChannelMembers(tx, channel.id, ctx.workspace.id, [ctx.member.id])
  );
}
