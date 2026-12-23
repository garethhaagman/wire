# Stack and technology

The technology Wire runs on. The rest of the documentation (product, API, data model, etc.) is implementation-agnostic by design; this section is where that changes: it describes the specific stack Wire commits to.

| Doc                                  | Contents                                                               |
| ------------------------------------ | ---------------------------------------------------------------------- |
| [architecture.md](./architecture.md) | Service boundaries, why self-hosted, why Postgres                      |
| [self-hosting.md](./self-hosting.md) | What "no managed services" means in practice, operator runbook surface |

## Non-negotiables (from product direction)

- **Pulumi (TypeScript)** for IaC: infrastructure defined in the same language as the app; no Terraform/CloudFormation YAML.
- **Self-hosted, no managed services**: Postgres, object storage, queue, cache, and search all run as containers Wire operates, not vendor SaaS (no RDS, no managed Kafka, no Pinecone).
- **Docker** as the only deployment unit: every service ships as an image; Pulumi provisions the hosts/orchestration that run them.
- **Postgres** as the single system of record: including vectors (via `pgvector`) and full-text (via `tsvector`), not a bolted-on separate search cluster for v1.
