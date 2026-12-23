import type { AgentRun, AgentRunStep } from "@wire/types";
import { iso, isoRequired, type Queryable } from "../database.js";
import { newId } from "../ids.js";

interface AgentRunRow {
  agent_id: string;
  attempts: number;
  channel_id: string | null;
  created_at: Date;
  error: string | null;
  finished_at: Date | null;
  id: string;
  input: AgentRun["input"];
  lease_expires_at: Date | null;
  locked_by: string | null;
  output: string | null;
  reply_message_id: string | null;
  started_at: Date | null;
  status: AgentRun["status"];
  triggered_by_message_id: string | null;
  updated_at: Date;
  workspace_id: string;
}

interface AgentRunStepRow {
  created_at: Date;
  data: unknown;
  id: string;
  run_id: string;
  seq: number;
  type: AgentRunStep["type"];
}

function toAgentRun(row: AgentRunRow): AgentRun {
  return {
    id: row.id as AgentRun["id"],
    workspaceId: row.workspace_id,
    agentId: row.agent_id as AgentRun["agentId"],
    triggeredByMessageId:
      row.triggered_by_message_id as AgentRun["triggeredByMessageId"],
    channelId: row.channel_id,
    status: row.status,
    input: row.input,
    output: row.output,
    error: row.error,
    attempts: row.attempts,
    lockedBy: row.locked_by,
    leaseExpiresAt: iso(row.lease_expires_at),
    replyMessageId: row.reply_message_id as AgentRun["replyMessageId"],
    startedAt: iso(row.started_at),
    finishedAt: iso(row.finished_at),
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function toAgentRunStep(row: AgentRunStepRow): AgentRunStep {
  return {
    id: row.id as AgentRunStep["id"],
    runId: row.run_id as AgentRunStep["runId"],
    seq: row.seq,
    type: row.type,
    data: row.data,
    createdAt: isoRequired(row.created_at),
  };
}

export async function insertAgentRun(
  db: Queryable,
  input: {
    workspaceId: string;
    agentId: string;
    triggeredByMessageId: string | null;
    channelId: string | null;
    input: AgentRun["input"];
  }
): Promise<AgentRun> {
  const { rows } = await db.query<AgentRunRow>(
    `insert into agent_runs (id, workspace_id, agent_id, triggered_by_message_id, channel_id, input)
     values ($1, $2, $3, $4, $5, $6) returning *`,
    [
      newId("run"),
      input.workspaceId,
      input.agentId,
      input.triggeredByMessageId,
      input.channelId,
      input.input,
    ]
  );
  return toAgentRun(rows[0]!);
}

/**
 * Mention-triggered insert, deduped on (triggered_by_message_id, agent_id): a Kafka
 * redelivery of the same message.created event resolves to the same conflict and
 * is a no-op rather than a second run. Returns null on conflict (run already exists).
 */
export async function insertAgentRunForMention(
  db: Queryable,
  input: {
    workspaceId: string;
    agentId: string;
    triggeredByMessageId: string;
    channelId: string | null;
    input: AgentRun["input"];
  }
): Promise<AgentRun | null> {
  const { rows } = await db.query<AgentRunRow>(
    `insert into agent_runs (id, workspace_id, agent_id, triggered_by_message_id, channel_id, input)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (triggered_by_message_id, agent_id) where triggered_by_message_id is not null
     do nothing
     returning *`,
    [
      newId("run"),
      input.workspaceId,
      input.agentId,
      input.triggeredByMessageId,
      input.channelId,
      input.input,
    ]
  );
  return rows[0] ? toAgentRun(rows[0]) : null;
}

export async function updateAgentRun(
  db: Queryable,
  id: string,
  patch: {
    status?: AgentRun["status"];
    output?: string | null;
    error?: string | null;
    startedAt?: Date;
    finishedAt?: Date;
  }
): Promise<AgentRun | null> {
  const { rows } = await db.query<AgentRunRow>(
    `update agent_runs set
       status = coalesce($2, status),
       output = coalesce($3, output),
       error = coalesce($4, error),
       started_at = coalesce($5, started_at),
       finished_at = coalesce($6, finished_at),
       updated_at = now()
     where id = $1
     returning *`,
    [
      id,
      patch.status ?? null,
      patch.output ?? null,
      patch.error ?? null,
      patch.startedAt ?? null,
      patch.finishedAt ?? null,
    ]
  );
  return rows[0] ? toAgentRun(rows[0]) : null;
}

/** The workspace member a run is being read on behalf of. */
export interface AgentRunViewer {
  /** Guests only see channels they belong to, public ones included. */
  isGuest: boolean;
  memberId: string;
}

/**
 * Channel ACL for reading runs, the same rule listEventsAfter applies to events. A
 * run's prompt and output quote the channel it belongs to, so it is only visible to
 * members who can read that channel. Runs with no channel are workspace-level.
 * Expects $3 = viewer member id and $4 = viewer is a guest.
 */
const VISIBLE_TO_VIEWER = `(
  r.channel_id is null
  or exists (select 1 from channel_members cm where cm.channel_id = r.channel_id and cm.member_id = $3)
  or (not $4::boolean and exists (select 1 from channels c where c.id = r.channel_id and c.type = 'public'))
)`;

/** Null when the run doesn't exist or belongs to a channel the viewer can't read. */
export async function findAgentRunForViewer(
  db: Queryable,
  workspaceId: string,
  id: string,
  viewer: AgentRunViewer
): Promise<AgentRun | null> {
  const { rows } = await db.query<AgentRunRow>(
    `select r.* from agent_runs r
     where r.workspace_id = $1 and r.id = $2 and ${VISIBLE_TO_VIEWER}`,
    [workspaceId, id, viewer.memberId, viewer.isGuest]
  );
  return rows[0] ? toAgentRun(rows[0]) : null;
}

export async function listAgentRunsForViewer(
  db: Queryable,
  input: {
    agentId: string;
    page: number;
    perPage: number;
    viewer: AgentRunViewer;
    workspaceId: string;
  }
): Promise<{ items: AgentRun[]; total: number }> {
  const where = `r.workspace_id = $1 and r.agent_id = $2 and ${VISIBLE_TO_VIEWER}`;
  const params = [
    input.workspaceId,
    input.agentId,
    input.viewer.memberId,
    input.viewer.isGuest,
  ];
  const [rows, count] = await Promise.all([
    db.query<AgentRunRow>(
      `select r.* from agent_runs r where ${where}
       order by r.created_at desc limit $5 offset $6`,
      [...params, input.perPage, (input.page - 1) * input.perPage]
    ),
    db.query<{ total: number }>(
      `select count(*)::int as total from agent_runs r where ${where}`,
      params
    ),
  ]);
  return { items: rows.rows.map(toAgentRun), total: count.rows[0]?.total ?? 0 };
}

export async function insertAgentRunStep(
  db: Queryable,
  input: {
    runId: string;
    seq: number;
    type: AgentRunStep["type"];
    data: unknown;
  }
): Promise<AgentRunStep> {
  const { rows } = await db.query<AgentRunStepRow>(
    "insert into agent_run_steps (id, run_id, seq, type, data) values ($1, $2, $3, $4, $5) returning *",
    [newId("step"), input.runId, input.seq, input.type, input.data]
  );
  return toAgentRunStep(rows[0]!);
}

export async function listAgentRunSteps(
  db: Queryable,
  runId: string
): Promise<AgentRunStep[]> {
  const { rows } = await db.query<AgentRunStepRow>(
    "select * from agent_run_steps where run_id = $1 order by seq asc",
    [runId]
  );
  return rows.map(toAgentRunStep);
}

/**
 * Atomically claims queued-or-stale-leased runs with a lease: lease_expires_at is
 * pushed forward so a worker that crashes mid-run doesn't strand the row: it
 * becomes claimable again once the lease expires. SKIP LOCKED spreads work across
 * worker replicas, mirroring webhooks.ts' claimDueDeliveries.
 */
export async function claimAgentRuns(
  db: Queryable,
  limit: number,
  leaseSeconds: number,
  lockedBy: string
): Promise<AgentRun[]> {
  const { rows } = await db.query<AgentRunRow>(
    `with due as (
       select id from agent_runs
       where status = 'queued'
          or (status = 'running' and lease_expires_at <= now())
       order by created_at
       limit $1
       for update skip locked
     )
     update agent_runs r
     set status = 'running',
         locked_by = $2,
         lease_expires_at = now() + make_interval(secs => $3),
         started_at = coalesce(r.started_at, now()),
         attempts = r.attempts + 1,
         updated_at = now()
     from due
     where r.id = due.id
     returning r.*`,
    [limit, lockedBy, leaseSeconds]
  );
  return rows.map(toAgentRun);
}

/**
 * Terminal success: records the reply message id (if any) in the same statement as
 * the status flip, guarded by locked_by so a second, stale-lease execution of the
 * same run can't overwrite a completed run or re-post a reply.
 */
export async function completeAgentRun(
  db: Queryable,
  input: {
    id: string;
    lockedBy: string;
    output: string;
    replyMessageId: string | null;
  }
): Promise<AgentRun | null> {
  const { rows } = await db.query<AgentRunRow>(
    `update agent_runs set
       status = 'succeeded', output = $3, reply_message_id = $4,
       finished_at = now(), updated_at = now()
     where id = $1 and status = 'running' and locked_by = $2
     returning *`,
    [input.id, input.lockedBy, input.output, input.replyMessageId]
  );
  return rows[0] ? toAgentRun(rows[0]) : null;
}

/**
 * Terminal failure (retry budget exhausted) vs. a transient failure (lease simply
 * expires and claimAgentRuns reclaims it on the next poll); this function is only
 * for the former; callers decide give-up vs. let-the-lease-lapse themselves.
 */
export async function failAgentRun(
  db: Queryable,
  input: { id: string; lockedBy: string; error: string }
): Promise<AgentRun | null> {
  const { rows } = await db.query<AgentRunRow>(
    `update agent_runs set
       status = 'failed', error = left($3, 2000), finished_at = now(), updated_at = now()
     where id = $1 and status = 'running' and locked_by = $2
     returning *`,
    [input.id, input.lockedBy, input.error]
  );
  return rows[0] ? toAgentRun(rows[0]) : null;
}
