/**
 * Standalone Better Auth config for `@better-auth/cli generate` only.
 * Not imported by the running app — src/auth/auth.config.ts (Nest-DI-wired, real env/pool)
 * is the source of truth for runtime behavior. Keep the two in sync whenever auth options
 * change (plugins, fields, etc.) since this is only used to (re)generate
 * packages/db/migrations/0002_create_auth_tables.sql.
 *
 * Requires BETTER_AUTH_CLI_SECRET (or BETTER_AUTH_SECRET) in the environment; see
 * .env.example.
 */
import { betterAuth } from "better-auth";
import { Pool } from "pg";

/**
 * betterAuth() requires a secret to construct, but `generate` only inspects the
 * resulting schema, so this value is never used to sign anything. It still comes
 * from the environment rather than a literal: a hardcoded secret in the repo is
 * the pattern secret scanners flag, and nothing guarantees a future reader keeps
 * this file CLI-only. BETTER_AUTH_CLI_SECRET is documented in .env.example;
 * BETTER_AUTH_SECRET is accepted as a fallback so an already-configured dev
 * environment can run the CLI with no extra setup.
 */
const secret =
  process.env.BETTER_AUTH_CLI_SECRET ?? process.env.BETTER_AUTH_SECRET;

if (!secret) {
  throw new Error(
    "auth-cli.config.ts: set BETTER_AUTH_CLI_SECRET (or BETTER_AUTH_SECRET) before running `@better-auth/cli generate`. Any non-empty value works; it is only needed to construct the Better Auth instance, never to sign anything."
  );
}

export const auth = betterAuth({
  database: new Pool({
    connectionString: "postgres://wire:wire_dev_password@localhost:55432/wire",
  }),
  secret,
  emailAndPassword: {
    enabled: true,
  },
});
