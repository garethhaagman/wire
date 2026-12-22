import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Makes agent run execution durable and Kafka-redelivery-safe:
 * - lease columns let a crashed worker's claim expire so another worker reclaims
 *   the row, mirroring webhook_deliveries' claimDueDeliveries lease pattern.
 * - the (triggered_by_message_id, agent_id) unique index dedupes a mention-triggered
 *   run across Kafka's at-least-once redelivery of the same message.created event.
 * - reply_message_id records which message a run posted, guarding against a second
 *   execution of a reclaimed-but-still-alive run from posting a duplicate reply.
 */
export class AddAgentRunLeaseAndDedupe1700000000004
  implements MigrationInterface
{
  name = "AddAgentRunLeaseAndDedupe1700000000004";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      alter table "agent_runs"
        add column "locked_by" text,
        add column "lease_expires_at" timestamptz,
        add column "attempts" integer not null default 0,
        add column "reply_message_id" text references "messages" ("id") on delete set null
    `);

    await queryRunner.query(`
      create unique index "UQ_agent_runs_trigger_agent"
        on "agent_runs" ("triggered_by_message_id", "agent_id")
        where "triggered_by_message_id" is not null
    `);

    await queryRunner.query(`
      create index "IDX_agent_runs_claimable"
        on "agent_runs" ("created_at")
        where "status" in ('queued', 'running')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`drop index if exists "IDX_agent_runs_claimable"`);
    await queryRunner.query(
      `drop index if exists "UQ_agent_runs_trigger_agent"`
    );
    await queryRunner.query(`
      alter table "agent_runs"
        drop column if exists "reply_message_id",
        drop column if exists "attempts",
        drop column if exists "lease_expires_at",
        drop column if exists "locked_by"
    `);
  }
}
